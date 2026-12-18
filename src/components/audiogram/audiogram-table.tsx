// components
import { AgGridReact, type CustomCellRendererProps } from 'ag-grid-react';
import ChaiseTooltip from '@isrd-isi-edu/chaise/src/components/tooltip';

// hooks
import { useCallback, useMemo, type JSX, type MouseEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';

// ag-grid
import {
  CellStyleModule,
  ClientSideRowModelModule,
  ModuleRegistry,
  NumberEditorModule,
  TooltipModule,
  themeQuartz,
  type CellEditRequestEvent,
  type ColDef,
  type ColGroupDef,
  type ValueGetterParams,
  type ValueParserParams,
} from 'ag-grid-community';

// models
import {
  MAX_LEVEL,
  MIN_LEVEL,
  TEST_TYPES,
  TEST_TYPE_ORDER,
  type Ear,
  type EarThresholds,
  type TestType,
  type Threshold,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';

// providers
import { selectTableFrequencies, useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { cellKey } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

/*
 * Only the ag-grid features the table uses: client-side rows, the number editor, header
 * tooltips, and cell classes and styles. Pinned columns, flex and column groups are in the core.
 */
ModuleRegistry.registerModules([ClientSideRowModelModule, NumberEditorModule, TooltipModule, CellStyleModule]);

/*
 * ag-grid's Theming API instead of its CSS files, so its styles only load with this table, and
 * every cell is bordered so each value reads as an input.
 */
const TABLE_THEME = themeQuartz.withParams({
  fontSize: 13,
  borderColor: '#c0c0c0',
  headerBackgroundColor: '#f5f5f5',
  oddRowBackgroundColor: '#fafafa',
  rowHoverColor: '#f0f7ff',
  columnBorder: true,
  headerColumnBorder: true,
  rowBorder: true,
});

/** one row per frequency, with the ear's threshold of each test type */
type TableRow = {
  frequency: number;
  thresholds: Partial<Record<TestType, Threshold>>;
};

type ThresholdCellParams = {
  testType: TestType;
  editable: boolean;
  onToggleNoResponse: (frequency: number, testType: TestType) => void;
};

const DEFAULT_COL_DEF: ColDef<TableRow> = {
  sortable: false,
  resizable: false,
  suppressMovable: true,
  suppressHeaderMenuButton: true,
  cellStyle: { textAlign: 'center' },
  headerClass: 'audiogram-header-centered',
};

/*
 * New row objects on every edit, and no getRowId, so ag-grid re-renders the whole (small) table.
 * With getRowId it would only refresh cells whose value changed, and toggling no response keeps
 * the level, so the arrow wouldn't update.
 */
function buildRows(thresholds: EarThresholds, frequencies: number[]): TableRow[] {
  return frequencies.map((frequency) => {
    const row: TableRow = { frequency, thresholds: {} };
    TEST_TYPE_ORDER.forEach((testType) => {
      const threshold = thresholds[cellKey(testType, frequency)];
      if (threshold) row.thresholds[testType] = threshold;
    });
    return row;
  });
}

/** an edited value: empty clears the cell, and a value outside the level range reverts to the old one */
function parseLevel(params: ValueParserParams<TableRow>): number | null {
  const value = params.newValue;
  if (value === '' || value == null) return null;
  const level = Number(value);
  if (Number.isNaN(level) || level < MIN_LEVEL || level > MAX_LEVEL) return params.oldValue;
  return level;
}

/**
 * A threshold cell: the level, with a down arrow when it's flagged no response (no response at
 * that level). In edit mode, an "NR" toggle shows on hover. It stops the click from reaching the
 * grid, so it toggles the flag instead of starting an edit.
 */
const ThresholdCell = (props: CustomCellRendererProps<TableRow, number | null> & ThresholdCellParams): JSX.Element => {
  const { data, value, testType, editable, onToggleNoResponse } = props;
  const noResponse = Boolean(data?.thresholds[testType]?.noResponse);

  const onToggle = (event: MouseEvent) => {
    event.stopPropagation();
    if (data) onToggleNoResponse(data.frequency, testType);
  };

  return (
    <div className={`audiogram-cell-inner${noResponse ? ' is-nr' : ''}`}>
      <span className='audiogram-cell-value'>{value ?? ''}</span>
      {noResponse && (
        <span className='audiogram-cell-nrmark' aria-label='no response'>
          ↓
        </span>
      )}
      {editable && (
        <ChaiseTooltip placement='bottom' dynamicTooltipString tooltip={noResponse ? 'Clear no response' : 'Mark as no response'}>
          <button
            type='button'
            className='audiogram-nr-btn'
            tabIndex={-1}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={onToggle}
          >
            {noResponse ? '×' : 'NR'}
          </button>
        </ChaiseTooltip>
      )}
    </div>
  );
};

type AudiogramTableProps = {
  ear: Ear;
};

/**
 * One ear's thresholds as an ag-grid table: a row per frequency, and the four ISO/ASHA tests as
 * columns under Air Conduction and Bone Conduction. `readOnlyEdit` keeps ag-grid from changing
 * its rows: edits go to the store, which feeds the new values back to the table and the chart.
 */
const AudiogramTable = ({ ear }: AudiogramTableProps): JSX.Element => {
  const thresholds = useAudiogramStore((state) => state.thresholds[ear]);
  const frequencies = useAudiogramStore(useShallow(selectTableFrequencies));
  const editable = useAudiogramStore((state) => state.editable);
  const setThreshold = useAudiogramStore((state) => state.setThreshold);

  //-------------------  derived values:   --------------------//

  const rowData = useMemo(() => buildRows(thresholds, frequencies), [thresholds, frequencies]);

  //-------------------  callbacks:   --------------------//

  /*
   * Toggle no response. It keeps the level, since a no-response has a real level (the highest
   * level tested). An empty cell starts at MAX_LEVEL, the top of the chart; whether that's the
   * right starting level is still to be confirmed with the audiologists. Reads the threshold from
   * the store at click time, so the column definitions don't change with every edit.
   */
  const onToggleNoResponse = useCallback(
    (frequency: number, testType: TestType) => {
      const threshold = useAudiogramStore.getState().thresholds[ear][cellKey(testType, frequency)];
      const noResponse = !threshold?.noResponse;
      const level = threshold?.level ?? (noResponse ? MAX_LEVEL : null);
      setThreshold(ear, testType, frequency, { level, noResponse });
    },
    [ear, setThreshold],
  );

  /* Editing the level keeps the no-response flag (a no-response has a real level), and clearing it clears the flag too. */
  const onCellEditRequest = useCallback(
    (event: CellEditRequestEvent<TableRow>) => {
      const testType = event.colDef.colId as TestType | undefined;
      if (!testType || !TEST_TYPES[testType]) return;
      const level = event.newValue === '' || event.newValue == null ? null : Number(event.newValue);
      const noResponse = level == null ? false : Boolean(event.data.thresholds[testType]?.noResponse);
      setThreshold(ear, testType, event.data.frequency, { level, noResponse });
    },
    [ear, setThreshold],
  );

  const columnDefs = useMemo<(ColDef<TableRow> | ColGroupDef<TableRow>)[]>(() => {
    const testColumn = (testType: TestType): ColDef<TableRow> => {
      // the last AC column carries the seam between the AC and BC groups
      const acEnd = testType === 'air_masked';
      const cellRendererParams: ThresholdCellParams = { testType, editable, onToggleNoResponse };
      return {
        colId: testType,
        headerName: TEST_TYPES[testType].masked ? 'Masked' : 'Unmasked',
        headerTooltip: TEST_TYPES[testType].label,
        valueGetter: (params: ValueGetterParams<TableRow>) => params.data?.thresholds[testType]?.level ?? null,
        valueParser: parseLevel,
        editable,
        flex: 1,
        minWidth: 88,
        wrapHeaderText: true,
        autoHeaderHeight: true,
        cellEditor: 'agNumberCellEditor',
        cellEditorParams: { min: MIN_LEVEL, max: MAX_LEVEL, precision: 0 },
        cellRenderer: ThresholdCell,
        cellRendererParams,
        cellClass: acEnd ? 'audiogram-col-ac-end' : undefined,
        headerClass: acEnd ? ['audiogram-header-centered', 'audiogram-col-ac-end'] : undefined,
      };
    };

    return [
      {
        headerName: 'Freq (Hz)',
        field: 'frequency',
        pinned: 'left',
        width: 92,
        editable: false,
        cellClass: 'audiogram-freq-cell',
      },
      {
        headerName: 'Air Conduction',
        headerClass: 'audiogram-group-header audiogram-col-ac-end',
        // without this, ag-grid's sticky group label sticks to the left and can't be centered
        suppressStickyLabel: true,
        children: TEST_TYPE_ORDER.filter((t) => TEST_TYPES[t].conduction === 'air').map(testColumn),
      },
      {
        headerName: 'Bone Conduction',
        headerClass: 'audiogram-group-header',
        suppressStickyLabel: true,
        children: TEST_TYPE_ORDER.filter((t) => TEST_TYPES[t].conduction === 'bone').map(testColumn),
      },
    ];
  }, [editable, onToggleNoResponse]);

  //-------------------  render logic:   --------------------//

  return (
    <div className={`audiogram-table audiogram-table-${ear}`}>
      <div className='audiogram-table-title'>{ear === 'right' ? 'RIGHT' : 'LEFT'}</div>
      <AgGridReact<TableRow>
        theme={TABLE_THEME}
        rowData={rowData}
        columnDefs={columnDefs}
        defaultColDef={DEFAULT_COL_DEF}
        readOnlyEdit
        onCellEditRequest={onCellEditRequest}
        stopEditingWhenCellsLoseFocus
        suppressMovableColumns
        suppressDragLeaveHidesColumns
        domLayout='autoHeight'
      />
    </div>
  );
};

export default AudiogramTable;
