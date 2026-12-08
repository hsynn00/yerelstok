'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  MapPin,
  CheckCircle2,
  Camera,
  Info,
  X,
  Hourglass,
  Crosshair,
  Flag,
  RotateCcw,
  Lock,
  Users
} from 'lucide-react';
import {
  FIELD,
  OUTCOMES,
  getShopInfo,
  makeDemoData,
  distanceMeters,
  zonesConflict,
  inZone,
  isZoneLive,
  zoneUntil,
  formatRemaining,
  formatAgo
} from '../../lib/field';

const FieldMap = dynamic(() => import('../../components/FieldMap'), {
  ssr: false,
  loading: () => <div className="h-full grid place-items-center text-xs text-[#5b6f82]">Harita yükleniyor...</div>
});

// Giriş yapan saha ortağı (demo). Canlıda hesaptan gelecek.
const ME = 'Mert K.';

const SHOP_COLORS = { READY: '#12805c', COOLDOWN: '#94a3b8', JOINED: '#12355b', BLOCKED: '#e11d48' };
const STATE_LABEL = {
  READY: 'Tekrar ziyaret edilebilir',
  COOLDOWN: 'Beklemede',
  JOINED: 'Esnaf katıldı',
  BLOCKED: 'Ziyaret istemiyor'
};

const FILTERS = [
  { key: 'ALL', label: 'Tümü' },
  { key: 'READY', label: 'Tekrar ziyaret edilebilir' },
  { key: 'COOLDOWN', label: 'Beklemede' },
  { key: 'DONE', label: 'Tamamlanan' }
];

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

const inputCls =
  'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-[#12355b] text-xs';

export default function SahaPage() {
  const [zones, setZones] = useState([]);
  const [shops, setShops] = useState([]);
  const [now, setNow] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);
  const formRef = useRef(null);

  const [mode, setMode] = useState('NONE'); // NONE | ZONE | SHOP
  const [draftPoint, setDraftPoint] = useState(null);
  const [zoneForm, setZoneForm] = useState({ label: '', radiusM: 500, hours: 4 });
  const [visitForm, setVisitForm] = useState({ name: '', outcome: '', note: '' });
  const [revisitShopId, setRevisitShopId] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [focus, setFocus] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (FIELD.showDemoData) {
      const demo = makeDemoData();
      setZones(demo.zones);
      setShops(demo.shops);
    }
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const triggerToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 4500);
  };

  if (!now) {
    return <div className="max-w-6xl mx-auto p-6 text-sm text-[#5b6f82]">Yükleniyor...</div>;
  }

  // ---- Türetilmiş veriler ----
  const liveZones = zones.filter((z) => isZoneLive(z, now));
  const doneZones = zones
    .filter((z) => z.status === 'DONE')
    .sort((a, b) => new Date(b.doneAt) - new Date(a.doneAt));
  const myZone = liveZones.find((z) => z.partner === ME) || null;

  const shopItems = shops.map((shop) => {
    const info = getShopInfo(shop, now);
    const otherZone = liveZones.find((z) => z.partner !== ME && inZone(shop.lat, shop.lng, z)) || null;
    const inMyZone = !!(myZone && inZone(shop.lat, shop.lng, myZone));
    return { shop, info, otherZone, inMyZone };
  });

  const counts = {
    ready: shopItems.filter((x) => x.info.state === 'READY').length,
    cooldown: shopItems.filter((x) => x.info.state === 'COOLDOWN').length
  };

  const visibleShops = shopItems.filter((x) => {
    if (filter === 'ALL') return true;
    if (filter === 'READY') return x.info.state === 'READY';
    if (filter === 'COOLDOWN') return x.info.state === 'COOLDOWN';
    return ['JOINED', 'BLOCKED'].includes(x.info.state);
  });

  const zonesForMap = [
    ...doneZones.map((z) => ({ ...z, kind: 'DONE', label: `Gezildi: ${z.label} (${z.partner}, ${formatAgo(z.doneAt, now)})` })),
    ...liveZones.map((z) => ({
      ...z,
      kind: z.partner === ME ? 'MINE' : 'OTHER',
      label: `${z.partner === ME ? 'Siz' : z.partner} · ${z.label} · ${formatRemaining(z.until, now)} kaldı`
    }))
  ];

  const shopsForMap = shopItems.map(({ shop, info }) => ({
    id: shop.id,
    lat: shop.lat,
    lng: shop.lng,
    color: SHOP_COLORS[info.state],
    label: `${shop.name} · ${STATE_LABEL[info.state]}`
  }));

  const draft =
    draftPoint && mode === 'ZONE'
      ? { ...draftPoint, radiusM: zoneForm.radiusM }
      : draftPoint && mode === 'SHOP'
      ? { ...draftPoint, radiusM: 0 }
      : null;

  const picking = mode === 'ZONE' || (mode === 'SHOP' && FIELD.demoSkipGeo && !revisitShopId);

  // ---- Yardımcılar ----
  const flyTo = (lat, lng, zoom = 16) => setFocus({ lat, lng, zoom, n: Date.now() });

  const goMyLocation = async () => {
    try {
      const pos = await getPosition();
      flyTo(pos.coords.latitude, pos.coords.longitude, 15);
    } catch {
      triggerToast('Konum alınamadı. Tarayıcıdan konum iznini açıp tekrar deneyin.');
    }
  };

  const resetVisitForm = (revoke) => {
    if (revoke && previewUrl) URL.revokeObjectURL(previewUrl);
    setVisitForm({ name: '', outcome: '', note: '' });
    setPhotoFile(null);
    setPreviewUrl('');
    setRevisitShopId(null);
    setDraftPoint(null);
  };

  const openMode = (m) => {
    if (m !== mode) {
      resetVisitForm(true);
    }
    setMode(m);
    setDraftPoint(null);
  };

  const closeMode = () => {
    resetVisitForm(true);
    setMode('NONE');
  };

  const handleMapClick = (lat, lng) => setDraftPoint({ lat, lng });

  // ---- Bölge işlemleri ----
  const createZone = () => {
    const current = new Date();
    const label = zoneForm.label.trim();
    if (myZone) return triggerToast('Zaten aktif bölgeniz var. Önce bitirin veya vazgeçin.');
    if (!draftPoint) return triggerToast('Önce haritaya dokunup bölgenin merkezini işaretleyin.');
    if (!label) return triggerToast('Bölgeye bir ad verin (örn: Kadıköy Sanayi A Blok).');
    const candidate = { ...draftPoint, radiusM: zoneForm.radiusM };
    const conflict = zones.find((z) => isZoneLive(z, current) && zonesConflict(candidate, z));
    if (conflict) {
      return triggerToast(
        `Bu bölge ${conflict.partner} ortağının "${conflict.label}" bölgesiyle çakışıyor (${formatRemaining(conflict.until, current)} kaldı). Başka bir yer seçin.`
      );
    }
    setZones((prev) => [
      ...prev,
      {
        id: Date.now(),
        partner: ME,
        label,
        ...candidate,
        until: zoneUntil(zoneForm.hours, current),
        status: 'ACTIVE',
        doneAt: null
      }
    ]);
    setZoneForm({ ...zoneForm, label: '' });
    setDraftPoint(null);
    setMode('NONE');
    triggerToast(`"${label}" bölgesi ${zoneForm.hours} saatliğine size ayrıldı. Diğer ortaklar bu alanı dolu görecek.`);
  };

  const finishZone = () => {
    if (!myZone) return;
    setZones((prev) =>
      prev.map((z) => (z.id === myZone.id ? { ...z, status: 'DONE', doneAt: new Date().toISOString() } : z))
    );
    closeMode();
    triggerToast('Bölge "gezildi" olarak işaretlendi ve diğer ortaklara açıldı.');
  };

  const cancelZone = () => {
    if (!myZone) return;
    setZones((prev) => prev.filter((z) => z.id !== myZone.id));
    closeMode();
    triggerToast('Bölgeden vazgeçildi, alan tekrar boş.');
  };

  // ---- Esnaf ziyareti ----
  const startRevisit = ({ shop, info, otherZone, inMyZone }) => {
    if (info.state !== 'READY') return;
    if (otherZone) return triggerToast(`Bu esnaf ${otherZone.partner} ortağının aktif bölgesinde.`);
    if (!myZone || !inMyZone) {
      flyTo(shop.lat, shop.lng);
      return triggerToast('Önce bu esnafın bulunduğu yeri kapsayan bir bölge işaretleyin, sonra tekrar ziyaret kaydedin.');
    }
    resetVisitForm(true);
    setRevisitShopId(shop.id);
    setVisitForm({ name: shop.name, outcome: '', note: '' });
    setMode('SHOP');
    setTimeout(() => formRef.current && formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const handlePhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return triggerToast('Lütfen bir fotoğraf seçin.');
    if (file.size > 10 * 1024 * 1024) return triggerToast('Fotoğraf en fazla 10 MB olabilir.');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const submitVisit = async () => {
    const current = new Date();
    const zone = zones.find((z) => z.partner === ME && isZoneLive(z, current));
    if (!zone) return triggerToast('Önce gittiğiniz bölgeyi işaretleyin (veya bölge süreniz doldu).');

    const revisit = revisitShopId ? shops.find((s) => s.id === revisitShopId) : null;
    const name = visitForm.name.trim();
    if (!revisit && !name) return triggerToast('Esnaf / dükkan adını yazın.');
    if (!photoFile) return triggerToast('Önce dükkan tabelasının fotoğrafını ekleyin.');
    if (!visitForm.outcome) return triggerToast('Ziyaret sonucunu seçin.');
    if (revisit && getShopInfo(revisit, current).state !== 'READY') {
      return triggerToast('Bu esnaf artık ziyaret için uygun değil.');
    }

    setBusy(true);
    try {
      let point;
      if (revisit) {
        point = { lat: revisit.lat, lng: revisit.lng };
        if (!FIELD.demoSkipGeo) {
          const pos = await getPosition();
          const d = distanceMeters(pos.coords.latitude, pos.coords.longitude, revisit.lat, revisit.lng);
          if (d > FIELD.maxRevisitDistanceM) {
            return triggerToast(`Dükkana ${Math.round(d)} m uzaktasınız. En fazla ${FIELD.maxRevisitDistanceM} m yakından kaydedebilirsiniz.`);
          }
        }
      } else if (FIELD.demoSkipGeo) {
        point = draftPoint;
        if (!point) return triggerToast('Haritaya dokunarak dükkanın yerini işaretleyin.');
      } else {
        const pos = await getPosition();
        point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }

      if (!inZone(point.lat, point.lng, zone)) {
        return triggerToast('Bu nokta bölgenizin dışında. Esnafı sadece kendi bölgenizdeki yerlere ekleyebilirsiniz.');
      }
      if (!revisit) {
        const near = shops.find((s) => distanceMeters(s.lat, s.lng, point.lat, point.lng) <= FIELD.nearDuplicateM);
        if (near) {
          return triggerToast(`Burada zaten kayıtlı bir esnaf var: "${near.name}". Listeden "Tekrar Ziyaret Et" ile kaydedin.`);
        }
      }

      const visit = {
        partner: ME,
        at: new Date().toISOString(),
        outcome: visitForm.outcome,
        note: visitForm.note.trim(),
        photoUrl: previewUrl
      };
      setShops((prev) =>
        revisit
          ? prev.map((s) => (s.id === revisit.id ? { ...s, visits: [...s.visits, visit] } : s))
          : [...prev, { id: Date.now(), name, lat: point.lat, lng: point.lng, visits: [visit] }]
      );
      resetVisitForm(false); // Fotoğraf önizlemesi kayıtta kullanılıyor, silme
      triggerToast(revisit ? 'Tekrar ziyaret kaydedildi.' : `"${name}" listeye eklendi. Bölgendeki sonraki esnafı ekleyebilirsin.`);
    } catch {
      triggerToast('Konum alınamadı. Tarayıcıdan konum iznini açıp tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  };

  const stateBadge = (state) =>
    ({
      READY: 'bg-emerald-100 text-[#12805c]',
      COOLDOWN: 'bg-slate-200 text-slate-700',
      JOINED: 'bg-blue-100 text-blue-800',
      BLOCKED: 'bg-rose-100 text-rose-700'
    }[state]);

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
          Gideceğiniz bölgeyi haritada işaretleyin, gittikten sonra bulduğunuz esnafları kaydedin. Böylece ortaklar birbirinin yoluna çıkmaz, aynı esnaf tekrar tekrar rahatsız edilmez ve gezilmeyen yerler boş kalır.
        </p>
      </div>

      {/* AKTİF BÖLGEM */}
      {myZone && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="text-xs text-blue-900">
            <p className="font-extrabold text-sm">Aktif bölgeniz: {myZone.label}</p>
            <p className="mt-0.5">
              Kalan süre: <strong>{formatRemaining(myZone.until, now)}</strong> · Yarıçap: {myZone.radiusM} m · Bu bölgede esnaf ziyaretlerinizi kaydedin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => flyTo(myZone.lat, myZone.lng, 16)} className="px-3 py-2 bg-white border border-blue-200 text-blue-800 rounded-xl text-xs font-bold cursor-pointer">
              Haritada göster
            </button>
            <button onClick={() => openMode('SHOP')} className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer">
              Esnaf Ekle
            </button>
            <button onClick={finishZone} className="px-3 py-2 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1">
              <Flag className="w-3.5 h-3.5" /> Bölgeyi Bitir
            </button>
            <button onClick={cancelZone} className="px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer">
              Gitmedim, vazgeç
            </button>
          </div>
        </div>
      )}

      {/* ÖZET */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Aktif bölge (yolda)', liveZones.length, 'text-orange-600'],
          ['Kayıtlı esnaf', shops.length, 'text-[#12355b]'],
          ['Tekrar ziyaret edilebilir', counts.ready, 'text-[#12805c]'],
          ['Beklemede', counts.cooldown, 'text-slate-600']
        ].map(([label, value, color]) => (
          <div key={label} className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82]">{label}</p>
            <p className={`text-2xl font-black mt-1 ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* HARİTA */}
      <div className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => openMode(mode === 'ZONE' ? 'NONE' : 'ZONE')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                mode === 'ZONE' ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200'
              }`}
            >
              Bölge Planla
            </button>
            <button
              onClick={() => openMode(mode === 'SHOP' ? 'NONE' : 'SHOP')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                mode === 'SHOP' ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200'
              }`}
            >
              Esnaf Ekle
            </button>
          </div>
          <button onClick={goMyLocation} className="px-3 py-2 bg-[#eaf1f7] text-[#12355b] rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5" /> Konumuma git
          </button>
        </div>

        {picking && (
          <p className="text-[11px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-3 py-2 rounded-xl">
            {mode === 'ZONE'
              ? 'Haritaya dokunarak gideceğiniz bölgenin merkezini işaretleyin.'
              : 'Haritaya dokunarak dükkanın yerini işaretleyin.'}
            {draftPoint && ' ✓ Nokta seçildi (değiştirmek için tekrar dokunun).'}
          </p>
        )}

        <div className="relative isolate rounded-xl overflow-hidden border border-slate-200 h-[380px] sm:h-[460px]">
          <FieldMap
            zones={zonesForMap}
            shops={shopsForMap}
            draft={draft}
            picking={picking}
            onMapClick={handleMapClick}
            focus={focus}
            center={FIELD.defaultCenter}
            zoom={FIELD.defaultZoom}
          />
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-[#18314c]">
          <span>🔵 Sizin bölgeniz</span>
          <span>🟠 Başka ortak yolda</span>
          <span>⚪ Gezilen bölge</span>
          <span>🟢 Tekrar ziyaret edilebilir</span>
          <span>⚫ Beklemede</span>
          <span>🟦 Esnaf katıldı</span>
          <span>🔴 Ziyaret istemiyor</span>
        </div>
      </div>

      {/* FORMLAR */}
      {mode !== 'NONE' && (
        <div ref={formRef} className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-extrabold text-sm text-[#12355b]">
              {mode === 'ZONE' ? 'Bölge Planla' : revisitShopId ? 'Tekrar Ziyareti Kaydet' : 'Esnaf Ziyaretini Kaydet'}
            </h2>
            <button onClick={closeMode} className="text-slate-500 hover:text-[#12355b] cursor-pointer" title="Kapat">
              <X className="w-4 h-4" />
            </button>
          </div>

          {mode === 'ZONE' && (
            <div className="space-y-3">
              {myZone ? (
                <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  Zaten aktif bir bölgeniz var. Yeni bölge için önce mevcut bölgeyi bitirin veya vazgeçin.
                </p>
              ) : (
                <>
                  <input
                    type="text"
                    placeholder="Bölge adı (Örn: Kadıköy Sanayi A Blok)"
                    value={zoneForm.label}
                    onChange={(e) => setZoneForm({ ...zoneForm, label: e.target.value })}
                    className={inputCls}
                  />
                  <div>
                    <p className="text-[11px] font-bold text-[#18314c] mb-1">Bölge büyüklüğü</p>
                    <div className="flex gap-2">
                      {FIELD.zoneRadiusOptions.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setZoneForm({ ...zoneForm, radiusM: r })}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            zoneForm.radiusM === r ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200'
                          }`}
                        >
                          {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[#18314c] mb-1">Ne kadar süre orada olacaksınız?</p>
                    <div className="flex gap-2">
                      {FIELD.zoneHourOptions.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setZoneForm({ ...zoneForm, hours: h })}
                          className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            zoneForm.hours === h ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200'
                          }`}
                        >
                          {h} saat
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#5b6f82] flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    Süre dolunca bölge otomatik boşalır. İşiniz erken biterse &quot;Bölgeyi Bitir&quot; ile diğer ortaklara açın.
                  </p>
                  <button onClick={createZone} className="w-full py-2.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-xs font-bold cursor-pointer">
                    Bu Bölgeye Gidiyorum
                  </button>
                </>
              )}
            </div>
          )}

          {mode === 'SHOP' && (
            <div className="space-y-3">
              {!myZone && (
                <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  Esnaf kaydetmeden önce gittiğiniz bölgeyi &quot;Bölge Planla&quot; ile işaretlemelisiniz.
                </p>
              )}

              <input
                type="text"
                placeholder="Esnaf / dükkan adı"
                value={visitForm.name}
                disabled={!!revisitShopId}
                onChange={(e) => setVisitForm({ ...visitForm, name: e.target.value })}
                className={`${inputCls} ${revisitShopId ? 'opacity-70' : ''}`}
              />

              {!revisitShopId && (
                <p className={`text-[11px] font-bold ${FIELD.demoSkipGeo ? (draftPoint ? 'text-[#12805c]' : 'text-amber-700') : 'text-[#5b6f82]'}`}>
                  {FIELD.demoSkipGeo
                    ? draftPoint
                      ? '✓ Dükkanın yeri haritada işaretlendi.'
                      : 'Haritaya dokunarak dükkanın yerini işaretleyin.'
                    : 'Dükkanın yeri, kaydederken konumunuzdan bir kez alınır.'}
                </p>
              )}

              <div className={`space-y-2 p-3 rounded-xl border-2 border-dashed ${photoFile ? 'border-emerald-300 bg-emerald-50/50' : 'border-amber-300 bg-amber-50/50'}`}>
                <p className="text-[11px] font-bold text-[#18314c]">Dükkan tabelasının fotoğrafı (zorunlu)</p>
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
                {previewUrl && <img src={previewUrl} alt="Ziyaret fotoğrafı önizleme" className="w-full max-w-[220px] rounded-lg border border-slate-200" />}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#18314c]">Ziyaret sonucu</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {Object.entries(OUTCOMES).map(([key, o]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setVisitForm({ ...visitForm, outcome: key })}
                      className={`text-left p-2.5 rounded-xl border text-[11px] cursor-pointer ${
                        visitForm.outcome === key ? 'border-[#12805c] bg-emerald-50' : 'border-slate-200 bg-white hover:border-[#12355b]'
                      }`}
                    >
                      <span className="font-bold text-[#18314c] block">{o.label}</span>
                      <span className="text-[#5b6f82]">{o.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                placeholder="Not (opsiyonel, örn: Pazartesi sabahı gelin)"
                value={visitForm.note}
                onChange={(e) => setVisitForm({ ...visitForm, note: e.target.value })}
                className={inputCls}
              />

              <p className="text-[10px] text-[#5b6f82] flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {FIELD.demoSkipGeo
                  ? `Demo: konum kontrolü kapalı, yer haritadan işaretleniyor. Canlıda konumunuz kaydederken bir kez alınır${revisitShopId ? ` ve dükkana en fazla ${FIELD.maxRevisitDistanceM} m yakın olmanız gerekir` : ''}.`
                  : `Konumunuz sadece kaydederken bir kez alınır${revisitShopId ? ` ve dükkana en fazla ${FIELD.maxRevisitDistanceM} m yakın olmanız gerekir` : ''}.`}
              </p>

              <button
                onClick={submitVisit}
                disabled={busy || !myZone}
                className={`w-full py-2.5 text-white rounded-xl text-xs font-bold ${
                  busy || !myZone ? 'bg-slate-300 cursor-not-allowed' : 'bg-[#12805c] hover:bg-[#0f6b4d] cursor-pointer'
                }`}
              >
                {busy ? 'Kaydediliyor...' : 'Ziyareti Kaydet'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* ESNAF LİSTESİ */}
        <div className="lg:col-span-8 space-y-3">
          <h2 className="font-extrabold text-sm text-[#12355b]">Kayıtlı Esnaflar ({shops.length})</h2>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${
                  filter === f.key ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200 hover:border-[#12355b]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {shops.length === 0 && (
            <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] text-xs text-[#5b6f82] text-center">
              Henüz kayıtlı esnaf yok. Saha ortakları bölgelerini gezip esnafları kaydettikçe liste dolacak.
            </div>
          )}
          {shops.length > 0 && visibleShops.length === 0 && (
            <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] text-xs text-[#5b6f82] text-center">Bu filtrede esnaf yok.</div>
          )}

          {visibleShops.map((item) => {
            const { shop, info, otherZone } = item;
            const last = info.last;
            const locked = info.state !== 'READY';
            const mine = last && last.partner === ME;
            return (
              <div key={shop.id} className={`p-4 rounded-2xl border space-y-2 ${locked ? 'bg-slate-50 border-slate-200' : 'bg-white border-[#dfe8f1] shadow-sm'}`}>
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className={`font-bold text-sm ${locked ? 'text-slate-500' : 'text-[#18314c]'}`}>{shop.name}</h3>
                    {last && (
                      <p className="text-[11px] text-[#5b6f82] mt-0.5">
                        {last.partner} · {OUTCOMES[last.outcome].label} · {formatAgo(last.at, now)}
                      </p>
                    )}
                    {last && last.note && <p className="text-[11px] text-[#12355b] mt-0.5">Not: {last.note}</p>}
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold shrink-0 ${stateBadge(info.state)}`}>{STATE_LABEL[info.state]}</span>
                </div>

                {info.state === 'COOLDOWN' && (
                  <p className="text-[11px] text-[#5b6f82] flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5" /> {formatRemaining(info.until, now)} sonra tekrar ziyaret edilebilir.
                  </p>
                )}
                {info.state === 'JOINED' && <p className="text-[11px] text-[#5b6f82]">Esnaf katıldı, tekrar ziyaret gerekmez.</p>}
                {info.state === 'BLOCKED' && (
                  <p className="text-[11px] text-rose-700 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> Esnaf bir daha ziyaret istemedi.
                  </p>
                )}
                {mine && last.photoUrl && <img src={last.photoUrl} alt="Ziyaret fotoğrafınız" className="w-20 rounded-md border border-slate-200" />}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button onClick={() => flyTo(shop.lat, shop.lng)} className="px-3 py-1.5 bg-[#eaf1f7] text-[#12355b] rounded-xl text-[11px] font-bold cursor-pointer">
                    Haritada göster
                  </button>
                  {info.state === 'READY' && !otherZone && (
                    <button onClick={() => startRevisit(item)} className="px-3 py-1.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white rounded-xl text-[11px] font-bold cursor-pointer flex items-center gap-1">
                      <RotateCcw className="w-3 h-3" /> Tekrar Ziyaret Et
                    </button>
                  )}
                  {info.state === 'READY' && otherZone && (
                    <span className="px-3 py-1.5 bg-orange-50 text-orange-800 border border-orange-200 rounded-xl text-[11px] font-bold">
                      {otherZone.partner} ortağının bölgesinde
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* YAN PANEL */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-3">
            <h2 className="font-extrabold text-sm text-[#12355b] flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Kim Nereye Gidiyor?
            </h2>
            {liveZones.length === 0 && <p className="text-xs text-[#5b6f82]">Şu an yolda olan ortak yok. Tüm alanlar boş.</p>}
            {liveZones.map((z) => (
              <div key={z.id} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                <p className="font-bold text-[#18314c]">{z.partner === ME ? 'Siz' : z.partner} · {z.label}</p>
                <p className="text-[#5b6f82]">{formatRemaining(z.until, now)} kaldı · {z.radiusM} m</p>
                <button onClick={() => flyTo(z.lat, z.lng, 15)} className="text-[11px] font-bold text-[#12805c] hover:underline cursor-pointer">
                  Haritada göster
                </button>
              </div>
            ))}
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm space-y-3">
            <h2 className="font-extrabold text-sm text-[#12355b]">Son Gezilen Bölgeler</h2>
            {doneZones.length === 0 && <p className="text-xs text-[#5b6f82]">Henüz tamamlanan bölge yok.</p>}
            {doneZones.slice(0, 6).map((z) => (
              <div key={z.id} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                <p className="font-bold text-[#18314c]">{z.label}</p>
                <p className="text-[#5b6f82]">{z.partner} · {formatAgo(z.doneAt, now)}</p>
                <button onClick={() => flyTo(z.lat, z.lng, 15)} className="text-[11px] font-bold text-[#12805c] hover:underline cursor-pointer">
                  Haritada göster
                </button>
              </div>
            ))}
          </div>

          <div className="bg-[#f4f7fb] p-5 rounded-2xl border border-slate-200 text-xs text-[#12355b] space-y-2">
            <p className="font-extrabold">Kurallar</p>
            <ul className="list-disc pl-4 space-y-1 text-[#5b6f82]">
              <li>Gitmeden önce bölgenizi işaretleyin. Başka ortakla çakışan bölge seçilemez.</li>
              <li>Aynı anda sadece 1 aktif bölgeniz olabilir.</li>
              <li>Esnafı yalnızca kendi bölgenizin içindeyse kaydedebilirsiniz. Fotoğraf ve sonuç zorunludur.</li>
              <li>Sonuca göre esnaf bir süre diğer ortaklara kapanır, süre dolunca tekrar ziyaret edilebilir.</li>
              <li>&quot;Bir daha ziyaret istemiyor&quot; diyen esnafa gitmeyin.</li>
              <li>Fotoğrafta sadece tabela/dükkan cephesi olsun, kişi görüntüsü almayın.</li>
              <li>Yanlış veya sahte kayıt tespit edilirse hesap kapatılabilir.</li>
            </ul>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="fixed bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm bg-[#12355b] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 z-[1100]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {toastMsg}
        </div>
      )}
    </div>
  );
}