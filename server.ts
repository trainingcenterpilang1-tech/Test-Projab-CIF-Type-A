import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GFormSchema } from './src/types.ts';
import { extractGFormId, getKnownGFormSchema, parseGFormHtml } from './src/lib/gformParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));

const RESULTS_BACKUP_FILE = path.resolve('/tmp', 'cbt_exam_results_backup.json');

const CONFIG_FILE = path.resolve('/tmp', 'cbt_server_config.json');

interface ExamConfig {
  durasiMenit: number;
  passingGrade: number;
  acakSoal: boolean;
  isRandomizeQuestions?: boolean;
  judulUjian: string;
  lokasiCabang: string;
  isExamOpen: boolean;
}

interface ServerConfig {
  appsScriptUrl: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  gformUrl?: string;
  gformSchema?: GFormSchema;
  googleAuthToken?: string;
  examConfig?: ExamConfig;
}

const DEFAULT_SPREADSHEET_ID = '1Rxb_sZGIgmUFhLhMVG65I-qpdi-v1tpj_c2tAZHsKiQ';
const DEFAULT_SPREADSHEET_URL = 'https://docs.google.com/spreadsheets/d/1Rxb_sZGIgmUFhLhMVG65I-qpdi-v1tpj_c2tAZHsKiQ/edit?gid=537994683#gid=537994683';
const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzmif0OC750DvnqekRcCSJ1JLNCmu--5Pe-pSaig78OL9oOPaFPxB9Cek45GyB8Mfx4/exec';
const DEFAULT_GFORM_VIEW_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/viewform';
const DATA_PESERTA_SHEET_NAME = 'Data_Peserta';
const PINTAR_BACKUP_FILE = path.resolve('/tmp', 'cbt_pintar_credentials_backup.json');

const DEFAULT_EXAM_CONFIG: ExamConfig = {
  durasiMenit: 20,
  passingGrade: 70,
  acakSoal: false,
  isRandomizeQuestions: false,
  judulUjian: 'Training CSCI H7',
  lokasiCabang: 'Indomaret Cabang Surabaya',
  isExamOpen: true,
};

function readServerConfig(): ServerConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      const isOldId = parsed.spreadsheetId === '14VuRQes6D3uQuMFkmf9kpruoUKuSGq1T9kAMtN9F7qc';
      const isOldScript = parsed.appsScriptUrl?.includes('AKfycbx9-Oz1aIflQQ3JyHA93Kwprdpym5i7v2w5h4Ik2urNCoYPXo8Y8Lzwy9ws5OV4bNMI');
      return {
        appsScriptUrl: (isOldScript || !parsed.appsScriptUrl) ? DEFAULT_APPS_SCRIPT_URL : parsed.appsScriptUrl,
        spreadsheetId: (isOldId || !parsed.spreadsheetId) ? DEFAULT_SPREADSHEET_ID : parsed.spreadsheetId,
        spreadsheetUrl: (isOldId || !parsed.spreadsheetUrl) ? DEFAULT_SPREADSHEET_URL : parsed.spreadsheetUrl,
        gformUrl: typeof parsed.gformUrl === 'string' && parsed.gformUrl.trim().startsWith('http') ? parsed.gformUrl.trim() : DEFAULT_GFORM_VIEW_URL,
        gformSchema: parsed.gformSchema && typeof parsed.gformSchema === 'object' ? parsed.gformSchema : undefined,
        googleAuthToken: parsed.googleAuthToken || undefined,
        examConfig: parsed.examConfig ? { ...DEFAULT_EXAM_CONFIG, ...parsed.examConfig } : DEFAULT_EXAM_CONFIG,
      };
    }
  } catch (e) {
    console.warn('[Server] Error reading config file:', e);
  }
  return {
    appsScriptUrl: DEFAULT_APPS_SCRIPT_URL,
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: DEFAULT_SPREADSHEET_URL,
    gformUrl: DEFAULT_GFORM_VIEW_URL,
    examConfig: DEFAULT_EXAM_CONFIG,
  };
}

let serverConfig: ServerConfig = readServerConfig();

function saveServerConfig(cfg: Partial<ServerConfig>): void {
  try {
    serverConfig = { ...serverConfig, ...cfg };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(serverConfig, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[Server] Error saving config file:', e);
  }
}

// Persist initial server config to file if it does not exist yet
if (!fs.existsSync(CONFIG_FILE)) {
  saveServerConfig(serverConfig);
}

async function inspectGFormUrlOnServer(targetUrl: string): Promise<GFormSchema | null> {
  const clean = (targetUrl || '').trim();
  if (!clean || !clean.startsWith('http')) return null;

  const viewUrl = clean.includes('docs.google.com/forms')
    ? clean.replace(/\/(viewform|edit|formResponse)(\?.*)?(#.*)?$/i, '/viewform')
    : clean;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(viewUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const html = await response.text();
      const parsed = parseGFormHtml(html, viewUrl);
      if (parsed && Object.keys(parsed.questions || {}).length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[Server] GForm inspect error:', err);
  }

  return getKnownGFormSchema(viewUrl);
}

const PERMANENT_SUPABASE_URL = 'https://dzsxnkcuzioydvsmqwcn.supabase.co';
const PERMANENT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR6c3hua2N1emlveWR2c21xd2NuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwNjc3NDYsImV4cCI6MjEwNjY0Mzc0Nn0.ck4rpDWVzK-Pxe_c6LD8aKIbS0-kCTMRbHOVL-CQKoY';

// Automatically sync persistent exam & GForm config from Supabase Cloud Database on server startup
async function syncConfigFromSupabase() {
  try {
    const res = await fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?select=nip,nama&nip=in.(__CONFIG_EXAM__,__CONFIG_GFORM__,__CONFIG_GFORM_SCHEMA__,__CONFIG_SPREADSHEET__)`, {
      headers: {
        'apikey': PERMANENT_SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        let liveGFormUrl: string | null = null;
        let liveGFormSchema: GFormSchema | null = null;

        for (const row of data) {
          if (row?.nip === '__CONFIG_EXAM__' && row?.nama) {
            try {
              const parsed = JSON.parse(row.nama);
              if (parsed && typeof parsed === 'object') {
                saveServerConfig({ examConfig: { ...DEFAULT_EXAM_CONFIG, ...parsed } });
                console.log('[Server] Successfully synchronized live exam config from Supabase Cloud Database:', parsed);
              }
            } catch {}
          } else if (row?.nip === '__CONFIG_SPREADSHEET__' && row?.nama) {
            try {
              const parsed = JSON.parse(row.nama);
              if (parsed && typeof parsed === 'object') {
                const updates: Partial<ServerConfig> = {};
                if (typeof parsed.spreadsheetId === 'string' && parsed.spreadsheetId.trim()) {
                  updates.spreadsheetId = parsed.spreadsheetId.trim();
                }
                if (typeof parsed.spreadsheetUrl === 'string' && parsed.spreadsheetUrl.trim()) {
                  updates.spreadsheetUrl = parsed.spreadsheetUrl.trim();
                }
                if (typeof parsed.appsScriptUrl === 'string' && parsed.appsScriptUrl.trim()) {
                  updates.appsScriptUrl = parsed.appsScriptUrl.trim();
                }
                if (Object.keys(updates).length > 0) {
                  saveServerConfig(updates);
                  console.log('[Server] Successfully synchronized live spreadsheet config from Supabase Cloud Database:', updates.spreadsheetId);
                }
              }
            } catch {}
          } else if (row?.nip === '__CONFIG_GFORM__' && typeof row?.nama === 'string' && row.nama.trim().startsWith('http')) {
            const trimmedUrl = row.nama.trim();
            liveGFormUrl = trimmedUrl;
            saveServerConfig({ gformUrl: trimmedUrl });
            console.log('[Server] Successfully synchronized live GForm URL from Supabase Cloud Database:', trimmedUrl);
          } else if (row?.nip === '__CONFIG_GFORM_SCHEMA__' && typeof row?.nama === 'string') {
            try {
              const parsedSchema = JSON.parse(row.nama) as GFormSchema;
              if (parsedSchema && typeof parsedSchema === 'object' && parsedSchema.questions) {
                liveGFormSchema = parsedSchema;
              }
            } catch {}
          }
        }

        if (liveGFormUrl) {
          const expectedId = extractGFormId(liveGFormUrl);
          const schemaId = liveGFormSchema?.formId || extractGFormId(liveGFormSchema?.formUrl || '');
          if (!liveGFormSchema || (expectedId && schemaId && expectedId !== schemaId)) {
            liveGFormSchema = await inspectGFormUrlOnServer(liveGFormUrl);
          }
          if (liveGFormSchema) {
            saveServerConfig({ gformSchema: liveGFormSchema });
          }
        }
      }
    }
  } catch (e) {
    console.warn('[Server] Supabase config sync error:', e);
  }
}
syncConfigFromSupabase();

function resolveScriptUrl(url?: string): string {
  if (url && typeof url === 'string' && url.trim().startsWith('https://script.google.com/')) {
    if (url.includes('AKfycbY06qqZDQZveqy2g095bUCAQsmieMuloWMp6GtmPs5qfAF_caeL3ELaZVbpXzucBFncw')) {
      return DEFAULT_APPS_SCRIPT_URL;
    }
    return url.trim();
  }
  if (serverConfig.appsScriptUrl && serverConfig.appsScriptUrl.startsWith('https://script.google.com/')) {
    return serverConfig.appsScriptUrl.trim();
  }
  return DEFAULT_APPS_SCRIPT_URL;
}

// Helper: Format one result row for Google Sheets API (matches Hasil_Jawaban headers)
function formatExamRow(result: any): any[] {
  const currentKode = result.kodeToko || 'TC';
  const currentNamaToko = result.namaToko || 'Training Center';
  const totalQuestions = Math.max(30, Number(result.totalSoal) || 30);
  const ansMap = result.jawabanPerSoal || {};
  const questionAnswers: string[] = [];
  for (let q = 1; q <= totalQuestions; q++) {
    questionAnswers.push(ansMap[q] || ansMap[String(q)] || '-');
  }
  return [
    result.timestamp || new Date().toLocaleString('id-ID'),
    result.nik,
    result.nama,
    currentKode,
    currentNamaToko,
    result.skor,
    Number(result.totalSoal) || totalQuestions,
    result.jumlahBenar || 0,
    result.jumlahSalah || 0,
    result.waktuMulai || '',
    result.waktuSelesai || '',
    result.durasiFormatted || '00:00',
    result.statusKelulusan || 'LULUS',
    ...questionAnswers,
  ];
}

// Helper: Append row to Google Sheets via Sheets API v4
async function appendViaGoogleSheetsApi(spreadsheetId: string, token: string, rowValues: any[]): Promise<boolean> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/Hasil_Jawaban!A:append?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: 'Hasil_Jawaban!A1',
      majorDimension: 'ROWS',
      values: [rowValues],
    }),
  });
  return res.ok;
}

// Helper: Read backup results from server disk
function readServerResults(): any[] {
  try {
    if (fs.existsSync(RESULTS_BACKUP_FILE)) {
      const raw = fs.readFileSync(RESULTS_BACKUP_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('[Server] Error reading backup results:', e);
  }
  return [];
}

// Helper: Save backup results to server disk
function saveServerResults(results: any[]): void {
  try {
    fs.writeFileSync(RESULTS_BACKUP_FILE, JSON.stringify(results, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[Server] Error saving backup results:', e);
  }
}

function readPintarBackup(): Record<string, { nomorWa?: string; emailPintar: string; passwordPintar: string; updatedAt: string }> {
  try {
    if (fs.existsSync(PINTAR_BACKUP_FILE)) {
      const raw = fs.readFileSync(PINTAR_BACKUP_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('[Server] Error reading pintar backup:', e);
  }
  return {};
}

function savePintarBackup(nik: string, emailPintar: string, passwordPintar: string, nomorWa?: string): void {
  try {
    const current = readPintarBackup();
    current[nik] = {
      ...(nomorWa !== undefined ? { nomorWa } : current[nik]?.nomorWa ? { nomorWa: current[nik].nomorWa } : {}),
      emailPintar,
      passwordPintar,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(PINTAR_BACKUP_FILE, JSON.stringify(current, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[Server] Error saving pintar backup:', e);
  }
}

function toColumnLetter(colNum: number): string {
  let temp: number;
  let letter = '';
  let n = colNum;
  while (n > 0) {
    temp = (n - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    n = Math.floor((n - temp - 1) / 26);
  }
  return letter;
}

// API Health Check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    hasWebhook: Boolean(resolveScriptUrl()),
    hasToken: Boolean(serverConfig.googleAuthToken),
  });
});

// API: Get Server Spreadsheet Config
app.get('/api/sheets/config', (req: Request, res: Response) => {
  res.json({
    success: true,
    appsScriptUrl: serverConfig.appsScriptUrl || '',
    spreadsheetId: serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: serverConfig.spreadsheetUrl || DEFAULT_SPREADSHEET_URL,
    hasWebhook: Boolean(serverConfig.appsScriptUrl),
    hasGoogleAuthToken: Boolean(serverConfig.googleAuthToken),
    examConfig: serverConfig.examConfig || DEFAULT_EXAM_CONFIG,
  });
});

// API: Get Server Exam Config (Live duration & KKM for participants)
app.get('/api/exam/config', (req: Request, res: Response) => {
  res.json({
    success: true,
    config: serverConfig.examConfig || DEFAULT_EXAM_CONFIG,
  });
});

// API: Save Server Exam Config (Applies live across all participant devices)
app.post('/api/exam/config', (req: Request, res: Response) => {
  const { config } = req.body;
  if (!config || typeof config !== 'object') {
    return res.status(400).json({ success: false, message: 'Data konfigurasi tidak valid.' });
  }

  const isRandom = Boolean(config.isRandomizeQuestions ?? config.acakSoal ?? false);

  const updatedConfig: ExamConfig = {
    durasiMenit: Math.max(1, Number(config.durasiMenit) || 15),
    passingGrade: Math.min(100, Math.max(0, Number(config.passingGrade) || 70)),
    acakSoal: isRandom,
    isRandomizeQuestions: isRandom,
    judulUjian: typeof config.judulUjian === 'string' && config.judulUjian.trim() ? config.judulUjian.trim() : 'Training CSCI H7',
    lokasiCabang: typeof config.lokasiCabang === 'string' && config.lokasiCabang.trim() ? config.lokasiCabang.trim() : 'Indomaret Cabang Surabaya',
    isExamOpen: config.isExamOpen !== undefined ? Boolean(config.isExamOpen) : true,
  };

  saveServerConfig({ examConfig: updatedConfig });

  // Also push to Supabase Cloud Database row (__CONFIG_EXAM__)
  fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?nip=eq.__CONFIG_EXAM__`, {
    method: 'PATCH',
    headers: {
      'apikey': PERMANENT_SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ nama: JSON.stringify(updatedConfig) }),
  }).catch(() => {});

  return res.json({
    success: true,
    message: 'Pengaturan ujian (Durasi, KKM, Status) berhasil disimpan di server dan diterapkan ke seluruh peserta!',
    config: serverConfig.examConfig,
  });
});

// API: Inspect any Google Form URL to extract field & question entry IDs
app.all('/api/gform/inspect', async (req: Request, res: Response) => {
  const rawUrl = (req.method === 'POST' ? req.body?.url : req.query?.url) || '';
  const targetUrl = String(rawUrl).trim();
  if (!targetUrl || !targetUrl.startsWith('http') || (!targetUrl.includes('docs.google.com/forms') && !targetUrl.includes('forms.gle/'))) {
    return res.status(400).json({ success: false, message: 'URL Google Form tidak valid.' });
  }

  const schema = await inspectGFormUrlOnServer(targetUrl);
  if (!schema) {
    return res.status(422).json({ success: false, message: 'Struktur pertanyaan Google Form tidak dapat dibaca.' });
  }

  return res.json({ success: true, schema });
});

// API: Get Server GForm Config
app.get('/api/gform/config', (req: Request, res: Response) => {
  const activeUrl = serverConfig.gformUrl || DEFAULT_GFORM_VIEW_URL;
  const activeSchema = serverConfig.gformSchema || getKnownGFormSchema(activeUrl);
  res.json({
    success: true,
    gformUrl: activeUrl,
    gformSchema: activeSchema || undefined,
  });
});

// API: Save Server GForm Config (Synchronizes across all devices/participants)
app.post('/api/gform/config', async (req: Request, res: Response) => {
  const { gformUrl, gformSchema } = req.body;
  if (!gformUrl || typeof gformUrl !== 'string' || !gformUrl.trim().startsWith('http')) {
    return res.status(400).json({ success: false, message: 'URL Google Form tidak valid.' });
  }

  const cleanUrl = gformUrl.trim();
  const resolvedSchema =
    (gformSchema && typeof gformSchema === 'object' && gformSchema.questions)
      ? gformSchema
      : await inspectGFormUrlOnServer(cleanUrl);

  saveServerConfig({
    gformUrl: cleanUrl,
    ...(resolvedSchema ? { gformSchema: resolvedSchema } : {}),
  });

  fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?nip=eq.__CONFIG_GFORM__`, {
    method: 'PATCH',
    headers: {
      'apikey': PERMANENT_SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ nama: cleanUrl }),
  }).catch(() => {});

  if (resolvedSchema) {
    fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?nip=eq.__CONFIG_GFORM_SCHEMA__`, {
      method: 'PATCH',
      headers: {
        'apikey': PERMANENT_SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ nama: JSON.stringify(resolvedSchema) }),
    }).catch(() => {});
  }

  return res.json({
    success: true,
    message: 'Link Google Form berhasil disimpan di server dan diterapkan ke seluruh peserta!',
    gformUrl: serverConfig.gformUrl,
    gformSchema: serverConfig.gformSchema,
  });
});

// API: Save Server Spreadsheet Config (Synchronizes across all devices/participants)
app.post('/api/sheets/config', async (req: Request, res: Response) => {
  const { appsScriptUrl, spreadsheetId, spreadsheetUrl } = req.body;
  const updates: Partial<ServerConfig> = {};
  if (typeof appsScriptUrl === 'string') {
    updates.appsScriptUrl = appsScriptUrl.trim();
  }
  if (typeof spreadsheetId === 'string' && spreadsheetId.trim()) {
    updates.spreadsheetId = spreadsheetId.trim();
  }
  if (typeof spreadsheetUrl === 'string' && spreadsheetUrl.trim()) {
    updates.spreadsheetUrl = spreadsheetUrl.trim();
  }
  saveServerConfig(updates);

  try {
    const cloudPayload = JSON.stringify({
      spreadsheetId: serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID,
      spreadsheetUrl: serverConfig.spreadsheetUrl || DEFAULT_SPREADSHEET_URL,
      appsScriptUrl: serverConfig.appsScriptUrl || DEFAULT_APPS_SCRIPT_URL,
      updatedAt: Date.now(),
    });
    const patchRes = await fetch(
      `${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?nip=eq.__CONFIG_SPREADSHEET__`,
      {
        method: 'PATCH',
        headers: {
          'apikey': PERMANENT_SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation',
        },
        body: JSON.stringify({ nama: cloudPayload }),
      }
    );
    const patchData = patchRes.ok ? await patchRes.json().catch(() => []) : [];
    if (!Array.isArray(patchData) || patchData.length === 0) {
      await fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta`, {
        method: 'POST',
        headers: {
          'apikey': PERMANENT_SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nip: '__CONFIG_SPREADSHEET__',
          nama: cloudPayload,
          jenis_training: 'CONFIG',
          departemen: 'SYSTEM',
        }),
      });
    }
  } catch (err) {
    console.warn('[Server] Error syncing spreadsheet config to Supabase:', err);
  }

  return res.json({
    success: true,
    message: 'Konfigurasi Google Spreadsheet berhasil diperbarui di server dan berlaku untuk semua peserta!',
    config: {
      appsScriptUrl: serverConfig.appsScriptUrl,
      spreadsheetId: serverConfig.spreadsheetId,
      spreadsheetUrl: serverConfig.spreadsheetUrl,
    },
  });
});

// API: Save Google Auth Token (From Admin Google Sign-In)
app.post('/api/sheets/token', (req: Request, res: Response) => {
  const { token } = req.body;
  if (typeof token === 'string' && token.trim()) {
    saveServerConfig({ googleAuthToken: token.trim() });
    return res.json({ success: true, message: 'Token akses Google Sheets berhasil disimpan di server.' });
  }
  return res.status(400).json({ success: false, message: 'Token tidak valid.' });
});

// API: Get Server Backup Results
app.get('/api/sheets/results', (req: Request, res: Response) => {
  const list = readServerResults();
  res.json({ success: true, count: list.length, results: list });
});

// API: Permanent Supabase Data_Peserta proxy (retrieves NIP and Nama for login)

app.get('/api/supabase/peserta', async (req: Request, res: Response) => {
  try {
    const response = await fetch(`${PERMANENT_SUPABASE_URL}/rest/v1/Data_Peserta?select=nip,nama&order=nip.asc`, {
      headers: {
        'apikey': PERMANENT_SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${PERMANENT_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    if (response.ok) {
      const data = await response.json();
      const filtered = Array.isArray(data)
        ? data.filter((item: any) => {
            if (!item) return false;
            const nip = String(item.nip || '').trim();
            const nama = String(item.nama || '').trim();
            return nip && nama && !nip.startsWith('__') && nip.toLowerCase() !== 'nip';
          })
        : [];
      return res.json({ success: true, count: filtered.length, data: filtered });
    }
    return res.status(response.status).json({ success: false, message: 'Gagal mengambil data dari Supabase' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// API: Fetch Data_Peserta directly from active Admin-configured Google Sheet
app.get('/api/sheets/peserta', async (req: Request, res: Response) => {
  try {
    const requestedId = typeof req.query.spreadsheetId === 'string' ? req.query.spreadsheetId.trim() : '';
    const targetSpreadsheetId = requestedId || serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(targetSpreadsheetId)}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(DATA_PESERTA_SHEET_NAME)}&_t=${Date.now()}`;
    const response = await fetch(gvizUrl, {
      headers: { 'Accept': 'application/json, text/plain, */*' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return res.status(response.status).json({ success: false, message: `HTTP ${response.status} dari Google Sheets` });
    }

    const text = await response.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
    if (!match) {
      return res.status(422).json({ success: false, message: 'Format respons GViz tidak valid' });
    }

    const parsed = JSON.parse(match[1]);
    if (parsed.status === 'error') {
      return res.status(422).json({ success: false, message: 'Google Sheets mengembalikan error pada Data_Peserta' });
    }

    const table = parsed?.table || {};
    const rows = Array.isArray(table.rows) ? table.rows : [];
    const colLabels = (table.cols || []).map((c: any) =>
      String(c?.label || '').toUpperCase().trim().replace(/\s+/g, '_')
    );

    const getCellStr = (cell: any): string => {
      if (!cell) return '';
      if (typeof cell.v === 'string') return cell.v.trim();
      if (cell.v !== null && cell.v !== undefined) {
        if (typeof cell.f === 'string' && cell.f.trim() && !cell.f.includes(',') && !cell.f.includes('E+')) {
          return cell.f.trim();
        }
        return String(cell.v).trim();
      }
      if (typeof cell.f === 'string') return cell.f.trim();
      return '';
    };

    const headerKeywords = ['NIK', 'NIP', 'NO_INDUK', 'NAMA', 'NAMA_PESERTA', 'NAMA_LENGKAP', 'KODE_TOKO', 'NAMA_TOKO'];
    const hasHeaderInCols = colLabels.some((l: string) => headerKeywords.includes(l));
    let startRowIdx = 0;
    let headerNames = colLabels;
    let looksLikeHeader = false;

    if (!hasHeaderInCols && rows.length > 0) {
      const firstRowCells = (rows[0]?.c || [])
        .map(getCellStr)
        .map((s: string) => s.toUpperCase().trim().replace(/\s+/g, '_'));
      looksLikeHeader = firstRowCells.some((s: string) => headerKeywords.includes(s));
      if (looksLikeHeader) {
        headerNames = firstRowCells;
        startRowIdx = 1;
      }
    }

    const hasDetectedHeaders = hasHeaderInCols || looksLikeHeader;

    const findCol = (candidates: string[], fallback: number): number => {
      const idx = headerNames.findIndex((h: string) => candidates.includes(h));
      return idx !== -1 ? idx : fallback;
    };

    const findOptionalCol = (candidates: string[], positionalFallback: number): number => {
      const idx = headerNames.findIndex((h: string) => candidates.includes(h));
      if (idx !== -1) return idx;
      return hasDetectedHeaders ? -1 : positionalFallback;
    };

    const nikIdx = findCol(['NIK', 'NIP', 'NO_INDUK'], 0);
    const namaIdx = findCol(['NAMA', 'NAMA_PESERTA', 'NAMA_LENGKAP', 'NAMA_KARYAWAN'], 1);
    const kodeTokoIdx = findOptionalCol(['KODE_TOKO', 'KODETOKO', 'KD_TOKO'], 2);
    const namaTokoIdx = findOptionalCol(['NAMA_TOKO', 'NAMATOKO', 'TOKO'], 3);
    const jabatanIdx = findOptionalCol(['JABATAN', 'POSISI', 'ROLE'], -1);
    const passwordIdx = findOptionalCol(['PASSWORD', 'KATA_SANDI'], -1);
    const waIdx = findOptionalCol(['NOMOR_WA', 'NO_WA', 'WA', 'NOMORWA', 'NO_HP', 'HP', 'WHATSAPP'], 4);
    const emailIdx = findOptionalCol(['EMAIL_PINTAR', 'EMAILPINTAR', 'EMAIL'], 5);
    const passIdx = findOptionalCol(['PASSWORD_PINTAR', 'PASSWORDPINTAR'], 6);

    const pintarBackup = readPintarBackup();
    const participants: any[] = [];

    for (let i = startRowIdx; i < rows.length; i++) {
      const c = rows[i]?.c || [];
      const nik = getCellStr(c[nikIdx]);
      const nama = getCellStr(c[namaIdx]);
      if (!nik || !nama) continue;
      const upperNik = nik.toUpperCase();
      if (upperNik === 'NIK' || upperNik === 'NIP' || upperNik === 'NO_INDUK') continue;

      const kodeToko = kodeTokoIdx !== -1 ? getCellStr(c[kodeTokoIdx]) : '';
      const namaToko = namaTokoIdx !== -1 ? getCellStr(c[namaTokoIdx]) : '';
      const jabatan = jabatanIdx !== -1 ? getCellStr(c[jabatanIdx]) : '';
      const password = passwordIdx !== -1 ? getCellStr(c[passwordIdx]) : '';
      const nomorWa = waIdx !== -1 ? getCellStr(c[waIdx]) : '';
      const sheetEmail = emailIdx !== -1 ? getCellStr(c[emailIdx]) : '';
      const sheetPass = passIdx !== -1 ? getCellStr(c[passIdx]) : '';
      const backup = pintarBackup[nik];

      participants.push({
        nik,
        nama,
        ...(password ? { password } : {}),
        ...(jabatan ? { jabatan } : {}),
        kodeToko,
        namaToko,
        toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || ''),
        nomorWa: nomorWa || backup?.nomorWa || '',
        emailPintar: sheetEmail || backup?.emailPintar || '',
        passwordPintar: sheetPass || backup?.passwordPintar || '',
        sheetRowIndex: hasHeaderInCols ? i + 2 : i + 1,
      });
    }

    return res.json({ success: true, count: participants.length, data: participants });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// API: Update NOMOR_WA, EMAIL_PINTAR and PASSWORD_PINTAR in Data_Peserta sheet
app.post('/api/sheets/peserta/update-pintar', async (req: Request, res: Response) => {
  const { nik, nomorWa, emailPintar, passwordPintar, sheetRowIndex, spreadsheetId, scriptUrl, token } = req.body || {};
  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;
  const cleanNik = String(nik || '').trim();
  const cleanWa = String(nomorWa || '').trim();
  const cleanEmail = String(emailPintar || '').trim();
  const cleanPass = String(passwordPintar || '').trim();

  if (!cleanNik || !cleanEmail || !cleanPass) {
    return res.status(400).json({ success: false, message: 'NIK, Email PINTAR, dan Password PINTAR wajib diisi.' });
  }

  savePintarBackup(cleanNik, cleanEmail, cleanPass, cleanWa || undefined);

  let updatedInSheet = false;
  let method = 'backup_only';
  let detailError = '';

  // 1. Try Google Sheets API v4 if OAuth token is available
  const authToken = token || serverConfig.googleAuthToken;
  if (authToken) {
    try {
      const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetSpreadsheetId)}/values/${encodeURIComponent(DATA_PESERTA_SHEET_NAME)}!A1:Z5000`;
      const readRes = await fetch(readUrl, {
        headers: { 'Authorization': `Bearer ${authToken}` },
      });

      if (readRes.ok) {
        const readJson = await readRes.json();
        const values: any[][] = Array.isArray(readJson.values) ? readJson.values : [];
        if (values.length > 0) {
          const headers = values[0].map((h: any) => String(h || '').toUpperCase().trim().replace(/\s+/g, '_'));
          const nikColIdx = headers.findIndex((h: string) => h === 'NIK' || h === 'NIP');
          const waColIdx = headers.findIndex((h: string) => h === 'NOMOR_WA' || h === 'NO_WA' || h === 'WA' || h === 'NOMORWA');
          const emailColIdx = headers.findIndex((h: string) => h === 'EMAIL_PINTAR' || h === 'EMAILPINTAR');
          const passColIdx = headers.findIndex((h: string) => h === 'PASSWORD_PINTAR' || h === 'PASSWORDPINTAR');

          const actualNikCol = nikColIdx !== -1 ? nikColIdx : 0;
          const actualWaCol = waColIdx !== -1 ? waColIdx : 4;
          const actualEmailCol = emailColIdx !== -1 ? emailColIdx : 5;
          const actualPassCol = passColIdx !== -1 ? passColIdx : 6;

          let targetRowNumber = -1;
          for (let r = 1; r < values.length; r++) {
            const cellNik = String(values[r]?.[actualNikCol] || '').trim();
            if (cellNik === cleanNik) {
              targetRowNumber = r + 1;
              break;
            }
          }

          if (targetRowNumber === -1 && Number(sheetRowIndex) > 1) {
            targetRowNumber = Number(sheetRowIndex);
          }

          if (targetRowNumber > 1) {
            const waColLetter = toColumnLetter(actualWaCol + 1);
            const emailColLetter = toColumnLetter(actualEmailCol + 1);
            const passColLetter = toColumnLetter(actualPassCol + 1);
            const updateRanges = [
              ...(cleanWa
                ? [{
                    range: `${DATA_PESERTA_SHEET_NAME}!${waColLetter}${targetRowNumber}`,
                    values: [[cleanWa]],
                  }]
                : []),
              {
                range: `${DATA_PESERTA_SHEET_NAME}!${emailColLetter}${targetRowNumber}`,
                values: [[cleanEmail]],
              },
              {
                range: `${DATA_PESERTA_SHEET_NAME}!${passColLetter}${targetRowNumber}`,
                values: [[cleanPass]],
              },
            ];
            const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetSpreadsheetId)}/values:batchUpdate`;
            const updateRes = await fetch(batchUrl, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${authToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                valueInputOption: 'USER_ENTERED',
                data: updateRanges,
              }),
            });

            if (updateRes.ok) {
              updatedInSheet = true;
              method = 'google_sheets_api';
            } else {
              const errJson = await updateRes.json().catch(() => ({}));
              detailError = errJson?.error?.message || `HTTP ${updateRes.status}`;
            }
          } else {
            detailError = `NIK ${cleanNik} tidak ditemukan di sheet Data_Peserta.`;
          }
        }
      }
    } catch (err: any) {
      detailError = err.message || 'Gagal update via Google Sheets API';
      console.warn('[Server] Sheets API update-pintar error:', err);
    }
  }

  // 2. Try Apps Script Web App if not yet updated via Sheets API
  const targetScriptUrl = resolveScriptUrl(scriptUrl);
  if (!updatedInSheet && targetScriptUrl) {
    try {
      const response = await fetch(targetScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update_pintar',
          spreadsheetId: targetSpreadsheetId,
          sheetName: DATA_PESERTA_SHEET_NAME,
          nik: cleanNik,
          nomorWa: cleanWa,
          emailPintar: cleanEmail,
          passwordPintar: cleanPass,
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });

      if (response.ok) {
        const text = await response.text();
        try {
          const json = JSON.parse(text);
          if (json.status === 'success') {
            updatedInSheet = true;
            method = 'apps_script';
            detailError = '';
          } else if (json.message) {
            detailError = json.message;
          }
        } catch {
          // Non-JSON response
        }
      }
    } catch (err: any) {
      if (!detailError) detailError = err.message || 'Gagal menghubungi Apps Script';
    }
  }

  return res.json({
    success: true,
    updatedInSheet,
    method,
    error: detailError || undefined,
    message: updatedInSheet
      ? 'Email PINTAR dan Password PINTAR berhasil disimpan ke sheet Data_Peserta!'
      : 'Email PINTAR dan Password PINTAR tersimpan di sistem.',
  });
});

// API: Test Google Apps Script Web App Connection
app.post('/api/sheets/test', async (req: Request, res: Response) => {
  const { scriptUrl, spreadsheetId } = req.body;
  const targetScriptUrl = resolveScriptUrl(scriptUrl);
  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;

  if (!targetScriptUrl) {
    return res.status(400).json({
      success: false,
      message: 'URL Google Apps Script belum dimasukkan. Masukkan URL Web App (berakhiran /exec).',
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const testUrl = targetSpreadsheetId
      ? `${targetScriptUrl}${targetScriptUrl.includes('?') ? '&' : '?'}spreadsheetId=${encodeURIComponent(targetSpreadsheetId)}`
      : targetScriptUrl;

    const response = await fetch(testUrl, {
      method: 'GET',
      headers: { 'Accept': 'application/json, text/plain, */*' },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.status === 404) {
      return res.status(400).json({
        success: false,
        message: 'URL Web App mengembalikan HTTP 404. Pastikan script telah di-Deploy sebagai "Aplikasi Web" dengan akses "Siapa saja (Anyone)".',
      });
    }

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: `Google Apps Script mengembalikan status HTTP ${response.status}. Periksa konfigurasi Deployment script Anda.`,
      });
    }

    // Automatically persist tested working scriptUrl on server!
    saveServerConfig({ appsScriptUrl: targetScriptUrl });

    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!parsed || parsed.status === 'error') {
      return res.status(400).json({
        success: false,
        message: parsed?.message || 'Google Apps Script tidak mengembalikan respons JSON valid. Pastikan Deployment Web App disetel akses "Siapa saja (Anyone)".',
        raw: text.substring(0, 200),
      });
    }

    const returnedId = typeof parsed.spreadsheetId === 'string' ? parsed.spreadsheetId.trim() : '';
    if (returnedId && targetSpreadsheetId && returnedId !== targetSpreadsheetId) {
      return res.status(400).json({
        success: false,
        spreadsheetId: parsed.spreadsheetId,
        spreadsheetName: parsed.spreadsheetName,
        message: `Apps Script aktif masih mengarah ke spreadsheet lain (${parsed.spreadsheetName || returnedId}), bukan spreadsheet yang dipilih. Salin Kode Apps Script Baru di menu Admin lalu Deploy > Kelola penerapan > Edit > Versi baru.`,
        raw: text.substring(0, 200),
      });
    }

    return res.json({
      success: true,
      spreadsheetId: parsed.spreadsheetId,
      spreadsheetName: parsed.spreadsheetName,
      message: `Koneksi ke Google Apps Script Web App berhasil terverifikasi (${parsed.spreadsheetName || 'Spreadsheet aktif'})! Webhook aktif dan tersimpan di server untuk semua peserta.`,
      raw: text.substring(0, 200),
    });
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return res.status(504).json({
        success: false,
        message: 'Koneksi ke Google Apps Script timeout (lebih dari 12 detik). Pastikan URL deployment valid dan dapat diakses publik.',
      });
    }
    return res.status(500).json({
      success: false,
      message: `Gagal menghubungi Google Apps Script: ${err.message || 'Network error'}`,
    });
  }
});

// API: Submit Participant Exam Result to Google Form
const GFORM_RESPONSE_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfzDkuspFeo7AeQmTmrQbhk3Mpd6mP0Wtg3m119qL8z72QT9A/formResponse';
const GFORM_ENTRY_IDS = {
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

function mapJabatanToGForm(jabatan?: string, availableOptions?: string[]): string {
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

function mapJenisTestToGForm(tipeUjian?: string, availableOptions?: string[]): string {
  const clean = (tipeUjian || '').toUpperCase().trim();
  let canonical = 'POST TEST';
  if (clean.includes('PRE')) canonical = 'PRE TEST';
  else if (clean.includes('REMEDIAL 1')) canonical = 'REMEDIAL 1';
  else if (clean.includes('REMEDIAL 2')) canonical = 'REMEDIAL 2';

  if (Array.isArray(availableOptions) && availableOptions.length > 0) {
    const match = availableOptions.find((opt) => opt.toUpperCase().trim() === canonical);
    if (match) return match;
  }
  return canonical;
}

app.post('/api/gform/submit', async (req: Request, res: Response) => {
  const { result, responseUrl, schema: clientSchema } = req.body;
  if (!result || !result.nik) {
    return res.status(400).json({ success: false, message: 'Data hasil ujian tidak lengkap.' });
  }

  try {
    const fallbackResponseUrl = serverConfig.gformUrl
      ? serverConfig.gformUrl.replace(/\/viewform.*$/, '/formResponse')
      : GFORM_RESPONSE_URL;

    const targetResponseUrl = (responseUrl && typeof responseUrl === 'string' && responseUrl.trim().startsWith('http'))
      ? responseUrl.trim()
      : fallbackResponseUrl;

    const schema: GFormSchema =
      (clientSchema && typeof clientSchema === 'object' && clientSchema.questions)
        ? clientSchema
        : serverConfig.gformSchema ||
          getKnownGFormSchema(targetResponseUrl) || {
            formUrl: targetResponseUrl,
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
            questions: GFORM_ENTRY_IDS.questions,
          };

    const fields = schema.fields || {};
    const opts = schema.options || {};
    const params = new URLSearchParams();

    params.append(fields.namaLengkap || GFORM_ENTRY_IDS.namaLengkap, result.nama || '-');
    params.append(fields.nik || GFORM_ENTRY_IDS.nik, String(result.nik || '').trim());
    params.append(fields.cabang || GFORM_ENTRY_IDS.cabang, 'SBY');
    params.append(fields.namaToko || GFORM_ENTRY_IDS.namaToko, result.namaToko || 'Training Center');
    params.append(fields.kodeToko || GFORM_ENTRY_IDS.kodeToko, result.kodeToko || 'TC');
    params.append(fields.jabatan || GFORM_ENTRY_IDS.jabatan, mapJabatanToGForm(result.jabatan, opts.jabatan));

    const dateField = fields.tanggalTest || GFORM_ENTRY_IDS.tanggalTest;
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    params.append(`${dateField}_year`, year);
    params.append(`${dateField}_month`, month);
    params.append(`${dateField}_day`, day);
    params.append(dateField, `${year}-${month}-${day}`);
    params.append(fields.jenisTest || GFORM_ENTRY_IDS.jenisTest, mapJenisTestToGForm(result.tipeUjian, opts.jenisTest));

    const ansMap = result.jawabanPerSoal || {};
    const qNums = Object.keys(schema.questions || {})
      .map((k) => Number(k))
      .filter((n) => !isNaN(n) && n > 0)
      .sort((a, b) => a - b);

    for (const q of qNums) {
      const entryKey = schema.questions[q];
      if (entryKey) {
        let rawAns = String(ansMap[q] ?? ansMap[String(q)] ?? '').toUpperCase().trim();
        if (!['A', 'B', 'C', 'D', 'E'].includes(rawAns)) {
          rawAns = 'A';
        }
        params.append(entryKey, rawAns);
      }
    }

    const response = await fetch(targetResponseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: params.toString(),
      redirect: 'follow',
    });

    return res.json({
      success: true,
      statusCode: response.status,
      message: 'Hasil ujian berhasil dikirim otomatis ke Google Form!',
    });
  } catch (err: any) {
    console.error('[Server] GForm submit error:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Gagal mengirim ke Google Form',
    });
  }
});

// API: Submit Participant Exam Result to Sheet & Local Backup
app.post('/api/sheets/submit', async (req: Request, res: Response) => {
  const { result, scriptUrl, token, spreadsheetId } = req.body;
  if (!result || !result.nik) {
    return res.status(400).json({ success: false, message: 'Data hasil ujian tidak lengkap (NIK kosong).' });
  }

  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;

  // 1. Always save in server disk backup immediately so no data is ever lost
  const current = readServerResults();
  const filtered = current.filter((r) => r.nik !== result.nik);
  const updated = [result, ...filtered];
  saveServerResults(updated);

  let deliveredToSheet = false;
  let deliveryMethod = 'backup_only';
  let deliveryError = '';

  const targetScriptUrl = resolveScriptUrl(scriptUrl);

  // 2. Try Apps Script Web App (Primary & reliable across all devices)
  if (targetScriptUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(targetScriptUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          action: 'submit_result',
          spreadsheetId: targetSpreadsheetId,
          result,
        }),
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await response.text();
      if (response.ok) {
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }

        if (json && json.status === 'success') {
          const returnedId = typeof json.spreadsheetId === 'string' ? json.spreadsheetId.trim() : '';
          if (returnedId && returnedId !== targetSpreadsheetId) {
            deliveryError = `Apps Script menulis ke spreadsheet lain (${json.spreadsheet || returnedId}), bukan ${targetSpreadsheetId}.`;
          } else if (!returnedId && targetSpreadsheetId !== DEFAULT_SPREADSHEET_ID && json.spreadsheet === 'CSCI H2 Type A') {
            deliveryError = 'Apps Script masih versi lama (menulis ke spreadsheet lama). Perbarui kode Apps Script di menu Admin > Status Google Spreadsheet.';
          } else {
            deliveredToSheet = true;
            deliveryMethod = 'apps_script';
          }
        } else if (json && json.status === 'error') {
          deliveryError = json.message || 'Google Apps Script mengembalikan error.';
        } else {
          deliveryError = 'Respons Google Apps Script tidak valid (pastikan Deployment Web App disetel akses "Siapa saja").';
        }
      } else {
        deliveryError = `HTTP ${response.status} dari Google Apps Script`;
      }
    } catch (err: any) {
      deliveryError = err.message || 'Gagal mengirim ke Apps Script';
      console.warn('[Server] Error forwarding to Apps Script:', err);
    }
  }

  // 3. Fallback: Try Google Sheets API v4 if OAuth token is available
  const authToken = token || serverConfig.googleAuthToken;
  if (!deliveredToSheet && authToken) {
    try {
      const rowValues = formatExamRow(result);
      const ok = await appendViaGoogleSheetsApi(targetSpreadsheetId, authToken, rowValues);
      if (ok) {
        deliveredToSheet = true;
        deliveryMethod = 'google_sheets_api';
        deliveryError = '';
      }
    } catch (err: any) {
      console.warn('[Server] Error appending via Sheets API:', err);
    }
  }

  if (!deliveredToSheet && !targetScriptUrl && !authToken) {
    deliveryError = 'Webhook Apps Script belum dikonfigurasi di server dan akun Google belum terhubung.';
  }

  return res.json({
    success: true,
    deliveredToSheet,
    deliveryMethod,
    deliveryError: deliveryError || undefined,
    message: deliveredToSheet
      ? 'Hasil ujian berhasil dicatat langsung ke sheet Hasil_Jawaban di Google Spreadsheet!'
      : 'Hasil ujian telah tersimpan aman di database CBT server. Siap disinkronkan ke Spreadsheet saat Webhook aktif.',
  });
});

// API: Clear All Exam Results (Reset Nilai)
app.post('/api/sheets/clear', async (req: Request, res: Response) => {
  const { scriptUrl, spreadsheetId } = req.body;
  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;

  // 1. Clear server disk backup
  saveServerResults([]);

  // 2. Clear Google Spreadsheet via Apps Script Web App if available
  let sheetCleared = false;
  let clearError = '';
  const targetScriptUrl = resolveScriptUrl(scriptUrl);
  const nipsToClear: string[] = Array.isArray(req.body.nips) ? req.body.nips.map((n: any) => String(n).trim()) : [];

  if (targetScriptUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(targetScriptUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({ action: 'clear_results', spreadsheetId: targetSpreadsheetId }),
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (response.ok) {
        try {
          const json = await response.json();
          if (json.status === 'success') {
            sheetCleared = true;
          } else if (json.message) {
            clearError = json.message;
          }
        } catch {
          // not json
        }
      }
    } catch (err: any) {
      clearError = err.message || 'Gagal menghapus via Apps Script';
      console.warn('[Server] Error calling clear_results on Apps Script:', err);
    }

    // Fallback: If clear_results failed (e.g. ReferenceError in deployed script),
    // retrieve all existing rows in Hasil_Jawaban and delete them row-by-row via delete_result!
    if (!sheetCleared) {
      try {
        console.log('[Server] Attempting fallback deletion via delete_result...');
        const uniqueNips = new Set<string>(nipsToClear.filter(Boolean));

        // Query current Hasil_Jawaban via GViz to find any existing NIPs in the sheet
        try {
          const gvizRes = await fetch(
            `https://docs.google.com/spreadsheets/d/${targetSpreadsheetId}/gviz/tq?tqx=out:json&sheet=Hasil_Jawaban`,
            { signal: AbortSignal.timeout(6000) }
          );
          if (gvizRes.ok) {
            const raw = await gvizRes.text();
            const start = raw.indexOf('{');
            const end = raw.lastIndexOf('}');
            if (start > -1 && end > -1) {
              const data = JSON.parse(raw.substring(start, end + 1));
              const rows = data?.table?.rows || [];
              rows.forEach((r: any) => {
                if (r?.c) {
                  // Usually column 1 (B) is NIP
                  const nipVal = r.c[1]?.v || r.c[1]?.f;
                  if (nipVal && String(nipVal).trim() && String(nipVal).toUpperCase() !== 'NIP' && String(nipVal).toUpperCase() !== 'NIK') {
                    uniqueNips.add(String(nipVal).trim());
                  }
                }
              });
            }
          }
        } catch (gvizErr) {
          console.warn('[Server] GViz query during clear fallback:', gvizErr);
        }

        if (uniqueNips.size > 0) {
          console.log(`[Server] Deleting ${uniqueNips.size} rows from sheet Hasil_Jawaban via delete_result...`);
          for (const nip of uniqueNips) {
            try {
              await fetch(targetScriptUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'delete_result', spreadsheetId: targetSpreadsheetId, nik: nip }),
                redirect: 'follow',
                signal: AbortSignal.timeout(8000),
              });
            } catch (delErr) {
              console.warn(`[Server] Error deleting NIP ${nip}:`, delErr);
            }
          }
        }

        // Re-initialize header to ensure row 1 is clean
        await fetch(targetScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'init_header', spreadsheetId: targetSpreadsheetId }),
          redirect: 'follow',
          signal: AbortSignal.timeout(8000),
        });

        sheetCleared = true;
        clearError = '';
      } catch (fbErr: any) {
        console.warn('[Server] Error during fallback deletion:', fbErr);
        clearError = fbErr.message || 'Gagal menghapus baris spreadsheet';
      }
    }
  }

  return res.json({
    success: true,
    sheetCleared,
    clearError: clearError || undefined,
    message: sheetCleared
      ? 'Seluruh nilai & hasil ujian berhasil dihapus dari sheet Hasil_Jawaban di Google Spreadsheet dan sistem aplikasi!'
      : 'Seluruh nilai ujian berhasil direset ke 0 di sistem web. Untuk membersihkan baris di Google Spreadsheet secara otomatis, pastikan Webhook Apps Script aktif terhubung.',
  });
});

// API: Initialize or Update Hasil_Jawaban Headers (A1:AS1 - Soal 1 s/d 30+)
app.post('/api/sheets/init-header', async (req: Request, res: Response) => {
  const { scriptUrl, spreadsheetId } = req.body;
  const targetScriptUrl = resolveScriptUrl(scriptUrl);
  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;

  if (!targetScriptUrl) {
    return res.status(400).json({ success: false, message: 'URL Apps Script belum disetel di server.' });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(targetScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'init_header', spreadsheetId: targetSpreadsheetId }),
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      let msg = 'Header kolom Hasil_Jawaban (Soal 1 s/d 30) berhasil diperbarui di Google Spreadsheet!';
      try {
        const json = await response.json();
        if (json.status === 'error') {
          return res.status(400).json({ success: false, message: json.message || 'Gagal update header' });
        }
        if (json.message) msg = json.message;
      } catch {}
      return res.json({ success: true, message: msg });
    }
    return res.status(response.status).json({ success: false, message: `Apps Script return status ${response.status}` });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message || 'Gagal update header' });
  }
});

// API: Bulk Push Results to Google Spreadsheet
app.post('/api/sheets/bulk-submit', async (req: Request, res: Response) => {
  const { results, scriptUrl, token, spreadsheetId } = req.body;
  if (!Array.isArray(results) || results.length === 0) {
    return res.status(400).json({ success: false, message: 'Tidak ada data nilai ujian untuk dikirim.' });
  }

  const targetSpreadsheetId =
    typeof spreadsheetId === 'string' && spreadsheetId.trim()
      ? spreadsheetId.trim()
      : serverConfig.spreadsheetId || DEFAULT_SPREADSHEET_ID;

  const targetScriptUrl = resolveScriptUrl(scriptUrl);
  let bulkError = '';

  // 1. Try Apps Script bulk submit
  if (targetScriptUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);

      const response = await fetch(targetScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'bulk_submit',
          spreadsheetId: targetSpreadsheetId,
          results,
        }),
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await response.text();
      if (response.ok) {
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }

        if (json && json.status === 'success') {
          const returnedId = typeof json.spreadsheetId === 'string' ? json.spreadsheetId.trim() : '';
          if (returnedId && returnedId !== targetSpreadsheetId) {
            bulkError = `Apps Script menulis ke spreadsheet lain (${json.spreadsheet || returnedId}), bukan ${targetSpreadsheetId}.`;
          } else if (!returnedId && targetSpreadsheetId !== DEFAULT_SPREADSHEET_ID) {
            bulkError = 'Apps Script masih versi lama. Perbarui kode Apps Script di menu Admin > Status Google Spreadsheet.';
          } else {
            return res.json({
              success: true,
              count: results.length,
              message: `Berhasil mengirim ${results.length} hasil ujian ke sheet Hasil_Jawaban di Google Spreadsheet!`,
            });
          }
        } else if (json && json.status === 'error') {
          bulkError = json.message || 'Apps Script mengembalikan error saat bulk submit.';
        } else {
          bulkError = 'Respons Google Apps Script tidak valid.';
        }
      } else {
        bulkError = `HTTP ${response.status} dari Google Apps Script`;
      }
    } catch (err: any) {
      bulkError = err.message || 'Gagal menghubungi Apps Script';
      console.warn('[Server] Error bulk submitting via Apps Script:', err);
    }
  }

  // 2. Try Sheets API bulk append if token available
  const authToken = token || serverConfig.googleAuthToken;
  if (authToken) {
    try {
      const rows = results.map(formatExamRow);
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(targetSpreadsheetId)}/values/Hasil_Jawaban!A:append?valueInputOption=USER_ENTERED`;
      const resApi = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          range: 'Hasil_Jawaban!A1',
          majorDimension: 'ROWS',
          values: rows,
        }),
      });
      if (resApi.ok) {
        return res.json({
          success: true,
          count: results.length,
          message: `Berhasil mengirim ${results.length} hasil ujian ke sheet Hasil_Jawaban via Google Sheets API!`,
        });
      }
    } catch (err: any) {
      console.warn('[Server] Error bulk appending via Sheets API:', err);
    }
  }

  return res.status(400).json({
    success: false,
    message: bulkError || 'Gagal mengirim data. Pastikan Webhook Apps Script aktif atau Hubungkan Akun Google di tab Spreadsheet.',
  });
});

// Launch server with Vite in dev or static files in prod
async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      const url = req.originalUrl;
      try {
        let template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start();
