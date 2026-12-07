'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Store,
  MapPin,
  Phone,
  Edit3,
  PackagePlus,
  ScanLine,
  FileSpreadsheet,
  Trash2,
  Package,
  Plus,
  Minus,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Pencil,
  X,
  Eye,
  PhoneCall
} from 'lucide-react';
import MerchantEditModal from '@/components/MerchantEditModal';

const UNITS = ['adet', 'm', 'kg', 'kutu', 'paket', 'takım'];
const INTEGER_UNITS = ['adet', 'kutu', 'paket', 'takım'];
const REPLY_WARN_MIN = 10; // Bu kadar dakika yanıtsız kalan soru uyarı verir

const trNorm = (s) => String(s).toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();

// "12,5" -> 12.5 (boş veya geçersizse NaN)
function parseNumber(value) {
  const n = Number(String(value).replace(',', '.').trim());
  return Number.isFinite(n) ? n : NaN;
}

function formatPrice(p) {
  return `${Number(p).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;
}

// Ürün formunu doğrula, temiz değeri döndür
function validateProduct(f) {
  const name = String(f.name).trim();
  if (!name) return { error: 'Ürün adı boş olamaz.' };
  const count = parseNumber(f.count);
  if (String(f.count).trim() === '' || Number.isNaN(count) || count < 0) {
    return { error: 'Stok adedi 0 veya daha büyük bir sayı olmalı.' };
  }
  if (INTEGER_UNITS.includes(f.unit) && !Number.isInteger(count)) {
    return { error: `${f.unit} cinsinden stok tam sayı olmalı.` };
  }
  let price = null;
  if (String(f.price).trim() !== '') {
    price = parseNumber(f.price);
    if (Number.isNaN(price) || price < 0) {
      return { error: 'Fiyat geçerli bir sayı olmalı (boş bırakabilirsiniz).' };
    }
  }
  return { value: { name, code: String(f.code).trim() || '—', count, unit: f.unit, price } };
}

// Aynı ürünü tanımak için anahtar: kod varsa kod, yoksa ürün adı
const productKey = (p) => (p.code && p.code !== '—' ? `c:${trNorm(p.code)}` : `n:${trNorm(p.name)}`);

// ---- CSV okuma ----
async function readTextFile(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1254').decode(buf); // Türkçe Excel CSV'si
  return text.replace(/^\uFEFF/, '');
}

function parseCsv(text) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const sep = [';', ',', '\t']
    .map((s) => [s, firstLine.split(s).length])
    .sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const pushRow = () => {
    row.push(cell);
    cell = '';
    if (row.some((c) => c.trim() !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushRow();
    } else cell += ch;
  }
  pushRow();
  return rows;
}

const HEADER_MAP = {
  'ürün adı': 'name', 'urun adi': 'name', 'ürün': 'name', 'urun': 'name', 'ad': 'name', 'isim': 'name',
  'kod': 'code', 'stok kodu': 'code', 'parça kodu': 'code', 'parca kodu': 'code',
  'adet': 'count', 'stok': 'count', 'miktar': 'count', 'stok adedi': 'count',
  'birim': 'unit',
  'fiyat': 'price', 'birim fiyat': 'price'
};

const IMPORT_MODES = [
  { key: 'overwrite', label: 'Üstüne yaz', hint: 'Aynı ürün varsa adedi dosyadaki değerle değiştirir (stok sayımı için ideal).' },
  { key: 'add', label: 'Adedi topla', hint: 'Aynı ürün varsa dosyadaki adedi mevcut stoğa ekler (yeni mal girişi için).' },
  { key: 'skip', label: 'Atla', hint: 'Aynı ürün varsa dokunmaz, sadece yeni ürünleri ekler.' }
];

export default function MerchantPage() {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);

  const triggerToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 3500);
  };

  const [shopData, setShopData] = useState({
    shopName: 'Yılmaz Oto Yedek Parça',
    phone: '0532 555 11 22',
    address: 'Kadıköy Sanayi Sitesi A Blok No: 14, Kadıköy / İstanbul',
    taxOffice: 'Kadıköy V.D.',
  });

  const [manualForm, setManualForm] = useState({ name: '', code: '', count: '', unit: 'adet', price: '' });

  const [products, setProducts] = useState([
    { id: 1, name: 'Fren Balatası', code: 'FB-2024-18', count: 24, unit: 'adet', price: 850, lastUpdated: '10 dk önce', stale: false },
    { id: 2, name: 'Matkap Ucu Seti', code: 'MU-8PCS', count: 8, unit: 'adet', price: 320, lastUpdated: '1 saat önce', stale: false },
    { id: 3, name: '2.5 mm Kablo', code: 'KBL-25-B', count: 120, unit: 'm', price: null, lastUpdated: '3 gün önce', stale: true },
  ]);
  const productsRef = useRef(products);
  productsRef.current = products;

  const [deleteModalId, setDeleteModalId] = useState(null);
  const [editForm, setEditForm] = useState(null); // { id, name, code, count, unit, price, error }

  // Müşteri soruları (minsAgo: sayfa açıldığında kaç dk önce sorulmuş, demo)
  const [requests, setRequests] = useState([
    { id: 1, name: 'Mert A.', query: 'Honda Civic 2012 için ön fren balatası var mı?', minsAgo: 12, status: 'BEKLIYOR', customReply: '', tempReply: '' },
    { id: 2, name: 'Selin K.', query: '10 mm matkap ucu seti bugün teslim alınabilir mi?', minsAgo: 3, status: 'BEKLIYOR', customReply: '', tempReply: '' },
  ]);
  const [mountedAt, setMountedAt] = useState(null);
  const [now, setNow] = useState(null);
  useEffect(() => {
    const t = Date.now();
    setMountedAt(t);
    setNow(t);
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const waitingMin = (r) => (now && mountedAt ? Math.floor(r.minsAgo + (now - mountedAt) / 60000) : null);

  // Excel/CSV aktarım
  const [importMode, setImportMode] = useState('overwrite');
  const [importSummary, setImportSummary] = useState(null);

  const pendingCount = requests.filter((r) => r.status === 'BEKLIYOR').length;
  const answeredCount = requests.length - pendingCount;

  // ---------- Ürün işlemleri ----------
  const handleAddProduct = (e) => {
    e.preventDefault();
    const v = validateProduct(manualForm);
    if (v.error) return triggerToast(v.error);
    const dup = products.find((p) => productKey(p) === productKey(v.value));
    if (dup) return triggerToast(`"${dup.name}" zaten listede. Kalem ikonuyla düzenleyebilirsiniz.`);
    setProducts([...products, { id: Date.now(), ...v.value, lastUpdated: 'Az önce', stale: false }]);
    setManualForm({ name: '', code: '', count: '', unit: 'adet', price: '' });
    triggerToast('Ürün başarıyla stoğa eklendi.');
  };

  const handleUpdateCount = (id, delta) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, count: Math.max(0, Number((p.count + delta).toFixed(2))), lastUpdated: 'Az önce', stale: false }
          : p
      )
    );
  };

  const confirmDeleteProduct = (id) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setDeleteModalId(null);
    triggerToast('Ürün listeden silindi.');
  };

  const openEdit = (p) =>
    setEditForm({
      id: p.id,
      name: p.name,
      code: p.code === '—' ? '' : p.code,
      count: String(p.count),
      unit: p.unit,
      price: p.price == null ? '' : String(p.price),
      error: ''
    });

  const saveEdit = (e) => {
    e.preventDefault();
    const v = validateProduct(editForm);
    if (v.error) return setEditForm({ ...editForm, error: v.error });
    const dup = products.find((p) => p.id !== editForm.id && productKey(p) === productKey(v.value));
    if (dup) return setEditForm({ ...editForm, error: `"${dup.name}" zaten listede. Aynı kod/isimle iki ürün olamaz.` });
    setProducts((prev) =>
      prev.map((p) => (p.id === editForm.id ? { ...p, ...v.value, lastUpdated: 'Az önce', stale: false } : p))
    );
    setEditForm(null);
    triggerToast('Ürün güncellendi.');
  };

  // ---------- CSV aktarım ----------
  const downloadSampleCsv = () => {
    const csv = '\uFEFFÜrün Adı;Kod;Adet;Birim;Fiyat\nM8 Somun;M8-SMN;500;adet;2,5\n2.5 mm Kablo;KBL-25-B;120;m;18\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ornek-stok-listesi.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvImport = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      return triggerToast('Şimdilik sadece CSV destekleniyor. Excel\'de "Farklı Kaydet → CSV" seçin.');
    }
    if (file.size > 2 * 1024 * 1024) return triggerToast('Dosya en fazla 2 MB olabilir.');

    try {
      const rows = parseCsv(await readTextFile(file));
      if (rows.length < 2) return triggerToast('Dosyada ürün satırı bulunamadı.');
      if (rows.length > 1001) return triggerToast('Tek seferde en fazla 1000 ürün yükleyebilirsiniz.');

      const cols = {};
      rows[0].forEach((h, i) => {
        const key = HEADER_MAP[trNorm(h)];
        if (key && cols[key] === undefined) cols[key] = i;
      });
      if (cols.name === undefined || cols.count === undefined) {
        return triggerToast('İlk satır başlık olmalı ve en az "Ürün Adı" ile "Adet" sütunları bulunmalı. Örnek dosyayı indirebilirsiniz.');
      }

      const list = [...productsRef.current];
      const index = new Map(list.map((p, i) => [productKey(p), i]));
      let added = 0, updated = 0, skipped = 0, invalid = 0;
      const errors = [];

      rows.slice(1).forEach((cells, i) => {
        const get = (k) => (cols[k] !== undefined ? String(cells[cols[k]] ?? '').trim() : '');
        const unitRaw = trNorm(get('unit'));
        const v = validateProduct({
          name: get('name'),
          code: get('code'),
          count: get('count'),
          unit: UNITS.includes(unitRaw) ? unitRaw : 'adet',
          price: get('price')
        });
        if (v.error) {
          invalid++;
          if (errors.length < 3) errors.push(`Satır ${i + 2}: ${v.error}`);
          return;
        }
        const key = productKey(v.value);
        const idx = index.get(key);
        if (idx === undefined) {
          list.push({ id: Date.now() + i, ...v.value, lastUpdated: 'Az önce', stale: false });
          index.set(key, list.length - 1);
          added++;
        } else if (importMode === 'skip') {
          skipped++;
        } else {
          const old = list[idx];
          list[idx] = {
            ...old,
            ...v.value,
            unit: cols.unit !== undefined ? v.value.unit : old.unit,
            price: v.value.price ?? old.price,
            count: importMode === 'add' ? Number((old.count + v.value.count).toFixed(2)) : v.value.count,
            lastUpdated: 'Az önce',
            stale: false
          };
          updated++;
        }
      });

      setProducts(list);
      setImportSummary({ added, updated, skipped, invalid, errors });
      triggerToast(`Aktarım tamam: ${added} yeni, ${updated} güncellendi.`);
    } catch (err) {
      triggerToast('Dosya okunamadı. CSV formatını kontrol edin.');
    }
  };

  // ---------- Müşteri soruları ----------
  const handleAnswerRequest = (id, answerType) => {
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status: answerType } : r)));
    triggerToast('Müşteriye yanıt iletildi.');
  };

  const setTempReply = (id, val) =>
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, tempReply: val } : r)));

  const sendCustomReply = (r) => {
    const text = (r.tempReply || '').trim();
    if (!text) return;
    setRequests((prev) =>
      prev.map((item) => (item.id === r.id ? { ...item, customReply: text, status: 'Özel Mesaj Gönderildi' } : item))
    );
    triggerToast('Özel mesaj müşteriye iletildi.');
  };

  const deleteTarget = products.find((p) => p.id === deleteModalId);
  const inputCls =
    'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-[#12355b]';

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* 1. ÜST DÜKKAN BİLGİ KARTI */}
      <div className="bg-white p-6 rounded-2xl border border-[#dfe8f1] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-[#12355b] text-white rounded-2xl">
              <Store className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-extrabold text-xl text-[#12355b]">{shopData.shopName}</h1>
              <p className="text-xs text-[#5b6f82] flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5 text-[#12805c]" /> {shopData.address}
              </p>
              <p className="text-xs text-[#5b6f82] flex items-center gap-1 mt-0.5">
                <Phone className="w-3.5 h-3.5 text-[#12805c]" /> İletişim: {shopData.phone}
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsEditModalOpen(true)}
            className="px-4 py-2.5 bg-[#eaf1f7] hover:bg-[#d8e5f0] text-[#12355b] rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer self-start md:self-auto"
          >
            <Edit3 className="w-4 h-4" /> Adres & Numara Düzenle
          </button>
        </div>

        <div className="mt-4 p-3 bg-[#f4f7fb] rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#5b6f82]">
            Müşterilerin haritada göreceği iletişim numarası: <strong className="text-[#12355b]">{shopData.phone}</strong>
          </span>
          <span className="text-[11px] bg-amber-100 text-amber-800 px-2.5 py-1 rounded-md font-bold flex items-center gap-1">
            <Bell className="w-3 h-3" /> Anlık bildirim yakında · yeni sorular bu sayfada görünür
          </span>
        </div>
      </div>

      {/* 2. İSTATİSTİK KARTLARI */}
      <div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82] flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> Bu hafta görüntülenme</p>
            <p className="text-2xl font-black text-[#12355b] mt-1">128</p>
            <p className="text-[10px] text-slate-400">örnek veri</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82] flex items-center gap-1"><PhoneCall className="w-3.5 h-3.5" /> Arama / WhatsApp</p>
            <p className="text-2xl font-black text-[#12805c] mt-1">14</p>
            <p className="text-[10px] text-slate-400">örnek veri</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82]">Bekleyen soru</p>
            <p className={`text-2xl font-black mt-1 ${pendingCount > 0 ? 'text-amber-600' : 'text-[#12355b]'}`}>{pendingCount}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-[#dfe8f1] shadow-sm">
            <p className="text-xs font-bold text-[#5b6f82]">Yanıtlanan soru</p>
            <p className="text-2xl font-black text-[#12805c] mt-1">{answeredCount}</p>
          </div>
        </div>
        <p className="text-[10px] text-slate-400 mt-1.5">Görüntülenme ve arama sayıları şimdilik örnektir. Canlıda gerçek sayılar gelecek.</p>
      </div>

      {/* 3. HIZLI STOK YÖNETİM ARAÇLARI */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <span className="w-10 h-10 bg-[#effaf5] text-[#12805c] rounded-xl grid place-items-center">
              <PackagePlus className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-base text-[#12355b]">Tekli Manuel Ürün Ekle</h2>
              <p className="text-xs text-[#5b6f82]">İsim, kod, adet ve (isterseniz) fiyat ile hızlıca ekleyin.</p>
            </div>
          </div>

          <form onSubmit={handleAddProduct} className="space-y-3 text-xs">
            <input
              type="text"
              placeholder="Ürün adı (Örn: Fren Balatası)"
              value={manualForm.name}
              onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
              className={inputCls}
            />
            <input
              type="text"
              placeholder="Stok / parça kodu (Opsiyonel)"
              value={manualForm.code}
              onChange={(e) => setManualForm({ ...manualForm, code: e.target.value })}
              className={inputCls}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                placeholder="Stok adedi"
                value={manualForm.count}
                onChange={(e) => setManualForm({ ...manualForm, count: e.target.value })}
                className={inputCls}
              />
              <select
                value={manualForm.unit}
                onChange={(e) => setManualForm({ ...manualForm, unit: e.target.value })}
                className={inputCls}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                placeholder="Fiyat ₺ (Opsiyonel)"
                value={manualForm.price}
                onChange={(e) => setManualForm({ ...manualForm, price: e.target.value })}
                className={inputCls}
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white font-bold rounded-xl transition-colors cursor-pointer"
              >
                Stoğa Ekle
              </button>
            </div>
          </form>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="w-10 h-10 bg-[#eaf1f7] text-[#12355b] rounded-xl grid place-items-center">
                <ScanLine className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-bold text-base text-[#12355b]">AI Kamera İle Ekle</h2>
                <p className="text-xs text-[#5b6f82]">Fotoğraftan ürün adı ve kodunu otomatik tanıma (yakında).</p>
              </div>
            </div>
            <button
              type="button"
              disabled
              className="w-full mt-2 py-2.5 bg-slate-200 text-slate-500 text-xs font-bold rounded-xl cursor-not-allowed flex items-center justify-center gap-2"
            >
              <ScanLine className="w-4 h-4" /> AI Kamera · Yakında
            </button>
          </div>

          <div className="border-t border-slate-100 pt-4 mt-4 space-y-2">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 bg-[#fff1e4] text-[#f58220] rounded-xl grid place-items-center">
                <FileSpreadsheet className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-bold text-sm text-[#12355b]">CSV ile Toplu Aktarım</h2>
                <p className="text-xs text-[#5b6f82]">Excel&apos;de &quot;Farklı Kaydet → CSV&quot; yapıp yükleyin.</p>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold text-[#18314c] mb-1">Aynı ürün listede varsa:</p>
              <div className="grid grid-cols-3 gap-1.5">
                {IMPORT_MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setImportMode(m.key)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      importMode === m.key ? 'bg-[#12355b] text-white border-[#12355b]' : 'bg-white text-[#12355b] border-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#5b6f82] mt-1">{IMPORT_MODES.find((m) => m.key === importMode).hint}</p>
            </div>

            <label className="block w-full text-center py-2.5 bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-xl text-xs font-semibold text-[#5b6f82] cursor-pointer transition-colors">
              CSV Dosyası Seçin
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvImport} />
            </label>
            <button type="button" onClick={downloadSampleCsv} className="text-[11px] font-bold text-[#12805c] hover:underline cursor-pointer">
              Örnek CSV dosyasını indir
            </button>

            {importSummary && (
              <div className="p-2.5 bg-[#f4f7fb] border border-slate-200 rounded-xl text-[11px] text-[#12355b] space-y-0.5">
                <div className="flex justify-between items-center">
                  <p className="font-extrabold">Son aktarım sonucu</p>
                  <button onClick={() => setImportSummary(null)} className="text-slate-400 hover:text-[#12355b] cursor-pointer" title="Kapat">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p>
                  {importSummary.added} yeni · {importSummary.updated} güncellendi · {importSummary.skipped} atlandı · {importSummary.invalid} hatalı satır
                </p>
                {importSummary.errors.map((er) => (
                  <p key={er} className="text-rose-600">{er}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. AKTİF STOK LİSTESİ VE SORULAR */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-extrabold text-base text-[#12355b] flex items-center gap-2">
              <Package className="w-5 h-5 text-[#12805c]" /> Aktif Stok Listesi & Hızlı Düzenleme
            </h2>
            <span className="text-xs bg-[#eaf1f7] text-[#12355b] font-bold px-3 py-1 rounded-full">
              {products.length} Ürün Kalemi
            </span>
          </div>

          <div className="space-y-3">
            {products.length === 0 && (
              <p className="text-xs text-[#5b6f82] text-center py-6">Henüz ürün yok. Soldan ekleyin veya CSV yükleyin.</p>
            )}
            {products.map((p) => (
              <div key={p.id} className="p-3.5 bg-[#f4f7fb] rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-xs text-[#18314c]">{p.name}</h3>
                  <p className="text-[11px] text-[#5b6f82]">
                    Kod: {p.code}
                    {p.price != null && <> · Fiyat: <strong className="text-[#12355b]">{formatPrice(p.price)}</strong></>}
                  </p>
                  <p className={`text-[10px] flex items-center gap-1 mt-0.5 ${p.stale ? 'text-amber-700 font-bold' : 'text-slate-400'}`}>
                    <Clock className="w-3 h-3" /> Güncelleme: {p.lastUpdated}
                    {p.stale && ' (Doğrulanmadı)'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
                    <button
                      onClick={() => handleUpdateCount(p.id, -1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 grid place-items-center transition-colors cursor-pointer"
                      title="1 Azalt"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-black text-[#12805c]">
                      {p.count} {p.unit}
                    </span>
                    <button
                      onClick={() => handleUpdateCount(p.id, 1)}
                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 grid place-items-center transition-colors cursor-pointer"
                      title="1 Arttır"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => openEdit(p)}
                    className="p-2 text-slate-500 hover:text-[#12355b] hover:bg-[#eaf1f7] rounded-xl transition-colors cursor-pointer"
                    title="Ürünü Düzenle"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteModalId(p.id)}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                    title="Ürünü Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CANLI STOK SORULARI VE SOHBET */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-[#dfe8f1] shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-extrabold text-base text-[#12355b] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#f58220]" /> Gelen Canlı Stok Soruları & Sohbet
            </h2>
            {pendingCount > 0 && (
              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">{pendingCount} bekliyor</span>
            )}
          </div>
          <p className="text-xs text-[#5b6f82] mb-4">Müşterinin sorusuna butonlarla yanıt verin veya alttaki sohbetten mesaj yazın.</p>

          <div className="space-y-4">
            {requests.map((r) => {
              const waiting = waitingMin(r);
              const overdue = r.status === 'BEKLIYOR' && waiting !== null && waiting >= REPLY_WARN_MIN;
              return (
                <div key={r.id} className={`p-4 rounded-2xl border space-y-3 ${overdue ? 'bg-rose-50/60 border-rose-200' : 'bg-[#f4f7fb] border-slate-200'}`}>
                  <div>
                    <div className="flex justify-between items-center">
                      <span className="font-extrabold text-xs text-[#18314c]">{r.name} (Müşteri)</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${r.status !== 'BEKLIYOR' ? 'bg-emerald-100 text-[#12805c]' : 'bg-amber-100 text-amber-800'}`}>
                        {r.status === 'BEKLIYOR' ? 'Yeni Soru' : 'Yanıtlandı'}
                      </span>
                    </div>
                    <p className="text-xs text-[#12355b] font-semibold mt-1">&quot;{r.query}&quot;</p>
                    {r.status === 'BEKLIYOR' && waiting !== null && (
                      <p className={`text-[11px] mt-1 font-bold ${overdue ? 'text-rose-600' : 'text-slate-500'}`}>
                        {overdue
                          ? `⏰ ${waiting} dk önce soruldu, müşteri hâlâ bekliyor. Lütfen yanıtlayın.`
                          : `${waiting} dk önce soruldu`}
                      </p>
                    )}
                    {r.status !== 'BEKLIYOR' && (
                      <p className="text-[11px] mt-1 text-[#12805c] font-bold">Yanıtınız: {r.status}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => handleAnswerRequest(r.id, 'Stokta Var')} className="py-1.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer">
                      ✓ Var (Stokta)
                    </button>
                    <button onClick={() => handleAnswerRequest(r.id, 'Son 2 Adet Kaldı')} className="py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer">
                      ⚡ Son 2 Adet Kaldı
                    </button>
                    <button onClick={() => handleAnswerRequest(r.id, '2 Saat İçinde Gelir')} className="py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer">
                      ⏱ 2 Saat İçinde Gelir
                    </button>
                    <button onClick={() => handleAnswerRequest(r.id, 'Stok Tükendi')} className="py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer">
                      ✕ Yok / Tükendi
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-200/60 space-y-2">
                    {r.customReply ? (
                      <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-[#12805c] font-semibold">
                        <strong>Gönderilen Mesajınız:</strong> &quot;{r.customReply}&quot;
                      </div>
                    ) : (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Müşteriye özel mesaj/fiyat yazın..."
                          value={r.tempReply || ''}
                          onChange={(e) => setTempReply(r.id, e.target.value)}
                          className="flex-1 min-w-0 p-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#12355b] font-medium"
                        />
                        <button
                          onClick={() => sendCustomReply(r)}
                          className="px-3 py-2 bg-[#12355b] hover:bg-[#0d2744] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                        >
                          Gönder
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ÜRÜN DÜZENLEME MODALI */}
      {editForm && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm p-4 flex items-center justify-center">
          <form
            onSubmit={saveEdit}
            className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-base text-[#12355b] flex items-center gap-2">
                <Pencil className="w-4 h-4" /> Ürünü Düzenle
              </h3>
              <button type="button" onClick={() => setEditForm(null)} className="text-slate-500 hover:text-[#12355b] cursor-pointer" title="Kapat">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[#18314c]">Ürün adı</label>
                <input type="text" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value, error: '' })} className={`${inputCls} mt-1`} />
              </div>
              <div>
                <label className="font-bold text-[#18314c]">Stok / parça kodu (opsiyonel)</label>
                <input type="text" value={editForm.code} onChange={(e) => setEditForm({ ...editForm, code: e.target.value, error: '' })} className={`${inputCls} mt-1`} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#18314c]">Stok adedi</label>
                  <input type="text" inputMode="decimal" value={editForm.count} onChange={(e) => setEditForm({ ...editForm, count: e.target.value, error: '' })} className={`${inputCls} mt-1`} />
                </div>
                <div>
                  <label className="font-bold text-[#18314c]">Birim</label>
                  <select value={editForm.unit} onChange={(e) => setEditForm({ ...editForm, unit: e.target.value, error: '' })} className={`${inputCls} mt-1`}>
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-[#18314c]">Fiyat ₺ (opsiyonel)</label>
                <input type="text" inputMode="decimal" value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: e.target.value, error: '' })} className={`${inputCls} mt-1`} placeholder="Boş bırakırsanız fiyat gösterilmez" />
              </div>
            </div>

            {editForm.error && <p className="text-xs font-bold text-rose-600">{editForm.error}</p>}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button type="button" onClick={() => setEditForm(null)} className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer">
                Vazgeç
              </button>
              <button type="submit" className="py-2.5 bg-[#12805c] hover:bg-[#0f6b4d] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer">
                Kaydet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SİLME ONAY MODALI */}
      {deleteModalId && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 grid place-items-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-[#12355b]">Ürünü Silmek İstediğinize Emin Misiniz?</h3>
              {deleteTarget && <p className="text-sm font-bold text-[#18314c] mt-1">{deleteTarget.name}</p>}
              <p className="text-xs text-[#5b6f82] mt-1">Bu işlem geri alınamaz ve canlı stok listesinden kaldırılır.</p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button onClick={() => setDeleteModalId(null)} className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer">
                Vazgeç
              </button>
              <button onClick={() => confirmDeleteProduct(deleteModalId)} className="py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer">
                Evet, Sil
              </button>
            </div>
          </div>
        </div>
      )}

      <MerchantEditModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        shopData={shopData}
        onSave={(newData) => setShopData(newData)}
      />

      {/* TOAST BİLDİRİMİ */}
      {toastMsg && (
        <div className="fixed bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm bg-[#12355b] text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 z-[110]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {toastMsg}
        </div>
      )}
    </div>
  );
}