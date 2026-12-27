import { useCallback, useRef, type JSX } from 'react';
import Plotly from 'plotly.js-cartesian-dist-min';

// components
// import Chart from '@isrd-isi-edu/deriva-webapps/src/components/plot/chart';
import RecordsetModal from '@isrd-isi-edu/chaise/src/components/modals/recordset-modal';
import ChaiseSpinner from '@isrd-isi-edu/chaise/src/components/spinner';
import PlotlyChart from '@isrd-isi-edu/deriva-webapps/src/components/plot/plotly-chart';
import SelectGrid from '@isrd-isi-edu/deriva-webapps/src/components/plot/select-grid';
import UserControlsGrid from '@isrd-isi-edu/deriva-webapps/src/components/plot/user-controls-grid';

// hooks
import { useChartData } from '@isrd-isi-edu/deriva-webapps/src/hooks/chart';
import usePlot from '@isrd-isi-edu/deriva-webapps/src/hooks/plot';

// models
import { SelectedRow } from '@isrd-isi-edu/chaise/src/models/recordset';
import { Plot } from '@isrd-isi-edu/deriva-webapps/src/models/plot';

// utils
import { isSafeNavigationURL } from '@isrd-isi-edu/deriva-webapps/src/utils/string';


export type ChartWithEffectProps = {
  config: Plot;
};

const ChartWithEffect = ({ config }: ChartWithEffectProps): JSX.Element => {
  const resizeObserver = useRef<ResizeObserver | null>(null);
  const plotlyRef = useCallback((node: HTMLDivElement | null) => {
    resizeObserver.current?.disconnect();
    if (!node) {
      resizeObserver.current = null;
      return;
    }

    // The grid can finish resizing after the window resize event.
    resizeObserver.current = new ResizeObserver(([entry]) => {
      if (node.isConnected && entry.contentRect.width && entry.contentRect.height) {
        Plotly.Plots.resize(node);
      }
    });
    resizeObserver.current.observe(node);
  }, []);

  const { layout } = config.plotly || {};

  // The grid cell already accounts for the viewport and any neighbouring plots.
  // Keep explicit pixel sizes, otherwise let the plot fill the available space.
  const width = layout?.width && layout.width > 0 ? Number(layout.width) : '100%';
  const height = layout?.height && layout.height > 0 ? Number(layout.height) : '100%';

  /**
   * Data that goes into building the chart
   */
  const {
    parsedData,
    selectData,
    userControlData,
    modalProps,
    isModalOpen,
    isFetchSelected,
    isParseLoading,
    isInitLoading,
    handleCloseModal,
    handleSubmitModal,
    controlTemplateVariablesInitialized
  } = useChartData(config);

  const {
    setSelectorOptionChanged,
    templateParams, setTemplateParams
  } = usePlot();

  if (!parsedData || isInitLoading) {
    return <ChaiseSpinner />;
  } 

  /**
   * Handles the behavior when a graphic is clicked
   */
  const handlePlotlyClick = (clickData: { points: any[]; event: MouseEvent }) => {
    const { points } = clickData;
    if (
      !Array.isArray(points) || // points not an array
      points.length < 1 || // points is empty
      !points[0].data // points does not have data
    ) {
      // invalid data point for clicking
      return; // do nothing
    }

    let url = '';
    if (
      points[0].data.graphic_clickable_links && // point has a graphic
      points[0].data.graphic_clickable_links.length > 0 // point has graphic link
    ) {
      // when pointNumber exists we want to use the index of the point to get the link
      if (
        points[0].pointNumber >= 0 &&
        points[0].pointNumber < points[0].data.graphic_clickable_links.length
      ) {
        url = points[0].data.graphic_clickable_links[points[0].pointNumber];
      } else {
        url = points[0].data.graphic_clickable_links[0];
      }
    } else if (points[0].uri) {
      // when pointNumber does not exist we want to use the uri
      url = points[0].uri;
    }
    if (url && isSafeNavigationURL(url)) {
      window.open(url, '_blank');
    }
  };


  /**
   * Handles the behavior when a graphic is clicked
   */
  const handlePlotlyLegendClick = (clickData: any) => {
    const { data, label, layout } = clickData;
    if (
      !Array.isArray(data) || //  points not an array
      data.length !== 1 || // points not a single point
      !data[0]
    ) {
      // invalid legend for clicking
      return; // do nothing
    }

    let url = '';
    if (label && Array.isArray(data[0].labels) && data[0].legend_clickable_links) {
      // when a label exists we want to use the index of the label to get the link
      url = data[0].legend_clickable_links[data[0].labels.indexOf(label)];
    } else if (data[0].legend_clickable_links && data[0].legend_clickable_links.length > 0) {
      // when a label does not exist we want to use the first link in the array
      url = data[0].legend_clickable_links[0];
    }

    if (url && isSafeNavigationURL(url)) {
      window.open(url, '_blank');
      return !layout.disable_default_legend_click;
    }
  };
  // set click handlers for chart
  parsedData.onClick = handlePlotlyClick; // append click handler to the chart
  parsedData.onLegendClick = handlePlotlyLegendClick; // append legend click handler to the chart

  // set modal data
  let modalIndices: number[] = [0, 0];
  let modalCell: any = null;
  if (modalProps && selectData) {
    const [i, j] = modalProps.indices;
    modalIndices = modalProps.indices;
    modalCell = selectData[i][j];

    // TODO: incorrect way of modifying a state. change the way this is done.
    if (modalCell.isMulti) {
      modalProps.recordsetProps.initialSelectedRows = selectData[i][j].selectedRows;
    }
  }

  return (
    <div className='chart-container'>
      <div className='chart'>
        {selectData && selectData.length > 0 ? (
          <SelectGrid selectors={selectData} width={width} />
        ) : null}
        {!selectData && userControlData && controlTemplateVariablesInitialized && Object.keys(userControlData)?.length > 0 ? (
          <UserControlsGrid
            setSelectorOptionChanged={setSelectorOptionChanged}
            templateParams={templateParams}
            setTemplateParams={setTemplateParams}
            userControlData={userControlData} 
            width={'100%'} 
          />
        ) : null}
        {isParseLoading || isFetchSelected  ? (
          <ChaiseSpinner />
        ) : (
          <PlotlyChart
            className='plotly-chart'
            style={{ width, height, maxWidth: '100%', minHeight: 0 }}
            ref={plotlyRef}
            {...parsedData}
          />
        )}
      </div>
      {isModalOpen && modalProps ? (
        <RecordsetModal
          recordsetProps={modalProps.recordsetProps}
          onSubmit={(selectedRows: SelectedRow[]) => {
            handleSubmitModal(selectedRows, modalIndices, modalCell);
          }}
          onClose={handleCloseModal}
        />
      ) : null}
    </div>
  );
};

export default ChartWithEffect;

