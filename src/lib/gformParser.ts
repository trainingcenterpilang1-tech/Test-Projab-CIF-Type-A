import { GFormSchema } from '../types';

export function extractGFormId(url: string): string {
  const clean = (url || '').trim();
  const match = clean.match(/\/forms\/d\/e\/([a-zA-Z0-9_-]+)/i) || clean.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/i);
  if (match && match[1]) {
    return match[1];
  }
  return '';
}

export const KNOWN_GFORM_SCHEMAS: Record<string, GFormSchema> = {
  // Form Prodsus Modul A (MISDO, BUAH OLAHAN, PIZZA, ICIP-ICIP) - 17 Soal
  '1FAIpQLSchCEMYnxkpKxHYI7E5NcEEKe9-kSZCOJU2aXU9evys58ztDQ': {
    formId: '1FAIpQLSchCEMYnxkpKxHYI7E5NcEEKe9-kSZCOJU2aXU9evys58ztDQ',
    formUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSchCEMYnxkpKxHYI7E5NcEEKe9-kSZCOJU2aXU9evys58ztDQ/viewform',
    title: 'SOAL TEST Projap CIF TYPE A PRODSUS MODUL A (MISDO, BUAH OLAHAN, PIZZA, ICIP-ICIP)',
    fields: {
      namaLengkap: 'entry.205349234',
      nik: 'entry.49005209',
      cabang: 'entry.1399581306',
      namaToko: 'entry.149171947',
      kodeToko: 'entry.997612142',
      jabatan: 'entry.2063893036',
      tanggalTest: 'entry.2048644142',
      jenisTest: 'entry.578389698',
    },
    options: {
      cabang: ['SBY'],
      jabatan: ['CALON STORE CREW BOY (SCB)', 'CALON STORE CREW GRIL (SCG)'],
      jenisTest: ['PRE TEST', 'POST TEST', 'REMEDIAL 1', 'REMEDIAL 2'],
    },
    questions: {
      1: 'entry.803534099',
      2: 'entry.1645036718',
      3: 'entry.1843202799',
      4: 'entry.390995522',
      5: 'entry.1283470596',
      6: 'entry.2075241481',
      7: 'entry.1079212932',
      8: 'entry.903750346',
      9: 'entry.1751990565',
      10: 'entry.476677321',
      11: 'entry.1878333472',
      12: 'entry.1151811125',
      13: 'entry.1686102858',
      14: 'entry.1135275156',
      15: 'entry.1098346180',
      16: 'entry.2146043607',
      17: 'entry.1954368537',
    },
  },
  // Legacy Default GForm - 15 Soal
  '1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A': {
    formId: '1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A',
    formUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/viewform',
    title: 'SOAL TEST Projap CIF (Default)',
    fields: {
      namaLengkap: 'entry.205349234',
      nik: 'entry.49005209',
      cabang: 'entry.1399581306',
      namaToko: 'entry.149171947',
      kodeToko: 'entry.997612142',
      jabatan: 'entry.2063893036',
      tanggalTest: 'entry.2048644142',
      jenisTest: 'entry.578389698',
    },
    options: {
      cabang: ['SBY'],
      jabatan: ['SCB', 'SCG', 'MDP OPR', 'SDP OPR', 'CADANGAN OPR'],
      jenisTest: ['PRE TEST', 'POST TEST', 'REMEDIAL 1', 'REMEDIAL 2'],
    },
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
    },
  },
};

export function getKnownGFormSchema(url: string): GFormSchema | null {
  const formId = extractGFormId(url);
  if (formId && KNOWN_GFORM_SCHEMAS[formId]) {
    return KNOWN_GFORM_SCHEMAS[formId];
  }
  return null;
}

/**
 * Parses Google Form HTML (FB_PUBLIC_LOAD_DATA_) into a structured GFormSchema
 */
export function parseGFormHtml(html: string, formUrl: string): GFormSchema | null {
  try {
    const match = html.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
    if (!match || !match[1]) return null;

    const data = JSON.parse(match[1]);
    const items = data?.[1]?.[1];
    if (!Array.isArray(items)) return null;

    const schema: GFormSchema = {
      formId: extractGFormId(formUrl) || undefined,
      formUrl,
      title: typeof data?.[1]?.[8] === 'string' ? data[1][8].trim() : undefined,
      fields: {},
      options: {},
      questions: {},
    };

    for (const item of items) {
      if (!Array.isArray(item)) continue;
      const title = String(item[1] || '').trim();
      const upper = title.toUpperCase();
      const entries = item[4];
      if (!Array.isArray(entries) || entries.length === 0 || !entries[0]?.[0]) continue;

      const entryId = `entry.${entries[0][0]}`;
      const rawOpts = Array.isArray(entries[0][1]) ? entries[0][1] : [];
      const opts = rawOpts
        .map((o: any) => (Array.isArray(o) ? String(o[0] || '').trim() : ''))
        .filter(Boolean);

      const qMatch =
        upper.match(/^(?:SOAL\s*(?:NO\.?|NOMOR)?\s*|NO\.?\s*)(\d+)\b/) ||
        upper.match(/^(\d+)\s*[.):-]/);
      if (qMatch) {
        const qNum = parseInt(qMatch[1], 10);
        if (!isNaN(qNum) && qNum > 0) {
          schema.questions[qNum] = entryId;
        }
      } else if (upper.includes('NAMA LENGKAP') || upper === 'NAMA' || upper.includes('NAMA PESERTA')) {
        schema.fields.namaLengkap = entryId;
      } else if (upper.includes('NIK') || upper.includes('NIP') || upper.includes('ID PESERTA')) {
        schema.fields.nik = entryId;
      } else if (upper.includes('CABANG')) {
        schema.fields.cabang = entryId;
        if (opts.length && schema.options) schema.options.cabang = opts;
      } else if (upper.includes('NAMA TOKO')) {
        schema.fields.namaToko = entryId;
      } else if (upper.includes('KODE TOKO')) {
        schema.fields.kodeToko = entryId;
      } else if (upper.includes('JABATAN')) {
        schema.fields.jabatan = entryId;
        if (opts.length && schema.options) schema.options.jabatan = opts;
      } else if (upper.includes('TANGGAL')) {
        schema.fields.tanggalTest = entryId;
      } else if (upper.includes('JENIS') || upper.includes('TIPE')) {
        schema.fields.jenisTest = entryId;
        if (opts.length && schema.options) schema.options.jenisTest = opts;
      }
    }

    if (Object.keys(schema.questions).length === 0 && Object.keys(schema.fields).length === 0) {
      return null;
    }

    return schema;
  } catch (err) {
    console.warn('[GFormParser] Failed to parse FB_PUBLIC_LOAD_DATA_:', err);
    return null;
  }
}
