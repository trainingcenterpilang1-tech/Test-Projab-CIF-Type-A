import { ExamResult, GFormSchema } from '../types';
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_TABLE_DATA_PESERTA,
} from '../data/defaultData';
import { triggerAppSync } from './sheetsService';
import {
  extractGFormId,
  getKnownGFormSchema,
  KNOWN_GFORM_SCHEMAS,
} from './gformParser';

export const DEFAULT_GFORM_VIEW_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/viewform';

export const DEFAULT_GFORM_RESPONSE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/formResponse';

const GFORM_STORAGE_KEY = 'stm_custom_gform_url';
const GFORM_SCHEMA_STORAGE_KEY = 'stm_custom_gform_schema';
const SUPABASE_GFORM_KEY = '__CONFIG_GFORM__';
const SUPABASE_GFORM_SCHEMA_KEY = '__CONFIG_GFORM_SCHEMA__';

// Mapping of questions and participant info to legacy Google Form entry IDs (fallback)
export const GFORM_ENTRY_IDS = {
  namaLengkap: 'entry.205349234',
  nik: 'entry.49005209',
  cabang: 'entry.1399581306',
  namaToko: 'entry.149171947',
  kodeToko: 'entry.997612142',
  jabatan: 'entry.2063893036',
  tanggalTest: 'entry.2048644142',
  jenisTest: 'entry.578389698',
  questions: {
    1: 'entry.2075241481',
    2: 'entry.1079212932',
    3: 'entry.903750346',
    4: 'entry.1751990565',
    5: 'entry.476677321',
    6: 'entry.1878333472',
    7: 'entry.1151811125',
    8: 'entry.2146043607',
    9: 'entry.1954368537',
    10: 'entry.2039919471',
    11: 'entry.432258187',
    12: 'entry.1762189',
    13: 'entry.578211796',
    14: 'entry.837041970',
    15: 'entry.415099477',
  } as Record<number, string>,
};

export function isValidGFormUrl(url: string): boolean {
  const clean = url.trim();
  return Boolean(
    clean &&
      clean.startsWith('http') &&
      (clean.includes('docs.google.com/forms') || clean.includes('forms.gle/'))
  );
}

export function normalizeGFormViewUrl(url: string): string {
  const clean = url.trim();
  if (!clean) return DEFAULT_GFORM_VIEW_URL;

  if (clean.includes('docs.google.com/forms')) {
    if (/\/(viewform|edit|formResponse)(\?.*)?(#.*)?$/i.test(clean)) {
      return clean.replace(/\/(viewform|edit|formResponse)(\?.*)?(#.*)?$/i, '/viewform');
    }
    if (!clean.endsWith('/viewform')) {
      return clean.replace(/\/+$/, '') + '/viewform';
    }
  }
  return clean;
}

export function getCustomGFormUrl(): string {
  try {
    const saved = localStorage.getItem(GFORM_STORAGE_KEY);
    if (saved && isValidGFormUrl(saved)) {
      return normalizeGFormViewUrl(saved);
    }
  } catch {}
  return DEFAULT_GFORM_VIEW_URL;
}

export function saveCachedGFormUrl(url: string): void {
  try {
    const normalized = normalizeGFormViewUrl(url);
    localStorage.setItem(GFORM_STORAGE_KEY, normalized);
  } catch {}
}

export function getCachedGFormSchema(expectedUrl?: string): GFormSchema | null {
  try {
    const raw = localStorage.getItem(GFORM_SCHEMA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GFormSchema;
    if (!parsed || typeof parsed !== 'object' || !parsed.questions) return null;

    if (expectedUrl) {
      const expectedId = extractGFormId(expectedUrl);
      const schemaId = parsed.formId || extractGFormId(parsed.formUrl || '');
      if (expectedId && schemaId && expectedId !== schemaId) {
        return null;
      }
      if (!expectedId && parsed.formUrl && normalizeGFormViewUrl(parsed.formUrl) !== normalizeGFormViewUrl(expectedUrl)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedGFormSchema(schema: GFormSchema): void {
  try {
    localStorage.setItem(GFORM_SCHEMA_STORAGE_KEY, JSON.stringify(schema));
  } catch {}
}

export function getActiveGFormSchema(overrideViewUrl?: string, overrideSchema?: GFormSchema | null): GFormSchema {
  const targetUrl = overrideViewUrl && isValidGFormUrl(overrideViewUrl)
    ? normalizeGFormViewUrl(overrideViewUrl)
    : getCustomGFormUrl();
  const targetId = extractGFormId(targetUrl);

  if (overrideSchema && overrideSchema.questions && Object.keys(overrideSchema.questions).length > 0) {
    const schemaId = overrideSchema.formId || extractGFormId(overrideSchema.formUrl || '');
    if (!targetId || !schemaId || targetId === schemaId) {
      return overrideSchema;
    }
  }

  const cached = getCachedGFormSchema(targetUrl);
  if (cached && Object.keys(cached.questions || {}).length > 0) {
    return cached;
  }

  const known = getKnownGFormSchema(targetUrl);
  if (known) {
    return known;
  }

  return KNOWN_GFORM_SCHEMAS['1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A'] || {
    formUrl: targetUrl,
    fields: {
      namaLengkap: GFORM_ENTRY_IDS.namaLengkap,
      nik: GFORM_ENTRY_IDS.nik,
      cabang: GFORM_ENTRY_IDS.cabang,
      namaToko: GFORM_ENTRY_IDS.namaToko,
      kodeToko: GFORM_ENTRY_IDS.kodeToko,
      jabatan: GFORM_ENTRY_IDS.jabatan,
      tanggalTest: GFORM_ENTRY_IDS.tanggalTest,
      jenisTest: GFORM_ENTRY_IDS.jenisTest,
    },
    questions: { ...GFORM_ENTRY_IDS.questions },
  };
}

export async function inspectGFormUrl(url: string): Promise<GFormSchema | null> {
  const normalized = normalizeGFormViewUrl(url);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`/api/gform/inspect?url=${encodeURIComponent(normalized)}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.schema && Object.keys(data.schema.questions || {}).length > 0) {
        saveCachedGFormSchema(data.schema);
        return data.schema as GFormSchema;
      }
    }
  } catch (err) {
    console.warn('[GForm] /api/gform/inspect failed, falling back to known schemas:', err);
  }

  const known = getKnownGFormSchema(normalized);
  if (known) {
    saveCachedGFormSchema(known);
    return known;
  }

  return null;
}

export function getGFormResponseUrl(overrideViewUrl?: string): string {
  const viewUrl = overrideViewUrl ? normalizeGFormViewUrl(overrideViewUrl) : getCustomGFormUrl();
  if (viewUrl.includes('/viewform')) {
    return viewUrl.replace(/\/viewform.*$/, '/formResponse');
  }
  if (!viewUrl.endsWith('/formResponse')) {
    return viewUrl.replace(/\/$/, '') + '/formResponse';
  }
  return viewUrl;
}

export function saveCustomGFormUrl(url: string): { success: boolean; message: string } {
  try {
    const clean = url.trim();
    if (!isValidGFormUrl(clean)) {
      return {
        success: false,
        message: 'Link Google Form tidak valid. Pastikan link diawali https://docs.google.com/forms/... atau https://forms.gle/...',
      };
    }
    const normalized = normalizeGFormViewUrl(clean);
    localStorage.setItem(GFORM_STORAGE_KEY, normalized);
    return {
      success: true,
      message: 'Link Google Form baru berhasil disimpan dan diterapkan!',
    };
  } catch (e: any) {
    return {
      success: false,
      message: e.message || 'Gagal menyimpan link Google Form',
    };
  }
}

export function resetCustomGFormUrl(): void {
  try {
    localStorage.removeItem(GFORM_STORAGE_KEY);
    localStorage.removeItem(GFORM_SCHEMA_STORAGE_KEY);
  } catch {}
}

async function upsertSupabaseConfigRow(nipKey: string, valueStr: string): Promise<boolean> {
  try {
    const patchRes = await fetch(
      `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE_DATA_PESERTA}?nip=eq.${encodeURIComponent(nipKey)}`,
      {
        method: 'PATCH',
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify({ nama: valueStr }),
      }
    );

    if (patchRes.ok) {
      const patchData = await patchRes.json().catch(() => []);
      if (Array.isArray(patchData) && patchData.length > 0) {
        return true;
      }
    }

    const postRes = await fetch(`${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE_DATA_PESERTA}`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation',
      },
      body: JSON.stringify({
        nip: nipKey,
        nama: valueStr,
        jenis_training: 'CONFIG',
        departemen: 'SYSTEM',
      }),
    });
    return postRes.ok;
  } catch (err) {
    console.warn(`[GForm] Supabase upsert error (${nipKey}):`, err);
    return false;
  }
}

export async function fetchServerGFormConfig(): Promise<{
  url: string;
  schema: GFormSchema | null;
} | null> {
  let fetchedUrl: string | null = null;
  let fetchedSchema: GFormSchema | null = null;

  // 1. Primary: Query Supabase Cloud Database rows (__CONFIG_GFORM__ and __CONFIG_GFORM_SCHEMA__)
  try {
    const supabaseUrl = `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE_DATA_PESERTA}?select=nip,nama&nip=in.(${SUPABASE_GFORM_KEY},${SUPABASE_GFORM_SCHEMA_KEY})`;
    const res = await fetch(supabaseUrl, {
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Accept': 'application/json',
      },
      cache: 'no-store',
    });

    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows)) {
        for (const row of rows) {
          if (row?.nip === SUPABASE_GFORM_KEY && typeof row?.nama === 'string') {
            const rawUrl = row.nama.trim();
            if (isValidGFormUrl(rawUrl)) {
              fetchedUrl = normalizeGFormViewUrl(rawUrl);
              saveCachedGFormUrl(fetchedUrl);
            }
          } else if (row?.nip === SUPABASE_GFORM_SCHEMA_KEY && typeof row?.nama === 'string') {
            try {
              const parsed = JSON.parse(row.nama) as GFormSchema;
              if (parsed && typeof parsed === 'object' && parsed.questions) {
                fetchedSchema = parsed;
              }
            } catch {}
          }
        }
      }
    }
  } catch (err) {
    console.warn('[GForm] Direct Supabase GForm config fetch error:', err);
  }

  // 2. Secondary: Fallback to Express server API /api/gform/config if Supabase did not yield URL or schema
  if (!fetchedUrl || !fetchedSchema) {
    try {
      const res = await fetch('/api/gform/config', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (!fetchedUrl && data?.success && typeof data.gformUrl === 'string' && isValidGFormUrl(data.gformUrl)) {
          fetchedUrl = normalizeGFormViewUrl(data.gformUrl);
          saveCachedGFormUrl(fetchedUrl);
        }
        if (!fetchedSchema && data?.gformSchema && typeof data.gformSchema === 'object') {
          fetchedSchema = data.gformSchema as GFormSchema;
        }
      }
    } catch {
      // Ignore static hosting 404
    }
  }

  if (!fetchedUrl) return null;

  // Ensure schema matches fetchedUrl
  const targetId = extractGFormId(fetchedUrl);
  const schemaId = fetchedSchema?.formId || extractGFormId(fetchedSchema?.formUrl || '');
  if (!fetchedSchema || (targetId && schemaId && targetId !== schemaId)) {
    const known = getKnownGFormSchema(fetchedUrl);
    if (known) {
      fetchedSchema = known;
    } else {
      const cached = getCachedGFormSchema(fetchedUrl);
      if (cached) {
        fetchedSchema = cached;
      } else {
        fetchedSchema = await inspectGFormUrl(fetchedUrl);
      }
    }
  }

  if (fetchedSchema) {
    saveCachedGFormSchema(fetchedSchema);
  }

  return {
    url: fetchedUrl,
    schema: fetchedSchema,
  };
}

export async function fetchServerGFormUrl(): Promise<string | null> {
  const cfg = await fetchServerGFormConfig();
  return cfg?.url || null;
}

export async function saveServerGFormUrl(url: string): Promise<{
  success: boolean;
  url: string;
  schema: GFormSchema | null;
  message: string;
}> {
  const clean = url.trim();
  if (!isValidGFormUrl(clean)) {
    return {
      success: false,
      url: getCustomGFormUrl(),
      schema: getActiveGFormSchema(),
      message: 'Link Google Form tidak valid. Pastikan link diawali https://docs.google.com/forms/... atau https://forms.gle/...',
    };
  }

  const normalized = normalizeGFormViewUrl(clean);
  saveCachedGFormUrl(normalized);

  // Inspect the target GForm to extract exact field entry IDs, options, and 1..N question entry IDs
  const schema = await inspectGFormUrl(normalized);
  if (schema) {
    saveCachedGFormSchema(schema);
  }

  triggerAppSync();

  const savedUrlToCloud = await upsertSupabaseConfigRow(SUPABASE_GFORM_KEY, normalized);
  let savedSchemaToCloud = false;
  if (schema) {
    savedSchemaToCloud = await upsertSupabaseConfigRow(SUPABASE_GFORM_SCHEMA_KEY, JSON.stringify(schema));
  }

  // Secondary: Also save to Express server API if running
  try {
    const res = await fetch('/api/gform/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gformUrl: normalized, gformSchema: schema }),
    });
    if (res.ok) {
      await res.json().catch(() => null);
    }
  } catch {
    // Ignore static hosting 404
  }

  saveCachedGFormUrl(normalized);
  if (schema) saveCachedGFormSchema(schema);
  triggerAppSync();

  const questionCount = schema ? Object.keys(schema.questions || {}).length : 0;
  const schemaInfo = schema && questionCount > 0
    ? ` (${questionCount} soal & struktur field terdeteksi otomatis!)`
    : '';

  return {
    success: true,
    url: normalized,
    schema,
    message: (savedUrlToCloud || savedSchemaToCloud)
      ? `Link Google Form baru berhasil disimpan ke Cloud Database & langsung diterapkan ke seluruh peserta${schemaInfo}`
      : `Link Google Form baru berhasil disimpan dan diterapkan${schemaInfo}`,
  };
}

export async function resetServerGFormUrl(): Promise<{
  success: boolean;
  url: string;
  schema: GFormSchema | null;
  message: string;
}> {
  const res = await saveServerGFormUrl(DEFAULT_GFORM_VIEW_URL);
  return {
    success: res.success,
    url: DEFAULT_GFORM_VIEW_URL,
    schema: res.schema,
    message: 'Link Google Form berhasil dikembalikan ke tautan bawaan sistem untuk seluruh peserta.',
  };
}

/**
 * Map raw participant jabatan to exact Google Form radio/dropdown option
 */
export function mapJabatanToGForm(jabatan?: string, availableOptions?: string[]): string {
  const clean = (jabatan || '').toUpperCase().trim();
  const isGirl = clean.includes('GRIL') || clean.includes('GIRL') || clean === 'SCG';
  const isMdp = clean.includes('MDP');
  const isSdp = clean.includes('SDP');
  const isCadangan = clean.includes('CADANGAN');

  if (Array.isArray(availableOptions) && availableOptions.length > 0) {
    const exactMatch = availableOptions.find((opt) => opt.toUpperCase().trim() === clean);
    if (exactMatch) return exactMatch;

    if (isGirl) {
      const found = availableOptions.find((opt) => {
        const u = opt.toUpperCase();
        return u.includes('SCG') || u.includes('GRIL') || u.includes('GIRL');
      });
      if (found) return found;
    }
    if (isMdp) {
      const found = availableOptions.find((opt) => opt.toUpperCase().includes('MDP'));
      if (found) return found;
    }
    if (isSdp) {
      const found = availableOptions.find((opt) => opt.toUpperCase().includes('SDP'));
      if (found) return found;
    }
    if (isCadangan) {
      const found = availableOptions.find((opt) => opt.toUpperCase().includes('CADANGAN'));
      if (found) return found;
    }

    const boyFound = availableOptions.find((opt) => {
      const u = opt.toUpperCase();
      return u.includes('SCB') || u.includes('BOY');
    });
    if (boyFound) return boyFound;
  }

  if (isGirl) return 'CALON STORE CREW GRIL (SCG)';
  if (isMdp) return 'MDP OPR';
  if (isSdp) return 'SDP OPR';
  if (isCadangan) return 'CADANGAN OPR';
  return 'CALON STORE CREW BOY (SCB)';
}

/**
 * Map exam type to exact Google Form options:
 * ["PRE TEST", "POST TEST", "REMEDIAL 1", "REMEDIAL 2"]
 */
export function mapJenisTestToGForm(tipeUjian?: string, availableOptions?: string[]): string {
  const clean = (tipeUjian || '').toUpperCase().trim();
  let canonical = 'POST TEST';
  if (clean.includes('PRE')) canonical = 'PRE TEST';
  else if (clean.includes('REMEDIAL 1')) canonical = 'REMEDIAL 1';
  else if (clean.includes('REMEDIAL 2')) canonical = 'REMEDIAL 2';

  if (Array.isArray(availableOptions) && availableOptions.length > 0) {
    const match = availableOptions.find((opt) => opt.toUpperCase().trim() === canonical);
    if (match) return match;
    const partial = availableOptions.find((opt) =>
      opt.toUpperCase().includes(canonical.replace(' ', '')) ||
      opt.toUpperCase().includes(canonical)
    );
    if (partial) return partial;
  }

  return canonical;
}

/**
 * Map branch code to exact Google Form dropdown option
 */
export function mapCabangToGForm(cabang?: string, availableOptions?: string[]): string {
  const clean = (cabang || 'SBY').toUpperCase().trim();
  if (Array.isArray(availableOptions) && availableOptions.length > 0) {
    const match = availableOptions.find((opt) => opt.toUpperCase().trim() === clean);
    if (match) return match;
    const sby = availableOptions.find((opt) => opt.toUpperCase().trim() === 'SBY');
    if (sby) return sby;
  }
  return clean || 'SBY';
}

/**
 * Builds the URLSearchParams for Google Form prefill URL or POST submission
 */
export function buildGFormParams(
  result: ExamResult,
  overrideViewUrl?: string,
  overrideSchema?: GFormSchema | null,
  isForPrefillUrl: boolean = false
): URLSearchParams {
  const params = new URLSearchParams();
  const schema = getActiveGFormSchema(overrideViewUrl, overrideSchema);
  const fields = schema.fields || {};
  const opts = schema.options || {};

  // Basic Info
  if (fields.namaLengkap || GFORM_ENTRY_IDS.namaLengkap) {
    params.append(fields.namaLengkap || GFORM_ENTRY_IDS.namaLengkap, result.nama || '-');
  }
  if (fields.nik || GFORM_ENTRY_IDS.nik) {
    params.append(fields.nik || GFORM_ENTRY_IDS.nik, String(result.nik || '').trim());
  }
  if (fields.cabang || GFORM_ENTRY_IDS.cabang) {
    params.append(
      fields.cabang || GFORM_ENTRY_IDS.cabang,
      mapCabangToGForm('SBY', opts.cabang)
    );
  }
  if (fields.namaToko || GFORM_ENTRY_IDS.namaToko) {
    params.append(fields.namaToko || GFORM_ENTRY_IDS.namaToko, result.namaToko || 'Training Center');
  }
  if (fields.kodeToko || GFORM_ENTRY_IDS.kodeToko) {
    params.append(fields.kodeToko || GFORM_ENTRY_IDS.kodeToko, result.kodeToko || 'TC');
  }
  if (fields.jabatan || GFORM_ENTRY_IDS.jabatan) {
    params.append(
      fields.jabatan || GFORM_ENTRY_IDS.jabatan,
      mapJabatanToGForm(result.jabatan, opts.jabatan)
    );
  }

  // Date
  const dateField = fields.tanggalTest || GFORM_ENTRY_IDS.tanggalTest;
  if (dateField) {
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    if (!isForPrefillUrl) {
      params.append(`${dateField}_year`, year);
      params.append(`${dateField}_month`, month);
      params.append(`${dateField}_day`, day);
    }
    params.append(dateField, `${year}-${month}-${day}`);
  }

  // Jenis Test
  if (fields.jenisTest || GFORM_ENTRY_IDS.jenisTest) {
    params.append(
      fields.jenisTest || GFORM_ENTRY_IDS.jenisTest,
      mapJenisTestToGForm(result.tipeUjian, opts.jenisTest)
    );
  }

  // Dynamic Question Answers (1..17 or 1..N from schema.questions)
  const ansMap: Record<string | number, string> = result.jawabanPerSoal || {};
  const questionNumbers = Object.keys(schema.questions || {})
    .map((k) => Number(k))
    .filter((n) => !isNaN(n) && n > 0)
    .sort((a, b) => a - b);

  for (const q of questionNumbers) {
    const entryKey = schema.questions[q];
    if (!entryKey) continue;

    let rawAns = String(ansMap[q] ?? ansMap[String(q)] ?? '').toUpperCase().trim();
    const isValidChoice = ['A', 'B', 'C', 'D', 'E'].includes(rawAns);

    if (isValidChoice) {
      params.append(entryKey, rawAns);
    } else if (!isForPrefillUrl) {
      // Only fallback to 'A' for direct formResponse POST if required
      params.append(entryKey, 'A');
    }
  }

  return params;
}

/**
 * Generate a prefilled URL for the Google Form so user/admin can open it in new tab
 */
export function getPrefilledGFormUrl(
  result: ExamResult,
  overrideViewUrl?: string,
  overrideSchema?: GFormSchema | null
): string {
  const rawView = overrideViewUrl && isValidGFormUrl(overrideViewUrl)
    ? normalizeGFormViewUrl(overrideViewUrl)
    : getCustomGFormUrl();
  const params = buildGFormParams(result, rawView, overrideSchema, true);
  const separator = rawView.includes('?') ? '&' : '?';
  return `${rawView}${separator}usp=pp_url&${params.toString()}`;
}

/**
 * Submit participant result directly to Google Form
 */
export async function submitToGoogleForm(result: ExamResult): Promise<{
  success: boolean;
  message: string;
}> {
  const schema = getActiveGFormSchema();
  try {
    const customResponseUrl = getGFormResponseUrl();
    const serverRes = await fetch('/api/gform/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result, responseUrl: customResponseUrl, schema }),
    });

    if (serverRes.ok) {
      const data = await serverRes.json();
      if (data.success) {
        return {
          success: true,
          message: data.message || 'Jawaban berhasil dikirim ke Google Form!',
        };
      }
    }
  } catch (err) {
    console.warn('[GForm] Server proxy submit failed, trying direct fallback:', err);
  }

  try {
    const params = buildGFormParams(result, undefined, schema, false);
    const responseUrl = getGFormResponseUrl();
    await fetch(responseUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    return {
      success: true,
      message: 'Jawaban berhasil dikirim langsung ke Google Form!',
    };
  } catch (err: any) {
    console.error('[GForm] Direct submission failed:', err);
    return {
      success: false,
      message: err.message || 'Gagal mengirim ke Google Form.',
    };
  }
}
