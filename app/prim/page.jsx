'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  Gift,
  Coins,
  CheckCircle2,
  Copy,
  Check,
  CreditCard,
  ShieldCheck,
  Info
} from 'lucide-react';
import { formatTL } from '../../lib/campaign';
import {
  REFERRAL,
  DEMO_REFERRALS,
  getRewardStatus,
  daysUntilRelease,
  isValidTrIban,
  maskIban,
  formatDateTr
} from '../../lib/referral';

export default function PrimPage() {
  const [toastMsg, setToastMsg] = useState('');
  const [copied, setCopied] = useState(false);

  // Kalıcı Referans Kodu
  const userRefCode = 'VARMI2026MERT';

  // Ödeme talebi formu
  const [ibanInput, setIbanInput] = useState('');
  const [ibanError, setIbanError] = useState('');
  const [requestedIbanMasked, setRequestedIbanMasked] = useState('');

  const [referrals, setReferrals] = useState(DEMO_REFERRALS);

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const copyRefCode = () => {
    navigator.clipboard.writeText(userRefCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    triggerToast('Referans kodu kopyalandı!');
  };

  // Her kaydın durumunu tarihe göre hesapla
  const now = new Date();
  const rows = referrals.map((r) => ({ ...r, status: getRewardStatus(r, now) }));
  const sumBy = (statuses) =>
    rows.filter((r) => statuses.includes(r.status)).reduce((acc, r) => acc + r.rewardTl, 0);

  const holdTl = sumBy(['HOLD']); // iade süresi bekleyen
  const availableTl = sumBy(['EARNED']); // çekilebilir
  const requestedTl = sumBy(['REQUESTED']); // talep edilmiş
  const paidOutTl = sumBy(['PAID']); // hesaba yatmış
  const totalEarnedTl = availableTl + requestedTl + paidOutTl; // gerçekten kazanılan

  const canRequest = availableTl >= REFERRAL.minPayoutTl;

  const handlePayoutRequest = (e) => {
    e.preventDefault();
    if (!canRequest) {
      setIbanError(`Minimum çekim tutarı ${formatTL(REFERRAL.minPayoutTl)} ₺.`);
      return;
    }
    if (!isValidTrIban(ibanInput)) {
      setIbanError('Geçerli bir IBAN giriniz (TR ile başlayan 26 karakter).');
      return;
    }
    setIbanError('');
    // Çekilebilir kayıtları "talep edildi" yap
    setReferrals((prev) =>
      prev.map((r) =>
        getRewardStatus(r, new Date()) === 'EARNED' ? { ...r, payoutStatus: 'REQUESTED' } : r
      )
    );
    setRequestedIbanMasked(maskIban(ibanInput));
    setIbanInput(''); // IBAN'ı ekranda ve state'te tutmuyoruz
    triggerToast('Ödeme talebiniz iletildi.');
  };

  const statusUi = (row) => {
    switch (row.status) {
      case 'UNPAID':
        return { label: 'Esnaf henüz ödemedi', cls: 'bg-amber-100 text-amber-800' };
      case 'HOLD':
        return {
          label: `İade süresi bekleniyor (${daysUntilRelease(row, now)} gün kaldı)`,
          cls: 'bg-blue-100 text-blue-800'
        };
      case 'EARNED':
        return { label: 'Prim kazanıldı (çekilebilir)', cls: 'bg-emerald-100 text-[#12805c]' };
      case 'REQUESTED':
        return { label: 'Ödeme talebinde', cls: 'bg-indigo-100 text-indigo-800' };
      case 'PAID':
        return { label: 'Hesabınıza ödendi', cls: 'bg-emerald-200 text-emerald-900' };
      default:
        return { label: 'Prim yok (VIP/ücretsiz kodlu)', cls: 'bg-slate-200 text-slate-600' };
    }
  };

  const rewardCounts = (row) => ['HOLD', 'EARNED', 'REQUESTED', 'PAID'].includes(row.status);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* ÜST BİLGİ & REFERANS KODU */}
      <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#fff1e4] text-[#f58220] rounded-2xl">
            <Gift className="w-7 h-7" />
          </div>
          <div>
            <h1 className="font-extrabold text-xl text-[#12355b]">Saha Ortaklığı & Referans Paneli</h1>
            <p className="text-xs text-[#5b6f82] mt-0.5">
              Referans kodunuzla kaydolan esnaf abonelik ücretini öder, iade süresi geçince prim hesabınızda çekilebilir hale gelir.
            </p>
          </div>
        </div>

        <div className="bg-[#f4f7fb] p-4 rounded-2xl border border-slate-200 flex items-center gap-3">
          <div>
            <p className="text-[10px] font-bold text-[#556f82]">Sizin Referans Kodunuz</p>
            <p className="text-xs font-black text-[#12355b] font-mono">{userRefCode}</p>
          </div>
          <button
            onClick={copyRefCode}
            className="p-2 bg-[#12355b] hover:bg-[#0d2744] text-white rounded-xl transition-colors cursor-pointer"
            title="Kodu Kopyala"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* PRİM NASIL KAZANILIR */}
      <div className="bg-[#f4f7fb] p-4 rounded-2xl border border-slate-200 text-xs text-[#12355b] flex gap-3">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-extrabold">Prim nasıl kazanılır?</p>
          <p>
            1) Esnaf referans kodunuzla kaydolur ve aboneliğini öder. 2) Esnafın {REFERRAL.holdDays} günlük iade süresi dolar.
            3) Prim ({formatTL(REFERRAL.rewardTl)} ₺, yeni kayıtlar için) çekilebilir bakiyenize geçer.
          </p>
          <p className="text-[#5b6f82]">
            VIP veya ücretsiz kodla gelen esnaflar prim kazandırmaz. Esnaf iade isterse prim oluşmaz. Her kayıtta, kayıt anındaki prim tutarı geçerlidir.
          </p>
        </div>
      </div>

      {/* FİNANSAL ÖZET KARTLARI */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <p className="text-xs font-bold text-[#5b6f82]">Toplam Kazanılan Prim</p>
          <p className="text-2xl font-black text-[#12355b] mt-1">{formatTL(totalEarnedTl)} ₺</p>
          <p className="text-[11px] text-[#5b6f82] mt-1">Sadece iade süresi dolmuş primler</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <p className="text-xs font-bold text-[#5b6f82]">Çekilebilir Bakiye</p>
          <p className="text-2xl font-black text-[#12805c] mt-1">{formatTL(availableTl)} ₺</p>
          <p className="text-[11px] text-[#5b6f82] mt-1">
            İade süresi bekleyen: <strong>{formatTL(holdTl)} ₺</strong>
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <p className="text-xs font-bold text-[#5b6f82]">Hesabınıza Ödenen Prim</p>
          <p className="text-2xl font-black text-[#12805c] mt-1">{formatTL(paidOutTl)} ₺</p>
          {requestedTl > 0 && (
            <p className="text-[11px] text-[#5b6f82] mt-1">
              Ödeme talebinde: <strong>{formatTL(requestedTl)} ₺</strong>
            </p>
          )}
        </div>

        {/* ÖDEME TALEP ETME */}
        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm flex flex-col justify-between">
          <p className="text-xs font-bold text-[#12355b] flex items-center gap-1">
            <CreditCard className="w-4 h-4 text-[#12805c]" /> Ödeme Talep Et (TL)
          </p>

          {requestedTl > 0 && (
            <p className="text-[11px] font-bold text-[#12805c] bg-emerald-50 p-2 rounded-xl border border-emerald-200 mt-2">
              ✓ {formatTL(requestedTl)} ₺ talebiniz iletildi{requestedIbanMasked ? ` (${requestedIbanMasked})` : ''}.
            </p>
          )}

          <form onSubmit={handlePayoutRequest} className="space-y-2 mt-2 text-xs">
            <input
              type="text"
              placeholder="TR.. IBAN numaranız"
              value={ibanInput}
              onChange={(e) => {
                setIbanInput(e.target.value);
                setIbanError('');
              }}
              autoComplete="off"
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] outline-none focus:ring-2 focus:ring-[#12355b]"
            />
            {ibanError && <p className="text-[11px] font-bold text-rose-600">{ibanError}</p>}
            <button
              type="submit"
              disabled={!canRequest}
              className={`w-full py-2 text-white font-bold rounded-lg transition-colors ${
                canRequest ? 'bg-[#12805c] hover:bg-[#0f6b4d] cursor-pointer' : 'bg-slate-300 cursor-not-allowed'
              }`}
            >
              Talebi Gönder ({formatTL(availableTl)} ₺)
            </button>
            <p className="text-[10px] text-[#5b6f82]">
              Minimum çekim tutarı: {formatTL(REFERRAL.minPayoutTl)} ₺. IBAN sahibi adınıza kayıtlı olmalıdır.
            </p>
          </form>
        </div>
      </div>

      {/* REFERANSLA KAYDOLAN ESNAFLAR */}
      <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-extrabold text-base text-[#12355b] flex items-center gap-2">
            <Coins className="w-5 h-5 text-[#f58220]" /> Referansınızla Kaydolan Esnaflar
          </h2>
          <p className="text-xs text-[#5b6f82]">
            Prim, esnaf ödemesinden {REFERRAL.holdDays} gün sonra, iade olmadıysa kazanılır.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#f4f7fb] text-[#12355b] font-extrabold border-b border-slate-200">
                <th className="p-3 rounded-l-xl">Esnaf / Dükkan Adı</th>
                <th className="p-3">Kayıt Tarihi</th>
                <th className="p-3">Esnaf Ödemesi</th>
                <th className="p-3">Prim Tutarı</th>
                <th className="p-3 rounded-r-xl">Prim Durumu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold text-[#18314c]">
              {rows.map((row) => {
                const ui = statusUi(row);
                return (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        {row.shopName}
                        {row.paidAt && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" title="Esnaf ödemesi alındı" />}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500">{formatDateTr(row.registeredAt)}</td>
                    <td className="p-3 text-slate-600">
                      {row.paidAt ? `Ödendi (${formatDateTr(row.paidAt)})` : 'Bekleniyor'}
                    </td>
                    <td className={`p-3 font-black ${rewardCounts(row) ? 'text-[#12805c]' : 'text-slate-400'}`}>
                      {rewardCounts(row) ? '+' : ''}
                      {formatTL(row.rewardTl)} ₺
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${ui.cls}`}>{ui.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Link
  href="/saha"
  className="block bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm hover:border-[#12805c] transition-all"
>
  <p className="font-extrabold text-sm text-[#12355b]">Saha Rota Planı →</p>
  <p className="text-xs text-[#5b6f82] mt-0.5">
    Hangi esnafa kimin gittiğini görün, boş esnafı rezerve edin, ziyaretinizi kaydedin.
  </p>
</Link>

      {toastMsg && (
        <div className="fixed bottom-6 right-6 bg-[#12355b] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 z-50">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toastMsg}
        </div>
      )}
    </div>
  );
}