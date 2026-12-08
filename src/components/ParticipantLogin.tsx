import React, { useState } from 'react';
import {
  User,
  KeyRound,
  LogIn,
  Clock,
  CheckCircle2,
  AlertCircle,
  Building2,
  Sparkles,
  BookOpen,
  Lock,
  Eye,
  EyeOff,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Mail,
  Phone,
} from 'lucide-react';
import { Participant, ExamConfig, ExamResult } from '../types';
import {
  getRunningDatePasswords,
  verifyDailyDatePassword,
  savePintarCredentialsToSheet,
  getCachedDataLogin,
  getCachedParticipants,
} from '../lib/sheetsService';

interface ParticipantLoginProps {
  participants: Participant[];
  dataLogin?: Participant[];
  onLoginSuccess: (participant: Participant) => void;
  examConfig: ExamConfig;
  totalQuestions: number;
  existingResults: ExamResult[];
  onViewResult: (result: ExamResult) => void;
  onOpenAdminLogin: () => void;
  onRefreshParticipants?: () => Promise<void>;
}

export const ParticipantLogin: React.FC<ParticipantLoginProps> = ({
  participants,
  dataLogin = [],
  onLoginSuccess,
  examConfig,
  existingResults,
  onViewResult,
  onOpenAdminLogin,
  onRefreshParticipants,
}) => {
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCheckingNik, setIsCheckingNik] = useState(false);
  const [authenticatedUser, setAuthenticatedUser] = useState<Participant | null>(null);

  const [nomorWa, setNomorWa] = useState('');
  const [emailPintar, setEmailPintar] = useState('');
  const [passwordPintar, setPasswordPintar] = useState('');
  const [showPintarPassword, setShowPintarPassword] = useState(false);
  const [isDataConfirmed, setIsDataConfirmed] = useState(false);
  const [isSavingPintar, setIsSavingPintar] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isExamOpen = examConfig.isExamOpen !== false;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isExamOpen) {
      setErrorMsg('Pintu ujian saat ini sedang ditutup oleh Admin / Trainer. Mohon tunggu hingga ujian dibuka.');
      return;
    }

    const cleanNik = nik.trim();
    const cleanPass = password.trim();

    if (!cleanNik || !cleanPass) {
      setErrorMsg('Harap masukkan NIK dan Password Anda.');
      return;
    }

    // Match participant in sheet data (prioritize Data_Login first, then merged participants)
    let foundByNik =
      dataLogin.find((p) => p.nik.toString().trim() === cleanNik) ||
      participants.find((p) => p.nik.toString().trim() === cleanNik);

    // If not found yet (e.g. fresh mobile device before initial GViz sync settled), force a fresh check
    if (!foundByNik && onRefreshParticipants) {
      setIsCheckingNik(true);
      try {
        await onRefreshParticipants();
        const freshLogin = getCachedDataLogin();
        const freshParticipants = getCachedParticipants();
        foundByNik =
          freshLogin.find((p) => p.nik.toString().trim() === cleanNik) ||
          freshParticipants.find((p) => p.nik.toString().trim() === cleanNik);
      } catch {
        // Ignore refresh error
      } finally {
        setIsCheckingNik(false);
      }
    }

    if (foundByNik) {
      // Password validation: dynamic running date password (format: Tahun, Bulan, Tanggal) or custom password from sheet
      const isDailyPass = verifyDailyDatePassword(cleanPass);
      const isCustomPass = Boolean(foundByNik.password && foundByNik.password.trim() === cleanPass);
      if (isDailyPass || isCustomPass) {
        const kodeToko = foundByNik.kodeToko || (foundByNik.toko?.includes(' - ') ? foundByNik.toko.split(' - ')[0].trim() : '');
        const namaToko = foundByNik.namaToko || (foundByNik.toko?.includes(' - ') ? foundByNik.toko.split(' - ')[1].trim() : foundByNik.toko || '');
        const verifiedUser: Participant = {
          ...foundByNik,
          kodeToko,
          namaToko,
          toko: kodeToko && namaToko ? `${kodeToko} - ${namaToko}` : (namaToko || kodeToko || ''),
        };
        setAuthenticatedUser(verifiedUser);
        setNomorWa(foundByNik.nomorWa || '');
        setEmailPintar('');
        setPasswordPintar('');
        setIsDataConfirmed(false);
        setValidationError(null);
      } else {
        setErrorMsg(
          'Password yang Anda masukkan salah. Silakan tanyakan password yang benar kepada trainer pengajar.'
        );
      }
    } else {
      setErrorMsg(
        `NIK "${cleanNik}" belum terdaftar dalam database Data_Peserta. Pastikan NIK sudah sesuai atau hubungi trainer.`
      );
    }
  };

  const handleStartExam = async () => {
    if (!authenticatedUser || isSavingPintar) return;
    if (!isExamOpen) {
      setValidationError('Pintu ujian saat ini sedang ditutup oleh Admin / Trainer.');
      return;
    }

    const cleanWa = nomorWa.trim();
    const cleanEmail = emailPintar.trim();
    const cleanPintarPass = passwordPintar.trim();

    if (!cleanWa) {
      setValidationError('Harap isi Nomor Whatsapp Anda terlebih dahulu.');
      return;
    }

    if (!cleanEmail) {
      setValidationError('Harap isi Email PINTAR Anda secara manual terlebih dahulu.');
      return;
    }

    if (!cleanPintarPass) {
      setValidationError('Harap isi Password PINTAR Anda secara manual terlebih dahulu.');
      return;
    }

    if (!isDataConfirmed) {
      setValidationError('Harap centang pernyataan pengecekan data bahwa semua data di atas sudah benar.');
      return;
    }

    setValidationError(null);
    setIsSavingPintar(true);
    try {
      await Promise.race([
        savePintarCredentialsToSheet({
          nik: authenticatedUser.nik,
          nomorWa: cleanWa,
          emailPintar: cleanEmail,
          passwordPintar: cleanPintarPass,
          sheetRowIndex: authenticatedUser.sheetRowIndex,
        }),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch {
      // Proceed even if sheet network call times out; cached locally
    } finally {
      setIsSavingPintar(false);
    }

    onLoginSuccess({
      ...authenticatedUser,
      nomorWa: cleanWa,
      emailPintar: cleanEmail,
      passwordPintar: cleanPintarPass,
      jabatan: authenticatedUser.jabatan || 'CALON STORE CREW BOY (SCB)',
      tipeUjian: 'Post Test',
    });
  };

  // Check if authenticated user already has submitted result
  const userResult = authenticatedUser
    ? existingResults.find((r) => r.nik === authenticatedUser.nik)
    : null;

  return (
    <div className="w-full max-w-md mx-auto px-4 py-3 sm:py-6">
      {/* Mobile Top Welcome Card */}
      <div className="bg-gradient-to-br from-emerald-800 via-teal-800 to-teal-950 rounded-2xl p-5 text-white shadow-md mb-5 relative overflow-hidden">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 rounded-full bg-emerald-400/20 blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-10 -mb-10 w-32 h-32 rounded-full bg-amber-400/15 blur-xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-900/60 border border-emerald-400/30 text-[11px] font-semibold text-emerald-100 mb-2.5 backdrop-blur-xs">
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Portal Training Projap</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white mb-2 leading-snug">
            {examConfig.judulUjian || 'Training Projap CIF H7'}
          </h1>

          <p className="text-xs text-emerald-50/90 leading-relaxed mb-3">
            Selamat datang di sistem kompetensi Training PROJAP. Silakan login menggunakan NIK dan Password ( yang diinfokan sama trainer pengajar )
          </p>

          <div className="inline-flex items-center gap-1.5 bg-teal-950/65 px-3 py-1.5 rounded-lg border border-emerald-500/40 text-xs font-semibold text-amber-300">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>Durasi: <strong>{examConfig.durasiMenit || 20} Menit</strong></span>
          </div>
        </div>
      </div>

      {/* Main Container - Mobile Centered Card */}
      {!authenticatedUser ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 mb-6">
          <div className="flex items-center gap-3 pb-3 mb-4 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
              <LogIn className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Login Peserta Ujian</h2>
            </div>
          </div>

          {!isExamOpen && (
            <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Pintu Ujian Sedang Ditutup</span>
                <span>Saat ini akses ujian sedang ditutup oleh Admin / Trainer. Halaman ini akan otomatis terbuka saat Admin mengaktifkannya.</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Gagal Masuk:</span> {errorMsg}
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="nik-input"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Nomor Induk Karyawan (NIK)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="nik-input"
                  type="text"
                  value={nik}
                  onChange={(e) => setNik(e.target.value)}
                  placeholder="Masukkan NIK Anda"
                  className="w-full pl-10 pr-3.5 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5">
                <label
                  htmlFor="password-input"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  PASSWORD (tanyakan pada trainer pengajar)
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                id="submit-login-btn"
                type="submit"
                disabled={!isExamOpen || isCheckingNik}
                className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-slate-400 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {!isExamOpen
                    ? 'Ujian Sedang Ditutup'
                    : isCheckingNik
                    ? 'Memeriksa Data Peserta...'
                    : 'Masuk ke Ruang Ujian'}
                </span>
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Authenticated Participant Confirmation Card (READONLY DATA DISPLAY) */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 mb-6">
          <div className="flex items-center gap-3 pb-3 mb-4 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Verifikasi Peserta Berhasil</h2>
              <p className="text-[11px] text-slate-500">Data terverifikasi dari sheet Data_Peserta (Readonly)</p>
            </div>
          </div>

          {/* Profile Details from Data_Peserta (NIK, Nama, Kode Toko, Nama Toko - READONLY) */}
          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 mb-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
              <span className="text-slate-500 font-medium">Nomor Induk Karyawan (NIK)</span>
              <span className="font-mono font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                {authenticatedUser.nik}
              </span>
            </div>

            <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
              <span className="text-slate-500 font-medium">Nama Peserta</span>
              <span className="font-bold text-slate-900 text-right">{authenticatedUser.nama}</span>
            </div>

            <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
              <span className="text-slate-500 font-medium">Kode Toko</span>
              <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
                {authenticatedUser.kodeToko || '-'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Nama Toko</span>
              <span className="font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1.5 text-right">
                <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{authenticatedUser.namaToko || '-'}</span>
              </span>
            </div>
          </div>

          {/* Manual Input: Nomor Whatsapp, Email PINTAR & Password PINTAR */}
          <div className="space-y-3 mb-4 pt-2 border-t border-slate-100">
            <div>
              <label
                htmlFor="nomor-wa-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Nomor Whatsapp <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  id="nomor-wa-input"
                  type="tel"
                  value={nomorWa}
                  onChange={(e) => {
                    setNomorWa(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Masukkan Nomor Whatsapp Anda"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="email-pintar-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Email PINTAR <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="email-pintar-input"
                  type="email"
                  value={emailPintar}
                  onChange={(e) => {
                    setEmailPintar(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Masukkan Email PINTAR Anda"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password-pintar-input"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Password PINTAR <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  id="password-pintar-input"
                  type={showPintarPassword ? 'text' : 'password'}
                  value={passwordPintar}
                  onChange={(e) => {
                    setPasswordPintar(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder="Masukkan Password PINTAR Anda"
                  className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPintarPassword(!showPintarPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  aria-label={showPintarPassword ? 'Sembunyikan Password PINTAR' : 'Lihat Password PINTAR'}
                >
                  {showPintarPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Pertanyaan & Centang Konfirmasi Data */}
          <div className="mb-4">
            <label
              htmlFor="confirm-data-checkbox"
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-colors ${
                isDataConfirmed
                  ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                  : 'bg-blue-50/70 border-blue-200 text-slate-800 hover:bg-blue-50'
              }`}
            >
              <input
                id="confirm-data-checkbox"
                type="checkbox"
                checked={isDataConfirmed}
                onChange={(e) => {
                  setIsDataConfirmed(e.target.checked);
                  if (validationError) setValidationError(null);
                }}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
              />
              <span className="text-xs font-semibold leading-relaxed">
                mohon untuk di lakukan pengecekan kembali, apakah semua data diatas sudah benar ?
              </span>
            </label>

            {validationError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2 mt-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
            )}
          </div>

          {/* If participant already finished exam */}
          {userResult && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-amber-900">
                  Anda Sudah Mengerjakan Ujian Ini
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    userResult.statusKelulusan === 'LULUS'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {userResult.statusKelulusan}
                </span>
              </div>
              <p className="text-amber-800 mb-2.5">
                Skor Anda: <strong>{userResult.skor}/100</strong> dengan durasi pengerjaan <strong>{userResult.durasiFormatted}</strong>.
              </p>
              <button
                onClick={() => onViewResult(userResult)}
                className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-xs cursor-pointer"
              >
                Lihat Laporan Hasil Nilai
              </button>
            </div>
          )}

          {/* Aturan Anti-Kecurangan (Peringatan sebelum mulai ujian) */}
          <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-3 text-left mb-4 shadow-2xs">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-xs mb-1">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>SISTEM PENGAWASAN ANTI-KECURANGAN</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Selama ujian berlangsung, <strong>dilarang keras membuka aplikasi lain, melakukan multitasking, berpindah tab browser, atau keluar dari web</strong>. Jika terdeteksi, <strong>jawaban otomatis terkirim dan nilai langsung muncul & terkunci</strong>!
            </p>
          </div>

          {/* If participant was flagged by anti-cheating, block retake */}
          {userResult?.isAutoSubmittedCheating ? (
            <div className="space-y-3 pt-2">
              <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-2xl text-rose-900 text-xs text-left shadow-xs">
                <div className="flex items-center gap-2 font-black text-rose-800 text-sm mb-1.5">
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>Akses Ujian Terkunci (Anti-Kecurangan)</span>
                </div>
                <p className="leading-relaxed mb-3">
                  Sistem mencatat ujian Anda sebelumnya telah <strong>dihentikan dan dikirim secara otomatis</strong> karena terdeteksi keluar dari web / multitasking / membuka aplikasi lain. Anda <strong>tidak diizinkan melanjutkan atau mengulang</strong> ujian.
                </p>
                <button
                  type="button"
                  onClick={() => onViewResult(userResult)}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Lihat Laporan Hasil Nilai Akhir</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAuthenticatedUser(null);
                  setNik('');
                  setPassword('');
                  setNomorWa('');
                  setEmailPintar('');
                  setPasswordPintar('');
                  setIsDataConfirmed(false);
                  setValidationError(null);
                }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                Bukan akun Anda? Ganti NIK
              </button>
            </div>
          ) : (
            /* 1 Tombol Pilihan: Kerjakan Soal Ujian */
            <div className="space-y-3 pt-1">
              <button
                id="btn-kerjakan-ujian"
                type="button"
                disabled={isSavingPintar}
                onClick={handleStartExam}
                className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-emerald-100 shrink-0" />
                <span>{isSavingPintar ? 'Menyimpan Data ke Data_Peserta...' : 'Kerjakan Soal Ujian'}</span>
              </button>

              <button
                type="button"
                disabled={isSavingPintar}
                onClick={() => {
                  setAuthenticatedUser(null);
                  setNik('');
                  setPassword('');
                  setNomorWa('');
                  setEmailPintar('');
                  setPasswordPintar('');
                  setIsDataConfirmed(false);
                  setValidationError(null);
                }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                Bukan akun Anda? Ganti NIK
              </button>
            </div>
          )}
        </div>
      )}

      {/* Admin Login Discreet Trigger at Bottom */}
      <div className="text-center pt-2 pb-6">
        <button
          onClick={onOpenAdminLogin}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-700 transition-colors py-2 px-3 rounded-lg hover:bg-slate-200/60 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Akses Admin / Panitia Pelatihan</span>
        </button>
      </div>
    </div>
  );
};
