const SPREADSHEET_ID = '1Z149wSMJUpm7KOeu8rVcQO9beWMBf1EKNQgxA63rdRs';
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxCL2fOksVU5DxGe_Y9ieT5yLC0B3cFEawpTWPhpRAZtIAjU-iu0F0bdkX1jWSjO3HmMw/exec';
const CONFIG_SHEET_NAME = 'Pengaturan_Aplikasi';
const DEFAULT_GFORM_VIEW_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/viewform';

async function readGFormConfigFromSheet(): Promise<any | null> {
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
              if (cellStr(row[kIdx]) === 'gformConfig') {
                return JSON.parse(cellStr(row[vIdx]));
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
    const cloud = await readGFormConfigFromSheet();
    return res.status(200).json({
      success: true,
      gformUrl: cloud?.gformUrl || DEFAULT_GFORM_VIEW_URL,
      gformSchema: cloud?.gformSchema || undefined,
      updatedAt: cloud?.updatedAt || undefined,
    });
  }

  if (req.method === 'POST') {
    const { gformUrl, gformSchema, updatedAt: bodyUpdatedAt } = req.body || {};
    if (!gformUrl || typeof gformUrl !== 'string' || !gformUrl.trim().startsWith('http')) {
      return res.status(400).json({ success: false, message: 'URL Google Form tidak valid.' });
    }
    const cleanUrl = gformUrl.trim();
    const updatedAt = bodyUpdatedAt || new Date().toISOString();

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
            items: [{ key: 'gformConfig', value: JSON.stringify({ gformUrl: cleanUrl, gformSchema, updatedAt }), updatedAt }],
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
      gformUrl: cleanUrl,
      gformSchema,
      updatedAt,
    });
  }

  return res.status(405).json({ success: false, message: 'Method not allowed' });
}
