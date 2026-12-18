/**
 * Reading the audiogram, the way chaise's viewer app does it: first resolve a reference for
 * each configured table, which confirms the config matches the catalog and brings the
 * permissions, then read through the Reference API. A url_pattern source isn't a table, so it's
 * read with ConfigService.http and makes the app read-only.
 */

// services
import { ConfigService } from '@isrd-isi-edu/chaise/src/services/config';

// models
import { CustomError } from '@isrd-isi-edu/chaise/src/models/errors';
import type { Reference, Tuple } from '@isrd-isi-edu/ermrestjs/src/models/reference';
import type {
  AudiogramTemplateParams as TemplateParams,
  CaseLink,
  LoadedAudiogram,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram';
import {
  AudiogramConfig,
  AudiogramFrequencyVocab,
  AudiogramRecord,
  AudiogramSource,
  AudiogramThresholds,
} from '@isrd-isi-edu/deriva-webapps/src/models/audiogram-config';

// utils
import { fixedEncodeURIComponent } from '@isrd-isi-edu/chaise/src/utils/uri-utils';
import {
  audiogramColumnNames,
  checkConfiguredColumns,
  checkTableColumns,
  thresholdColumnNames,
} from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-config';
import {
  emptySummary,
  frequencyMap,
  normalizeSummaryRow,
  normalizeThresholdRows,
} from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';
import { getPatternUri } from '@isrd-isi-edu/deriva-webapps/src/utils/string';

type AudiogramRow = Record<string, unknown>;

/** read limits. An audiogram has well under a hundred thresholds. */
const MAX_THRESHOLDS = 1000;
const MAX_VOCABULARY_TERMS = 1000;

/**
 * Load the audiogram the page's URL names: its thresholds, its summary values, its case and
 * the references saving needs. Throws when the audiogram isn't found or the config doesn't
 * match the catalog.
 */
export async function loadAudiogram(config: AudiogramConfig): Promise<LoadedAudiogram> {
  const templateParams = buildTemplateParams();
  const rid = ConfigService.ERMrest.renderHandlebarsTemplate(config.rid_pattern, templateParams);
  if (!rid) {
    throw new CustomError('Audiogram', 'No audiogram to show: add ?audiogram=<RID> to the page URL.');
  }
  const { thresholds, audiogram } = config;
  const vocab = thresholds.frequency_vocab;

  const tables = await resolveTables(config, rid);

  const [thresholdRead, vocabRows, audiogramRead, caseLabel] = await Promise.all([
    readThresholds(thresholds, tables.thresholds, rid, templateParams),
    vocab ? readVocabulary(vocab, tables.vocab, templateParams) : Promise.resolve(null),
    audiogram ? readAudiogram(audiogram, tables.audiogram, rid, templateParams) : Promise.resolve(null),
    tables.caseRow && audiogram?.case?.display_column
      ? readCaseLabel(tables.caseRow, audiogram.case.display_column)
      : Promise.resolve(null),
  ]);

  const hzByName = vocab && vocabRows ? frequencyMap(vocabRows, vocab) : undefined;
  const loaded: LoadedAudiogram = {
    thresholds: normalizeThresholdRows(thresholdRead.rows, thresholds, hzByName),
    summary: emptySummary(),
    caseLink: null,
    references: {
      thresholds: tables.thresholds,
      thresholdTuples: tuplesByRid(thresholdRead.tuples),
      audiogramTuple: audiogramRead?.tuple ?? null,
    },
  };

  if (audiogram && audiogramRead?.row) {
    loaded.summary = normalizeSummaryRow(audiogramRead.row, audiogram);
    loaded.caseLink = caseLink(audiogram, audiogramRead.row, caseLabel, templateParams);
  }
  return loaded;
}

/** the references of the configured tables, null for url_pattern sources */
type ResolvedTables = {
  thresholds: Reference | null;
  vocab: Reference | null;
  audiogram: Reference | null;
  /** the audiogram's case, joined from the audiogram, when the case link shows its display column */
  caseRow: Reference | null;
};

/**
 * Resolve the configured tables and check the configured columns, before reading any data.
 * One after the other on purpose: the first resolve fetches the catalog's schema and the others
 * reuse it, while resolves running in parallel would each fetch it again.
 */
async function resolveTables(config: AudiogramConfig, rid: string): Promise<ResolvedTables> {
  const { thresholds, audiogram } = config;
  const vocab = thresholds.frequency_vocab;
  const tables: ResolvedTables = { thresholds: null, vocab: null, audiogram: null, caseRow: null };

  if (!thresholds.url_pattern) {
    const audiogramColumn = thresholds.audiogram_column as string;
    const filter = `${fixedEncodeURIComponent(audiogramColumn)}=${fixedEncodeURIComponent(rid)}`;
    tables.thresholds = (await resolveTable(thresholds, filter)).contextualize.entryEdit;
    checkTableColumns(tables.thresholds, [audiogramColumn, ...thresholdColumnNames(thresholds)], 'thresholds');
  }

  if (vocab && !vocab.url_pattern) {
    tables.vocab = (await resolveTable(vocab)).contextualize.compact;
    checkTableColumns(tables.vocab, [vocab.name_column, vocab.hz_column], 'thresholds.frequency_vocab');
  }

  if (audiogram && !audiogram.url_pattern) {
    const filter = `RID=${fixedEncodeURIComponent(rid)}`;
    tables.audiogram = (await resolveTable(audiogram, filter)).contextualize.entryEdit;
    checkTableColumns(tables.audiogram, audiogramColumnNames(audiogram), 'audiogram');
    tables.caseRow = await resolveCaseRow(audiogram, filter);
  }

  return tables;
}

/**
 * The audiogram's case row, as a join from the audiogram row, so it's read alongside the rest.
 * Only when the case link shows the case's display column. The label is cosmetic, so when the
 * case table can't be resolved (hidden from this user, for one), the link shows the case value.
 */
async function resolveCaseRow(record: AudiogramRecord, audiogramFilter: string): Promise<Reference | null> {
  const caseConfig = record.case;
  if (!caseConfig?.link_pattern || !caseConfig.display_column) return null;

  const caseTable = `${fixedEncodeURIComponent(caseConfig.schema_name)}:${fixedEncodeURIComponent(caseConfig.table_name)}`;
  const join = `(${fixedEncodeURIComponent(caseConfig.column)})=(${caseTable}:${fixedEncodeURIComponent(caseConfig.key_column)})`;
  let reference: Reference;
  try {
    reference = (await resolveTable(record, `${audiogramFilter}/${join}`)).contextualize.compact;
  } catch (error) {
    console.warn('[audiogram] the case table could not be resolved, the case link shows the case value', error);
    return null;
  }
  checkTableColumns(reference, [caseConfig.key_column, caseConfig.display_column], 'audiogram.case');
  return reference;
}

type ThresholdRead = { rows: AudiogramRow[]; tuples: Tuple[] };

/** the thresholds of the audiogram: the rows of the thresholds table that reference it */
async function readThresholds(
  thresholds: AudiogramThresholds,
  reference: Reference | null,
  rid: string,
  templateParams: TemplateParams,
): Promise<ThresholdRead> {
  if (!reference) {
    const rows = await readPatternRows(thresholds.url_pattern as string, templateParams);
    if (rows.length > 0) checkConfiguredColumns(rows[0], thresholdColumnNames(thresholds), 'thresholds');
    return { rows, tuples: [] };
  }

  const page = await readWithPermissions(reference, MAX_THRESHOLDS);
  if (page.hasNext) {
    throw new CustomError('Audiogram', `Audiogram ${rid} has more than ${MAX_THRESHOLDS} thresholds.`);
  }
  return { rows: page.tuples.map((tuple) => tuple.data), tuples: page.tuples };
}

/** all terms of the frequency vocabulary */
async function readVocabulary(
  vocab: AudiogramFrequencyVocab,
  reference: Reference | null,
  templateParams: TemplateParams,
): Promise<AudiogramRow[]> {
  if (!reference) return readPatternRows(vocab.url_pattern as string, templateParams);

  // the entity API is enough, the app never writes to the vocabulary
  const page = await reference.read(MAX_VOCABULARY_TERMS, contextHeaders(), true);
  if (page.hasNext) {
    console.warn(`[audiogram] the frequency vocabulary has more than ${MAX_VOCABULARY_TERMS} terms, the rest are ignored`);
  }
  return page.tuples.map((tuple) => tuple.data);
}

type AudiogramRead = { row: AudiogramRow | null; tuple: Tuple | null };

/** the audiogram row, which holds the summary values and the case */
async function readAudiogram(
  record: AudiogramRecord,
  reference: Reference | null,
  rid: string,
  templateParams: TemplateParams,
): Promise<AudiogramRead> {
  if (!reference) {
    const rows = await readPatternRows(record.url_pattern as string, templateParams);
    const row = rows[0] ?? null;
    if (row) checkConfiguredColumns(row, audiogramColumnNames(record), 'audiogram');
    return { row, tuple: null };
  }

  const page = await readWithPermissions(reference, 1);
  const tuple = page.tuples[0];
  if (!tuple) {
    throw new CustomError('Audiogram', `Audiogram ${rid} not found.`);
  }
  return { row: tuple.data, tuple };
}

/** the case's display column, or null when it's empty or can't be read (the link then shows the case value) */
async function readCaseLabel(reference: Reference, displayColumn: string): Promise<string | null> {
  try {
    const page = await reference.read(1, contextHeaders(), true);
    const display = page.tuples[0]?.data[displayColumn];
    return display == null || display === '' ? null : String(display);
  } catch (error) {
    console.warn('[audiogram] the case could not be read, the case link shows the case value', error);
    return null;
  }
}

/** the link to the audiogram's case, when the config has a case link_pattern and the row has a case */
function caseLink(
  record: AudiogramRecord,
  row: AudiogramRow,
  label: string | null,
  templateParams: TemplateParams,
): CaseLink | null {
  const caseConfig = record.case;
  if (!caseConfig?.link_pattern) return null;
  const caseValue = row[caseConfig.column];
  if (caseValue == null || caseValue === '') return null;

  const href = ConfigService.ERMrest.renderHandlebarsTemplate(caseConfig.link_pattern, { ...templateParams, $row: row });
  if (!href) return null;
  return { href, label: label ?? String(caseValue) };
}

/** a reference to a configured table of the current catalog, with an optional filter or path */
async function resolveTable(source: AudiogramSource, path?: string): Promise<Reference> {
  const catalog = ConfigService.catalogID;
  if (!catalog) {
    throw new CustomError('Audiogram', 'No catalog to read from: add ?catalog=<id> to the page URL.');
  }
  const schema = fixedEncodeURIComponent(source.schema_name as string);
  const table = fixedEncodeURIComponent(source.table_name as string);
  let uri = `${ConfigService.ERMrestLocation}/catalog/${catalog}/entity/${schema}:${table}`;
  if (path) uri += `/${path}`;
  return ConfigService.ERMrest.resolve(uri, contextHeaders());
}

/**
 * Read with the row and column permissions (TCRS) that saving needs: tuple.canUpdate,
 * tuple.canDelete and tuple.checkPermissions('column_update', ...). The attributegroup read that
 * carries them also joins every visible foreign key, so a user who can't get them (anonymous,
 * no update rights, static rights) gets the cheaper entity read.
 */
function readWithPermissions(reference: Reference, limit: number) {
  const useEntity = !(reference.canUseTCRS || reference.canUseTRS);
  return reference.read(limit, contextHeaders(), useEntity, true, false, true);
}

/** a fresh copy each time, since ermrestjs adds to the object it's given */
function contextHeaders(): Record<string, unknown> {
  return { ...ConfigService.contextHeaderParams };
}

function tuplesByRid(tuples: Tuple[]): Record<string, Tuple> {
  const byRid: Record<string, Tuple> = {};
  tuples.forEach((tuple) => {
    const rid = tuple.data.RID;
    if (rid != null) byRid[String(rid)] = tuple;
  });
  return byRid;
}

/**
 * The page's query parameters as $url_parameters, plus the catalog id, the same template
 * environment the plot app uses.
 */
function buildTemplateParams(): TemplateParams {
  const params = new URLSearchParams(window.location.search);
  const $url_parameters: Record<string, string> = {};
  params.forEach((value, key) => {
    $url_parameters[key] = value;
  });
  return {
    $url_parameters,
    $catalog: { id: ConfigService.catalogID || '' },
  };
}

/** the rows a url_pattern returns, rendered with the template params */
async function readPatternRows(pattern: string, templateParams: TemplateParams): Promise<AudiogramRow[]> {
  const { uri, headers } = getPatternUri(pattern, templateParams);
  if (!uri) {
    throw new CustomError('Invalid Config', `url_pattern "${pattern}" rendered empty, a value it uses is missing.`);
  }
  const response = await ConfigService.http.get(uri, { headers });
  if (!Array.isArray(response.data)) {
    throw new CustomError('Audiogram', `${uri} didn't return a list of rows.`);
  }
  return response.data;
}
