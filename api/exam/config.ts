const SPREADSHEET_ID = '1Z149wSMJUpm7KOeu8rVcQO9beWMBf1EKNQgxA63rdRs';
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxCL2fOksVU5DxGe_Y9ieT5yLC0B3cFEawpTWPhpRAZtIAjU-iu0F0bdkX1jWSjO3HmMw/exec';
const CONFIG_SHEET_NAME = 'Pengaturan_Aplikasi';

const DEFAULT_EXAM_CONFIG = {
  durasiMenit: 20,
  passingGrade: 70,
  acakSoal: false,
  isRandomizeQuestions: false,
  judulUjian: 'Training Projap CIF H7',
  lokasiCabang: 'Indomaret Cabang Surabaya',
  isExamOpen: true,
};

async function readExamConfigFromSheet(): Promise<any | null> {
  try {
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(SPREADSHEET_ID)}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(CONFIG_SHEET_NAME)}&_t=${Date.now()}`;
    const res = await fetch(gvizUrl, { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const text = await res.text();
      const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
      if (match) {
        const parsed = JSON.parse(match[1]);
        if (parsed.status !== 'error' && parsed.table) {
          const rows = parsed.table.rows || [];
          const cols = (parsed.table.cols || []).map((c: any) => String(c?.label || '').toUpperCase().trim().replace(/\s+/g, '_'));
          const cellStr = (c: any) => (c?.v !== undefined && c?.v !== null ? String(c.v).trim() : String(c?.f || '').trim());
          let kIdx = cols.indexOf('CONFIG_KEY');
          let vIdx = cols.indexOf('CONFIG_VALUE');
          let startIdx = 0;
          if ((kIdx === -1 || vIdx === -1) && rows.length > 0) {
            const r0 = (rows[0]?.c || []).map(cellStr).map((s: string) => s.toUpperCase().trim().replace(/\s+/g, '_'));
            kIdx = r0.indexOf('CONFIG_KEY');
            vIdx = r0.indexOf('CONFIG_VALUE');
            startIdx = 1;
          }
          if (kIdx !== -1 && vIdx !== -1) {
            for (let i = startIdx; i < rows.length; i++) {
              const row = rows[i]?.c || [];
              if (cellStr(row[kIdx]) === 'examConfig') {
                return { ...DEFAULT_EXAM_CONFIG, ...JSON.parse(cellStr(row[vIdx])) };
              }
            }
          }
        }
      }
    }
  } catch {}
  return null;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const cloud = await readExamConfigFromSheet();
    return res.status(200).json({
      success: true,
      config: cloud || DEFAULT_EXAM_CONFIG,
      source: cloud ? 'spreadsheet' : 'default',
    });
  }

  if (req.method === 'POST') {
    const { config } = req.body || {};
    if (!config || typeof config !== 'object') {
      return res.status(400).json({ success: false, message: 'Data konfigurasi tidak valid.' });
    }
    const isRandom = Boolean(config.isRandomizeQuestions ?? config.acakSoal ?? false);
    const cleanConfig = {
      durasiMenit: Math.max(1, Number(config.durasiMenit) || 15),
      passingGrade: Math.min(100, Math.max(0, Number(config.passingGrade) || 70)),
      acakSoal: isRandom,
      isRandomizeQuestions: isRandom,
      judulUjian: typeof config.judulUjian === 'string' && config.judulUjian.trim() ? config.judulUjian.trim() : 'Training Projap CIF H7',
      lokasiCabang: typeof config.lokasiCabang === 'string' && config.lokasiCabang.trim() ? config.lokasiCabang.trim() : 'Indomaret Cabang Surabaya',
      isExamOpen: config.isExamOpen !== undefined ? Boolean(config.isExamOpen) : true,
      updatedAt: config.updatedAt || new Date().toISOString(),
    };

    let syncedToSpreadsheet = false;
    let supportsConfig = false;
    try {
      const capRes = await fetch(`${APPS_SCRIPT_URL}?action=get_config&spreadsheetId=${encodeURIComponent(SPREADSHEET_ID)}&_t=${Date.now()}`, {
        redirect: 'follow',
        signal: AbortSignal.timeout(7000),
      });
      if (capRes.ok) {
        const capJson: any = await capRes.json().catch(() => null);
        supportsConfig = Boolean(capJson?.status === 'ok' && capJson?.supportsConfig);
      }
      if (supportsConfig) {
        const postRes = await fetch(APPS_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'save_config',
            spreadsheetId: SPREADSHEET_ID,
            items: [{ key: 'examConfig', value: JSON.stringify(cleanConfig), updatedAt: cleanConfig.updatedAt }],
          }),
          redirect: 'follow',
          signal: AbortSignal.timeout(10000),
        });
        if (postRes.ok) {
          const postJson: any = await postRes.json().catch(() => null);
          if (postJson?.status === 'success') syncedToSpreadsheet = true;
        }
      }
    } catch {}

    return res.status(200).json({
      success: true,
      syncedToSpreadsheet,
      needsAppsScriptUpdate: !syncedToSpreadsheet && !supportsConfig,
      config: cleanConfig,
    });
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
