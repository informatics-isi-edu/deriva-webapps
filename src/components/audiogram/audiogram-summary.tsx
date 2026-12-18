// components
import ChaiseTooltip from '@isrd-isi-edu/chaise/src/components/tooltip';

// hooks
import { type JSX } from 'react';

// models
import {
  EARS,
  SUMMARY_MEASURES,
  type Ear,
  type SummaryMeasure,
  type SummaryValue,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';

// providers
import { useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { computePTA, isEmbedded } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

/** a stored value as text: 'NR' when flagged no response, '' when there's no value */
function displayValue(summaryValue: SummaryValue): string {
  if (summaryValue.noResponse) return 'NR';
  return summaryValue.value == null ? '' : String(summaryValue.value);
}

/** the PTA of an ear: computed from the thresholds, or the stored value when it can't be */
const PtaCell = ({ ear }: { ear: Ear }): JSX.Element => {
  // a number, so the cell only re-renders when the PTA itself changes
  const computed = useAudiogramStore((state) => computePTA(state.thresholds[ear]));
  const stored = useAudiogramStore((state) => state.summary.pta[ear]);

  return <>{computed != null ? String(computed) : displayValue(stored)}</>;
};

type SummaryCellProps = {
  measure: SummaryMeasure;
  ear: Ear;
  numeric: boolean;
  /** whether the config has a no-response column for the measure */
  hasNoResponse: boolean;
};

/** one summary value: text in read-only mode, an input and its no-response toggle in edit mode */
const SummaryCell = ({ measure, ear, numeric, hasNoResponse }: SummaryCellProps): JSX.Element => {
  const summaryValue = useAudiogramStore((state) => state.summary[measure][ear]);
  const editable = useAudiogramStore((state) => state.editable);
  const setSummaryValue = useAudiogramStore((state) => state.setSummaryValue);

  if (!editable) {
    return <span>{displayValue(summaryValue)}</span>;
  }

  const onChange = (raw: string) => {
    let value: number | string | null = raw === '' ? null : raw;
    if (numeric && value !== null) {
      const parsed = Number(value);
      value = Number.isNaN(parsed) ? null : parsed;
    }
    setSummaryValue(measure, ear, { ...summaryValue, value });
  };

  const onToggleNoResponse = () => {
    setSummaryValue(measure, ear, { ...summaryValue, noResponse: !summaryValue.noResponse });
  };

  return (
    <div className='audiogram-summary-edit'>
      <input
        className='audiogram-summary-input'
        type={numeric ? 'number' : 'text'}
        // the value itself, not a string: React then leaves input like "1.0" alone instead of rewriting it to "1"
        value={summaryValue.value ?? ''}
        onChange={(event) => onChange(event.target.value)}
      />
      {hasNoResponse && (
        <ChaiseTooltip placement='bottom' tooltip={summaryValue.noResponse ? 'Clear no response' : 'Mark as no response'}>
          <button
            type='button'
            className={`audiogram-summary-nr-btn${summaryValue.noResponse ? ' is-nr' : ''}`}
            onClick={onToggleNoResponse}
          >
            NR
          </button>
        </ChaiseTooltip>
      )}
    </div>
  );
};

/**
 * The per-ear summary card between the two charts: the PTA, the summary values the config maps
 * to columns, and the link to the case. Each cell reads its own value from the store, so an edit
 * only re-renders that cell.
 */
const AudiogramSummary = (): JSX.Element => {
  const measures = useAudiogramStore((state) => state.config?.audiogram?.summary);
  const caseLink = useAudiogramStore((state) => state.caseLink);

  //-------------------  render logic:   --------------------//

  // PTA is always shown, the other measures only when the config maps them
  const rows = SUMMARY_MEASURES.filter(({ measure }) => measure !== 'pta' && measures?.[measure]);

  return (
    <div className='audiogram-summary'>
      <table className='audiogram-summary-table'>
        <thead>
          <tr>
            <th></th>
            <th>Right</th>
            <th>Left</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className='audiogram-summary-rowlabel'>PTA (dB)</td>
            {EARS.map((ear) => (
              <td key={ear} className={`audiogram-summary-${ear}`}>
                <PtaCell ear={ear} />
              </td>
            ))}
          </tr>
          {rows.map(({ measure, label, numeric }) => (
            <tr key={measure}>
              <td className='audiogram-summary-rowlabel'>{label}</td>
              {EARS.map((ear) => (
                <td key={ear} className={`audiogram-summary-${ear}`}>
                  <SummaryCell
                    measure={measure}
                    ear={ear}
                    numeric={numeric}
                    hasNoResponse={Boolean(measures?.[measure]?.no_response)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {caseLink && (
        <div className='audiogram-summary-case'>
          Case:{' '}
          <a href={caseLink.href} target={isEmbedded() ? '_blank' : '_self'} rel='noreferrer'>
            {caseLink.label}
          </a>
        </div>
      )}
    </div>
  );
};

export default AudiogramSummary;
