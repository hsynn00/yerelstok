'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Store,
  Gift,
  MapPin,
  Navigation,
  Megaphone,
  ArrowRight,
  Phone,
  MessageSquare,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';
import { CAMPAIGN, totalMonths, formatTL, isCampaignRunning } from '../lib/campaign';

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [questionSent, setQuestionSent] = useState(false);
  const [campaignVisible, setCampaignVisible] = useState(true);

  // Tarihe göre banner'ı gizle (sunucu çıktısıyla uyumsuzluk olmasın diye useEffect içinde)
  useEffect(() => {
    setCampaignVisible(isCampaignRunning());
  }, []);

  // ÖRNEK CANLI STOK VERİLERİ (AÇIK/KAPALI VE TELEFON BİLGİLERİYLE)
  const [searchResults] = useState([
    { id: 1, name: 'Honda Civic Ön Fren Balatası', code: 'FB-2024-18', count: 24, shop: 'Yılmaz Oto Yedek Parça', dist: '1.2 km', address: 'Kadıköy Sanayi', phone: '05325551122', isOpen: true },
    { id: 2, name: 'M8 Ters Diş Paslanmaz Somun', code: 'M8-TRS', count: 600, shop: 'Yılmaz Sanayi Cıvata', dist: '0.8 km', address: 'İkitelli OSB', phone: '05334443322', isOpen: true },
    { id: 3, name: '10 mm Titanyum Matkap Ucu', code: 'MU-10MM', count: 8, shop: 'Öztürk Hırdavat', dist: '2.4 km', address: 'Bostancı Sanayi', phone: '05556667788', isOpen: false },
  ]);

  const filteredResults = searchResults.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAskMerchants = () => {
    setQuestionSent(true);
    setTimeout(() => setQuestionSent(false), 4000);
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. HERO BÖLÜMÜ */}
      <section className="text-center space-y-3 pt-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#12355b] tracking-tight">
          Yakınınızdaki Esnafın Stoklarını Anında Bulun
        </h1>
        <p className="text-xs sm:text-sm text-[#5b6f82] max-w-2xl mx-auto">
          <strong>Var Mı</strong> ile sanayi ve hırdavat esnafının canlı stoklarına erişin, aradığınız ürünü dükkan dükkan gezmeden anında bulun.
        </p>

        {/* HIZLI YÖNLENDİRME KARTLARI */}
        <div className="grid md:grid-cols-3 gap-4 max-w-4xl mx-auto pt-4">
          <a href="#stok-ara" className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm hover:shadow-md transition-all text-left group">
            <div className="w-10 h-10 rounded-xl bg-[#effaf5] text-[#12805c] grid place-items-center mb-3 group-hover:scale-105 transition-transform">
              <Search className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-[#12355b]">Stok & Dükkan Ara</h2>
            <p className="text-xs text-[#5b6f82] mt-1">Harita üzerinden yakındaki canlı stokları ve dükkanları inceleyin.</p>
          </a>

          <Link href="/esnaf" className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm hover:shadow-md transition-all text-left group">
            <div className="w-10 h-10 rounded-xl bg-[#eaf1f7] text-[#12355b] grid place-items-center mb-3 group-hover:scale-105 transition-transform">
              <Store className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-[#12355b]">Esnaf Paneli</h2>
            <p className="text-xs text-[#5b6f82] mt-1">Dükkanınızı kaydedin, stoklarınızı tek tıkla canlıya alın.</p>
          </Link>

          <Link href="/prim" className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm hover:shadow-md transition-all text-left group">
            <div className="w-10 h-10 rounded-xl bg-[#fff1e4] text-[#f58220] grid place-items-center mb-3 group-hover:scale-105 transition-transform">
              <Gift className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-sm text-[#12355b]">Saha Ortağı Ol</h2>
            <p className="text-xs text-[#5b6f82] mt-1">Referans kodunuzla esnaf getirin, abonelik ödemesi onaylanınca prim kazanın.</p>
          </Link>
        </div>
      </section>

      {/* 2. KAMPANYA BANNER (kendi kampanyamız, ayarlar lib/campaign.ts içinde) */}
      {campaignVisible && (
        <section className="bg-gradient-to-r from-[#12355b] to-[#1d4ed8] text-white p-5 sm:p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-white/10 rounded-xl shrink-0">
              <Megaphone className="w-6 h-6 text-[#f58220]" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] bg-amber-400 text-slate-900 font-extrabold px-2 py-0.5 rounded-md">
                {CAMPAIGN.badge}
              </span>
              <h3 className="font-extrabold text-base sm:text-lg text-white">
                {totalMonths} ay boyunca toplam {formatTL(CAMPAIGN.totalPrice)} ₺
              </h3>
              <p className="text-xs sm:text-sm text-[#dbeafe]">
                Tek seferlik ödeme, KDV dahil · {CAMPAIGN.paidMonths} ay ücretli + {CAMPAIGN.giftMonths} ay hediye
              </p>
              <p className="text-xs text-[#dbeafe]">
                İlk {CAMPAIGN.quota} esnafa özel · {CAMPAIGN.endDateLabel}&apos;a kadar · {CAMPAIGN.refundDays} gün iade garantisi
                {CAMPAIGN.showQuotaCounter && CAMPAIGN.remainingQuota !== null && (
                  <> · <strong>Kalan kontenjan: {CAMPAIGN.remainingQuota}</strong></>
                )}
              </p>
              <p className="text-[11px] text-[#bfdbfe]">
                Kampanya süresi bitince aylık ücret {formatTL(CAMPAIGN.renewalMonthlyPrice)} ₺&apos;dir (KDV dahil).
              </p>
            </div>
          </div>
          <Link
            href="/esnaf"
            className="px-5 py-2.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-xs sm:text-sm font-bold transition-colors shrink-0 flex items-center gap-1.5"
          >
            Esnaf Olarak Katıl <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      )}

      {/* 3. NASIL ÇALIŞIR */}
      <section className="max-w-4xl mx-auto space-y-4">
        <h2 className="text-center font-extrabold text-lg text-[#12355b]">Nasıl Çalışır?</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {[
            { n: 1, title: 'Ürünü arayın', text: 'Aradığınız ürünün adını veya kodunu yazın.' },
            { n: 2, title: 'Stoğu görün', text: 'Yakınınızdaki dükkanlarda adedi, açık/kapalı durumunu ve mesafeyi görün.' },
            { n: 3, title: 'Gitmeden ulaşın', text: 'Dükkanı arayın, WhatsApp’tan yazın veya yol tarifi alın.' },
          ].map((step) => (
            <div key={step.n} className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm text-left">
              <div className="w-8 h-8 rounded-full bg-[#12355b] text-white grid place-items-center text-sm font-extrabold mb-3">
                {step.n}
              </div>
              <h3 className="font-bold text-sm text-[#12355b]">{step.title}</h3>
              <p className="text-xs text-[#5b6f82] mt-1">{step.text}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-xs text-[#5b6f82]">
          Esnaf mısınız?{' '}
          <Link href="/esnaf" className="font-bold text-[#12805c] hover:underline">
            Stoğunuzu ekleyin, yakınınızdaki müşteriler sizi bulsun.
          </Link>
        </p>
      </section>

      {/* 4. CANLI STOK VE HARİTA ARAMA */}
      <section id="stok-ara" className="bg-white p-5 sm:p-6 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-extrabold text-lg text-[#12355b] flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#12805c]" /> Canlı Stok & Harita Arama
            </h2>
            <p className="text-xs text-[#5b6f82] mt-0.5">Aradığınız ürünü bulun, dükkanı arayın veya WhatsApp&apos;tan yazışın.</p>
          </div>

          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Ürün adı veya kod yazın (Örn: Balata, Somun)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-[#12355b] text-xs font-semibold text-[#18314c]"
            />
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* LİSTE VE DÖNÜŞÜM BUTONLARI */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex justify-between items-center text-xs font-bold text-[#12355b]">
              <span>Bulunan Ürünler ({filteredResults.length})</span>
              <span className="text-[11px] text-slate-500 font-normal">Mesafe ve Açık/Kapalı Filtreli</span>
            </div>

            {filteredResults.length > 0 ? (
              filteredResults.map((item) => (
                <div key={item.id} className="p-4 bg-[#f4f7fb] rounded-2xl border border-slate-200 hover:border-[#12805c] transition-all space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-xs text-[#18314c]">{item.name}</h3>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.isOpen ? 'bg-emerald-100 text-[#12805c]' : 'bg-slate-200 text-slate-600'}`}>
                          {item.isOpen ? '● Şu An Açık' : '○ Kapalı'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5b6f82] mt-0.5">KOD: {item.code} | {item.address} ({item.dist})</p>
                    </div>
                    <span className="text-xs font-black text-[#12805c] bg-[#effaf5] px-2.5 py-1 rounded-xl border border-[#b8e6d2]">
                      {item.count} Adet
                    </span>
                  </div>

                  {/* DÜKKAN BİLGİSİ VE DOĞRUDAN İLETİŞİM BUTONLARI */}
                  <div className="pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#12355b] flex items-center gap-1">
                      <Store className="w-3.5 h-3.5 text-[#12805c]" /> {item.shop}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${item.phone}`}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 text-[#12355b] border border-slate-200 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Phone className="w-3 h-3 text-[#12805c]" /> Ara
                      </a>
                      <a
                        href={`https://wa.me/90${item.phone.replace(/^0/, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <MessageSquare className="w-3 h-3" /> WhatsApp
                      </a>
                      <a
                        href="https://maps.google.com"
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-[#12355b] hover:bg-[#0d2744] text-white rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors"
                      >
                        <Navigation className="w-3 h-3" /> Yol Tarifi
                      </a>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              /* SONUÇ BULUNAMADIĞINDA ESNAFA SOR BUTONU */
              <div className="p-6 bg-[#f4f7fb] rounded-2xl border border-slate-200 text-center space-y-3">
                <HelpCircle className="w-8 h-8 text-[#f58220] mx-auto" />
                <h3 className="font-bold text-sm text-[#12355b]">Aradığınız ürün stoklarda görünmüyor</h3>
                <p className="text-xs text-[#5b6f82]">Bu ürünü bölgedeki onaylı esnaflara anlık soru olarak gönderebilirsiniz.</p>
                <button
                  onClick={handleAskMerchants}
                  className="px-4 py-2.5 bg-[#f58220] hover:bg-[#d96b14] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Search className="w-4 h-4" /> Ürünü Esnafa Sor
                </button>
                {questionSent && (
                  <p className="text-xs font-bold text-[#12805c] flex items-center justify-center gap-1 mt-2">
                    <CheckCircle2 className="w-4 h-4" /> Soru yakındaki esnaflara iletildi!
                  </p>
                )}
              </div>
            )}
          </div>

          {/* HARİTA ALANI */}
          <div className="lg:col-span-6 bg-[#e4edf5] rounded-2xl border border-slate-200 p-4 min-h-[320px] flex flex-col justify-between relative overflow-hidden">
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#12355b_1px,transparent_1px)] [background-size:16px_16px]"></div>

            <div className="relative z-10 flex justify-between items-center">
              <span className="text-xs font-bold text-[#12355b] bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-slate-200">
                Canlı Esnaf Haritası
              </span>
              <span className="text-[10px] bg-[#effaf5] text-[#12805c] font-bold px-2.5 py-1 rounded-full border border-[#b8e6d2]">
                GPS Aktif
              </span>
            </div>

            <div className="relative z-10 my-auto flex items-center justify-center">
              <div className="p-3 bg-white rounded-xl shadow-lg border border-slate-200 flex items-center gap-2 text-xs font-bold text-[#12355b] animate-bounce">
                <MapPin className="w-5 h-5 text-[#12805c]" />
                <span>Yılmaz Oto Yedek Parça (1.2 km)</span>
              </div>
            </div>

            <div className="relative z-10 flex justify-between items-center bg-white/90 backdrop-blur-sm p-3 rounded-xl border border-slate-200 text-xs">
              <span className="text-[#5b6f82]">Seçilen dükkan rotası oluşturuldu</span>
              <a
                href="https://maps.google.com"
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white font-bold rounded-lg transition-colors flex items-center gap-1"
              >
                <Navigation className="w-3.5 h-3.5" /> Haritada Aç
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}