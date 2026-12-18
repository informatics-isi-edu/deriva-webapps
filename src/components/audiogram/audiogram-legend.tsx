// hooks
import { type JSX } from 'react';

// models
import {
  TEST_TYPES,
  TEST_TYPE_ORDER,
  type AudiogramSymbol,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';

/** width and height of a legend symbol, in pixels */
const SYMBOL_SIZE = 22;

/** a Plotly marker shape the legend draws as SVG, in the cell's text color */
const MarkerSvg = ({ markerSymbol }: { markerSymbol: string }): JSX.Element => {
  const size = SYMBOL_SIZE;
  const center = size / 2;
  const radius = center - 3;
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 };

  let shape: JSX.Element;
  switch (markerSymbol) {
    case 'circle-open':
      shape = <circle cx={center} cy={center} r={radius} {...stroke} />;
      break;
    case 'triangle-up-open':
      shape = <polygon points={`${center},3 ${size - 3},${size - 3} 3,${size - 3}`} {...stroke} />;
      break;
    case 'square-open':
      shape = <rect x={3} y={3} width={size - 6} height={size - 6} {...stroke} />;
      break;
    case 'x-thin':
      shape = (
        <>
          <line x1={3} y1={3} x2={size - 3} y2={size - 3} {...stroke} />
          <line x1={size - 3} y1={3} x2={3} y2={size - 3} {...stroke} />
        </>
      );
      break;
    default:
      // a dot for a shape the legend doesn't know. TEST_TYPES only uses the ones above.
      shape = <circle cx={center} cy={center} r={radius / 2} fill='currentColor' />;
  }

  return (
    <svg className='audiogram-legend-svg' width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {shape}
    </svg>
  );
};

/** a symbol the way the chart draws it: a marker shape, or a text glyph */
const LegendSymbol = ({ symbol }: { symbol: AudiogramSymbol }): JSX.Element => {
  if (symbol.mode === 'text') return <span className='audiogram-legend-glyph'>{symbol.char}</span>;
  return <MarkerSvg markerSymbol={symbol.markerSymbol} />;
};

/**
 * The symbol key between the charts, built from TEST_TYPES like the chart, so the two can't
 * disagree. A row per test type, plus a "No Response" row: the arrow can go with any symbol,
 * so it isn't a test type of its own. Each ear's color comes from its column's CSS.
 */
const AudiogramLegend = (): JSX.Element => (
  <div className='audiogram-legend-container'>
    <table className='audiogram-legend-table'>
      <thead>
        <tr>
          <th className='audiogram-legend-symbol-header'>Right</th>
          <th></th>
          <th className='audiogram-legend-symbol-header'>Left</th>
        </tr>
      </thead>
      <tbody>
        {TEST_TYPE_ORDER.map((testType) => {
          const { label, symbols } = TEST_TYPES[testType];
          return (
            <tr key={testType}>
              <td className='audiogram-legend-symbol audiogram-legend-right'>
                <LegendSymbol symbol={symbols.right} />
              </td>
              <td className='audiogram-legend-label'>{label}</td>
              <td className='audiogram-legend-symbol audiogram-legend-left'>
                <LegendSymbol symbol={symbols.left} />
              </td>
            </tr>
          );
        })}
        <tr>
          <td className='audiogram-legend-symbol audiogram-legend-right'>
            <span className='audiogram-legend-glyph'>↓</span>
          </td>
          <td className='audiogram-legend-label'>No Response</td>
          <td className='audiogram-legend-symbol audiogram-legend-left'>
            <span className='audiogram-legend-glyph'>↓</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
);

export default AudiogramLegend;
