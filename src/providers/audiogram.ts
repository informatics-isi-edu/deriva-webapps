import { create } from 'zustand';

// models
import {
  DEFAULT_FREQUENCIES,
  type AudiogramReferences,
  type CaseLink,
  type Ear,
  type LoadedAudiogram,
  type SummaryMeasure,
  type SummaryValue,
  type SummaryValues,
  type TestType,
  type ThresholdEdit,
  type ThresholdsByEar,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';
import { AudiogramConfig } from '@isrd-isi-edu/deriva-webapps/src/models/audiogram-config';

// utils
import {
  cellKey,
  emptySummary,
  emptyThresholds,
  hasSummaryChanges,
  hasThresholdChanges,
  tableFrequencies,
} from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

export type AudiogramStore = {
  /** the config the page uses, set once the audiogram is loaded */
  config: AudiogramConfig | null;
  isLoading: boolean;
  /** whether the page shows the editing controls */
  editable: boolean;
  caseLink: CaseLink | null;
  /** resolved at load, what saving will write through */
  references: AudiogramReferences | null;

  /** the thresholds as stored */
  savedThresholds: ThresholdsByEar;
  /** the thresholds as the page shows them: the stored ones plus the unsaved edits */
  thresholds: ThresholdsByEar;
  savedSummary: SummaryValues;
  summary: SummaryValues;

  initialize: (config: AudiogramConfig, editable: boolean, loaded: LoadedAudiogram) => void;
  /** apply a table cell edit. A cell left without a level or no response loses its threshold. */
  setThreshold: (ear: Ear, testType: TestType, frequency: number, edit: ThresholdEdit) => void;
  setSummaryValue: (measure: SummaryMeasure, ear: Ear, value: SummaryValue) => void;
  /** drop the unsaved edits */
  cancelEdits: () => void;
  /** make the edited values the stored ones, after they're saved */
  markSaved: () => void;
};

/**
 * App-wide store (zustand `create`): the page shows one audiogram. Read it with one selector
 * per field, so components only re-render on what they use:
 *   const thresholds = useAudiogramStore((state) => state.thresholds[ear]);
 */
export const useAudiogramStore = create<AudiogramStore>((set) => ({
  config: null,
  isLoading: true,
  editable: false,
  caseLink: null,
  references: null,
  savedThresholds: emptyThresholds(),
  thresholds: emptyThresholds(),
  savedSummary: emptySummary(),
  summary: emptySummary(),

  initialize: (config, editable, loaded) =>
    set({
      config,
      editable,
      isLoading: false,
      caseLink: loaded.caseLink,
      references: loaded.references,
      savedThresholds: loaded.thresholds,
      thresholds: loaded.thresholds,
      savedSummary: loaded.summary,
      summary: loaded.summary,
    }),

  setThreshold: (ear, testType, frequency, edit) =>
    set((state) => {
      const key = cellKey(testType, frequency);
      const earThresholds = { ...state.thresholds[ear] };
      if (edit.level === null && !edit.noResponse) {
        delete earThresholds[key];
      } else {
        earThresholds[key] = {
          rid: state.savedThresholds[ear][key]?.rid,
          testType,
          frequency,
          level: edit.level,
          noResponse: edit.noResponse,
        };
      }
      // only the edited ear gets a new object, so the other ear's components don't re-render
      return { thresholds: { ...state.thresholds, [ear]: earThresholds } };
    }),

  setSummaryValue: (measure, ear, value) =>
    set((state) => ({
      summary: { ...state.summary, [measure]: { ...state.summary[measure], [ear]: value } },
    })),

  cancelEdits: () => set((state) => ({ thresholds: state.savedThresholds, summary: state.savedSummary })),

  markSaved: () => set((state) => ({ savedThresholds: state.thresholds, savedSummary: state.summary })),
}));

/** whether there are unsaved edits */
export const selectHasChanges = (state: AudiogramStore): boolean =>
  hasThresholdChanges(state.savedThresholds, state.thresholds) || hasSummaryChanges(state.savedSummary, state.summary);

/**
 * The frequency rows of the tables and the ticks of the charts. The stored thresholds count too,
 * so clearing the only value at a custom frequency doesn't remove its row. Returns a new array,
 * so read it through useShallow to re-render only when the frequencies change.
 */
export const selectTableFrequencies = (state: AudiogramStore): number[] =>
  tableFrequencies(
    [state.savedThresholds, state.thresholds],
    state.config?.default_frequencies ?? DEFAULT_FREQUENCIES,
  );
