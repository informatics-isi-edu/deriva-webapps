// components
import PlotlyChart from '@isrd-isi-edu/deriva-webapps/src/components/plot/plotly-chart';

// hooks
import { useMemo, type JSX } from 'react';
import { useShallow } from 'zustand/react/shallow';

// models
import { EAR_COLORS, TEST_TYPES, type Ear, type Threshold } from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';

// providers
import { selectTableFrequencies, useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { presentTestTypes } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

type AudiogramChartProps = {
  ear: Ear;
};

/** height of the chart in pixels, also the minimum height of its container in _audiogram.scss */
const CHART_HEIGHT = 550;

const BASE_LAYOUT = {
  xaxis: {
    title: { text: 'Frequency (Hz)' },
    type: 'log',
    showgrid: true,
    gridcolor: '#ccc',
  },
  yaxis: {
    title: { text: 'Hearing Level (dB HL)' },
    // a fixed reversed scale (soft at the top) that never follows the data. 128 leaves room
    // for the no-response arrows drawn below 120.
    range: [128, -10],
    autorange: false,
    showgrid: true,
    gridcolor: '#ccc',
    dtick: 10,
  },
  showlegend: false,
  height: CHART_HEIGHT,
  margin: { t: 50, b: 60, l: 60, r: 20 },
};

const PLOTLY_CONFIG = {
  displaylogo: false,
  responsive: true,
  modeBarButtonsToRemove: ['select2d', 'lasso2d'],
};

const CHART_STYLE = { width: '100%', height: CHART_HEIGHT };

/**
 * One ear's audiogram as a Plotly chart, with the fixed ISO/ASHA display (axes, symbols,
 * colors) whatever the data or the config.
 */
const AudiogramChart = ({ ear }: AudiogramChartProps): JSX.Element => {
  const thresholds = useAudiogramStore((state) => state.thresholds[ear]);
  const frequencies = useAudiogramStore(useShallow(selectTableFrequencies));

  //-------------------  derived values:   --------------------//

  const traces = useMemo(() => {
    const color = EAR_COLORS[ear];
    const withLevel = Object.values(thresholds).filter((threshold) => threshold.level != null);
    const out: Record<string, unknown>[] = [];

    // the AC curve: the masked threshold where there is one, else the unmasked. First, so it's drawn under the symbols.
    const acByFrequency = new Map<number, number>();
    withLevel.forEach((threshold) => {
      if (threshold.testType === 'air_masked') {
        acByFrequency.set(threshold.frequency, threshold.level as number);
      } else if (threshold.testType === 'air_unmasked' && !acByFrequency.has(threshold.frequency)) {
        acByFrequency.set(threshold.frequency, threshold.level as number);
      }
    });
    if (acByFrequency.size > 1) {
      const acFrequencies = Array.from(acByFrequency.keys()).sort((a, b) => a - b);
      out.push({
        type: 'scatter',
        mode: 'lines',
        x: acFrequencies,
        y: acFrequencies.map((frequency) => acByFrequency.get(frequency) as number),
        line: { color, width: 2 },
        name: 'AC threshold',
        showlegend: false,
        hoverinfo: 'skip',
      });
    }

    presentTestTypes(thresholds).forEach((testType) => {
      const { label, symbols } = TEST_TYPES[testType];
      const symbol = symbols[ear];
      const points: Threshold[] = withLevel
        .filter((threshold) => threshold.testType === testType)
        .sort((a, b) => a.frequency - b.frequency);
      if (points.length === 0) return;

      const x = points.map((point) => point.frequency);
      const y = points.map((point) => point.level as number);
      const hovertemplate = `${label}<br>%{x} Hz : %{y} dB HL<extra></extra>`;

      if (symbol.mode === 'marker') {
        out.push({
          type: 'scatter',
          mode: 'markers',
          x,
          y,
          marker: { symbol: symbol.markerSymbol, color, size: 14, line: { color, width: 2 } },
          name: label,
          showlegend: false,
          hovertemplate,
        });
      } else {
        out.push({
          type: 'scatter',
          mode: 'text',
          x,
          y,
          text: x.map(() => symbol.char),
          textfont: { family: 'Arial Black', size: 18, color },
          name: label,
          showlegend: false,
          hovertemplate,
        });
      }

      // no response: a down arrow under the symbol (ASHA convention)
      const noResponse = points.filter((point) => point.noResponse);
      if (noResponse.length > 0) {
        out.push({
          type: 'scatter',
          mode: 'text',
          x: noResponse.map((point) => point.frequency),
          y: noResponse.map((point) => point.level as number),
          text: noResponse.map(() => '↓'),
          textposition: 'bottom center',
          textfont: { family: 'Arial Black', size: 26, color },
          name: `${label} (no response)`,
          showlegend: false,
          hovertemplate: `${label}, no response<br>%{x} Hz<extra></extra>`,
        });
      }
    });

    return out;
  }, [ear, thresholds]);

  const layout = useMemo(() => {
    // a tick at every frequency the tables show, so data outside the defaults stays on the chart
    const lowest = frequencies[0];
    const highest = frequencies[frequencies.length - 1];
    // fresh axis objects for each chart, since Plotly writes zoom state into them
    return {
      ...BASE_LAYOUT,
      title: { text: ear === 'right' ? 'Right Ear' : 'Left Ear' },
      yaxis: { ...BASE_LAYOUT.yaxis, range: [...BASE_LAYOUT.yaxis.range] },
      xaxis: {
        ...BASE_LAYOUT.xaxis,
        tickvals: frequencies,
        ticktext: frequencies.map(String),
        range: [Math.log10(lowest * 0.8), Math.log10(highest * 1.125)],
      },
    };
  }, [ear, frequencies]);

  //-------------------  render logic:   --------------------//

  return (
    <div className='chart-container'>
      <div className='chart'>
        <PlotlyChart
          className='plotly-chart'
          data={traces}
          layout={layout}
          config={PLOTLY_CONFIG}
          style={CHART_STYLE}
          useResizeHandler
        />
      </div>
    </div>
  );
};

export default AudiogramChart;
