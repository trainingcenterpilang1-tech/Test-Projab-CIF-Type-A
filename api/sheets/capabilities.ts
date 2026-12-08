const SPREADSHEET_ID = '1Z149wSMJUpm7KOeu8rVcQO9beWMBf1EKNQgxA63rdRs';
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxCL2fOksVU5DxGe_Y9ieT5yLC0B3cFEawpTWPhpRAZtIAjU-iu0F0bdkX1jWSjO3HmMw/exec';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const url = `${APPS_SCRIPT_URL}?action=get_config&spreadsheetId=${encodeURIComponent(SPREADSHEET_ID)}&_t=${Date.now()}`;
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const json: any = await response.json().catch(() => null);
      if (json && json.status === 'ok') {
        return res.status(200).json({
          success: true,
          supportsConfig: Boolean(json.supportsConfig),
          scriptVersion: json.scriptVersion,
          config: json.config,
        });
      }
    }
  } catch {
    // Ignore timeout
  }

  return res.status(200).json({
    success: true,
    supportsConfig: false,
  });
}
