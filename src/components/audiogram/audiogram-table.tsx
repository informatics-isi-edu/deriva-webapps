// components
import { AgGridReact } from 'ag-grid-react';
import ChaiseTooltip from '@isrd-isi-edu/chaise/src/components/tooltip';

// hooks
import { useCallback, useMemo, type JSX, type MouseEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';

// ag-grid
import {
  AllCommunityModule,
  ModuleRegistry,
  type CellEditRequestEvent,
  type ColDef,
  type ColGroupDef,
} from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-quartz.css';

// models
import {
  MAX_LEVEL,
  MIN_LEVEL,
  TEST_TYPES,
  TEST_TYPE_ORDER,
  type Ear,
  type EarThresholds,
  type TestType,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';

// providers
import { selectTableFrequencies, useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { cellKey } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

ModuleRegistry.registerModules([AllCommunityModule]);

type AudiogramTableProps = {
  ear: Ear;
};

/** One row per frequency: `frequency`, plus `<testType>` (level) and `<testType>__nr` (0|1). */
type RowShape = {
  frequency: number;
  [key: string]: number | null;
};

const nrField = (t: TestType) => `${t}__nr`;

/** the row data: one row per frequency, with the level and no-response flag of each test */
function buildRows(thresholds: EarThresholds, frequencies: number[]): RowShape[] {
  return frequencies.map((frequency) => {
    const row: RowShape = { frequency };
    for (const t of TEST_TYPE_ORDER) {
      const threshold = thresholds[cellKey(t, frequency)];
      row[t] = threshold?.level ?? null;
      row[nrField(t)] = threshold?.noResponse ? 1 : 0;
    }
    return row;
  });
}

/**
 * Cell display: the dB value, plus a down-arrow when the cell is flagged
 * no-response (the value is the level tested; the arrow means "no response at
 * that level"). A small NR / × toggle button is revealed on hover; it stops
 * propagation so a click toggles the flag instead of starting a cell edit.
 */
const NrCellRenderer = (params: any): JSX.Element => {
  const field = params.colDef?.field as TestType;
  const level = params.value as number | null;
  const nr = params.data?.[nrField(field)] === 1;
  const onToggle = (e: MouseEvent) => {
    e.stopPropagation();
    params.toggleNr?.(params.data.frequency, field, level, nr);
  };
  return (
    <div className={`audiogram-cell-inner${nr ? ' is-nr' : ''}`}>
      <span className='audiogram-cell-value'>{level == null ? '' : level}</span>
      {nr && (
        <span className='audiogram-cell-nrmark' aria-label='no response'>
          ↓
        </span>
      )}
      {params.editable && (
        <ChaiseTooltip
          placement='bottom'
          dynamicTooltipString
          tooltip={nr ? 'Clear no response' : 'Mark as no response'}
        >
          <button
            type='button'
            className='audiogram-nr-btn'
            tabIndex={-1}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onToggle}
          >
            {nr ? '×' : 'NR'}
          </button>
        </ChaiseTooltip>
      )}
    </div>
  );
};

/**
 * One ear's thresholds as an ag-grid table: a row per frequency, and the four ISO/ASHA tests as
 * columns under Air Conduction and Bone Conduction. `readOnlyEdit` keeps ag-grid from changing
 * its row data: edits go to the store, which feeds the new values back to the table and the chart.
 *
 * No response is a per-cell flag: an editable cell shows an "NR" toggle on hover.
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
   * level tested). An empty cell starts at MAX_LEVEL (see Q2 in the task notes), and clearing
   * no response keeps the level as a plain threshold.
   */
  const handleToggleNr = useCallback(
    (frequency: number, testType: TestType, level: number | null, currentNr: boolean) => {
      const nextNr = !currentNr;
      const nextLevel = nextNr && level == null ? MAX_LEVEL : level;
      setThreshold(ear, testType, frequency, { level: nextLevel, noResponse: nextNr });
    },
    [ear, setThreshold],
  );

  const columnDefs = useMemo<(ColDef<RowShape> | ColGroupDef<RowShape>)[]>(() => {
    const leafCol = (t: TestType): ColDef<RowShape> => {
      const isAcEnd = t === 'air_masked';
      return {
        headerName: TEST_TYPES[t].masked ? 'Masked' : 'Unmasked',
        headerTooltip: TEST_TYPES[t].label,
        field: t,
        editable,
        flex: 1,
        minWidth: 88,
        wrapHeaderText: true,
        autoHeaderHeight: true,
        cellEditor: 'agNumberCellEditor',
        cellEditorParams: { min: MIN_LEVEL, max: MAX_LEVEL, precision: 0 },
        cellRenderer: NrCellRenderer,
        cellRendererParams: { toggleNr: handleToggleNr, editable },
        // Reject out-of-range / non-numeric edits by reverting to the old value.
        valueParser: (p) => {
          const nv = p.newValue;
          if (nv === '' || nv == null) return null;
          const n = Number(nv);
          if (Number.isNaN(n)) return p.oldValue;
          if (n < MIN_LEVEL || n > MAX_LEVEL) return p.oldValue;
          return n;
        },
        // The last AC column carries the vertical AC/BC seam.
        cellClass: isAcEnd ? 'audiogram-col-ac-end' : undefined,
        headerClass: isAcEnd ? ['audiogram-header-centered', 'audiogram-col-ac-end'] : undefined,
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
        // Without this, ag-grid's sticky group label pins to the left and can't center.
        suppressStickyLabel: true,
        children: TEST_TYPE_ORDER.filter((t) => TEST_TYPES[t].conduction === 'air').map(leafCol),
      },
      {
        headerName: 'Bone Conduction',
        headerClass: 'audiogram-group-header',
        suppressStickyLabel: true,
        children: TEST_TYPE_ORDER.filter((t) => TEST_TYPES[t].conduction === 'bone').map(leafCol),
      },
    ];
  }, [editable, handleToggleNr]);

  const onCellEditRequest = (event: CellEditRequestEvent<RowShape>) => {
    const field = event.colDef.field;
    if (!field || field === 'frequency') return;
    const nv = event.newValue;
    const level = nv === '' || nv == null ? null : Number(nv);
    // Editing the number keeps the cell's no-response flag (a no-response has a
    // real level); clearing the value clears the flag too.
    const currentNr = event.data[nrField(field as TestType)] === 1;
    setThreshold(ear, field as TestType, event.data.frequency, {
      level,
      noResponse: level == null ? false : currentNr,
    });
  };

  const themeClass = `audiogram-table audiogram-table-${ear} ag-theme-quartz`;

  return (
    <div className={themeClass}>
      <div className='audiogram-table-title'>{ear === 'right' ? 'RIGHT' : 'LEFT'}</div>
      <AgGridReact<RowShape>
        rowData={rowData}
        columnDefs={columnDefs}
        defaultColDef={{
          sortable: false,
          resizable: false,
          suppressMovable: true,
          suppressHeaderMenuButton: true,
          cellStyle: { textAlign: 'center' },
          headerClass: 'audiogram-header-centered',
        }}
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
