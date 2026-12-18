/**
 * Audiogram helpers: reading threshold and audiogram rows into the app's shape through the
 * config's column names and values, and the values derived from that shape.
 */

// models
import {
  EARS,
  PTA_FREQUENCIES,
  SUMMARY_MEASURES,
  TEST_TYPES,
  TEST_TYPE_ORDER,
  type Ear,
  type EarThresholds,
  type SummaryValue,
  type SummaryValues,
  type TestType,
  type Threshold,
  type ThresholdChange,
  type ThresholdsByEar,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';
import {
  AudiogramRecord,
  AudiogramSummaryMeasure,
  AudiogramThresholds,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram-config';

/** the key of a threshold in EarThresholds */
export function cellKey(testType: TestType, frequency: number): string {
  return `${testType}:${frequency}`;
}

export function emptyThresholds(): ThresholdsByEar {
  return { right: {}, left: {} };
}

export function emptySummary(): SummaryValues {
  const empty = (): Record<Ear, SummaryValue> => ({
    right: { value: null, noResponse: false },
    left: { value: null, noResponse: false },
  });
  const summary = {} as SummaryValues;
  for (const { measure } of SUMMARY_MEASURES) summary[measure] = empty();
  return summary;
}

/**
 * Threshold rows to thresholds per ear. Column names and the ear and conduction values come
 * from the config. hzByName maps frequency names to hertz (from the frequency vocabulary), and
 * a name it doesn't know falls back to the number in it ("250 Hz"). Rows with an unknown ear,
 * conduction or frequency, and repeats of a cell, are skipped with a console warning.
 */
export function normalizeThresholdRows(
  rows: Record<string, unknown>[],
  thresholds: AudiogramThresholds,
  hzByName?: Map<string, number>,
): ThresholdsByEar {
  const { columns, values } = thresholds;
  const out = emptyThresholds();
  for (const row of rows) {
    const earValue = row[columns.ear];
    let ear: Ear;
    if (earValue === values.ear.right) ear = 'right';
    else if (earValue === values.ear.left) ear = 'left';
    else {
      warnSkipped('ear', earValue);
      continue;
    }

    const conductionValue = row[columns.conduction];
    let conduction: 'air' | 'bone';
    if (conductionValue === values.conduction.air) conduction = 'air';
    else if (conductionValue === values.conduction.bone) conduction = 'bone';
    else {
      warnSkipped('conduction', conductionValue);
      continue;
    }

    const frequencyValue = row[columns.frequency];
    let frequency = hzByName?.get(String(frequencyValue));
    if (frequency === undefined) frequency = parseInt(String(frequencyValue), 10);
    if (Number.isNaN(frequency) || frequency <= 0) {
      warnSkipped('frequency', frequencyValue);
      continue;
    }

    const testType = testTypeOf(conduction, Boolean(row[columns.masked]));

    const key = cellKey(testType, frequency);
    if (out[ear][key]) {
      console.warn(`[audiogram] skipped a second ${testType} threshold of the ${ear} ear at ${frequency} Hz`);
      continue;
    }

    const level = row[columns.level];
    const noResponse = Boolean(row[columns.no_response]);
    if (noResponse && level == null) {
      console.warn(`[audiogram] a no-response threshold at ${frequency} Hz has no level, the chart can't show it`);
    }
    out[ear][key] = {
      rid: row.RID == null ? undefined : String(row.RID),
      testType,
      frequency,
      level: level == null ? null : Number(level),
      noResponse,
    };
  }
  return out;
}

/** the audiogram row to summary values, through the configured columns */
export function normalizeSummaryRow(row: Record<string, unknown>, record: AudiogramRecord): SummaryValues {
  const summary = emptySummary();
  for (const { measure } of SUMMARY_MEASURES) {
    const measureConfig = record.summary[measure];
    if (!measureConfig) continue;
    for (const ear of EARS) summary[measure][ear] = summaryValue(row, measureConfig, ear);
  }
  return summary;
}

function summaryValue(row: Record<string, unknown>, measure: AudiogramSummaryMeasure, ear: Ear): SummaryValue {
  const value = row[measure.value[ear]];
  return {
    value: typeof value === 'number' || typeof value === 'string' ? value : null,
    noResponse: measure.no_response ? Boolean(row[measure.no_response[ear]]) : false,
  };
}

/** frequency name to hertz, from the frequency vocabulary rows */
export function frequencyMap(
  rows: Record<string, unknown>[],
  vocab: { name_column: string; hz_column: string },
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const hz = Number(row[vocab.hz_column]);
    // a missing or zero hz would break the chart's log axis
    if (Number.isFinite(hz) && hz > 0) map.set(String(row[vocab.name_column]), hz);
  }
  return map;
}

/** the test type of a conduction and masking, from TEST_TYPES */
function testTypeOf(conduction: 'air' | 'bone', masked: boolean): TestType {
  return TEST_TYPE_ORDER.find((t) => TEST_TYPES[t].conduction === conduction && TEST_TYPES[t].masked === masked) as TestType;
}

function warnSkipped(field: string, value: unknown) {
  console.warn(`[audiogram] skipped a threshold with an unknown ${field}: ${value}`);
}

/** a threshold with neither a level nor no response shows as an empty cell, the same as none */
function isEmptyThreshold(threshold: Threshold | undefined): boolean {
  return !threshold || (threshold.level == null && !threshold.noResponse);
}

function sameThreshold(a: Threshold | undefined, b: Threshold | undefined): boolean {
  if (a === b) return true;
  if (isEmptyThreshold(a) && isEmptyThreshold(b)) return true;
  if (!a || !b) return false;
  return a.level === b.level && a.noResponse === b.noResponse;
}

/** the thresholds that were added, changed or removed, the input for saving */
export function diffThresholds(before: ThresholdsByEar, after: ThresholdsByEar): ThresholdChange[] {
  const changes: ThresholdChange[] = [];
  for (const ear of EARS) {
    const keys = new Set([...Object.keys(before[ear]), ...Object.keys(after[ear])]);
    keys.forEach((key) => {
      const b = before[ear][key];
      const a = after[ear][key];
      if (!sameThreshold(b, a)) changes.push({ ear, before: b ?? null, after: a ?? null });
    });
  }
  return changes;
}

export function hasThresholdChanges(before: ThresholdsByEar, after: ThresholdsByEar): boolean {
  if (before === after) return false;
  return diffThresholds(before, after).length > 0;
}

export function hasSummaryChanges(before: SummaryValues, after: SummaryValues): boolean {
  if (before === after) return false;
  return SUMMARY_MEASURES.some(({ measure }) =>
    EARS.some((ear) => {
      const b = before[measure][ear];
      const a = after[measure][ear];
      return b.value !== a.value || b.noResponse !== a.noResponse;
    }),
  );
}

/**
 * Pure-tone average of an ear: the mean of its AC unmasked thresholds at PTA_FREQUENCIES,
 * skipping no-response points. Null when fewer than two have a value (a two-of-three average is
 * allowed), so it never shows a misleading number.
 */
export function computePTA(thresholds: EarThresholds): number | null {
  const levels: number[] = [];
  for (const frequency of PTA_FREQUENCIES) {
    const threshold = thresholds[cellKey('air_unmasked', frequency)];
    if (threshold && threshold.level != null && !threshold.noResponse) levels.push(threshold.level);
  }
  if (levels.length < 2) return null;
  return Math.round(levels.reduce((a, b) => a + b, 0) / levels.length);
}

/**
 * The frequency rows of both tables and the ticks of both charts: the default frequencies plus
 * any frequency either ear has in the given thresholds, sorted. Keeps the two ears aligned and
 * shows custom frequencies.
 */
export function tableFrequencies(thresholdSets: ThresholdsByEar[], defaultFrequencies: number[]): number[] {
  const frequencies = new Set<number>(defaultFrequencies);
  thresholdSets.forEach((thresholds) => {
    for (const ear of EARS) {
      Object.values(thresholds[ear]).forEach((threshold) => frequencies.add(threshold.frequency));
    }
  });
  return Array.from(frequencies).sort((a, b) => a - b);
}

/** the test types an ear has thresholds for, in TEST_TYPE_ORDER */
export function presentTestTypes(thresholds: EarThresholds): TestType[] {
  const present = new Set(Object.values(thresholds).map((threshold) => threshold.testType));
  return TEST_TYPE_ORDER.filter((testType) => present.has(testType));
}

/** whether the app runs in an iframe, like the one on the record page */
export function isEmbedded(): boolean {
  return window.self !== window.top;
}

/**
 * Whether the page shows the editing controls. A read-only source always wins. Otherwise
 * ?mode=edit or ?mode=readonly decides, and without it, an embedded app is read-only.
 */
export function isEditModeRequested(readOnly: boolean): boolean {
  if (readOnly) return false;
  const mode = new URLSearchParams(window.location.search).get('mode');
  if (mode === 'edit') return true;
  if (mode === 'readonly') return false;
  return !isEmbedded();
}
