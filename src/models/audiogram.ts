/**
 * The audiogram's in-memory shape, and the ISO/ASHA constants (test types, symbols,
 * frequencies, level range) that the chart, table, legend and summary share.
 */

import type { Reference, Tuple } from '@isrd-isi-edu/ermrestjs/src/models/reference';

export type Ear = 'right' | 'left';

export const EARS: Ear[] = ['right', 'left'];

/** ear colors of the audiogram convention (red right, blue left), for the chart and the legend */
export const EAR_COLORS: Record<Ear, string> = {
  right: '#c00000',
  left: '#0033cc',
};

/**
 * The pure-tone test conditions. Bone conduction assumes mastoid placement: forehead results
 * would be new test types.
 */
export type TestType = 'air_unmasked' | 'air_masked' | 'bone_unmasked_mastoid' | 'bone_masked_mastoid';

/** a Plotly marker shape, or a text glyph for the symbols Plotly doesn't have */
export type AudiogramSymbol = { mode: 'marker'; markerSymbol: string } | { mode: 'text'; char: string };

export type TestTypeInfo = {
  conduction: 'air' | 'bone';
  masked: boolean;
  /** shown in the legend and the table header tooltips */
  label: string;
  symbols: Record<Ear, AudiogramSymbol>;
};

export const TEST_TYPES: Record<TestType, TestTypeInfo> = {
  air_unmasked: {
    conduction: 'air',
    masked: false,
    label: 'AC Unmasked',
    symbols: {
      right: { mode: 'marker', markerSymbol: 'circle-open' },
      left: { mode: 'marker', markerSymbol: 'x-thin' },
    },
  },
  air_masked: {
    conduction: 'air',
    masked: true,
    label: 'AC Masked',
    symbols: {
      right: { mode: 'marker', markerSymbol: 'triangle-up-open' },
      left: { mode: 'marker', markerSymbol: 'square-open' },
    },
  },
  bone_unmasked_mastoid: {
    conduction: 'bone',
    masked: false,
    label: 'BC Unmasked',
    symbols: {
      right: { mode: 'text', char: '<' },
      left: { mode: 'text', char: '>' },
    },
  },
  bone_masked_mastoid: {
    conduction: 'bone',
    masked: true,
    label: 'BC Masked',
    symbols: {
      right: { mode: 'text', char: '[' },
      left: { mode: 'text', char: ']' },
    },
  },
};

/** ISO/ASHA order of the table columns and the legend rows */
export const TEST_TYPE_ORDER: TestType[] = ['air_unmasked', 'air_masked', 'bone_unmasked_mastoid', 'bone_masked_mastoid'];

/** frequencies (Hz) shown even without data, for configs without default_frequencies */
export const DEFAULT_FREQUENCIES: number[] = [125, 250, 500, 1000, 2000, 4000, 8000];

/** frequencies (Hz) averaged by the pure-tone average */
export const PTA_FREQUENCIES: number[] = [500, 1000, 2000];

/** the hearing level range (dB HL) a threshold can have */
export const MIN_LEVEL = -10;
export const MAX_LEVEL = 120;

/** one pure-tone threshold of an ear */
export type Threshold = {
  /** RID of the stored row. Missing for a threshold added on the page and not saved yet. */
  rid?: string;
  testType: TestType;
  /** Hz */
  frequency: number;
  /** dB HL. Only a stored no-response threshold can be missing its level. */
  level: number | null;
  /** the patient didn't respond at `level`, the highest level tested */
  noResponse: boolean;
};

/** an ear's thresholds, keyed by cellKey(testType, frequency) */
export type EarThresholds = Record<string, Threshold>;

export type ThresholdsByEar = Record<Ear, EarThresholds>;

/** a change to one table cell: a new level, or no response toggled. An empty cell has neither. */
export type ThresholdEdit = {
  level: number | null;
  noResponse: boolean;
};

/** a threshold that differs between the stored and the edited thresholds, null where it doesn't exist */
export type ThresholdChange = {
  ear: Ear;
  before: Threshold | null;
  after: Threshold | null;
};

/** the summary measures, named like the keys of the config's audiogram.summary */
export type SummaryMeasure = 'pta' | 'srt' | 'word_id' | 'word_id_level' | 'ucl' | 'tympanogram';

/** the summary rows in display order. PTA is computed from the thresholds and isn't edited. */
export const SUMMARY_MEASURES: { measure: SummaryMeasure; label: string; numeric: boolean }[] = [
  { measure: 'pta', label: 'PTA (dB)', numeric: true },
  { measure: 'srt', label: 'SRT (dB)', numeric: true },
  { measure: 'word_id', label: 'Word ID (%)', numeric: true },
  { measure: 'word_id_level', label: 'Word ID Level (dB)', numeric: true },
  { measure: 'ucl', label: 'UCL (dB)', numeric: true },
  { measure: 'tympanogram', label: 'Tympanogram', numeric: false },
];

/** a summary value of one ear: a number, or the tympanogram type's name */
export type SummaryValue = {
  value: number | string | null;
  noResponse: boolean;
};

export type SummaryValues = Record<SummaryMeasure, Record<Ear, SummaryValue>>;

/** the record page of the audiogram's case */
export type CaseLink = {
  href: string;
  label: string;
};

/**
 * What saving needs from the catalog, resolved at load: references and the loaded rows with
 * their permissions. Empty for url_pattern sources, which are read-only.
 */
export type AudiogramReferences = {
  /**
   * the audiogram's thresholds in the entry/edit context. Creating goes through
   * unfilteredReference.contextualize.entryCreate, as chaise does, since this one is filtered to the audiogram.
   */
  thresholds: Reference | null;
  /** the loaded threshold rows by RID, for updating and deleting them */
  thresholdTuples: Record<string, Tuple>;
  /** the audiogram row, for updating its summary values */
  audiogramTuple: Tuple | null;
};

/** what the config's patterns are rendered with ($location and $moment are added by ermrestjs) */
export type AudiogramTemplateParams = {
  $url_parameters: Record<string, string>;
  $catalog: { id: string };
  $row?: Record<string, unknown>;
};

/** what the app loads for an audiogram */
export type LoadedAudiogram = {
  thresholds: ThresholdsByEar;
  summary: SummaryValues;
  caseLink: CaseLink | null;
  references: AudiogramReferences;
};
