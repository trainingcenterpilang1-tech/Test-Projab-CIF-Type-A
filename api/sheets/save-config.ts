const SPREADSHEET_ID = '1Z149wSMJUpm7KOeu8rVcQO9beWMBf1EKNQgxA63rdRs';
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxCL2fOksVU5DxGe_Y9ieT5yLC0B3cFEawpTWPhpRAZtIAjU-iu0F0bdkX1jWSjO3HmMw/exec';
const CONFIG_SHEET_NAME = 'Pengaturan_Aplikasi';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method not allowed' });

  const { items, token } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, syncedToSpreadsheet: false, message: 'Items konfigurasi kosong.' });
  }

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
  } catch {}

  if (supportsConfig) {
    try {
      const postRes = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'save_config', spreadsheetId: SPREADSHEET_ID, items }),
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });
      if (postRes.ok) {
        const postJson: any = await postRes.json().catch(() => null);
        if (postJson?.status === 'success') {
          return res.status(200).json({ success: true, syncedToSpreadsheet: true, method: 'apps_script', needsAppsScriptUpdate: false });
        }
      }
    } catch {}
  }

  if (token && typeof token === 'string') {
    try {
      const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SPREADSHEET_ID)}`;
      const metaRes = await fetch(base, { headers: { Authorization: `Bearer ${token}` } });
      if (metaRes.ok) {
        const meta: any = await metaRes.json();
        const exists = (meta.sheets || []).some((s: any) => s.properties?.title === CONFIG_SHEET_NAME);
        if (!exists) {
          await fetch(`${base}:batchUpdate`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ requests: [{ addSheet: { properties: { title: CONFIG_SHEET_NAME } } }] }),
          });
        }
        let existingRows: any[][] = [];
        const readRes = await fetch(`${base}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A1:C100`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (readRes.ok) {
          const readJson: any = await readRes.json();
          existingRows = readJson?.values || [];
        }
        const hasHeader =
          existingRows.length >= 1 &&
          String(existingRows[0]?.[0] || '').trim().toUpperCase() === 'CONFIG_KEY' &&
          String(existingRows[0]?.[1] || '').trim().toUpperCase() === 'CONFIG_VALUE';
        if (!hasHeader) {
          await fetch(`${base}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A1:C1?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ range: `${CONFIG_SHEET_NAME}!A1:C1`, majorDimension: 'ROWS', values: [['CONFIG_KEY', 'CONFIG_VALUE', 'UPDATED_AT']] }),
          });
          existingRows = [['CONFIG_KEY', 'CONFIG_VALUE', 'UPDATED_AT']];
        }
        const updateData: any[] = [];
        const appendRows: any[][] = [];
        for (const item of items) {
          const ts = item.updatedAt || new Date().toISOString();
          let foundRow = -1;
          for (let r = 1; r < existingRows.length; r++) {
            if (String(existingRows[r]?.[0] || '').trim() === item.key) {
              foundRow = r + 1;
              break;
            }
          }
          if (foundRow > 1) {
            updateData.push({ range: `${CONFIG_SHEET_NAME}!B${foundRow}:C${foundRow}`, values: [[item.value, ts]] });
          } else {
            appendRows.push([item.key, item.value, ts]);
          }
        }
        if (updateData.length > 0) {
          await fetch(`${base}/values:batchUpdate`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: updateData }),
          });
        }
        if (appendRows.length > 0) {
          await fetch(`${base}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A:C:append?valueInputOption=USER_ENTERED`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ range: `${CONFIG_SHEET_NAME}!A1`, majorDimension: 'ROWS', values: appendRows }),
          });
        }
        return res.status(200).json({ success: true, syncedToSpreadsheet: true, method: 'oauth', needsAppsScriptUpdate: false });
      }
    } catch {}
  }

  return res.status(200).json({
    success: true,
    syncedToSpreadsheet: false,
    method: 'none',
    needsAppsScriptUpdate: !supportsConfig,
  });
}
