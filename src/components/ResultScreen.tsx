import React from 'react';
import {
  CheckCircle2,
  Clock,
  Calendar,
  Building2,
  User,
  ShieldAlert,
} from 'lucide-react';
import { ExamResult, Question, ExamConfig, GFormSchema } from '../types';

interface ResultScreenProps {
  result: ExamResult;
  questions?: Question[];
  config: ExamConfig;
  gformUrl?: string;
  gformSchema?: GFormSchema | null;
  deliveredToSheet?: boolean;
  onGoToLeaderboard: () => void;
  onRetakeExam: () => void;
  onBackToLogin: () => void;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({
  result,
  onBackToLogin,
}) => {
  return (
    <div className="max-w-4xl mx-auto py-6 px-4 sm:px-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 sm:p-8 mb-8 text-center relative overflow-hidden">
        <div className="h-1.5 w-full absolute top-0 left-0 flex">
          <div className="w-1/3 bg-[#005ba9]" />
          <div className="w-1/3 bg-[#ffcc00]" />
          <div className="w-1/3 bg-[#ed1c24]" />
        </div>

        {result.isAutoSubmittedCheating && (
          <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 sm:p-5 mb-5 text-rose-950 flex flex-col sm:flex-row items-start sm:items-center gap-3.5 shadow-xs text-left">
            <div className="w-12 h-12 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-extrabold text-sm sm:text-base text-rose-900 uppercase tracking-wide">
                  Ujian Dihentikan & Dikirim Otomatis oleh Sistem Anti-Kecurangan
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-200 text-rose-900 border border-rose-300">
                  Multitasking Terdeteksi
                </span>
              </div>
              <p className="text-xs sm:text-sm text-rose-800 leading-relaxed">
                {result.cheatingReason || 'Sistem mendeteksi Anda keluar dari halaman web ujian atau membuka aplikasi lain saat mengerjakan.'} Sesuai regulasi training, ujian langsung dihentikan dan seluruh jawaban yang telah terisi otomatis dikirim seketika.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Pengerjaan Sudah Berhasil Dikirim</span>
          </div>
        </div>

        <div className="my-4 pb-6 border-b border-slate-100 flex flex-col items-center justify-center">
          <div className="w-20 h-20 rounded-full bg-emerald-50 border-4 border-emerald-500 text-emerald-600 flex items-center justify-center mb-4 shadow-inner">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2">
            Pengerjaan Ujian Berhasil Dikirim
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed mb-4">
            Terima kasih, seluruh jawaban Anda telah berhasil dikirim dan tercatat ke dalam sistem ujian.
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
            <Clock className="w-4 h-4 text-blue-600" />
            <span>Durasi Pengerjaan: <strong>{result.durasiFormatted}</strong></span>
          </div>
        </div>

        {/* Participant Identification Card */}
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-left max-w-xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <User className="w-4 h-4 text-blue-600 shrink-0" />
            <span><strong>Peserta:</strong> {result.nama} (NIK: {result.nik})</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <span className="font-semibold text-slate-600">Kode Toko:</span>
            <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              {result.kodeToko || 'TC'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong className="text-slate-600 font-semibold">Nama Toko:</strong>{' '}
              <span className="font-bold text-emerald-900">
                {result.namaToko || 'Training Center'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <span className="font-semibold text-slate-600">Cabang:</span>
            <span className="font-bold text-indigo-800 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
              SBY
            </span>
          </div>
          {result.tipeUjian && (
            <div className="sm:col-span-2 flex items-center gap-2">
              <span className="text-slate-500">Jenis Ujian:</span>
              <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                result.tipeUjian === 'Pre Test'
                  ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}>
                {result.tipeUjian}
              </span>
            </div>
          )}
          {result.isAutoSubmittedCheating && (
            <div className="sm:col-span-2 flex items-center gap-2 text-rose-800 font-semibold bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Status Ujian: <strong>Dihentikan & Dikirim Otomatis (Terdeteksi Multitasking / Buka Aplikasi Lain)</strong></span>
            </div>
          )}
          <div className="flex items-center gap-2 text-slate-500 sm:col-span-2 pt-1 border-t border-slate-200/60">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Waktu Pengerjaan: {result.waktuMulai} s/d {result.waktuSelesai} &bull; {result.timestamp} WIB</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 mt-5">
          {result.isAutoSubmittedCheating && (
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Akses Ujian Dikunci (Tidak dapat mengulang atau melanjutkan pengerjaan)</span>
            </div>
          )}

          <button
            onClick={onBackToLogin}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
          >
            <span>Selesai & Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
