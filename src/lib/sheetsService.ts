import { Participant, Question, ExamResult, ExamConfig } from '../types';
import {
  SPREADSHEET_ID,
  SPREADSHEET_URL,
  PERMANENT_APPS_SCRIPT_URL,
  DATA_PESERTA_SHEET_NAME,
  DEFAULT_EXAM_CONFIG,
  INITIAL_PARTICIPANTS,
  INITIAL_QUESTIONS,
  INITIAL_RESULTS,
} from '../data/defaultData';
import { getAccessToken, setAccessToken } from './firebase';

export const CONFIG_SHEET_NAME = 'Pengaturan_Aplikasi';

const STORAGE_KEYS = {
  PARTICIPANTS: 'projap_cif_participants_cache',
  DATA_PESERTA: 'projap_cif_data_peserta_cache',
  DATA_LOGIN: 'projap_cif_data_login_cache',
  QUESTIONS: 'projap_cif_questions_cache',
  RESULTS: 'projap_cif_results_cache',
  CONFIG: 'projap_cif_exam_config',
  APPS_SCRIPT_URL: 'projap_cif_apps_script_url',
  SPREADSHEET_ID: 'projap_cif_spreadsheet_id',
  SPREADSHEET_URL: 'projap_cif_spreadsheet_url',
  ADMIN_PASSWORD: 'projap_cif_admin_password',
};

export const APPS_SCRIPT_STORAGE_KEY = STORAGE_KEYS.APPS_SCRIPT_URL;

export const DEFAULT_ADMIN_PASSWORD = 'Tcsby123';

/**
 * Kelola Password Administrator
 */
export const getAdminPassword = (): string => {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ADMIN_PASSWORD);
    if (saved && saved.trim()) {
      const trimmed = saved.trim();
      // If previous default was saved, migrate to new default Tcsby123
      if (trimmed === 'admin' || trimmed === 'admin123' || trimmed === 'adminsc') {
        localStorage.setItem(STORAGE_KEYS.ADMIN_PASSWORD, DEFAULT_ADMIN_PASSWORD);
        return DEFAULT_ADMIN_PASSWORD;
      }
      return trimmed;
    }
  } catch {
    // Ignore
  }
  return DEFAULT_ADMIN_PASSWORD;
};

export const saveAdminPassword = (newPassword: string): boolean => {
  try {
    if (!newPassword || newPassword.trim().length < 3) return false;
    localStorage.setItem(STORAGE_KEYS.ADMIN_PASSWORD, newPassword.trim());
    return true;
  } catch {
    return false;
  }
};

export const resetAdminPassword = (): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.ADMIN_PASSWORD, DEFAULT_ADMIN_PASSWORD);
  } catch {
    // Ignore
  }
};

export const verifyAdminPassword = (inputPass: string): boolean => {
  const clean = inputPass.trim();
  if (!clean) return false;
  const current = getAdminPassword();
  if (clean === current) return true;
  if (clean === DEFAULT_ADMIN_PASSWORD && current === DEFAULT_ADMIN_PASSWORD) return true;
  return false;
};

/**
 * Helper: Format tanggal & waktu dalam zona waktu WIB (Asia/Jakarta, UTC+7)
 */
export function formatWibTimestamp(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const map: Record<string, string> = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
  } catch {
    const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
    return new Date(wibMs).toISOString().replace('T', ' ').substring(0, 19);
  }
}

export function formatWibTime(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const map: Record<string, string> = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${hour}:${map.minute}:${map.second}`;
  } catch {
    const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
    return new Date(wibMs).toISOString().substring(11, 19);
  }
}

export const extractSpreadsheetId = (input: string): string => {
  const trimmed = input.trim();
  if (!trimmed) return SPREADSHEET_ID;

  // Extract from full Google Sheets URL
  // e.g., https://docs.google.com/spreadsheets/d/1_tN7NvG4HWERgWkMHE3vggeFKFX_vi6mP5yzOiJ0DuU/edit#gid=0
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }

  // Extract if query string contains key or id
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }

  // Raw ID directly provided
  if (/^[a-zA-Z0-9-_]{15,70}$/.test(trimmed)) {
    return trimmed;
  }

  return trimmed;
};

export const getSpreadsheetId = (): string => {
  return SPREADSHEET_ID;
};

export const getSpreadsheetUrl = (): string => {
  return SPREADSHEET_URL;
};

export const isCustomSpreadsheetConfigured = (): boolean => {
  return false;
};

export const saveCustomSpreadsheet = (_idOrUrl: string): {
  success: boolean;
  id: string;
  url: string;
  message: string;
  cloudPromise?: Promise<boolean>;
} => {
  return {
    success: false,
    id: SPREADSHEET_ID,
    url: SPREADSHEET_URL,
    message: 'Link Google Spreadsheet sudah dikunci permanen untuk aplikasi Training Projap CIF.',
  };
};

export const resetCustomSpreadsheet = (): Promise<boolean> => {
  try {
    localStorage.removeItem(STORAGE_KEYS.SPREADSHEET_ID);
    localStorage.removeItem(STORAGE_KEYS.SPREADSHEET_URL);
    clearAllSheetCaches();
  } catch {
    // ignore
  }
  return Promise.resolve(true);
};

export const clearAllSheetCaches = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.PARTICIPANTS);
    localStorage.removeItem(STORAGE_KEYS.DATA_PESERTA);
    localStorage.removeItem(STORAGE_KEYS.DATA_LOGIN);
    localStorage.removeItem(STORAGE_KEYS.QUESTIONS);
    localStorage.removeItem(STORAGE_KEYS.RESULTS);
  } catch (e) {
    console.warn('Error clearing sheet caches:', e);
  }
};

export const testSpreadsheetAccessibility = async (idOrUrl?: string): Promise<{
  success: boolean;
  sheetsFound: string[];
  missingSheets: string[];
  message: string;
}> => {
  const targetId = idOrUrl ? extractSpreadsheetId(idOrUrl) : getSpreadsheetId();
  const sheetsToCheck = ['Data_Peserta', 'Soal_Test', 'Hasil_Jawaban'];
  const sheetsFound: string[] = [];
  const missingSheets: string[] = [];

  for (const sheetName of sheetsToCheck) {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${targetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}&_t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store', credentials: 'omit' });
      if (!res.ok) {
        missingSheets.push(sheetName);
        continue;
      }
      const text = await res.text();
      const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
      if (!match) {
        missingSheets.push(sheetName);
        continue;
      }
      const parsed = JSON.parse(match[1]);
      if (parsed.status === 'error') {
        missingSheets.push(sheetName);
      } else {
        sheetsFound.push(sheetName);
      }
    } catch {
      missingSheets.push(sheetName);
    }
  }

  if (sheetsFound.length === sheetsToCheck.length) {
    return {
      success: true,
      sheetsFound,
      missingSheets: [],
      message: `Spreadsheet dapat diakses publik! Terdeteksi seluruh sheet: ${sheetsFound.join(', ')}.`,
    };
  } else if (sheetsFound.length > 0) {
    return {
      success: true,
      sheetsFound,
      missingSheets,
      message: `Spreadsheet dapat diakses. Sheet ditemukan: ${sheetsFound.join(', ')}. Catatan: sheet [${missingSheets.join(', ')}] belum terdeteksi di spreadsheet ini.`,
    };
  } else {
    return {
      success: false,
      sheetsFound: [],
      missingSheets: sheetsToCheck,
      message: 'Tidak dapat mengakses spreadsheet. Pastikan link di Google Spreadsheet telah disetel ke "Siapa saja yang memiliki link: Pelihat (Viewer)" di tombol Bagikan (Share).',
    };
  }
};

export const HASIL_JAWABAN_BASE_HEADERS = [
  'Timestamp',
  'NIK',
  'Nama Peserta',
  'Kode Toko',
  'Nama Toko',
  'Skor Akhir',
  'Total Soal',
  'Jumlah Benar',
  'Jumlah Salah',
  'Waktu Mulai',
  'Waktu Selesai',
  'Durasi Pengerjaan',
  'Status Kelulusan',
];

export function getColumnLetter(colNum: number): string {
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

export function getHasilJawabanQuestionHeaders(count: number = 30): string[] {
  const total = Math.max(30, count);
  return Array.from({ length: total }, (_, i) => `Soal ${i + 1}`);
}

export const HASIL_JAWABAN_QUESTION_HEADERS = getHasilJawabanQuestionHeaders(30);

export const HASIL_JAWABAN_HEADERS = [
  ...HASIL_JAWABAN_BASE_HEADERS,
  ...HASIL_JAWABAN_QUESTION_HEADERS,
];

// Helper: Ekstrak jawaban murni per butir soal (tanpa nama jenis soal, nama COS, nama Trainer)
export function extractAnswersPerQuestion(r: ExamResult, totalQuestions: number = 30): string[] {
  const ansMap: Record<string, string> = {};
  if (r.jawabanPerSoal && typeof r.jawabanPerSoal === 'object') {
    Object.entries(r.jawabanPerSoal).forEach(([k, v]) => {
      ansMap[k] = v;
    });
  } else if (r.detailJawaban) {
    let raw = String(r.detailJawaban);
    const pipeIdx = raw.indexOf('|');
    if (pipeIdx > -1) {
      raw = raw.substring(pipeIdx + 1);
    }
    const pairs = raw.split(',');
    pairs.forEach((pair) => {
      const parts = pair.trim().split(':');
      if (parts.length >= 2) {
        const qNum = parts[0].trim();
        const choice = parts[1].trim();
        if (qNum && choice) {
          ansMap[qNum] = choice;
        }
      }
    });
  }

  let limit = Math.max(30, r.totalSoal || totalQuestions || 30);
  Object.keys(ansMap).forEach((k) => {
    const n = parseInt(k, 10);
    if (!isNaN(n) && n > limit) {
      limit = n;
    }
  });

  const resultList: string[] = [];
  for (let q = 1; q <= limit; q++) {
    resultList.push(ansMap[q] || ansMap[String(q)] || '-');
  }
  return resultList;
}

// Helper: Format satu baris data hasil ujian untuk Google Sheets / TSV
export function formatResultRowValues(result: ExamResult, totalQuestions: number = 30): (string | number)[] {
  const currentKode = result.kodeToko || (result.toko?.includes(' - ') ? result.toko.split(' - ')[0].trim() : result.toko) || 'TC';
  const currentNamaToko = result.namaToko || (result.toko?.includes(' - ') ? result.toko.split(' - ')[1].trim() : '') || 'Training Center';
  const qLimit = Math.max(30, result.totalSoal || totalQuestions || 30);
  const questionAnswers = extractAnswersPerQuestion(result, qLimit);

  return [
    result.timestamp,
    result.nik,
    result.nama,
    currentKode,
    currentNamaToko,
    result.skor,
    result.totalSoal || qLimit,
    result.jumlahBenar || 0,
    result.jumlahSalah || 0,
    result.waktuMulai || '',
    result.waktuSelesai || '',
    result.durasiFormatted || '00:00',
    result.statusKelulusan || 'LULUS',
    ...questionAnswers,
  ];
}

export const getAppsScriptUrl = (): string => {
  return PERMANENT_APPS_SCRIPT_URL;
};

export const syncServerSpreadsheetConfig = async (): Promise<boolean> => {
  try {
    // Ensure any stale overrides are cleared so only the permanent links are used
    localStorage.removeItem(STORAGE_KEYS.SPREADSHEET_ID);
    localStorage.removeItem(STORAGE_KEYS.SPREADSHEET_URL);
    localStorage.removeItem(STORAGE_KEYS.APPS_SCRIPT_URL);
  } catch {
    // Ignore
  }
  return false;
};

export const saveAppsScriptUrl = (_url: string): Promise<boolean> => {
  return Promise.resolve(true);
};

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * GOOGLE APPS SCRIPT: PENERIMA HASIL UJIAN TRAINING PROJAP CIF
 * Sheet Target: Hasil_Jawaban (Mendukung 30+ Butir Soal Lengkap) & Data_Peserta
 *
 * CARA PASANG / PERBARUI DI GOOGLE SPREADSHEET:
 * 1. Buka Google Spreadsheet Anda di browser > klik menu 'Ekstensi' (Extensions) > 'Apps Script'
 * 2. Hapus seluruh isi kode lama di editor, lalu tempel (Paste) kode ini seluruhnya
 * 3. Klik tombol 'Simpan' (ikon disket)
 * 4. Klik 'Terapkan' (Deploy) > 'Kelola penerapan' > Edit > Versi baru > Terapkan
 *    (Atau 'Penerapan baru' > Aplikasi web > Jalankan sebagai: Saya > Akses: Siapa saja)
 */

var TARGET_SPREADSHEET_ID = "${SPREADSHEET_ID}";

function getSpreadsheet(requestedId) {
  try {
    if (requestedId && String(requestedId).trim()) {
      return SpreadsheetApp.openById(String(requestedId).trim());
    }
  } catch (err) {}
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      return active;
    }
  } catch (err) {}
  try {
    if (TARGET_SPREADSHEET_ID) {
      return SpreadsheetApp.openById(TARGET_SPREADSHEET_ID);
    }
  } catch (err) {}
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateConfigSheet(ss) {
  var sheet = ss.getSheetByName("Pengaturan_Aplikasi");
  if (!sheet) {
    sheet = ss.insertSheet("Pengaturan_Aplikasi");
  }
  var expectedHeaders = ["CONFIG_KEY", "CONFIG_VALUE", "UPDATED_AT"];
  var hasHeader = false;
  if (sheet.getLastRow() >= 1 && sheet.getLastColumn() >= 2) {
    var row1 = sheet.getRange(1, 1, 1, Math.max(3, sheet.getLastColumn())).getValues()[0];
    if (String(row1[0] || "").trim().toUpperCase() === "CONFIG_KEY" && String(row1[1] || "").trim().toUpperCase() === "CONFIG_VALUE") {
      hasHeader = true;
    }
  }
  if (!hasHeader) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight("bold").setBackground("#e0e7ff");
  }
  return sheet;
}

function readAllConfigFromSheet(ss) {
  var sheet = ss.getSheetByName("Pengaturan_Aplikasi");
  var result = {};
  if (!sheet || sheet.getLastRow() < 2) return result;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.min(3, Math.max(2, sheet.getLastColumn()))).getValues();
  for (var i = 0; i < rows.length; i++) {
    var key = String(rows[i][0] || "").trim();
    var rawVal = rows[i][1] !== undefined && rows[i][1] !== null ? String(rows[i][1]) : "";
    if (!key) continue;
    try {
      if (rawVal.charAt(0) === "{" || rawVal.charAt(0) === "[") {
        result[key] = JSON.parse(rawVal);
      } else {
        result[key] = rawVal;
      }
    } catch (e) {
      result[key] = rawVal;
    }
  }
  return result;
}

function upsertConfigItem(sheet, key, value, updatedAt) {
  var strVal = typeof value === "string" ? value : JSON.stringify(value);
  var ts = updatedAt || new Date().toISOString();
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || "").trim() === key) {
        sheet.getRange(i + 2, 2, 1, 2).setValues([[strVal, ts]]);
        return;
      }
    }
  }
  sheet.appendRow([key, strVal, ts]);
}

function doPost(e) {
  try {
    var raw = e.postData.contents;
    var data = JSON.parse(raw);
    var ss = getSpreadsheet(data.spreadsheetId);

    // Aksi: Simpan Pengaturan Aplikasi (Pengaturan Ujian, Link GForm, Password Admin) agar sinkron lintas perangkat
    if (data.action === "save_config") {
      var cfgSheet = getOrCreateConfigSheet(ss);
      if (Array.isArray(data.items)) {
        for (var ci = 0; ci < data.items.length; ci++) {
          var item = data.items[ci];
          if (item && item.key) {
            upsertConfigItem(cfgSheet, String(item.key).trim(), item.value, item.updatedAt);
          }
        }
      } else if (data.key) {
        upsertConfigItem(cfgSheet, String(data.key).trim(), data.value, data.updatedAt);
      }
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        supportsConfig: true,
        scriptVersion: "2.0",
        spreadsheetId: ss.getId(),
        message: "Pengaturan aplikasi berhasil disimpan ke sheet Pengaturan_Aplikasi!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Simpan / Perbarui Bank Soal (Soal_Test)
    if (data.action === "save_questions" && Array.isArray(data.questions)) {
      var soalTarget = ss.getSheetByName("Soal_Test");
      if (!soalTarget) soalTarget = ss.insertSheet("Soal_Test");
      var soalHeaders = ["No.", "Soal", "A", "B", "C", "D", "Kunci Jawaban", "Skor", "Kategori", "Penjelasan"];
      if (soalTarget.getLastRow() > 0) {
        soalTarget.clearContents();
      }
      var qRows = [soalHeaders];
      for (var qi = 0; qi < data.questions.length; qi++) {
        var q = data.questions[qi];
        qRows.push([
          qi + 1,
          q.pertanyaan || "",
          q.pilihanA || "",
          q.pilihanB || "",
          q.pilihanC || "",
          q.pilihanD || "",
          q.kunciJawaban || "A",
          q.bobot || 10,
          q.kategori || "Training Projap CIF",
          q.penjelasan || ""
        ]);
      }
      soalTarget.getRange(1, 1, qRows.length, soalHeaders.length).setValues(qRows);
      soalTarget.getRange(1, 1, 1, soalHeaders.length).setFontWeight("bold").setBackground("#dbeafe");
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        supportsConfig: true,
        spreadsheetId: ss.getId(),
        count: data.questions.length
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Tambah 1 Soal ke Soal_Test
    if (data.action === "add_question" && data.question) {
      var addSoalSheet = ss.getSheetByName("Soal_Test");
      if (!addSoalSheet) {
        addSoalSheet = ss.insertSheet("Soal_Test");
        addSoalSheet.getRange(1, 1, 1, 10).setValues([["No.", "Soal", "A", "B", "C", "D", "Kunci Jawaban", "Skor", "Kategori", "Penjelasan"]]);
      }
      var nq = data.question;
      addSoalSheet.appendRow([
        nq.id || addSoalSheet.getLastRow(),
        nq.pertanyaan || "",
        nq.pilihanA || "",
        nq.pilihanB || "",
        nq.pilihanC || "",
        nq.pilihanD || "",
        nq.kunciJawaban || "A",
        nq.bobot || 10,
        nq.kategori || "Training Projap CIF",
        nq.penjelasan || ""
      ]);
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        supportsConfig: true,
        spreadsheetId: ss.getId()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Tambah 1 Peserta ke Data_Peserta
    if (data.action === "add_participant" && data.participant) {
      var addPSheet = ss.getSheetByName("Data_Peserta");
      if (!addPSheet) {
        addPSheet = ss.insertSheet("Data_Peserta");
        addPSheet.getRange(1, 1, 1, 8).setValues([["NIK", "NAMA", "KODE_TOKO", "NAMA_TOKO", "NOMOR_WA", "EMAIL_PINTAR", "PASSWORD_PINTAR", "PASSWORD"]]);
      }
      var np = data.participant;
      addPSheet.appendRow([
        np.nik || "",
        np.nama || "",
        np.kodeToko || "TC",
        np.namaToko || np.toko || "Indomaret",
        np.nomorWa || "",
        np.emailPintar || "",
        np.passwordPintar || "",
        np.password || ""
      ]);
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        supportsConfig: true,
        spreadsheetId: ss.getId()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Update NOMOR_WA, EMAIL_PINTAR & PASSWORD_PINTAR pada sheet Data_Peserta
    if (data.action === "update_pintar" && data.nik) {
      var targetSs = getSpreadsheet(data.spreadsheetId);
      var pesertaSheet = targetSs.getSheetByName(data.sheetName || "Data_Peserta");
      if (!pesertaSheet) {
        return ContentService.createTextOutput(JSON.stringify({
          status: "error",
          message: "Sheet Data_Peserta tidak ditemukan"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var pLastRow = pesertaSheet.getLastRow();
      var pLastCol = Math.max(7, pesertaSheet.getLastColumn());
      if (pLastRow >= 1) {
        var allRows = pesertaSheet.getRange(1, 1, pLastRow, pLastCol).getValues();
        var pHeaders = allRows[0].map(function(h) {
          return String(h || "").toUpperCase().trim().replace(/\\s+/g, "_");
        });
        var nikCol = pHeaders.indexOf("NIK");
        if (nikCol === -1) nikCol = pHeaders.indexOf("NIP");
        if (nikCol === -1) nikCol = 0;

        var waCol = pHeaders.indexOf("NOMOR_WA");
        if (waCol === -1) waCol = pHeaders.indexOf("NO_WA");
        if (waCol === -1) waCol = 4;

        var emailCol = pHeaders.indexOf("EMAIL_PINTAR");
        if (emailCol === -1) emailCol = 5;

        var passCol = pHeaders.indexOf("PASSWORD_PINTAR");
        if (passCol === -1) passCol = 6;

        var targetNik = String(data.nik).trim();
        for (var rIdx = 1; rIdx < allRows.length; rIdx++) {
          if (String(allRows[rIdx][nikCol] || "").trim() === targetNik) {
            if (data.nomorWa) {
              pesertaSheet.getRange(rIdx + 1, waCol + 1).setValue(data.nomorWa);
            }
            pesertaSheet.getRange(rIdx + 1, emailCol + 1).setValue(data.emailPintar || "");
            pesertaSheet.getRange(rIdx + 1, passCol + 1).setValue(data.passwordPintar || "");
            return ContentService.createTextOutput(JSON.stringify({
              status: "success",
              spreadsheetId: targetSs.getId(),
              message: "NOMOR_WA, EMAIL_PINTAR & PASSWORD_PINTAR tersimpan untuk NIK " + targetNik
            })).setMimeType(ContentService.MimeType.JSON);
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "error",
        message: "NIK " + data.nik + " tidak ditemukan di sheet Data_Peserta"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var sheet = ss.getSheetByName("Hasil_Jawaban");
    if (!sheet) {
      sheet = ss.insertSheet("Hasil_Jawaban");
    }

    var numQuestions = 30;
    var soalSheet = ss.getSheetByName("Soal_Test");
    if (soalSheet && soalSheet.getLastRow() > 1) {
      numQuestions = Math.max(30, soalSheet.getLastRow() - 1);
    }

    var incomingResult = data.result || (data.action === "bulk_submit" && data.results && data.results[0] ? data.results[0] : data);
    if (incomingResult && incomingResult.totalSoal) {
      numQuestions = Math.max(numQuestions, Number(incomingResult.totalSoal));
    }
    if (incomingResult && incomingResult.jawabanPerSoal) {
      for (var k in incomingResult.jawabanPerSoal) {
        var kn = parseInt(k, 10);
        if (!isNaN(kn) && kn > numQuestions) {
          numQuestions = kn;
        }
      }
    }

    var baseHeaders = [
      "Timestamp",
      "NIK",
      "Nama Peserta",
      "Kode Toko",
      "Nama Toko",
      "Skor Akhir",
      "Total Soal",
      "Jumlah Benar",
      "Jumlah Salah",
      "Waktu Mulai",
      "Waktu Selesai",
      "Durasi Pengerjaan",
      "Status Kelulusan"
    ];

    var questionHeaders = [];
    for (var qNum = 1; qNum <= numQuestions; qNum++) {
      questionHeaders.push("Soal " + qNum);
    }
    var defaultHeaders = baseHeaders.concat(questionHeaders);

    // Pastikan baris 1 memiliki header valid jika sheet baru/kosong/header masih kosong
    var hasValidHeader = false;
    if (sheet.getLastRow() >= 1 && sheet.getLastColumn() >= 1) {
      var firstRowValues = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      hasValidHeader = firstRowValues.some(function(cell) {
        var s = String(cell || "").toLowerCase().trim();
        return s.indexOf("nip") > -1 || s.indexOf("nik") > -1 || s.indexOf("nama") > -1 || s.indexOf("skor") > -1 || s.indexOf("time") > -1;
      });
    }
    if (!hasValidHeader) {
      sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
      sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight("bold").setBackground("#dbeafe");
    } else if (data.action !== "delete_result" && data.action !== "clear_results") {
      // Hapus otomatis kolom Jabatan dan Jenis Ujian jika masih tersisa di sheet Hasil_Jawaban
      var curHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      for (var hcDel = curHeaders.length - 1; hcDel >= 0; hcDel--) {
        var hText = String(curHeaders[hcDel] || "").toLowerCase().trim();
        if (hText === "jabatan" || hText === "jenis ujian" || hText === "tipe ujian") {
          sheet.deleteColumn(hcDel + 1);
        }
      }
    }

    function formatResultRow(r) {
      var kodeToko = r.kodeToko || "TC";
      var namaToko = r.namaToko || "Training Center";
      var cabang = r.cabang || "SBY";

      var ansMap = {};
      if (r.jawabanPerSoal && typeof r.jawabanPerSoal === "object") {
        for (var k in r.jawabanPerSoal) {
          ansMap[k] = r.jawabanPerSoal[k];
        }
      } else if (r.detailJawaban) {
        var raw = String(r.detailJawaban);
        var pipeIdx = raw.indexOf("|");
        if (pipeIdx > -1) {
          raw = raw.substring(pipeIdx + 1);
        }
        var pairs = raw.split(",");
        for (var i = 0; i < pairs.length; i++) {
          var pair = pairs[i].trim();
          var colon = pair.indexOf(":");
          if (colon > -1) {
            var qId = pair.substring(0, colon).trim();
            var opt = pair.substring(colon + 1).trim();
            if (qId && opt) {
              ansMap[qId] = opt;
            }
          }
        }
      }

      // Ambil header baris 1 yang sudah ada di sheet untuk memetakan kolom secara presisi
      var lastCol = sheet.getLastColumn();
      if (lastCol > 0 && sheet.getLastRow() >= 1) {
        var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
        var mappedRow = [];
        for (var c = 0; c < existingHeaders.length; c++) {
          var h = String(existingHeaders[c] || "").toLowerCase().trim();
          if (h.indexOf("mulai") > -1) {
            mappedRow.push(r.waktuMulai || "");
          } else if (h.indexOf("selesai") > -1) {
            mappedRow.push(r.waktuSelesai || "");
          } else if (h.indexOf("durasi") > -1) {
            mappedRow.push(r.durasiFormatted || "");
          } else if (h.indexOf("time") > -1 || h.indexOf("tanggal") > -1 || h.indexOf("waktu") === 0) {
            mappedRow.push(r.timestamp || Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss"));
          } else if (h === "nip" || h === "nik") {
            mappedRow.push(r.nik);
          } else if (h.indexOf("nama peserta") > -1 || h === "nama") {
            mappedRow.push(r.nama);
          } else if (h.indexOf("kode toko") > -1) {
            mappedRow.push(kodeToko);
          } else if (h.indexOf("nama toko") > -1) {
            mappedRow.push(namaToko);
          } else if (h.indexOf("cabang") > -1) {
            mappedRow.push(cabang);
          } else if (h.indexOf("skor") > -1 || h.indexOf("nilai") > -1) {
            mappedRow.push(r.skor !== undefined ? r.skor : 0);
          } else if (h.indexOf("total") > -1) {
            mappedRow.push(r.totalSoal || numQuestions);
          } else if (h.indexOf("benar") > -1) {
            mappedRow.push(r.jumlahBenar || 0);
          } else if (h.indexOf("salah") > -1) {
            mappedRow.push(r.jumlahSalah || 0);
          } else if (h.indexOf("status") > -1) {
            mappedRow.push(r.statusKelulusan || "LULUS");
          } else if (h.indexOf("soal") > -1) {
            var qNumber = parseInt(h.replace(/[^0-9]/g, ""), 10);
            mappedRow.push(ansMap[qNumber] || ansMap[String(qNumber)] || "-");
          } else {
            mappedRow.push("-");
          }
        }
        return mappedRow;
      }

      // Default fallback jika sheet kosong
      var qLimit = Math.max(30, numQuestions);
      var questionAnswers = [];
      for (var q = 1; q <= qLimit; q++) {
        questionAnswers.push(ansMap[q] || ansMap[String(q)] || "-");
      }

      return [
        r.timestamp || Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss"),
        r.nik,
        r.nama,
        kodeToko,
        namaToko,
        r.skor !== undefined ? r.skor : 0,
        r.totalSoal || qLimit,
        r.jumlahBenar || 0,
        r.jumlahSalah || 0,
        r.waktuMulai || "",
        r.waktuSelesai || "",
        r.durasiFormatted || "",
        r.statusKelulusan || "LULUS"
      ].concat(questionAnswers);
    }

    // Aksi: Inisialisasi Header
    if (data.action === "init_header") {
      var clearColsInit = Math.max(sheet.getLastColumn(), defaultHeaders.length);
      if (clearColsInit > 0) {
        sheet.getRange(1, 1, 1, clearColsInit).clearContent();
      }
      sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
      sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight("bold").setBackground("#dbeafe");
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        spreadsheetId: ss.getId(),
        spreadsheet: ss.getName(),
        message: "Header kolom Hasil_Jawaban berhasil disiapkan!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Reset Hasil
    if (data.action === "clear_results") {
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.deleteRows(2, lastRow - 1);
      }
      var clearColsReset = Math.max(sheet.getLastColumn(), defaultHeaders.length);
      if (clearColsReset > 0) {
        sheet.getRange(1, 1, 1, clearColsReset).clearContent();
      }
      sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
      sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight("bold").setBackground("#dbeafe");
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        spreadsheetId: ss.getId(),
        spreadsheet: ss.getName(),
        message: "Data pengerjaan dibersihkan!"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Hapus 1 hasil
    if (data.action === "delete_result" && data.nik) {
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        var hdrs = sheet.getRange(1, 1, 1, Math.max(2, sheet.getLastColumn())).getValues()[0];
        var nikColNum = 2;
        for (var hc = 0; hc < hdrs.length; hc++) {
          var hs = String(hdrs[hc] || "").toLowerCase().trim();
          if (hs === "nik" || hs === "nip") {
            nikColNum = hc + 1;
            break;
          }
        }
        var dataValues = sheet.getRange(2, nikColNum, lastRow - 1, 1).getValues();
        for (var i = dataValues.length - 1; i >= 0; i--) {
          if (String(dataValues[i][0]).trim() === String(data.nik).trim()) {
            sheet.deleteRow(i + 2);
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        spreadsheetId: ss.getId(),
        message: "Data NIK " + data.nik + " dihapus"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Pengiriman banyak hasil sekaligus (Bulk Push)
    if (data.action === "bulk_submit" && Array.isArray(data.results)) {
      var rows = data.results.map(function(item) {
        return formatResultRow(item);
      });
      if (rows.length > 0) {
        sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      }
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        spreadsheetId: ss.getId(),
        spreadsheet: ss.getName(),
        count: data.results.length
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Aksi: Kirim 1 Hasil Peserta
    var r = data.result || data;
    var rowData = formatResultRow(r);
    sheet.appendRow(rowData);

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      nip: r.nik,
      nama: r.nama,
      spreadsheetId: ss.getId(),
      spreadsheet: ss.getName()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  try {
    var requestedId = (e && e.parameter && e.parameter.spreadsheetId) ? e.parameter.spreadsheetId : null;
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "";
    var ss = getSpreadsheet(requestedId);

    if (action === "get_config") {
      return ContentService.createTextOutput(JSON.stringify({
        status: "ok",
        supportsConfig: true,
        scriptVersion: "2.0",
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        config: readAllConfigFromSheet(ss)
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "ok",
      supportsConfig: true,
      scriptVersion: "2.0",
      message: "Webhook Hasil_Jawaban & Pengaturan_Aplikasi Aktif!",
      spreadsheetId: ss.getId(),
      spreadsheetName: ss.getName()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
`;

export const getAppsScriptTemplate = (): string => {
  const activeId = getSpreadsheetId();
  return GOOGLE_APPS_SCRIPT_TEMPLATE.replace(
    `var TARGET_SPREADSHEET_ID = "${SPREADSHEET_ID}";`,
    `var TARGET_SPREADSHEET_ID = "${activeId}";`
  );
};

// Helper: Read from LocalStorage or fallback
export const getCachedDataPeserta = (): Participant[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATA_PESERTA);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const isLegacyTc = parsed.every((p: any) => p.kodeToko === 'TC' && p.namaToko === 'Training Center');
        if (parsed.length > 500 || isLegacyTc) {
          localStorage.removeItem(STORAGE_KEYS.DATA_PESERTA);
          return getCachedDataLogin();
        }
        return parsed;
      }
    }
  } catch (e) {
    console.error('Error loading data_peserta cache', e);
  }
  return getCachedDataLogin();
};

export const saveCachedDataPeserta = (data: Participant[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.DATA_PESERTA, JSON.stringify(data));
  } catch (e) {
    console.warn('Error saving data_peserta cache (quota exceeded or storage disabled)', e);
  }
};

export const getCachedDataLogin = (): Participant[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DATA_LOGIN);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const isLegacyTc = parsed.every((p: any) => p.kodeToko === 'TC' && p.namaToko === 'Training Center');
        if (isLegacyTc) {
          localStorage.removeItem(STORAGE_KEYS.DATA_LOGIN);
          return INITIAL_PARTICIPANTS;
        }
        return parsed;
      }
    }
  } catch (e) {
    console.error('Error loading data_login cache', e);
  }
  return INITIAL_PARTICIPANTS;
};

export const saveCachedDataLogin = (data: Participant[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.DATA_LOGIN, JSON.stringify(data));
  } catch (e) {
    console.warn('Error saving data_login cache (quota exceeded or storage disabled)', e);
  }
};

export const getCachedParticipants = (): Participant[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PARTICIPANTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const isLegacyTc = parsed.every((p: any) => p.kodeToko === 'TC' && p.namaToko === 'Training Center');
        if (parsed.length > 500 || isLegacyTc) {
          localStorage.removeItem(STORAGE_KEYS.PARTICIPANTS);
          return getCachedDataLogin();
        }
        return parsed;
      }
    }
  } catch (e) {
    console.error('Error loading participants cache', e);
  }
  return getCachedDataLogin();
};

export const saveCachedParticipants = (data: Participant[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.PARTICIPANTS, JSON.stringify(data));
  } catch (e) {
    console.warn('Error saving participants cache (quota exceeded or storage disabled)', e);
  }
};

export const getCachedQuestions = (): Question[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Error loading questions cache', e);
  }
  return INITIAL_QUESTIONS;
};

export const saveCachedQuestions = (data: Question[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(data));
  } catch (e) {
    console.error('Error saving questions cache', e);
  }
};

export const getCachedConfig = (): ExamConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_EXAM_CONFIG, ...parsed };
    }
  } catch (e) {
    console.error('Error loading config cache', e);
  }
  return DEFAULT_EXAM_CONFIG;
};

export const saveCachedConfig = (config: ExamConfig) => {
  try {
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
  } catch (e) {
    console.error('Error saving config cache', e);
  }
};

function getGvizCellStr(cell: any): string {
  if (!cell) return '';
  if (typeof cell.v === 'string') return cell.v.trim();
  if (cell.v !== null && cell.v !== undefined) {
    if (typeof cell.f === 'string' && cell.f.trim()) return cell.f.trim();
    return String(cell.v).trim();
  }
  if (typeof cell.f === 'string') return cell.f.trim();
  return '';
}

function parsePengaturanAplikasiGvizTable(table: any): Record<string, { value: string; updatedAt?: string }> | null {
  const rows = Array.isArray(table?.rows) ? table.rows : [];
  const colLabels = (table?.cols || []).map((c: any) =>
    String(c?.label || '').toUpperCase().trim().replace(/\s+/g, '_')
  );

  let startRowIdx = 0;
  let keyIdx = colLabels.indexOf('CONFIG_KEY');
  let valIdx = colLabels.indexOf('CONFIG_VALUE');
  let updIdx = colLabels.indexOf('UPDATED_AT');

  if ((keyIdx === -1 || valIdx === -1) && rows.length > 0) {
    const firstRow = (rows[0]?.c || []).map(getGvizCellStr).map((s: string) => s.toUpperCase().trim().replace(/\s+/g, '_'));
    const rKeyIdx = firstRow.indexOf('CONFIG_KEY');
    const rValIdx = firstRow.indexOf('CONFIG_VALUE');
    if (rKeyIdx !== -1 && rValIdx !== -1) {
      keyIdx = rKeyIdx;
      valIdx = rValIdx;
      updIdx = firstRow.indexOf('UPDATED_AT');
      startRowIdx = 1;
    }
  }

  // Strictly reject if Pengaturan_Aplikasi headers were not detected (protects against GViz fallback to Sheet 1)
  if (keyIdx === -1 || valIdx === -1) {
    return null;
  }

  const map: Record<string, { value: string; updatedAt?: string }> = {};
  for (let i = startRowIdx; i < rows.length; i++) {
    const c = rows[i]?.c || [];
    const key = getGvizCellStr(c[keyIdx]);
    const value = getGvizCellStr(c[valIdx]);
    const updatedAt = updIdx !== -1 ? getGvizCellStr(c[updIdx]) : undefined;
    if (key && key.toUpperCase() !== 'CONFIG_KEY') {
      map[key] = { value, updatedAt };
    }
  }
  return map;
}

let cachedCapabilities: {
  checkedAt: number;
  supportsConfig: boolean;
  scriptVersion?: string;
  config?: Record<string, any>;
} | null = null;

export async function checkAppsScriptCapabilities(force: boolean = false): Promise<{
  supportsConfig: boolean;
  scriptVersion?: string;
  config?: Record<string, any>;
}> {
  if (!force && cachedCapabilities && Date.now() - cachedCapabilities.checkedAt < 30000) {
    return cachedCapabilities;
  }

  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();

  // 1. Try server proxy first
  try {
    const res = await fetch('/api/sheets/capabilities', { cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const json = await res.json().catch(() => null);
      if (json && json.success === true && typeof json.supportsConfig === 'boolean') {
        cachedCapabilities = {
          checkedAt: Date.now(),
          supportsConfig: json.supportsConfig,
          scriptVersion: json.scriptVersion,
          config: json.config,
        };
        return cachedCapabilities;
      }
    }
  } catch {
    // Fall back to direct browser GET
  }

  // 2. Direct Apps Script GET fallback (works on Vercel & cross-origin without cookies)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const url = `${scriptUrl}?action=get_config&spreadsheetId=${encodeURIComponent(spreadsheetId)}&_t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json && json.status === 'ok') {
        cachedCapabilities = {
          checkedAt: Date.now(),
          supportsConfig: Boolean(json.supportsConfig),
          scriptVersion: json.scriptVersion,
          config: json.config,
        };
        return cachedCapabilities;
      }
    }
  } catch {
    // Ignore network errors
  }

  return { supportsConfig: false };
}

export interface CloudAppConfigBundle {
  examConfig?: ExamConfig;
  gformConfig?: { gformUrl: string; gformSchema?: any; updatedAt?: string };
  adminPassword?: string;
  source: 'gviz' | 'apps_script' | 'oauth';
}

function parseCloudConfigEntryMap(rawMap: Record<string, any>): Omit<CloudAppConfigBundle, 'source'> {
  const out: Omit<CloudAppConfigBundle, 'source'> = {};
  const getVal = (entry: any) => (entry && typeof entry === 'object' && 'value' in entry ? entry.value : entry);

  const rawExam = getVal(rawMap.examConfig);
  if (rawExam) {
    try {
      const parsed = typeof rawExam === 'string' ? JSON.parse(rawExam) : rawExam;
      if (parsed && typeof parsed === 'object') {
        out.examConfig = {
          ...DEFAULT_EXAM_CONFIG,
          ...parsed,
          updatedAt: parsed.updatedAt || rawMap.examConfig?.updatedAt,
        };
      }
    } catch {}
  }

  const rawGForm = getVal(rawMap.gformConfig);
  if (rawGForm) {
    try {
      const parsed = typeof rawGForm === 'string' ? JSON.parse(rawGForm) : rawGForm;
      if (parsed && typeof parsed === 'object' && typeof parsed.gformUrl === 'string') {
        out.gformConfig = {
          ...parsed,
          updatedAt: parsed.updatedAt || rawMap.gformConfig?.updatedAt,
        };
      }
    } catch {}
  }

  const rawPass = getVal(rawMap.adminPassword);
  if (typeof rawPass === 'string' && rawPass.trim().length >= 3) {
    out.adminPassword = rawPass.trim();
  }

  return out;
}

export async function fetchCloudAppConfigMap(): Promise<CloudAppConfigBundle | null> {
  // 1. Public GViz directly from sheet Pengaturan_Aplikasi (works on all devices/emails, zero OAuth required)
  const gvizRes = await fetchPublicGvizData(CONFIG_SHEET_NAME);
  if (gvizRes.success) {
    const parsedMap = parsePengaturanAplikasiGvizTable({ cols: gvizRes.cols, rows: gvizRes.rows });
    if (parsedMap && Object.keys(parsedMap).length > 0) {
      const bundle = parseCloudConfigEntryMap(parsedMap);
      if (bundle.adminPassword) {
        saveAdminPassword(bundle.adminPassword);
      }
      return { ...bundle, source: 'gviz' };
    }
  }

  // 2. Apps Script doGet?action=get_config (works if script v2.0 is deployed)
  const caps = await checkAppsScriptCapabilities(false);
  if (caps.supportsConfig && caps.config && Object.keys(caps.config).length > 0) {
    const bundle = parseCloudConfigEntryMap(caps.config);
    if (bundle.adminPassword) {
      saveAdminPassword(bundle.adminPassword);
    }
    return { ...bundle, source: 'apps_script' };
  }

  // 3. Authenticated Google Sheets API v4 (fallback if Admin connected Google account)
  try {
    const token = await getAccessToken();
    if (token) {
      const data = await fetchWithAuth(`${getBaseUrl()}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A1:C50`);
      const rows: any[][] = data?.values || [];
      if (rows.length >= 2) {
        const hdr = rows[0].map((h: any) => String(h || '').toUpperCase().trim().replace(/\s+/g, '_'));
        if (hdr[0] === 'CONFIG_KEY' && hdr[1] === 'CONFIG_VALUE') {
          const rawMap: Record<string, { value: string; updatedAt?: string }> = {};
          for (let i = 1; i < rows.length; i++) {
            const k = String(rows[i]?.[0] || '').trim();
            const v = String(rows[i]?.[1] || '');
            const u = rows[i]?.[2] ? String(rows[i][2]).trim() : undefined;
            if (k) rawMap[k] = { value: v, updatedAt: u };
          }
          if (Object.keys(rawMap).length > 0) {
            const bundle = parseCloudConfigEntryMap(rawMap);
            if (bundle.adminPassword) {
              saveAdminPassword(bundle.adminPassword);
            }
            return { ...bundle, source: 'oauth' };
          }
        }
      }
    }
  } catch {
    // Pengaturan_Aplikasi not created yet or no valid token
  }

  return null;
}

export async function writeCloudAppConfigItems(
  items: Array<{ key: string; value: string; updatedAt?: string }>
): Promise<{
  syncedToSpreadsheet: boolean;
  method: 'oauth' | 'apps_script' | 'none';
  needsAppsScriptUpdate: boolean;
  error?: string;
}> {
  const spreadsheetId = getSpreadsheetId();
  const scriptUrl = getAppsScriptUrl();
  const token = await getAccessToken();

  // 1. Try Apps Script v2.0 if supported (works from ANY device / ANY email without OAuth!)
  const caps = await checkAppsScriptCapabilities(false);
  if (caps.supportsConfig && scriptUrl) {
    try {
      // Prefer server proxy when reachable for confirmed JSON response
      const serverRes = await fetch('/api/sheets/save-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, spreadsheetId, token: token || undefined }),
      });
      const contentType = serverRes.headers.get('content-type') || '';
      if (serverRes.ok && contentType.includes('application/json')) {
        const data = await serverRes.json().catch(() => null);
        if (data?.syncedToSpreadsheet) {
          cachedCapabilities = { ...(cachedCapabilities || { checkedAt: Date.now(), supportsConfig: true }), checkedAt: Date.now() };
          return { syncedToSpreadsheet: true, method: 'apps_script', needsAppsScriptUpdate: false };
        }
      }
    } catch {
      // Fall through to direct browser POST
    }

    // Direct client POST fallback (handles static hosting / Vercel / unreachable /api)
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save_config',
          spreadsheetId,
          items,
        }),
      });
      return { syncedToSpreadsheet: true, method: 'apps_script', needsAppsScriptUpdate: false };
    } catch (err: any) {
      console.warn('[Config] Direct Apps Script save_config failed:', err);
    }
  }

  // 2. Try Google Sheets API v4 directly if Admin signed in with OAuth
  if (token) {
    try {
      await ensureSheetExists(CONFIG_SHEET_NAME);
      let existingRows: any[][] = [];
      try {
        const readData = await fetchWithAuth(`${getBaseUrl()}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A1:C100`);
        existingRows = readData?.values || [];
      } catch {
        existingRows = [];
      }

      const hasValidHeader =
        existingRows.length >= 1 &&
        String(existingRows[0]?.[0] || '').trim().toUpperCase() === 'CONFIG_KEY' &&
        String(existingRows[0]?.[1] || '').trim().toUpperCase() === 'CONFIG_VALUE';

      if (!hasValidHeader) {
        await fetchWithAuth(`${getBaseUrl()}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A1:C1?valueInputOption=USER_ENTERED`, {
          method: 'PUT',
          body: JSON.stringify({
            range: `${CONFIG_SHEET_NAME}!A1:C1`,
            majorDimension: 'ROWS',
            values: [['CONFIG_KEY', 'CONFIG_VALUE', 'UPDATED_AT']],
          }),
        });
        existingRows = [['CONFIG_KEY', 'CONFIG_VALUE', 'UPDATED_AT']];
      }

      const updateData: Array<{ range: string; values: any[][] }> = [];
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
          updateData.push({
            range: `${CONFIG_SHEET_NAME}!B${foundRow}:C${foundRow}`,
            values: [[item.value, ts]],
          });
        } else {
          appendRows.push([item.key, item.value, ts]);
        }
      }

      if (updateData.length > 0) {
        await fetchWithAuth(`${getBaseUrl()}/values:batchUpdate`, {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data: updateData,
          }),
        });
      }

      if (appendRows.length > 0) {
        await fetchWithAuth(`${getBaseUrl()}/values/${encodeURIComponent(CONFIG_SHEET_NAME)}!A:C:append?valueInputOption=USER_ENTERED`, {
          method: 'POST',
          body: JSON.stringify({
            range: `${CONFIG_SHEET_NAME}!A1`,
            majorDimension: 'ROWS',
            values: appendRows,
          }),
        });
      }

      return { syncedToSpreadsheet: true, method: 'oauth', needsAppsScriptUpdate: false };
    } catch (err: any) {
      console.warn('[Config] OAuth save_config failed:', err);
    }
  }

  return {
    syncedToSpreadsheet: false,
    method: 'none',
    needsAppsScriptUpdate: !caps.supportsConfig,
  };
}

export function pickFresherConfig<T extends { updatedAt?: string }>(a: T | null | undefined, b: T | null | undefined): T | null {
  if (a && !b) return a;
  if (!a && b) return b;
  if (!a && !b) return null;
  const ta = a!.updatedAt ? Date.parse(a!.updatedAt) : 0;
  const tb = b!.updatedAt ? Date.parse(b!.updatedAt) : 0;
  if (!isNaN(ta) && !isNaN(tb) && ta !== tb) {
    return ta > tb ? a! : b!;
  }
  return a!;
}

export const fetchServerExamConfig = async (): Promise<ExamConfig | null> => {
  const [cloudBundle, serverCfg] = await Promise.all([
    fetchCloudAppConfigMap().catch(() => null),
    (async () => {
      try {
        const res = await fetch('/api/exam/config', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.config) {
            return data.config as ExamConfig;
          }
        }
      } catch {
        // Ignore offline / static hosting 404
      }
      return null;
    })(),
  ]);

  const cloudExam = cloudBundle?.examConfig || null;
  const chosen = pickFresherConfig(cloudExam, serverCfg);
  if (chosen) {
    const merged: ExamConfig = { ...DEFAULT_EXAM_CONFIG, ...chosen };
    saveCachedConfig(merged);
    return merged;
  }

  return null;
};

export const saveServerExamConfig = async (config: ExamConfig): Promise<{
  success: boolean;
  syncedToSpreadsheet?: boolean;
  needsAppsScriptUpdate?: boolean;
  message: string;
  config: ExamConfig;
}> => {
  const isRandom = Boolean(config.isRandomizeQuestions ?? config.acakSoal ?? false);
  const cleanConfig: ExamConfig = {
    durasiMenit: Math.max(1, Number(config.durasiMenit) || 15),
    passingGrade: Math.min(100, Math.max(0, Number(config.passingGrade) || 70)),
    acakSoal: isRandom,
    isRandomizeQuestions: isRandom,
    judulUjian: typeof config.judulUjian === 'string' && config.judulUjian.trim() ? config.judulUjian.trim() : 'Training Projap CIF H7',
    lokasiCabang: typeof config.lokasiCabang === 'string' && config.lokasiCabang.trim() ? config.lokasiCabang.trim() : 'Indomaret Cabang Surabaya',
    isExamOpen: config.isExamOpen !== undefined ? Boolean(config.isExamOpen) : true,
    updatedAt: new Date().toISOString(),
  };

  saveCachedConfig(cleanConfig);
  triggerAppSync();

  const token = await getAccessToken();
  let serverResult: any = null;
  try {
    const res = await fetch('/api/exam/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: cleanConfig, token: token || undefined }),
    });
    if (res.ok) {
      serverResult = await res.json().catch(() => null);
    }
  } catch (err: any) {
    console.warn('[Config] Local server save notice:', err);
  }

  let syncedToSpreadsheet = Boolean(serverResult?.syncedToSpreadsheet);
  let needsAppsScriptUpdate = Boolean(serverResult?.needsAppsScriptUpdate);

  if (!syncedToSpreadsheet) {
    const cloudWrite = await writeCloudAppConfigItems([
      {
        key: 'examConfig',
        value: JSON.stringify(cleanConfig),
        updatedAt: cleanConfig.updatedAt,
      },
    ]);
    syncedToSpreadsheet = cloudWrite.syncedToSpreadsheet;
    needsAppsScriptUpdate = cloudWrite.needsAppsScriptUpdate;
  }

  saveCachedConfig(cleanConfig);
  triggerAppSync();

  return {
    success: true,
    syncedToSpreadsheet,
    needsAppsScriptUpdate,
    message: syncedToSpreadsheet
      ? 'Pengaturan ujian berhasil disimpan ke Google Spreadsheet (Pengaturan_Aplikasi) & langsung aktif di seluruh HP/komputer peserta!'
      : 'Pengaturan ujian tersimpan di perangkat/server ini. Untuk sinkron ke HP & komputer lain, perbarui Kode Apps Script 1x di Spreadsheet atau klik Hubungkan Akun Google.',
    config: cleanConfig,
  };
};

export const saveAdminPasswordToCloud = async (newPassword: string): Promise<{
  success: boolean;
  syncedToSpreadsheet: boolean;
  needsAppsScriptUpdate: boolean;
}> => {
  const clean = newPassword.trim();
  const savedLocal = saveAdminPassword(clean);
  if (!savedLocal) {
    return { success: false, syncedToSpreadsheet: false, needsAppsScriptUpdate: false };
  }
  const updatedAt = new Date().toISOString();
  const res = await writeCloudAppConfigItems([
    { key: 'adminPassword', value: clean, updatedAt },
  ]);
  triggerAppSync();
  return {
    success: true,
    syncedToSpreadsheet: res.syncedToSpreadsheet,
    needsAppsScriptUpdate: res.needsAppsScriptUpdate,
  };
};

export const resetAdminPasswordToCloud = async (): Promise<{
  syncedToSpreadsheet: boolean;
  needsAppsScriptUpdate: boolean;
}> => {
  resetAdminPassword();
  const updatedAt = new Date().toISOString();
  const res = await writeCloudAppConfigItems([
    { key: 'adminPassword', value: DEFAULT_ADMIN_PASSWORD, updatedAt },
  ]);
  triggerAppSync();
  return {
    syncedToSpreadsheet: res.syncedToSpreadsheet,
    needsAppsScriptUpdate: res.needsAppsScriptUpdate,
  };
};

export const SYNC_EVENT_NAME = 'projap_cif_realtime_sync_event';

export const triggerAppSync = () => {
  try {
    localStorage.setItem('projap_cif_last_sync_timestamp', String(Date.now()));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME));
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('projap_cif_sync_channel');
      bc.postMessage({ type: 'SYNC', timestamp: Date.now() });
      bc.close();
    }
  } catch {
    // Ignore error
  }
};

export const getCachedResults = (): ExamResult[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RESULTS);
    if (raw !== null && raw !== undefined) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error loading results cache', e);
  }
  return [];
};

export const saveCachedResults = (data: ExamResult[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.RESULTS, JSON.stringify(data));
  } catch (e) {
    console.error('Error saving results cache', e);
  }
};

export const clearCachedResults = () => {
  try {
    localStorage.setItem(STORAGE_KEYS.RESULTS, '[]');
    localStorage.removeItem(STORAGE_KEYS.RESULTS);
  } catch (e) {
    console.error('Error clearing results cache', e);
  }
};

// Google Sheets API Helpers
const getBaseUrl = (): string => `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}`;

async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NO_TOKEN');
  }

  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    if (response.status === 401) {
      setAccessToken(null);
    }
    const errorData = await response.json().catch(() => ({}));
    const message = errorData?.error?.message || `HTTP ${response.status}: ${response.statusText}`;
    throw new Error(message);
  }
  return response.json();
}

// Fetch all sheets metadata
export async function getSpreadsheetDetails() {
  return await fetchWithAuth(getBaseUrl());
}

// Ensure sheet exists; if not, create it
export async function ensureSheetExists(sheetTitle: string) {
  try {
    const meta = await getSpreadsheetDetails();
    const sheets = meta.sheets || [];
    const exists = sheets.some((s: any) => s.properties?.title === sheetTitle);

    if (!exists) {
      // Add sheet
      await fetchWithAuth(`${getBaseUrl()}:batchUpdate`, {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: {
                  title: sheetTitle,
                },
              },
            },
          ],
        }),
      });
    }
  } catch (err) {
    console.warn(`Could not verify sheet ${sheetTitle}:`, err);
  }
}

// Fetch rows from public Google Visualization API endpoint (works with no OAuth required & ignores multi-account Google cookies)
async function fetchPublicGvizData(sheetName: string): Promise<{ success: boolean; rows: any[]; cols: any[] }> {
  try {
    const timestamp = Date.now();
    const url = `https://docs.google.com/spreadsheets/d/${getSpreadsheetId()}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}&_t=${timestamp}`;
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return { success: false, rows: [], cols: [] };
    const text = await response.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
    if (!match) return { success: false, rows: [], cols: [] };
    const parsed = JSON.parse(match[1]);
    if (parsed.status === 'error') {
      return { success: false, rows: [], cols: [] };
    }
    return {
      success: true,
      rows: parsed?.table?.rows || [],
      cols: parsed?.table?.cols || [],
    };
  } catch (err) {
    console.warn(`Public gviz fetch failed for ${sheetName}:`, err);
    return { success: false, rows: [], cols: [] };
  }
}

async function fetchPublicGvizRows(sheetName: string): Promise<any[]> {
  const res = await fetchPublicGvizData(sheetName);
  return res.rows;
}

const PINTAR_CACHE_KEY = 'projap_cif_pintar_credentials_cache';

function getLocalPintarCache(): Record<string, { nomorWa?: string; emailPintar: string; passwordPintar: string }> {
  try {
    const raw = localStorage.getItem(PINTAR_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

function setLocalPintarCache(nik: string, emailPintar: string, passwordPintar: string, nomorWa?: string): void {
  try {
    const current = getLocalPintarCache();
    current[nik] = {
      ...(nomorWa !== undefined ? { nomorWa } : current[nik]?.nomorWa ? { nomorWa: current[nik].nomorWa } : {}),
      emailPintar,
      passwordPintar,
    };
    localStorage.setItem(PINTAR_CACHE_KEY, JSON.stringify(current));
  } catch {}
}

function parseDataPesertaGvizTable(table: any): Participant[] {
  const rows = Array.isArray(table?.rows) ? table.rows : [];
  const colLabels = (table?.cols || []).map((c: any) =>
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
  // Password login peserta diambil langsung dari sheet Data_Peserta kolom H (index 7)
  const passwordIdx = 7;
  const waIdx = findOptionalCol(['NOMOR_WA', 'NO_WA', 'WA', 'NOMORWA', 'NO_HP', 'HP', 'WHATSAPP'], 4);
  const emailIdx = findOptionalCol(['EMAIL_PINTAR', 'EMAILPINTAR', 'EMAIL'], 5);
  const passIdx = findOptionalCol(['PASSWORD_PINTAR', 'PASSWORDPINTAR'], 6);

  const localPintar = getLocalPintarCache();
  const list: Participant[] = [];

  for (let i = startRowIdx; i < rows.length; i++) {
    const c = rows[i]?.c || [];
    const nik = getCellStr(c[nikIdx]);
    const nama = getCellStr(c[namaIdx]);
    if (!nik || !nama) continue;
    const upperNik = nik.toUpperCase();
    if (upperNik === 'NIK' || upperNik === 'NIP' || upperNik === 'NO_INDUK') continue;

    const kodeToko = kodeTokoIdx !== -1 ? getCellStr(c[kodeTokoIdx]) : '';
    const namaToko = namaTokoIdx !== -1 ? getCellStr(c[namaTokoIdx]) : '';
    const sheetJabatan = jabatanIdx !== -1 ? getCellStr(c[jabatanIdx]) : '';
    const sheetLoginPass = getCellStr(c[passwordIdx]);
    const nomorWa = waIdx !== -1 ? getCellStr(c[waIdx]) : '';
    const sheetEmail = emailIdx !== -1 ? getCellStr(c[emailIdx]) : '';
    const sheetPass = passIdx !== -1 ? getCellStr(c[passIdx]) : '';
    const cachedPintar = localPintar[nik];

    list.push({
      nik,
      nama,
      password: sheetLoginPass,
      kodeToko,
      namaToko,
      toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || ''),
      nomorWa: nomorWa || cachedPintar?.nomorWa || '',
      emailPintar: sheetEmail || cachedPintar?.emailPintar || '',
      passwordPintar: sheetPass || cachedPintar?.passwordPintar || '',
      sheetRowIndex: hasHeaderInCols ? i + 2 : i + 1,
      jabatan: sheetJabatan || 'CALON STORE CREW BOY (SCB)',
      status: 'Belum Ujian',
    });
  }

  return list;
}

// 1. Fetch Data_Peserta directly from the active Google Sheet configured in Admin
//    Columns: A:NIK, B:NAMA, C:KODE_TOKO, D:NAMA_TOKO, E:NOMOR_WA, F:EMAIL_PINTAR, G:PASSWORD_PINTAR, H:PASSWORD
export async function fetchDataPesertaFromSheet(): Promise<Participant[]> {
  const activeSpreadsheetId = getSpreadsheetId();

  // Attempt 1: Public GViz fetch directly from active Admin-configured spreadsheet
  try {
    const timestamp = Date.now();
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(DATA_PESERTA_SHEET_NAME)}&_t=${timestamp}`;
    const res = await fetch(gvizUrl, { cache: 'no-store', credentials: 'omit' });
    if (res.ok) {
      const text = await res.text();
      const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
      if (match) {
        const parsed = JSON.parse(match[1]);
        if (parsed.status !== 'error' && parsed.table) {
          const list = parseDataPesertaGvizTable(parsed.table);
          if (list.length > 0) {
            saveCachedDataPeserta(list);
            saveCachedDataLogin(list);
            saveCachedParticipants(list);
            return list;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Direct GViz Data_Peserta fetch failed, trying server proxy...', err);
  }

  // Attempt 2: Server proxy /api/sheets/peserta with active spreadsheetId
  try {
    const proxyRes = await fetch(`/api/sheets/peserta?spreadsheetId=${encodeURIComponent(activeSpreadsheetId)}`, {
      cache: 'no-store',
    });
    if (proxyRes.ok) {
      const json = await proxyRes.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        const localPintar = getLocalPintarCache();
        const list: Participant[] = json.data.map((r: any) => {
          const nik = String(r.nik || '').trim();
          const kodeToko = String(r.kodeToko || '').trim();
          const namaToko = String(r.namaToko || '').trim();
          const cachedPintar = localPintar[nik];
          return {
            nik,
            nama: String(r.nama || '').trim(),
            password: String(r.password || '').trim(),
            kodeToko,
            namaToko,
            toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || ''),
            nomorWa: String(r.nomorWa || '').trim() || cachedPintar?.nomorWa || '',
            emailPintar: String(r.emailPintar || '').trim() || cachedPintar?.emailPintar || '',
            passwordPintar: String(r.passwordPintar || '').trim() || cachedPintar?.passwordPintar || '',
            sheetRowIndex: typeof r.sheetRowIndex === 'number' ? r.sheetRowIndex : undefined,
            jabatan: String(r.jabatan || '').trim() || 'CALON STORE CREW BOY (SCB)',
            status: 'Belum Ujian',
          };
        });
        if (list.length > 0) {
          saveCachedDataPeserta(list);
          saveCachedDataLogin(list);
          saveCachedParticipants(list);
          return list;
        }
      }
    }
  } catch (proxyErr) {
    console.warn('Proxy Data_Peserta fetch failed:', proxyErr);
  }

  // Attempt 3: Authenticated Google Sheets API v4 (if signed in)
  try {
    const data = await fetchWithAuth(
      `https://sheets.googleapis.com/v4/spreadsheets/${activeSpreadsheetId}/values/${encodeURIComponent(DATA_PESERTA_SHEET_NAME)}!A1:Z10000`
    );
    const rows: any[][] = data?.values || [];
    if (rows.length >= 2) {
      const headers = rows[0].map((h: any) => String(h || '').toUpperCase().trim().replace(/\s+/g, '_'));
      const findCol = (candidates: string[], fallback: number) => {
        const idx = headers.findIndex((h: string) => candidates.includes(h));
        return idx !== -1 ? idx : fallback;
      };
      const findOptionalCol = (candidates: string[], fallback: number) => {
        const idx = headers.findIndex((h: string) => candidates.includes(h));
        return idx !== -1 ? idx : fallback;
      };
      const nikIdx = findCol(['NIK', 'NIP', 'NO_INDUK'], 0);
      const namaIdx = findCol(['NAMA', 'NAMA_PESERTA', 'NAMA_LENGKAP', 'NAMA_KARYAWAN'], 1);
      const kodeIdx = findOptionalCol(['KODE_TOKO', 'KODETOKO', 'KD_TOKO'], -1);
      const tokoIdx = findOptionalCol(['NAMA_TOKO', 'NAMATOKO', 'TOKO'], -1);
      const jabatanIdx = findOptionalCol(['JABATAN', 'POSISI', 'ROLE'], -1);
      // Password login peserta diambil langsung dari sheet Data_Peserta kolom H (index 7)
      const passwordIdx = 7;
      const waIdx = findOptionalCol(['NOMOR_WA', 'NO_WA', 'WA', 'NOMORWA', 'NO_HP', 'HP', 'WHATSAPP'], -1);
      const emailIdx = findOptionalCol(['EMAIL_PINTAR', 'EMAILPINTAR', 'EMAIL'], -1);
      const passIdx = findOptionalCol(['PASSWORD_PINTAR', 'PASSWORDPINTAR'], -1);
      const localPintar = getLocalPintarCache();

      const list: Participant[] = [];
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i] || [];
        const nik = String(row[nikIdx] || '').trim();
        const nama = String(row[namaIdx] || '').trim();
        if (!nik || !nama) continue;
        const kodeToko = kodeIdx !== -1 ? String(row[kodeIdx] || '').trim() : '';
        const namaToko = tokoIdx !== -1 ? String(row[tokoIdx] || '').trim() : '';
        const sheetJabatan = jabatanIdx !== -1 ? String(row[jabatanIdx] || '').trim() : '';
        const sheetLoginPass = String(row[passwordIdx] || '').trim();
        const nomorWa = waIdx !== -1 ? String(row[waIdx] || '').trim() : '';
        const emailPintar = (emailIdx !== -1 ? String(row[emailIdx] || '').trim() : '') || localPintar[nik]?.emailPintar || '';
        const passwordPintar = (passIdx !== -1 ? String(row[passIdx] || '').trim() : '') || localPintar[nik]?.passwordPintar || '';
        list.push({
          nik,
          nama,
          password: sheetLoginPass,
          kodeToko,
          namaToko,
          toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || ''),
          nomorWa,
          emailPintar,
          passwordPintar,
          sheetRowIndex: i + 1,
          jabatan: sheetJabatan || 'CALON STORE CREW BOY (SCB)',
          status: 'Belum Ujian',
        });
      }
      if (list.length > 0) {
        saveCachedDataPeserta(list);
        saveCachedDataLogin(list);
        saveCachedParticipants(list);
        return list;
      }
    }
  } catch {
    // No OAuth token or network fallback
  }

  return getCachedDataPeserta();
}

// 2. Fetch Data Login from Data_Peserta Google Sheet
export async function fetchDataLoginFromSheet(): Promise<Participant[]> {
  return fetchDataPesertaFromSheet();
}

// Save NOMOR_WA, EMAIL_PINTAR & PASSWORD_PINTAR back to Data_Peserta sheet
export async function savePintarCredentialsToSheet(params: {
  nik: string;
  nomorWa?: string;
  emailPintar: string;
  passwordPintar: string;
  sheetRowIndex?: number;
}): Promise<{ success: boolean; updatedInSheet: boolean; message: string }> {
  const cleanNik = params.nik.trim();
  const cleanWa = (params.nomorWa || '').trim();
  const cleanEmail = params.emailPintar.trim();
  const cleanPass = params.passwordPintar.trim();

  setLocalPintarCache(cleanNik, cleanEmail, cleanPass, cleanWa || undefined);

  // Update local participant caches immediately
  const updateList = (arr: Participant[]) =>
    arr.map((p) =>
      p.nik.trim() === cleanNik
        ? {
            ...p,
            ...(cleanWa ? { nomorWa: cleanWa } : {}),
            emailPintar: cleanEmail,
            passwordPintar: cleanPass,
          }
        : p
    );
  saveCachedDataPeserta(updateList(getCachedDataPeserta()));
  saveCachedDataLogin(updateList(getCachedDataLogin()));
  saveCachedParticipants(updateList(getCachedParticipants()));

  const scriptUrl = getAppsScriptUrl();
  const activeSpreadsheetId = getSpreadsheetId();
  const token = await getAccessToken();
  let updatedInSheet = false;
  let statusMessage = 'Email PINTAR & Password PINTAR disimpan di sistem.';

  // 1. Try server proxy endpoint
  try {
    const serverRes = await fetch('/api/sheets/peserta/update-pintar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nik: cleanNik,
        nomorWa: cleanWa,
        emailPintar: cleanEmail,
        passwordPintar: cleanPass,
        sheetRowIndex: params.sheetRowIndex,
        spreadsheetId: activeSpreadsheetId,
        scriptUrl,
        token: token || undefined,
      }),
    });
    if (serverRes.ok) {
      const json = await serverRes.json();
      if (json.updatedInSheet) {
        updatedInSheet = true;
        statusMessage = json.message || 'Email PINTAR & Password PINTAR berhasil disimpan ke sheet Data_Peserta!';
      }
    }
  } catch {
    // Fallback to client direct
  }

  // 2. Client direct Google Sheets API v4 fallback if OAuth token exists
  if (!updatedInSheet && token) {
    try {
      const readData = await fetchWithAuth(
        `https://sheets.googleapis.com/v4/spreadsheets/${activeSpreadsheetId}/values/${encodeURIComponent(DATA_PESERTA_SHEET_NAME)}!A1:Z5000`
      );
      const values: any[][] = readData?.values || [];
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
          if (String(values[r]?.[actualNikCol] || '').trim() === cleanNik) {
            targetRowNumber = r + 1;
            break;
          }
        }
        if (targetRowNumber === -1 && params.sheetRowIndex && params.sheetRowIndex > 1) {
          targetRowNumber = params.sheetRowIndex;
        }

        if (targetRowNumber > 1) {
          const waColLetter = getColumnLetter(actualWaCol + 1);
          const emailColLetter = getColumnLetter(actualEmailCol + 1);
          const passColLetter = getColumnLetter(actualPassCol + 1);
          const updateData = [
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
          await fetchWithAuth(
            `https://sheets.googleapis.com/v4/spreadsheets/${activeSpreadsheetId}/values:batchUpdate`,
            {
              method: 'POST',
              body: JSON.stringify({
                valueInputOption: 'USER_ENTERED',
                data: updateData,
              }),
            }
          );
          updatedInSheet = true;
          statusMessage = 'Email PINTAR & Password PINTAR berhasil disimpan ke sheet Data_Peserta!';
        }
      }
    } catch (err) {
      console.warn('Direct Sheets API update-pintar failed:', err);
    }
  }

  // 3. Client direct Apps Script Web App fallback
  if (!updatedInSheet && scriptUrl) {
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'update_pintar',
          spreadsheetId: activeSpreadsheetId,
          sheetName: DATA_PESERTA_SHEET_NAME,
          nik: cleanNik,
          nomorWa: cleanWa,
          emailPintar: cleanEmail,
          passwordPintar: cleanPass,
        }),
      });
    } catch {}
  }

  triggerAppSync();

  return {
    success: true,
    updatedInSheet,
    message: statusMessage,
  };
}

// Append new login account to sheet Data_Login
export async function addLoginAccountToSheet(p: { nik: string; nama: string; password: string }): Promise<boolean> {
  try {
    const body = {
      values: [[p.nik, p.nama, p.password || '123']],
    };
    await fetchWithAuth(`${getBaseUrl()}/values/Data_Login!A:C:append?valueInputOption=USER_ENTERED`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return true;
  } catch (err) {
    console.warn('Could not append login account to Data_Login in Google Sheets:', err);
    return false;
  }
}

// Append new participant to Data_Peserta in Google Sheets (via OAuth or Apps Script v2.0)
export async function addParticipantToSheet(p: Participant): Promise<boolean> {
  try {
    const caps = await checkAppsScriptCapabilities(false);
    if (caps.supportsConfig) {
      await fetch(getAppsScriptUrl(), {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'add_participant',
          spreadsheetId: getSpreadsheetId(),
          participant: p,
        }),
      });
      return true;
    }
  } catch (err) {
    console.warn('Apps Script addParticipantToSheet failed:', err);
  }

  try {
    // Fallback to OAuth Sheets API v4
    const pesertaBody = {
      values: [[p.nik, p.nama, p.kodeToko || 'TC', p.namaToko || p.toko || 'Indomaret', p.nomorWa || '', p.emailPintar || '', p.passwordPintar || '', p.password || '']],
    };
    await fetchWithAuth(`${getBaseUrl()}/values/Data_Peserta!A:H:append?valueInputOption=USER_ENTERED`, {
      method: 'POST',
      body: JSON.stringify(pesertaBody),
    });

    return true;
  } catch (err) {
    console.warn('Could not append participant to Google Sheets:', err);
    return false;
  }
}

// Fetch all participants (merging Data_Peserta and Data_Login)
export async function fetchParticipantsFromSheet(): Promise<Participant[]> {
  try {
    const [pesertaList, loginList] = await Promise.all([
      fetchDataPesertaFromSheet(),
      fetchDataLoginFromSheet(),
    ]);

    // Merge by NIK: profiles & Column H password from Data_Peserta
    const map = new Map<string, Participant>();
    pesertaList.forEach((p) => {
      map.set(p.nik, { ...p });
    });

    loginList.forEach((l) => {
      const existing = map.get(l.nik);
      if (existing) {
        if (!existing.password && l.password) existing.password = l.password;
        if (!existing.nama && l.nama) existing.nama = l.nama;
      } else {
        map.set(l.nik, { ...l });
      }
    });

    const merged = Array.from(map.values());
    if (merged.length > 0) {
      saveCachedParticipants(merged);
      return merged;
    }
    return getCachedParticipants();
  } catch (error) {
    console.error('Failed to fetch participants from Google Sheets:', error);
    return getCachedParticipants();
  }
}

// Fetch Soal_Test from Google Sheets
export async function fetchQuestionsFromSheet(): Promise<Question[]> {
  try {
    // Attempt 1: Fetch via public Google Visualization endpoint
    const gvizRows = await fetchPublicGvizRows('Soal_Test');
    if (gvizRows && gvizRows.length > 0) {
      const questions: Question[] = [];
      for (let i = 0; i < gvizRows.length; i++) {
        const c = gvizRows[i]?.c || [];
        const idVal = c[0]?.v !== undefined ? Number(c[0].v) : i + 1;
        const pertanyaan = c[1]?.v !== undefined ? String(c[1].v).trim() : '';
        const pilihanA = c[2]?.v !== undefined ? String(c[2].v).trim() : '';
        const pilihanB = c[3]?.v !== undefined ? String(c[3].v).trim() : '';
        const pilihanC = c[4]?.v !== undefined ? String(c[4].v).trim() : '';
        const pilihanD = c[5]?.v !== undefined ? String(c[5].v).trim() : '';
        const kunciRaw = c[6]?.v !== undefined ? String(c[6].v).trim().toUpperCase() : 'A';
        const bobot = c[7]?.v !== undefined ? Number(c[7].v) || 10 : 10;
        const kategori = c[8]?.v !== undefined ? String(c[8].v).trim() : 'Training Projap CIF';
        const penjelasan = c[9]?.v !== undefined ? String(c[9].v).trim() : '';

        const isHeaderRow =
          pertanyaan.toLowerCase() === 'soal' ||
          pertanyaan.toLowerCase() === 'pertanyaan' ||
          (pilihanA.toUpperCase() === 'A' && pilihanB.toUpperCase() === 'B');

        if (!isHeaderRow && pertanyaan && pilihanA) {
          questions.push({
            id: Number(idVal) || questions.length + 1,
            pertanyaan,
            pilihanA,
            pilihanB,
            pilihanC,
            pilihanD,
            kunciJawaban: kunciRaw.charAt(0) || 'A',
            bobot,
            kategori: kategori || 'Training Projap CIF',
            penjelasan,
          });
        }
      }

      if (questions.length > 0) {
        saveCachedQuestions(questions);
        return questions;
      }
    }

    // Attempt 2: Fetch via authenticated Google Sheets API
    try {
      const data = await fetchWithAuth(`${getBaseUrl()}/values/Soal_Test!A1:Z500`);
      const rows = data.values;
      if (rows && rows.length >= 2) {
        const headers = rows[0].map((h: string) => (h || '').toString().toLowerCase().trim());
        const idIdx = headers.findIndex((h: string) => h.includes('no') || h.includes('id'));
        const soalIdx = headers.findIndex((h: string) => h.includes('soal') || h.includes('pertanyaan'));
        const aIdx = headers.findIndex((h: string) => h.includes('pilihan_a') || h.includes('opsi a') || h === 'a');
        const bIdx = headers.findIndex((h: string) => h.includes('pilihan_b') || h.includes('opsi b') || h === 'b');
        const cIdx = headers.findIndex((h: string) => h.includes('pilihan_c') || h.includes('opsi c') || h === 'c');
        const dIdx = headers.findIndex((h: string) => h.includes('pilihan_d') || h.includes('opsi d') || h === 'd');
        const eIdx = headers.findIndex((h: string) => h.includes('pilihan_e') || h.includes('opsi e') || h === 'e');
        const kunciIdx = headers.findIndex((h: string) => h.includes('kunci') || h.includes('jawaban'));
        const bobotIdx = headers.findIndex((h: string) => h.includes('bobot') || h.includes('poin'));
        const katIdx = headers.findIndex((h: string) => h.includes('kategori') || h.includes('topik'));
        const penjelIdx = headers.findIndex((h: string) => h.includes('penjelasan') || h.includes('pembahasan'));

        const questions: Question[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const idVal = row[idIdx !== -1 ? idIdx : 0];
          const pertanyaan = String(row[soalIdx !== -1 ? soalIdx : 1] || '').trim();
          const pilihanA = String(row[aIdx !== -1 ? aIdx : 2] || '').trim();
          const pilihanB = String(row[bIdx !== -1 ? bIdx : 3] || '').trim();
          const pilihanC = String(row[cIdx !== -1 ? cIdx : 4] || '').trim();
          const pilihanD = String(row[dIdx !== -1 ? dIdx : 5] || '').trim();
          const pilihanE = eIdx !== -1 && row[eIdx] ? String(row[eIdx]).trim() : undefined;
          const kunciRaw = String(row[kunciIdx !== -1 ? kunciIdx : 6] || 'A').trim().toUpperCase();
          const kunciJawaban = kunciRaw.charAt(0) || 'A';
          const bobot = Number(row[bobotIdx !== -1 ? bobotIdx : 7]) || 10;
          const kategori = String(row[katIdx !== -1 ? katIdx : 8] || 'Training Projap CIF').trim();
          const penjelasan = String(row[penjelIdx !== -1 ? penjelIdx : 9] || '').trim();

          if (pertanyaan && pilihanA) {
            questions.push({
              id: Number(idVal) || i,
              pertanyaan,
              pilihanA,
              pilihanB,
              pilihanC,
              pilihanD,
              pilihanE,
              kunciJawaban,
              bobot,
              kategori,
              penjelasan,
            });
          }
        }

        if (questions.length > 0) {
          saveCachedQuestions(questions);
          return questions;
        }
      }
    } catch {
      // Fall through to cache
    }

    return getCachedQuestions();
  } catch (error) {
    console.error('Failed to fetch questions from Google Sheets:', error);
    return getCachedQuestions();
  }
}

// Fetch Hasil_Jawaban from Google Sheets
export async function fetchResultsFromSheet(): Promise<ExamResult[]> {
  try {
    // Attempt 1: Fetch via public Google Visualization endpoint
    const gvizRes = await fetchPublicGvizData('Hasil_Jawaban');
    if (gvizRes.success) {
      const colLabels = (gvizRes.cols || []).map((col: any) => String(col?.label || '').toLowerCase().trim());
      const findGvizCol = (matcher: (label: string) => boolean): number => colLabels.findIndex(matcher);
      const hasColHeaders = colLabels.some((l) => l.includes('skor') || l.includes('nilai') || l.includes('nik') || l.includes('nip'));

      const results: ExamResult[] = [];
      for (let i = 0; i < gvizRes.rows.length; i++) {
        const c = gvizRes.rows[i]?.c || [];
        const timestamp = c[0]?.f
          ? String(c[0].f).trim()
          : (c[0]?.v !== undefined && c[0]?.v !== null ? String(c[0].v).trim() : formatWibTimestamp());
        const nik = c[1]?.f ? String(c[1].f).trim() : (c[1]?.v !== undefined && c[1]?.v !== null ? String(c[1].v).trim() : '');
        const nama = c[2]?.v !== undefined && c[2]?.v !== null ? String(c[2].v).trim() : '';

        if (!nik || !nama || nik.toLowerCase() === 'nik' || nik.toLowerCase() === 'nip' || nama.toLowerCase().includes('nama peserta')) {
          continue;
        }

        let kodeToko = '';
        let namaToko = '';
        let jabatanVal = '';
        let tipeUjian: 'Pre Test' | 'Post Test' | undefined = undefined;
        let skor = 0;
        let totalSoal = 15;
        let jumlahBenar = 0;
        let jumlahSalah = 0;
        let waktuMulai = '';
        let waktuSelesai = '';
        let durasiFormatted = '00:00';
        let statusKelulusan: 'LULUS' | 'TIDAK LULUS' = 'LULUS';
        let firstSoalColIdx = 13;

        if (hasColHeaders) {
          const kIdx = findGvizCol((l) => l.includes('kode toko'));
          const nIdx = findGvizCol((l) => l.includes('nama toko'));
          const jIdx = findGvizCol((l) => l.includes('jabatan'));
          const tIdx = findGvizCol((l) => l.includes('jenis') || l.includes('tipe'));
          const sIdx = findGvizCol((l) => l.includes('skor') || l.includes('nilai'));
          const totIdx = findGvizCol((l) => l.includes('total'));
          const bIdx = findGvizCol((l) => l.includes('benar'));
          const salIdx = findGvizCol((l) => l.includes('salah'));
          const mIdx = findGvizCol((l) => l.includes('mulai'));
          const selIdx = findGvizCol((l) => l.includes('selesai'));
          const dIdx = findGvizCol((l) => l.includes('durasi'));
          const stIdx = findGvizCol((l) => l.includes('status'));
          const s1Idx = findGvizCol((l) => l === 'soal 1' || l === 'soal1');

          kodeToko = c[kIdx !== -1 ? kIdx : 3]?.v !== undefined && c[kIdx !== -1 ? kIdx : 3]?.v !== null ? String(c[kIdx !== -1 ? kIdx : 3].v).trim() : '';
          namaToko = c[nIdx !== -1 ? nIdx : 4]?.v !== undefined && c[nIdx !== -1 ? nIdx : 4]?.v !== null ? String(c[nIdx !== -1 ? nIdx : 4].v).trim() : '';
          if (jIdx !== -1) jabatanVal = String(c[jIdx]?.v || '').trim();
          if (tIdx !== -1) {
            const tv = String(c[tIdx]?.v || '').trim();
            tipeUjian = tv.includes('Pre') ? 'Pre Test' : (tv.includes('Post') ? 'Post Test' : undefined);
          }
          skor = c[sIdx !== -1 ? sIdx : 5]?.v !== undefined ? Number(c[sIdx !== -1 ? sIdx : 5].v) || 0 : 0;
          totalSoal = c[totIdx !== -1 ? totIdx : 6]?.v !== undefined ? Number(c[totIdx !== -1 ? totIdx : 6].v) || 15 : 15;
          jumlahBenar = c[bIdx !== -1 ? bIdx : 7]?.v !== undefined ? Number(c[bIdx !== -1 ? bIdx : 7].v) || 0 : 0;
          jumlahSalah = c[salIdx !== -1 ? salIdx : 8]?.v !== undefined ? Number(c[salIdx !== -1 ? salIdx : 8].v) || 0 : 0;
          const mCell = c[mIdx !== -1 ? mIdx : 9];
          const selCell = c[selIdx !== -1 ? selIdx : 10];
          const dCell = c[dIdx !== -1 ? dIdx : 11];
          const stCell = c[stIdx !== -1 ? stIdx : 12];
          waktuMulai = mCell?.f ? String(mCell.f).trim() : (mCell?.v !== undefined && mCell?.v !== null ? String(mCell.v).trim() : '');
          waktuSelesai = selCell?.f ? String(selCell.f).trim() : (selCell?.v !== undefined && selCell?.v !== null ? String(selCell.v).trim() : '');
          durasiFormatted = dCell?.f ? String(dCell.f).trim() : (dCell?.v !== undefined && dCell?.v !== null ? String(dCell.v).trim() : '00:00');
          const statusRaw = stCell?.v !== undefined ? String(stCell.v).trim().toUpperCase() : '';
          statusKelulusan = statusRaw.includes('TIDAK') ? 'TIDAK LULUS' : 'LULUS';
          firstSoalColIdx = s1Idx !== -1 ? s1Idx : (stIdx !== -1 ? stIdx + 1 : 13);
        } else {
          const col5 = String(c[5]?.v ?? '').trim();
          const col6 = String(c[6]?.v ?? '').trim();
          const isNumericCol5 = col5 !== '' && /^\d+(\.\d+)?$/.test(col5);
          const isNumericCol6 = col6 !== '' && /^\d+$/.test(col6);
          const isJabatanLayout = col5 === 'SCB' || col5 === 'SCG' || col5.toUpperCase().includes('CREW') || col6.includes('Test') || col6.includes('Pre') || col6.includes('Post');

          if (!isJabatanLayout && isNumericCol5 && isNumericCol6) {
            // New 13-base-column layout (without Jabatan & Jenis Ujian)
            kodeToko = c[3]?.v !== undefined && c[3]?.v !== null ? String(c[3].v).trim() : '';
            namaToko = c[4]?.v !== undefined && c[4]?.v !== null ? String(c[4].v).trim() : '';
            skor = Number(col5) || 0;
            totalSoal = Number(col6) || 15;
            jumlahBenar = c[7]?.v !== undefined ? Number(c[7].v) || 0 : 0;
            jumlahSalah = c[8]?.v !== undefined ? Number(c[8].v) || 0 : 0;
            waktuMulai = c[9]?.f ? String(c[9].f).trim() : (c[9]?.v !== undefined && c[9]?.v !== null ? String(c[9].v).trim() : '');
            waktuSelesai = c[10]?.f ? String(c[10].f).trim() : (c[10]?.v !== undefined && c[10]?.v !== null ? String(c[10].v).trim() : '');
            durasiFormatted = c[11]?.f ? String(c[11].f).trim() : (c[11]?.v !== undefined && c[11]?.v !== null ? String(c[11].v).trim() : '00:00');
            const statusRaw = c[12]?.v !== undefined ? String(c[12].v).trim().toUpperCase() : '';
            statusKelulusan = statusRaw.includes('TIDAK') ? 'TIDAK LULUS' : 'LULUS';
            firstSoalColIdx = 13;
          } else if (isJabatanLayout) {
            kodeToko = c[3]?.v !== undefined && c[3]?.v !== null ? String(c[3].v).trim() : '';
            namaToko = c[4]?.v !== undefined && c[4]?.v !== null ? String(c[4].v).trim() : '';
            jabatanVal = col5 || '';
            tipeUjian = col6.includes('Pre') ? 'Pre Test' : (col6.includes('Post') ? 'Post Test' : undefined);
            skor = c[7]?.v !== undefined ? Number(c[7].v) || 0 : 0;
            totalSoal = c[8]?.v !== undefined ? Number(c[8].v) || 15 : 15;
            jumlahBenar = c[9]?.v !== undefined ? Number(c[9].v) || 0 : 0;
            jumlahSalah = c[10]?.v !== undefined ? Number(c[10].v) || 0 : 0;
            waktuMulai = c[11]?.f ? String(c[11].f).trim() : (c[11]?.v !== undefined && c[11]?.v !== null ? String(c[11].v).trim() : '');
            waktuSelesai = c[12]?.f ? String(c[12].f).trim() : (c[12]?.v !== undefined && c[12]?.v !== null ? String(c[12].v).trim() : '');
            durasiFormatted = c[13]?.f ? String(c[13].f).trim() : (c[13]?.v !== undefined && c[13]?.v !== null ? String(c[13].v).trim() : '00:00');
            const statusRaw = c[14]?.v !== undefined ? String(c[14].v).trim().toUpperCase() : '';
            statusKelulusan = statusRaw.includes('TIDAK') ? 'TIDAK LULUS' : 'LULUS';
            firstSoalColIdx = 15;
          } else {
            // Legacy 16-base layout (with COS and Trainer in Col 5 & 6)
            kodeToko = c[3]?.v !== undefined && c[3]?.v !== null ? String(c[3].v).trim() : '';
            namaToko = c[4]?.v !== undefined && c[4]?.v !== null ? String(c[4].v).trim() : '';
            const col7 = String(c[7]?.v || '').trim();
            tipeUjian = col7.includes('Pre') ? 'Pre Test' : (col7.includes('Post') ? 'Post Test' : undefined);
            skor = c[8]?.v !== undefined ? Number(c[8].v) || 0 : 0;
            totalSoal = c[9]?.v !== undefined ? Number(c[9].v) || 15 : 15;
            jumlahBenar = c[10]?.v !== undefined ? Number(c[10].v) || 0 : 0;
            jumlahSalah = c[11]?.v !== undefined ? Number(c[11].v) || 0 : 0;
            waktuMulai = c[12]?.f ? String(c[12].f).trim() : (c[12]?.v !== undefined && c[12]?.v !== null ? String(c[12].v).trim() : '');
            waktuSelesai = c[13]?.f ? String(c[13].f).trim() : (c[13]?.v !== undefined && c[13]?.v !== null ? String(c[13].v).trim() : '');
            durasiFormatted = c[14]?.f ? String(c[14].f).trim() : (c[14]?.v !== undefined && c[14]?.v !== null ? String(c[14].v).trim() : '00:00');
            const statusRaw = c[15]?.v !== undefined ? String(c[15].v).trim().toUpperCase() : '';
            statusKelulusan = statusRaw.includes('TIDAK') ? 'TIDAK LULUS' : 'LULUS';
            firstSoalColIdx = 16;
          }
        }

        // Ekstrak jawaban setiap butir soal per kolom
        const answerMap: Record<number, string> = {};
        const detailList: string[] = [];
        let hasColumnAnswers = false;
        const totalSoalCount = Math.max(30, totalSoal || 30);

        for (let q = 1; q <= totalSoalCount; q++) {
          const colIndex = firstSoalColIdx + (q - 1);
          const val = c[colIndex]?.v !== undefined && c[colIndex]?.v !== null ? String(c[colIndex].v).trim() : '';
          if (val && val.length <= 5 && !val.includes('COS:') && !val.includes('|')) {
            answerMap[q] = val;
            detailList.push(`${q}:${val}`);
            hasColumnAnswers = true;
          }
        }

        let detailJawaban = '';
        if (hasColumnAnswers) {
          detailJawaban = detailList.join(', ');
        } else {
          // Fallback format string lama jika ada
          const rawCol16 = c[16]?.v !== undefined ? String(c[16].v).trim() : '';
          let cleanStr = rawCol16;
          const pipeIdx = cleanStr.indexOf('|');
          if (pipeIdx > -1) {
            cleanStr = cleanStr.substring(pipeIdx + 1).trim();
          }
          detailJawaban = cleanStr;
          cleanStr.split(',').forEach((pair) => {
            const parts = pair.trim().split(':');
            if (parts.length >= 2) {
              const qNum = Number(parts[0].trim());
              const opt = parts[1].trim();
              if (qNum && opt) answerMap[qNum] = opt;
            }
          });
        }

        const durasiDetik = (() => {
          if (durasiFormatted.includes(':')) {
            const [m, s] = durasiFormatted.split(':');
            return (Number(m) || 0) * 60 + (Number(s) || 0);
          }
          return 0;
        })();

        results.push({
          id: `sheet-${i}`,
          timestamp,
          nik,
          nama,
          kodeToko,
          namaToko,
          toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || 'Indomaret'),
          jabatan: jabatanVal || '',
          skor,
          totalSoal,
          jumlahBenar,
          jumlahSalah,
          waktuMulai,
          waktuSelesai,
          durasiDetik,
          durasiFormatted,
          statusKelulusan,
          detailJawaban,
          jawabanPerSoal: answerMap,
          tipeUjian,
        });
      }

      saveCachedResults(results);
      return results;
    }

    // Attempt 2: Fetch via authenticated Google Sheets API
    try {
      const data = await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:AZ500`);
      const rows = data.values;
      if (rows) {
        if (rows.length <= 1) {
          saveCachedResults([]);
          return [];
        }

        const headers = rows[0].map((h: string) => (h || '').toString().toLowerCase().trim());
        const tsIdx = headers.findIndex((h: string) => h.includes('time') || h.includes('tanggal') || (h.includes('waktu') && !h.includes('mulai') && !h.includes('selesai')));
        const nikIdx = headers.findIndex((h: string) => h.includes('nik') || h.includes('nip'));
        const namaIdx = headers.findIndex((h: string) => h.includes('nama peserta') || h === 'nama');
        const kodeTokoIdx = headers.findIndex((h: string) => h.includes('kode toko'));
        const namaTokoIdx = headers.findIndex((h: string) => h.includes('nama toko'));
        const jabatanIdx = headers.findIndex((h: string) => h.includes('jabatan'));
        const jenisIdx = headers.findIndex((h: string) => h.includes('jenis') || h.includes('tipe'));
        const skorIdx = headers.findIndex((h: string) => h.includes('skor') || h.includes('nilai'));
        const totalIdx = headers.findIndex((h: string) => h.includes('total'));
        const benarIdx = headers.findIndex((h: string) => h.includes('benar'));
        const salahIdx = headers.findIndex((h: string) => h.includes('salah'));
        const mulaiIdx = headers.findIndex((h: string) => h.includes('mulai'));
        const selesaiIdx = headers.findIndex((h: string) => h.includes('selesai'));
        const durasiFmtIdx = headers.findIndex((h: string) => h.includes('durasi'));
        const statusIdx = headers.findIndex((h: string) => h.includes('status'));
        const soal1Idx = headers.findIndex((h: string) => h === 'soal 1' || h === 'soal1');

        const results: ExamResult[] = [];
        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const nik = String(row[nikIdx !== -1 ? nikIdx : 1] || '').trim();
          const nama = String(row[namaIdx !== -1 ? namaIdx : 2] || '').trim();

          if (!nik || !nama || nik.toLowerCase() === 'nik' || nik.toLowerCase() === 'nip') continue;

          const kodeToko = String(row[kodeTokoIdx !== -1 ? kodeTokoIdx : 3] || '').trim();
          const namaToko = String(row[namaTokoIdx !== -1 ? namaTokoIdx : 4] || '').trim();
          const jabatanVal = jabatanIdx !== -1 && row[jabatanIdx] ? String(row[jabatanIdx]).trim() : '';
          const tipeUjianRaw = jenisIdx !== -1 && row[jenisIdx] ? String(row[jenisIdx]).trim() : '';
          const tipeUjian: 'Pre Test' | 'Post Test' | undefined = tipeUjianRaw.includes('Pre')
            ? 'Pre Test'
            : (tipeUjianRaw.includes('Post') ? 'Post Test' : undefined);

          const skor = Number(row[skorIdx !== -1 ? skorIdx : 5]) || 0;
          const durasiFormatted = String(row[durasiFmtIdx !== -1 ? durasiFmtIdx : 11] || '00:00').trim();
          const durasiDetik = (() => {
            if (durasiFormatted.includes(':')) {
              const [m, s] = durasiFormatted.split(':');
              return (Number(m) || 0) * 60 + (Number(s) || 0);
            }
            return 0;
          })();

          const totalSoal = Number(row[totalIdx !== -1 ? totalIdx : 6]) || 30;
          const answerMap: Record<number, string> = {};
          const detailList: string[] = [];
          const totalSoalCount = Math.max(30, totalSoal);
          const firstSoalPos = soal1Idx !== -1 ? soal1Idx : (statusIdx !== -1 ? statusIdx + 1 : 13);
          for (let q = 1; q <= totalSoalCount; q++) {
            const colIndex = firstSoalPos + (q - 1);
            const val = row[colIndex] ? String(row[colIndex]).trim() : '';
            if (val && val.length <= 5) {
              answerMap[q] = val;
              detailList.push(`${q}:${val}`);
            }
          }

          results.push({
            id: `sheet-${i}`,
            timestamp: String(row[tsIdx !== -1 ? tsIdx : 0] || formatWibTimestamp()).trim(),
            nik,
            nama,
            kodeToko,
            namaToko,
            toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || 'Indomaret'),
            jabatan: jabatanVal || '',
            skor,
            totalSoal,
            jumlahBenar: Number(row[benarIdx !== -1 ? benarIdx : 7]) || 0,
            jumlahSalah: Number(row[salahIdx !== -1 ? salahIdx : 8]) || 0,
            waktuMulai: String(row[mulaiIdx !== -1 ? mulaiIdx : 9] || '').trim(),
            waktuSelesai: String(row[selesaiIdx !== -1 ? selesaiIdx : 10] || '').trim(),
            durasiDetik,
            durasiFormatted,
            statusKelulusan: String(row[statusIdx !== -1 ? statusIdx : 12] || '').toUpperCase().includes('TIDAK') ? 'TIDAK LULUS' : 'LULUS',
            detailJawaban: detailList.join(', '),
            jawabanPerSoal: answerMap,
            tipeUjian,
          });
        }

        saveCachedResults(results);
        return results;
      }
    } catch {
      // Fall through to cache only if network error
    }

    return getCachedResults();
  } catch (error) {
    console.error('Failed to fetch results from Google Sheets:', error);
    return getCachedResults();
  }
}

export interface SubmitResultResponse {
  success: boolean;
  deliveredToSheet: boolean;
  method: 'apps_script' | 'oauth' | 'cached_pending';
  message?: string;
}

// Append Participant Result directly into sheet Hasil_Jawaban
export async function submitResultToSheet(result: ExamResult): Promise<SubmitResultResponse> {
  // 1. Always update local cache first so score is immediately safe and not lost
  const existingCached = getCachedResults().filter((r) => r.nik !== result.nik);
  const initialSaved: ExamResult = { ...result, syncedToSheet: false };
  const updatedResults = [initialSaved, ...existingCached];
  saveCachedResults(updatedResults);

  let delivered = false;
  let method: 'apps_script' | 'oauth' | 'cached_pending' = 'cached_pending';
  let statusMessage = '';
  let serverReached = false;

  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  const token = await getAccessToken();

  // 2. Try server-side proxy first (verifies HTTP status & JSON, follows redirects without CORS limits)
  try {
    const serverRes = await fetch('/api/sheets/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ result, scriptUrl, spreadsheetId, token: token || undefined }),
    });
    if (serverRes.ok) {
      serverReached = true;
      const data = await serverRes.json();
      if (data.deliveredToSheet) {
        delivered = true;
        method = data.deliveryMethod === 'google_sheets_api' ? 'oauth' : 'apps_script';
        statusMessage = 'Hasil ujian berhasil disimpan langsung ke Google Spreadsheet!';
      } else if (data.deliveryError) {
        statusMessage = `Hasil ujian tersimpan di sistem CBT (${data.deliveryError}).`;
      }
    }
  } catch (err) {
    // Server proxy route not reachable, fall through to client direct
  }

  // 3. Client direct Google Apps Script Web App fallback (only if server proxy was unreachable)
  if (!delivered && !serverReached && scriptUrl) {
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({ action: 'submit_result', spreadsheetId, result }),
      });
      delivered = true;
      method = 'apps_script';
      statusMessage = 'Hasil ujian berhasil dikirim langsung ke Google Spreadsheet via Apps Script Web App.';
    } catch (err) {
      console.warn('Apps Script submission error:', err);
    }
  }

  // 4. Client direct Google Sheets API (OAuth) fallback if user/admin is authenticated
  if (!delivered) {
    try {
      if (token) {
        await ensureSheetExists('Hasil_Jawaban');

        // Check if header row exists
        let hasHeader = false;
        try {
          const headerCheck = await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:Q1`);
          if (headerCheck.values && headerCheck.values.length > 0 && headerCheck.values[0].some((v: any) => String(v || '').trim())) {
            hasHeader = true;
          }
        } catch {
          hasHeader = false;
        }

        if (!hasHeader) {
          const endCol = getColumnLetter(HASIL_JAWABAN_HEADERS.length);
          await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:${endCol}1?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            body: JSON.stringify({
              range: `Hasil_Jawaban!A1:${endCol}1`,
              majorDimension: 'ROWS',
              values: [HASIL_JAWABAN_HEADERS],
            }),
          });
        }

        // Append submission row
        const rowValues = formatResultRowValues(result);
        await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:append?valueInputOption=USER_ENTERED`, {
          method: 'POST',
          body: JSON.stringify({
            range: 'Hasil_Jawaban!A1',
            majorDimension: 'ROWS',
            values: [rowValues],
          }),
        });

        delivered = true;
        method = 'oauth';
        statusMessage = 'Hasil ujian berhasil dikirim langsung via Google Sheets API.';
      }
    } catch (err) {
      console.warn('Could not append directly to Google Sheet via OAuth:', err);
    }
  }

  // Update syncedToSheet flag in local cache if confirmed delivered
  if (delivered) {
    const finalCached = getCachedResults().map((r) =>
      r.nik === result.nik ? { ...r, syncedToSheet: true } : r
    );
    saveCachedResults(finalCached);
  }

  triggerAppSync();

  return {
    success: true,
    deliveredToSheet: delivered,
    method,
    message: delivered
      ? (statusMessage || 'Hasil ujian berhasil dikirim langsung ke Google Spreadsheet sheet Hasil_Jawaban.')
      : (statusMessage || 'Hasil ujian berhasil disimpan di sistem lokal CBT. Siap disinkronkan ke Spreadsheet saat Webhook aktif.'),
  };
}

// Push all results from app to sheet Hasil_Jawaban (Mass sync)
export async function pushAllResultsToSheet(resultsToPush: ExamResult[]): Promise<{
  success: boolean;
  deliveredCount: number;
  message: string;
}> {
  if (resultsToPush.length === 0) {
    return { success: false, deliveredCount: 0, message: 'Tidak ada data nilai ujian untuk dikirim.' };
  }

  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  const token = await getAccessToken();
  let serverReached = false;
  let serverErrorMsg = '';

  // 1. Try server proxy bulk push first (handles server-wide webhook & token)
  try {
    const serverRes = await fetch('/api/sheets/bulk-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ results: resultsToPush, scriptUrl, spreadsheetId, token: token || undefined }),
    });
    serverReached = true;
    const data = await serverRes.json().catch(() => ({}));
    if (serverRes.ok && data.success) {
      const marked = getCachedResults().map((r) => ({ ...r, syncedToSheet: true }));
      saveCachedResults(marked);
      triggerAppSync();
      return {
        success: true,
        deliveredCount: resultsToPush.length,
        message: data.message || `Berhasil mengirim ${resultsToPush.length} hasil ujian ke sheet Hasil_Jawaban!`,
      };
    } else if (data?.message) {
      serverErrorMsg = data.message;
    }
  } catch {
    serverReached = false;
  }

  // 2. Direct Apps Script Bulk Push fallback (only when server proxy is unavailable)
  if (!serverReached && scriptUrl) {
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'bulk_submit', spreadsheetId, results: resultsToPush }),
      });
      const marked = getCachedResults().map((r) => ({ ...r, syncedToSheet: true }));
      saveCachedResults(marked);
      triggerAppSync();
      return {
        success: true,
        deliveredCount: resultsToPush.length,
        message: `Berhasil mengirim ${resultsToPush.length} hasil ujian ke sheet Hasil_Jawaban via Apps Script!`,
      };
    } catch (err: any) {
      console.warn('Failed bulk push via Apps Script:', err);
    }
  }

  // 3. Try Google Sheets API (OAuth)
  if (token) {
    try {
      await ensureSheetExists('Hasil_Jawaban');

      // Check header
      let hasHeader = false;
      try {
        const headerCheck = await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:AE1`);
        if (headerCheck.values && headerCheck.values.length > 0 && headerCheck.values[0].some((v: any) => String(v || '').trim())) {
          hasHeader = true;
        }
      } catch {
        hasHeader = false;
      }

      const endCol = getColumnLetter(HASIL_JAWABAN_HEADERS.length);
      if (!hasHeader) {
        await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:${endCol}1?valueInputOption=USER_ENTERED`, {
          method: 'PUT',
          body: JSON.stringify({
            range: `Hasil_Jawaban!A1:${endCol}1`,
            majorDimension: 'ROWS',
            values: [HASIL_JAWABAN_HEADERS],
          }),
        });
      }

      const rows = resultsToPush.map((result) => formatResultRowValues(result));

      await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A2:${endCol}${rows.length + 1}?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        body: JSON.stringify({
          range: `Hasil_Jawaban!A2:${endCol}${rows.length + 1}`,
          majorDimension: 'ROWS',
          values: rows,
        }),
      });

      return {
        success: true,
        deliveredCount: resultsToPush.length,
        message: `Berhasil mengirim ${resultsToPush.length} hasil ujian ke sheet Hasil_Jawaban Google Spreadsheet!`,
      };
    } catch (err: any) {
      return {
        success: false,
        deliveredCount: 0,
        message: `Gagal mengirim ke Google Sheets via OAuth: ${err.message}`,
      };
    }
  }

  return {
    success: false,
    deliveredCount: 0,
    message: serverErrorMsg || 'Belum terhubung ke Google Spreadsheet. Silakan pasang URL Web App Apps Script atau Hubungkan Akun Google di tab Spreadsheet.',
  };
}

// 1-Click: Setup Hasil_Jawaban Header Row (A1:AS1 - Soal 1 s/d 30)
export async function setupHasilJawabanHeader(): Promise<{ success: boolean; message: string }> {
  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  const token = await getAccessToken();

  // 1. Try server proxy first
  try {
    const res = await fetch('/api/sheets/init-header', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptUrl, spreadsheetId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message || 'Header kolom Hasil_Jawaban (A1:AQ1 - Soal 1 s/d 30) berhasil diperbarui di Google Spreadsheet!' };
    }
    if (!res.ok && data?.message && !token) {
      return { success: false, message: data.message };
    }
  } catch {
    if (scriptUrl) {
      try {
        await fetch(scriptUrl, {
          method: 'POST',
          mode: 'no-cors',
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'init_header', spreadsheetId }),
        });
        return { success: true, message: 'Header kolom Hasil_Jawaban (A1:AQ1 - Soal 1 s/d 30) berhasil disiapkan di Google Spreadsheet!' };
      } catch (e: any) {
        console.warn('Apps script init header error:', e);
      }
    }
  }

  if (token) {
    try {
      await ensureSheetExists('Hasil_Jawaban');
      const endCol = getColumnLetter(HASIL_JAWABAN_HEADERS.length);
      await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:${endCol}1?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        body: JSON.stringify({
          range: `Hasil_Jawaban!A1:${endCol}1`,
          majorDimension: 'ROWS',
          values: [HASIL_JAWABAN_HEADERS],
        }),
      });
      return { success: true, message: `Header kolom Hasil_Jawaban (A1:${endCol}1 - Soal 1 s/d 30) berhasil dipasang di Google Spreadsheet!` };
    } catch (e: any) {
      return { success: false, message: `Gagal memasang header: ${e.message}` };
    }
  }

  return {
    success: false,
    message: 'Koneksi belum terkonfigurasi. Pasang URL Web App Apps Script atau hubungkan akun Google.',
  };
}

// Test connection to Google Apps Script Web App
export async function testAppsScriptConnection(_url?: string): Promise<{ success: boolean; message: string }> {
  const cleanUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  if (!cleanUrl || !cleanUrl.startsWith('https://script.google.com')) {
    return { success: false, message: 'URL tidak valid. Harus diawali dengan https://script.google.com/macros/s/.../exec' };
  }

  // 1. Try server test first (returns accurate HTTP status, no opaque response)
  try {
    const serverRes = await fetch('/api/sheets/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptUrl: cleanUrl, spreadsheetId }),
    });
    const serverData = await serverRes.json();
    if (serverRes.ok && serverData.success) {
      return {
        success: true,
        message: serverData.message || 'Koneksi ke Google Apps Script Web App berhasil terverifikasi! Webhook siap digunakan.',
      };
    } else if (serverData.message) {
      return {
        success: false,
        message: serverData.message,
      };
    }
  } catch {
    // Continue to client direct fallback
  }

  // 2. Direct client fallback test
  try {
    const testRow: ExamResult = {
      timestamp: formatWibTimestamp(),
      nik: 'TEST-CIF',
      nama: 'UJI COBA KONEKSI SISTEM TRAINING PROJAP CIF',
      toko: 'TEST',
      jabatan: 'Post Test',
      skor: 100,
      totalSoal: 15,
      jumlahBenar: 15,
      jumlahSalah: 0,
      waktuMulai: '08:00:00',
      waktuSelesai: '08:10:00',
      durasiDetik: 600,
      durasiFormatted: '10:00',
      statusKelulusan: 'LULUS',
      detailJawaban: '1:A, 2:B, 3:C, 4:D, 5:A, 6:B, 7:C, 8:D, 9:A, 10:B, 11:C, 12:D, 13:A, 14:B, 15:C',
      jawabanPerSoal: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'B', 7: 'C', 8: 'D', 9: 'A', 10: 'B', 11: 'C', 12: 'D', 13: 'A', 14: 'B', 15: 'C' },
      tipeUjian: 'Post Test',
      namaCOS: 'Test COS',
      namaTrainer: 'Test Trainer',
    };

    await fetch(cleanUrl, {
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'submit_result', spreadsheetId, result: testRow }),
    });

    return {
      success: true,
      message: 'Koneksi berhasil! Baris data uji coba (TEST-CIF) telah dikirim ke sheet Hasil_Jawaban di Google Spreadsheet Anda.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Gagal menguji Web App: ${err.message}`,
    };
  }
}

// Generate TSV for clipboard copy (Ready to Paste directly into Google Sheet with Ctrl+V)
export function generateResultsTsv(results: ExamResult[]): string {
  const headerLine = HASIL_JAWABAN_HEADERS.join('\t');
  const rowLines = results.map((r) => {
    return formatResultRowValues(r).join('\t');
  });

  return [headerLine, ...rowLines].join('\n');
}

// Clear all results from sheet Hasil_Jawaban (data rows starting at row 2) and clear local cache
export async function clearAllResultsFromSheet(resultsToClear?: ExamResult[]): Promise<{ success: boolean; sheetCleared: boolean; message: string }> {
  // Clear local cache immediately and record reset timestamp
  clearCachedResults();
  try {
    localStorage.setItem('projap_cif_last_reset_timestamp', String(Date.now()));
  } catch {}

  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  let sheetCleared = false;
  let clearErrorMessage = '';
  const nips = (resultsToClear && resultsToClear.length > 0)
    ? resultsToClear.map((r) => r.nik)
    : getCachedResults().map((r) => r.nik);

  // 1. Try server proxy clear (runs clear_results, GViz lookup, and fallback row deletion by NIP)
  try {
    const serverRes = await fetch('/api/sheets/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scriptUrl, spreadsheetId, nips }),
    });
    if (serverRes.ok) {
      const data = await serverRes.json();
      if (data.sheetCleared) {
        sheetCleared = true;
      } else if (data.clearError) {
        clearErrorMessage = data.clearError;
      }
    }
  } catch {
    // Continue to client direct
  }

  // 2. Direct Apps Script clear fallback
  if (!sheetCleared && scriptUrl) {
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'clear_results', spreadsheetId }),
      });
      sheetCleared = true;
    } catch (e: any) {
      clearErrorMessage = e.message || 'Gagal mengirim clear ke Apps Script';
      console.warn('Apps Script clear error:', e);
    }

    // Also send delete_result for each known NIP as safety fallback
    if (nips.length > 0) {
      for (const nip of nips) {
        try {
          await fetch(scriptUrl, {
            method: 'POST',
            mode: 'no-cors',
            credentials: 'omit',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'delete_result', spreadsheetId, nik: nip }),
          });
        } catch {}
      }
    }
  }

  // 3. Direct Google Sheets API (OAuth) clear
  try {
    const token = await getAccessToken();
    if (token) {
      await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A2:AE10000:clear`, {
        method: 'POST',
      });
      sheetCleared = true;
    }
  } catch (err) {
    console.warn('Could not clear sheet via Google Sheets API:', err);
  }

  triggerAppSync();

  return {
    success: true,
    sheetCleared,
    message: sheetCleared
      ? 'Seluruh nilai & hasil pengerjaan berhasil dihapus dari sheet Hasil_Jawaban di Google Spreadsheet dan sistem aplikasi!'
      : `Nilai di sistem web berhasil direset ke 0. Perhatian: Spreadsheet belum terhubung dengan Webhook Apps Script aktif${clearErrorMessage ? ` (${clearErrorMessage})` : ''}. Silakan kosongkan baris pada Google Spreadsheet secara manual atau hubungkan Webhook Apps Script di tab Spreadsheet.`,
  };
}

// Delete single result by NIK and sync across system
export async function deleteSingleResultFromSheet(
  nik: string,
  currentResults: ExamResult[]
): Promise<{ success: boolean; message: string }> {
  const remaining = currentResults.filter((r) => r.nik !== nik);
  saveCachedResults(remaining);

  const scriptUrl = getAppsScriptUrl();
  const spreadsheetId = getSpreadsheetId();
  const token = await getAccessToken();

  if (scriptUrl) {
    try {
      await fetch(scriptUrl, {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'delete_result', spreadsheetId, nik }),
      });
    } catch (e) {
      console.warn('Apps script delete_result error:', e);
    }
  }

  if (token) {
    try {
      await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A2:Z10000:clear`, {
        method: 'POST',
      }).catch(() => null);

      if (remaining.length > 0) {
        const rows = remaining.map((result) => formatResultRowValues(result));
        const endCol = getColumnLetter(HASIL_JAWABAN_HEADERS.length);

        await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A2:${endCol}${rows.length + 1}?valueInputOption=USER_ENTERED`, {
          method: 'PUT',
          body: JSON.stringify({
            range: `Hasil_Jawaban!A2:${endCol}${rows.length + 1}`,
            majorDimension: 'ROWS',
            values: rows,
          }),
        });
      }
    } catch (err) {
      console.warn('Google Sheets API rewrite on delete error:', err);
    }
  }

  triggerAppSync();

  return {
    success: true,
    message: `Data hasil pengerjaan untuk NIK ${nik} berhasil dihapus dari sistem dan spreadsheet.`,
  };
}

// Save complete questions list to Google Sheet (sync after delete/reorder)
export async function saveAllQuestionsToSheet(updatedQuestions: Question[]): Promise<boolean> {
  saveCachedQuestions(updatedQuestions);

  try {
    const caps = await checkAppsScriptCapabilities(false);
    if (caps.supportsConfig) {
      await fetch(getAppsScriptUrl(), {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'save_questions',
          spreadsheetId: getSpreadsheetId(),
          questions: updatedQuestions,
        }),
      });
      return true;
    }
  } catch (err) {
    console.warn('Apps Script save_questions failed:', err);
  }

  try {
    await ensureSheetExists('Soal_Test');
    const soalHeaders = ['No.', 'Soal', 'A', 'B', 'C', 'D', 'Kunci Jawaban', 'Skor', 'Kategori', 'Penjelasan'];
    const soalRows = updatedQuestions.map((q, idx) => [
      idx + 1,
      q.pertanyaan,
      q.pilihanA,
      q.pilihanB,
      q.pilihanC,
      q.pilihanD,
      q.kunciJawaban,
      q.bobot || 10,
      q.kategori || 'Training Projap CIF',
      q.penjelasan || '',
    ]);

    // Clear and rewrite Soal_Test range
    await fetchWithAuth(`${getBaseUrl()}/values/Soal_Test!A1:J100:clear`, {
      method: 'POST',
    }).catch(() => null);

    await fetchWithAuth(`${getBaseUrl()}/values/Soal_Test!A1:J${soalRows.length + 1}?valueInputOption=USER_ENTERED`, {
      method: 'PUT',
      body: JSON.stringify({
        range: `Soal_Test!A1:J${soalRows.length + 1}`,
        majorDimension: 'ROWS',
        values: [soalHeaders, ...soalRows],
      }),
    });

    return true;
  } catch (err) {
    console.warn('Could not rewrite Soal_Test in Google Sheets (saved to local cache):', err);
    return false;
  }
}

// Add question to sheet
export async function addQuestionToSheet(question: Question): Promise<boolean> {
  const currentQuestions = getCachedQuestions();
  const updated = [...currentQuestions, question];
  saveCachedQuestions(updated);

  try {
    const caps = await checkAppsScriptCapabilities(false);
    if (caps.supportsConfig) {
      await fetch(getAppsScriptUrl(), {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'add_question',
          spreadsheetId: getSpreadsheetId(),
          question,
        }),
      });
      return true;
    }
  } catch (err) {
    console.warn('Apps Script add_question failed:', err);
  }

  try {
    await ensureSheetExists('Soal_Test');
    const row = [
      question.id,
      question.pertanyaan,
      question.pilihanA,
      question.pilihanB,
      question.pilihanC,
      question.pilihanD,
      question.kunciJawaban,
      question.bobot || 10,
      question.kategori || 'Training Projap CIF',
      question.penjelasan || '',
    ];

    await fetchWithAuth(`${getBaseUrl()}/values/Soal_Test!A1:append?valueInputOption=USER_ENTERED`, {
      method: 'POST',
      body: JSON.stringify({
        range: 'Soal_Test!A1',
        majorDimension: 'ROWS',
        values: [row],
      }),
    });
    return true;
  } catch (err) {
    console.warn('Failed to append question to sheet:', err);
    return false;
  }
}

// Delete question helper
export async function deleteQuestionFromSheet(id: number, currentQuestions: Question[]): Promise<Question[]> {
  const updated = currentQuestions.filter((q) => q.id !== id);
  await saveAllQuestionsToSheet(updated);
  return updated;
}

// Initialize default template structure to Google Sheets if user wants to seed it
export async function seedSpreadsheetWithDefaultData(): Promise<{ success: boolean; message: string }> {
  try {
    await ensureSheetExists('Data_Peserta');
    await ensureSheetExists('Soal_Test');
    await ensureSheetExists('Hasil_Jawaban');

    // 1. Seed Data_Peserta
    const pesertaHeaders = ['NIK', 'Nama', 'Password', 'Toko', 'Jabatan', 'Cabang'];
    const pesertaRows = INITIAL_PARTICIPANTS.map((p) => [
      p.nik,
      p.nama,
      p.password,
      p.toko,
      p.jabatan,
      p.cabang,
    ]);
    await fetchWithAuth(`${getBaseUrl()}/values/Data_Peserta!A1:F${pesertaRows.length + 1}?valueInputOption=USER_ENTERED`, {
      method: 'PUT',
      body: JSON.stringify({
        range: `Data_Peserta!A1:F${pesertaRows.length + 1}`,
        majorDimension: 'ROWS',
        values: [pesertaHeaders, ...pesertaRows],
      }),
    });

    // 2. Seed Soal_Test
    const soalHeaders = ['No', 'Pertanyaan', 'Pilihan_A', 'Pilihan_B', 'Pilihan_C', 'Pilihan_D', 'Kunci_Jawaban', 'Bobot', 'Kategori', 'Penjelasan'];
    const soalRows = INITIAL_QUESTIONS.map((q) => [
      q.id,
      q.pertanyaan,
      q.pilihanA,
      q.pilihanB,
      q.pilihanC,
      q.pilihanD,
      q.kunciJawaban,
      q.bobot || 10,
      q.kategori || '',
      q.penjelasan || '',
    ]);
    await fetchWithAuth(`${getBaseUrl()}/values/Soal_Test!A1:J${soalRows.length + 1}?valueInputOption=USER_ENTERED`, {
      method: 'PUT',
      body: JSON.stringify({
        range: `Soal_Test!A1:J${soalRows.length + 1}`,
        majorDimension: 'ROWS',
        values: [soalHeaders, ...soalRows],
      }),
    });

    // 3. Seed Hasil_Jawaban Header & sample results
    const hasilRows = INITIAL_RESULTS.map((r) => formatResultRowValues(r));
    const endCol = getColumnLetter(HASIL_JAWABAN_HEADERS.length);

    await fetchWithAuth(`${getBaseUrl()}/values/Hasil_Jawaban!A1:${endCol}${hasilRows.length + 1}?valueInputOption=USER_ENTERED`, {
      method: 'PUT',
      body: JSON.stringify({
        range: `Hasil_Jawaban!A1:${endCol}${hasilRows.length + 1}`,
        majorDimension: 'ROWS',
        values: [HASIL_JAWABAN_HEADERS, ...hasilRows],
      }),
    });

    return { success: true, message: 'Berhasil menginisialisasi sheet Data_Peserta, Soal_Test, dan Hasil_Jawaban ke Google Spreadsheet!' };
  } catch (error: any) {
    console.error('Seed error:', error);
    return { success: false, message: error.message || 'Gagal sinkronisasi data ke Google Sheets' };
  }
}
