'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Clock,
  Lock,
  CheckCircle2,
  Camera,
  Navigation,
  User,
  Info,
  X,
  Hourglass
} from 'lucide-react';
import {
  FIELD,
  OUTCOMES,
  getShopInfo,
  makeDemoShops,
  distanceMeters,
  formatRemaining,
  claimUntil
} from '../../lib/field';

// Giriş yapan saha ortağı (demo). Canlıda hesaptan gelecek.
const ME = 'Mert K.';

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no-geolocation'));
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    });
  });
}

const FILTERS = [
  { key: 'ALL', label: 'Tümü' },
  { key: 'FREE', label: 'Boş' },
  { key: 'CLAIMED', label: 'Rezerve' },
  { key: 'COOLDOWN', label: 'Beklemede' },
  { key: 'DONE', label: 'Tamamlanan' }
];

export default function SahaPage() {
  const [shops, setShops] = useState([]);
  const [now, setNow] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [filter, setFilter] = useState('ALL');

  // Ziyareti tamamlama paneli
  const [completingId, setCompletingId] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [outcome, setOutcome] = useState('');
  const [busy, setBusy] = useState(false);

  // Sunucu/istemci saat farkı olmasın diye veriyi sayfa açılınca kuruyoruz
  useEffect(() => {
    setShops(makeDemoShops());
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  if (!now) {
    return <div className="max-w-6xl mx-auto p-6 text-sm text-[#5b6f82]">Yükleniyor...</div>;
  }

  const items = shops.map((shop) => ({ shop, info: getShopInfo(shop, ME, now) }));
  const myClaim = items.find((x) => x.info.state === 'MY_CLAIM');

  const countOf = (states) => items.filter((x) => states.includes(x.info.state)).length;
  const counts = {
    FREE: countOf(['FREE']),
    CLAIMED: countOf(['MY_CLAIM', 'CLAIMED']),
    COOLDOWN: countOf(['COOLDOWN']),
    DONE: countOf(['JOINED', 'BLOCKED'])
  };

  const visible = items.filter((x) => {
    if (filter === 'ALL') return true;
    if (filter === 'FREE') return x.info.state === 'FREE';
    if (filter === 'CLAIMED') return ['MY_CLAIM', 'CLAIMED'].includes(x.info.state);
    if (filter === 'COOLDOWN') return x.info.state === 'COOLDOWN';
    return ['JOINED', 'BLOCKED'].includes(x.info.state);
  });

  const lastVisits = shops
    .filter((s) => s.lastVisit)
    .sort((a, b) => new Date(b.lastVisit.at) - new Date(a.lastVisit.at))
    .slice(0, 8);

  const resetCompleteForm = (revoke) => {
    if (revoke && previewUrl) URL.revokeObjectURL(previewUrl);
    setCompletingId(null);
    setPhotoFile(null);
    setPreviewUrl('');
    setOutcome('');
  };

  const handleClaim = (shopId) => {
    const current = new Date();
    const shop = shops.find((s) => s.id === shopId);
    if (!shop) return;
    if (getShopInfo(shop, ME, current).state !== 'FREE') {
      triggerToast('Bu esnaf artık müsait değil.');
      return;
    }
    const activeClaims = shops.filter((s) => getShopInfo(s, ME, current).state === 'MY_CLAIM').length;
    if (activeClaims >= FIELD.maxActiveClaims) {
      triggerToast('Aynı anda sadece 1 esnafı rezerve edebilirsiniz. Önce mevcut ziyareti tamamlayın veya vazgeçin.');
      return;
    }
    setShops((prev) =>
      prev.map((s) => (s.id === shopId ? { ...s, claim: { partner: ME, until: claimUntil(current) } } : s))
    );
    triggerToast(`${shop.name} ${FIELD.claimHours} saatliğine size ayrıldı. Diğer ortaklar bu esnafı rezerve görür.`);
  };

  const handleCancelClaim = (shopId) => {
    setShops((prev) => prev.map((s) => (s.id === shopId ? { ...s, claim: null } : s)));
    if (completingId === shopId) resetCompleteForm(true);
    triggerToast('Rezervasyondan vazgeçildi, esnaf tekrar boş.');
  };

  const handlePhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      triggerToast('Lütfen bir fotoğraf seçin.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      triggerToast('Fotoğraf en fazla 10 MB olabilir.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const submitVisit = async () => {
    const shop = shops.find((s) => s.id === completingId);
    if (!shop) return;
    if (!photoFile) {
      triggerToast('Önce dükkan tabelasının fotoğrafını ekleyin.');
      return;
    }
    if (!outcome) {
      triggerToast('Ziyaret sonucunu seçin.');
      return;
    }
    // Rezervasyon hâlâ bizde mi? (süre dolmuş olabilir)
    if (getShopInfo(shop, ME, new Date()).state !== 'MY_CLAIM') {
      triggerToast('Rezervasyon süreniz dolmuş. Esnafı yeniden rezerve edin.');
      resetCompleteForm(true);
      return;
    }

    setBusy(true);
    try {
      if (!FIELD.demoSkipGeo) {
        const pos = await getPosition();
        const d = distanceMeters(pos.coords.latitude, pos.coords.longitude, shop.lat, shop.lng);
        if (d > FIELD.maxDistanceM) {
          triggerToast(`Dükkana ${Math.round(d)} m uzaktasınız. Ziyareti en fazla ${FIELD.maxDistanceM} m yakından tamamlayabilirsiniz.`);
          return;
        }
      }
      setShops((prev) =>
        prev.map((s) =>
          s.id === shop.id
            ? { ...s, claim: null, lastVisit: { partner: ME, at: new Date().toISOString(), outcome, photoUrl: previewUrl } }
            : s
        )
      );
      resetCompleteForm(false); // Fotoğraf önizlemesi kayıtta kullanılıyor, silme
      triggerToast('Ziyaret kaydedildi. Teşekkürler!');
    } catch (err) {
      triggerToast('Konum alınamadı. Tarayıcıdan konum iznini açıp tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  };

  const badge = (info) => {
    switch (info.state) {
      case 'FREE':
        return { label: 'Boş', cls: 'bg-emerald-100 text-[#12805c]' };
      case 'MY_CLAIM':
        return { label: 'Sizde', cls: 'bg-blue-100 text-blue-800' };
      case 'CLAIMED':
        return { label: 'Rezerve', cls: 'bg-orange-100 text-orange-800' };
      case 'COOLDOWN':
        return { label: 'Beklemede', cls: 'bg-slate-200 text-slate-700' };
      case 'JOINED':
        return { label: 'Esnaf katıldı', cls: 'bg-emerald-200 text-emerald-900' };
      default:
        return { label: 'Ziyaret istemiyor', cls: 'bg-rose-100 text-rose-700' };
    }
  };

  const statusLine = (info) => {
    switch (info.state) {
      case 'FREE':
        return 'Kimse gitmedi. Rezerve edip ziyaret edebilirsiniz.';
      case 'MY_CLAIM':
        return `Size ayrıldı. Kalan süre: ${formatRemaining(info.until, now)}`;
      case 'CLAIMED':
        return `${info.by} yolda. Kalan süre: ${formatRemaining(info.until, now)}`;
      case 'COOLDOWN':
        return `${info.by} yakın zamanda ziyaret etti. ${formatRemaining(info.until, now)} sonra tekrar açılır.`;
      case 'JOINED':
        return `${info.by} ile kaydoldu. Tekrar ziyaret gerekmez.`;
      default:
        return 'Esnaf bir daha ziyaret istemedi. Yönetim açmadıkça kapalıdır.';
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* BAŞLIK */}
      <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-extrabold text-xl text-[#12355b] flex items-center gap-2">
            <MapPin className="w-6 h-6 text-[#12805c]" /> Saha Rota Planı
          </h1>
          <Link href="/prim" className="text-xs font-bold text-[#12805c] hover:underline">
            ← Referans paneline dön
          </Link>
        </div>
        <p className="text-xs text-[#5b6f82]">
          Hangi esnafa kimin gittiğini görün, boş olanı rezerve edin, ziyaretinizi fotoğraf ve konumla kaydedin. Böylece ortaklar birbirinin yoluna çıkmaz ve aynı esnaf tekrar tekrar rahatsız edilmez.
        </p>
      </div>

      {/* AKTİF REZERVASYONUM */}
      {myClaim && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="text-xs text-blue-900">
            <p className="font-extrabold text-sm flex items-center gap-1.5">
              <Clock className="w-4 h-4" /> Aktif rezervasyonunuz: {myClaim.shop.name}
            </p>
            <p className="mt-0.5">
              {myClaim.shop.address} · Kalan süre: <strong>{formatRemaining(myClaim.info.until, now)}</strong>
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${myClaim.shop.lat},${myClaim.shop.lng}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 bg-white border border-blue-200 text-blue-800 rounded-xl text-xs font-bold flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" /> Yol Tarifi
            </a>
            <button
              onClick={() => setCompletingId(myClaim.shop.id)}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1"
            >
              <Camera className="w-3.5 h-3.5" /> Ziyareti Tamamla
            </button>
            <button
              onClick={() => handleCancelClaim(myClaim.shop.id)}
              className="px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* ÖZET */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Boş (gidilebilir)', counts.FREE, 'text-[#12805c]'],
          ['Rezerve (yolda)', counts.CLAIMED, 'text-orange-600'],
          ['Beklemede', counts.COOLDOWN, 'text-slate-600'],
          ['Tamamlanan', counts.DONE, 'text-[#12355b]']
        ].map(([label, value, color]) => (
          <div key={label} className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82]">{label}</p>
            <p className={`text-2xl font-black mt-1 ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* ESNAF LİSTESİ */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${
                  filter === f.key
                    ? 'bg-[#12355b] text-white border-[#12355b]'
                    : 'bg-white text-[#12355b] border-slate-200 hover:border-[#12355b]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {visible.length === 0 && (
            <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] text-xs text-[#5b6f82] text-center">
              Bu filtrede esnaf yok.
            </div>
          )}

          {visible.map(({ shop, info }) => {
            const b = badge(info);
            const locked = ['COOLDOWN', 'JOINED', 'BLOCKED'].includes(info.state);
            return (
              <div
                key={shop.id}
                className={`p-4 rounded-2xl border space-y-3 ${
                  locked ? 'bg-slate-50 border-slate-200' : 'bg-white border-[#dfe8f1] shadow-sm'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className={`font-bold text-sm ${locked ? 'text-slate-500' : 'text-[#18314c]'}`}>{shop.name}</h3>
                    <p className="text-xs text-[#5b6f82] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5" /> {shop.address}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold shrink-0 ${b.cls}`}>{b.label}</span>
                </div>

                <p className="text-[11px] text-[#5b6f82] flex items-center gap-1.5">
                  {info.state === 'COOLDOWN' ? <Hourglass className="w-3.5 h-3.5" /> : locked ? <Lock className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  {statusLine(info)}
                </p>

                {info.state === 'FREE' && (
                  <button
                    onClick={() => handleClaim(shop.id)}
                    className="w-full py-2.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Bu Esnafa Gidiyorum ({FIELD.claimHours} saat rezerve et)
                  </button>
                )}
                {info.state === 'MY_CLAIM' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCompletingId(shop.id)}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" /> Ziyareti Tamamla
                    </button>
                    <button
                      onClick={() => handleCancelClaim(shop.id)}
                      className="px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Vazgeç
                    </button>
                  </div>
                )}

                {/* ZİYARETİ TAMAMLAMA PANELİ */}
                {completingId === shop.id && info.state === 'MY_CLAIM' && (
                  <div className="p-4 bg-[#f4f7fb] rounded-xl border border-slate-200 space-y-3">
                    <div className="flex justify-between items-center">
                      <p className="text-xs font-extrabold text-[#12355b]">Ziyareti Kaydet</p>
                      <button onClick={() => resetCompleteForm(true)} className="text-slate-500 hover:text-[#12355b] cursor-pointer" title="Kapat">
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#18314c]">1) Dükkan tabelasının fotoğrafı</p>
                      <p className="text-[10px] text-[#5b6f82]">Sadece tabela/dükkan cephesi. Lütfen kişilerin yüzünü çekmeyin.</p>
                      <div className={`space-y-2 p-3 rounded-xl border-2 border-dashed ${photoFile ? 'border-emerald-300 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/50'}`}>
                        <p className="text-[11px] font-bold text-[#18314c]">1) Dükkan tabelasının fotoğrafı (zorunlu)</p>
                        <p className="text-[10px] text-[#5b6f82]">Sadece tabela/dükkan cephesi. Lütfen kişilerin yüzünü çekmeyin.</p>

                        <label className="flex items-center justify-center gap-2 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer">
                          <Camera className="w-4 h-4" />
                          {photoFile ? 'Fotoğrafı Değiştir' : 'Fotoğraf Çek / Seç'}
                          <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
                        </label>

                        {photoFile && (
                          <p className="text-[11px] font-bold text-[#12805c] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Fotoğraf eklendi
                          </p>
                        )}
                        {previewUrl && (
                          <img src={previewUrl} alt="Ziyaret fotoğrafı önizleme" className="w-full max-w-[220px] rounded-lg border border-slate-200" />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[#18314c]">2) Ziyaret sonucu</p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {Object.entries(OUTCOMES).map(([key, o]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setOutcome(key)}
                            className={`text-left p-2.5 rounded-xl border text-[11px] cursor-pointer ${
                              outcome === key ? 'border-[#12805c] bg-emerald-50' : 'border-slate-200 bg-white hover:border-[#12355b]'
                            }`}
                          >
                            <span className="font-bold text-[#18314c] block">{o.label}</span>
                            <span className="text-[#5b6f82]">{o.hint}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-[10px] text-[#5b6f82] flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {FIELD.demoSkipGeo
                        ? 'Demo: konum kontrolü kapalı. Canlıda konumunuz ziyareti tamamlarken bir kez alınır ve dükkana en fazla ' + FIELD.maxDistanceM + ' m yakın olmanız istenir.'
                        : `Konumunuz sadece ziyareti tamamlarken bir kez alınır. Dükkana en fazla ${FIELD.maxDistanceM} m yakın olmanız gerekir.`}
                    </p>

                    <button
                      onClick={submitVisit}
                      disabled={busy}
                      className={`w-full py-2.5 text-white rounded-xl text-xs font-bold ${
                        busy ? 'bg-slate-400 cursor-wait' : 'bg-[#12805c] hover:bg-[#0f6b4d] cursor-pointer'
                      }`}
                    >
                      {busy ? 'Kaydediliyor...' : 'Ziyareti Tamamla'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* YAN PANEL */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-3">
            <h2 className="font-extrabold text-sm text-[#12355b]">Son Ziyaretler</h2>
            {lastVisits.length === 0 && <p className="text-xs text-[#5b6f82]">Henüz ziyaret yok.</p>}
            {lastVisits.map((s) => (
              <div key={s.id} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                <p className="font-bold text-[#18314c]">{s.name}</p>
                <p className="text-[#5b6f82]">
                  {s.lastVisit.partner} · {OUTCOMES[s.lastVisit.outcome].label}
                </p>
                <p className="text-[10px] text-slate-400">{formatRemaining(new Date(now.getTime() + (now.getTime() - new Date(s.lastVisit.at).getTime())), now)} önce</p>
                {s.lastVisit.partner === ME && s.lastVisit.photoUrl ? (
                  <img src={s.lastVisit.photoUrl} alt="Ziyaret fotoğrafı" className="mt-1 w-20 rounded-md border border-slate-200" />
                ) : (
                  <p className="text-[10px] text-slate-400 mt-0.5">Fotoğraf yalnızca ziyareti yapan ortak ve yönetim tarafından görülür.</p>
                )}
              </div>
            ))}
          </div>

          <div className="bg-[#f4f7fb] p-5 rounded-2xl border border-slate-200 text-xs text-[#12355b] space-y-2">
            <p className="font-extrabold">Kurallar</p>
            <ul className="list-disc pl-4 space-y-1 text-[#5b6f82]">
              <li>Gitmeden önce esnafı rezerve edin. Rezervasyon {FIELD.claimHours} saat sürer.</li>
              <li>Aynı anda en fazla {FIELD.maxActiveClaims} esnaf rezerve edebilirsiniz.</li>
              <li>Ziyaret sonrası fotoğraf ve sonuç girmek zorunludur. Sonuca göre esnaf diğer ortaklara bir süre kapanır.</li>
              <li>&quot;Bir daha ziyaret istemiyor&quot; diyen esnafa gitmeyin.</li>
              <li>Fotoğrafta sadece tabela/dükkan cephesi olsun, kişi görüntüsü almayın.</li>
              <li>Yanlış veya sahte kayıt tespit edilirse hesap kapatılabilir.</li>
            </ul>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-6 right-6 bg-[#12355b] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 z-50 max-w-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {toastMsg}
        </div>
      )}
    </div>
  );
}