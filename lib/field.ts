// lib/field.ts
// Saha ortakları için bölge planı ve esnaf ziyaret kuralları. Şimdilik demo veri.
// Canlıda bu kuralların hepsi sunucuda zorlanmalı.

export const FIELD = {
  zoneRadiusOptions: [300, 500, 1000], // metre
  zoneHourOptions: [2, 4, 8], // saat
  maxActiveZones: 1, // Bir ortak aynı anda kaç bölge tutabilir
  nearDuplicateM: 30, // Yeni esnaf, mevcut bir esnafa bu kadar yakınsa kayıt engellenir
  maxRevisitDistanceM: 150, // Tekrar ziyarette dükkana en fazla bu kadar yakın olunmalı (canlıda)
  demoSkipGeo: true, // DEMO: konum yerine haritaya dokunarak işaretleme. CANLIDA false YAP!
  showDemoData: true, // DEMO: örnek bölge ve esnaflar. CANLIDA false YAP!
  defaultCenter: { lat: 41.0082, lng: 28.9784 }, // İstanbul
  defaultZoom: 11,
};

export type VisitOutcome = 'JOINED' | 'INTERESTED' | 'NOT_INTERESTED' | 'CLOSED' | 'DO_NOT_VISIT';

export const OUTCOMES: Record<
  VisitOutcome,
  { label: string; hint: string; cooldownDays: number | null }
> = {
  CLOSED: { label: 'Dükkan kapalıydı / yetkili yoktu', hint: 'Ertesi gün tekrar denenebilir', cooldownDays: 1 },
  INTERESTED: { label: 'İlgilendi, tekrar gelin dedi', hint: '7 gün sonra tekrar ziyaret edilebilir', cooldownDays: 7 },
  NOT_INTERESTED: { label: 'İlgilenmedi', hint: '60 gün boyunca kimse rahatsız etmez', cooldownDays: 60 },
  DO_NOT_VISIT: { label: 'Bir daha ziyaret istemiyor', hint: 'Esnaf listeden kapanır', cooldownDays: null },
  JOINED: { label: 'Esnaf kaydoldu (referans kodumla)', hint: 'Esnaf tamamlandı olarak işaretlenir', cooldownDays: null },
};

export type Zone = {
  id: number;
  partner: string;
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
  until: string; // ISO
  status: 'ACTIVE' | 'DONE';
  doneAt: string | null;
};

export type Visit = {
  partner: string;
  at: string; // ISO
  outcome: VisitOutcome;
  note: string;
  photoUrl: string | null; // Fotoğrafı sadece ziyareti yapan kişi ve yönetim görür
};

export type FieldShop = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  visits: Visit[];
};

export type ShopState = 'READY' | 'COOLDOWN' | 'JOINED' | 'BLOCKED';
export type ShopInfo = { state: ShopState; by?: string; until?: Date; last?: Visit };

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// İki koordinat arası metre cinsinden mesafe
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function isZoneLive(z: Zone, now: Date = new Date()): boolean {
  return z.status === 'ACTIVE' && new Date(z.until) > now;
}

type Circle = { lat: number; lng: number; radiusM: number };

// İki bölgenin daireleri kesişiyor mu?
export function zonesConflict(a: Circle, b: Circle): boolean {
  return distanceMeters(a.lat, a.lng, b.lat, b.lng) < a.radiusM + b.radiusM;
}

export function inZone(lat: number, lng: number, z: Circle): boolean {
  return distanceMeters(lat, lng, z.lat, z.lng) <= z.radiusM;
}

export function getShopInfo(shop: FieldShop, now: Date = new Date()): ShopInfo {
  const last = shop.visits[shop.visits.length - 1];
  if (!last) return { state: 'READY' };
  if (last.outcome === 'JOINED') return { state: 'JOINED', by: last.partner, last };
  if (last.outcome === 'DO_NOT_VISIT') return { state: 'BLOCKED', by: last.partner, last };
  const days = OUTCOMES[last.outcome].cooldownDays ?? 0;
  const freeAt = new Date(new Date(last.at).getTime() + days * DAY);
  if (freeAt > now) return { state: 'COOLDOWN', by: last.partner, until: freeAt, last };
  return { state: 'READY', last };
}

// "2 sa 15 dk" / "5 gün"
export function formatRemaining(until: Date | string, now: Date = new Date()): string {
  const target = typeof until === 'string' ? new Date(until) : until;
  const ms = Math.max(0, target.getTime() - now.getTime());
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins} dk`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const m = mins % 60;
    return m ? `${hours} sa ${m} dk` : `${hours} sa`;
  }
  return `${Math.ceil(ms / DAY)} gün`;
}

// "10 dk önce" / "3 sa önce" / "2 gün önce"
export function formatAgo(iso: string, now: Date = new Date()): string {
  const mins = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'az önce';
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} sa önce`;
  return `${Math.floor(hours / 24)} gün önce`;
}

export function zoneUntil(hours: number, now: Date = new Date()): string {
  return new Date(now.getTime() + hours * HOUR).toISOString();
}

// Demo veri (tarihler "şimdi"ye göre hesaplanır). Canlıda showDemoData=false: liste boş başlar.
export function makeDemoData(now: Date = new Date()): { zones: Zone[]; shops: FieldShop[] } {
  const t = now.getTime();
  const iso = (offsetMs: number) => new Date(t + offsetMs).toISOString();
  return {
    zones: [
      { id: 101, partner: 'Mehmet K.', label: 'Maslak Sanayi (demo)', lat: 41.1105, lng: 29.0210, radiusM: 500, until: iso(2.5 * HOUR), status: 'ACTIVE', doneAt: null },
      { id: 102, partner: 'Selin A.', label: 'Kadıköy Sanayi (demo)', lat: 40.9925, lng: 29.0275, radiusM: 500, until: iso(-2 * DAY), status: 'DONE', doneAt: iso(-2 * DAY) },
    ],
    shops: [
      { id: 201, name: 'Örnek Oto Parça (demo)', lat: 40.9923, lng: 29.0270, visits: [{ partner: 'Selin A.', at: iso(-2 * DAY), outcome: 'INTERESTED', note: '', photoUrl: null }] },
      { id: 202, name: 'Örnek Hırdavat (demo)', lat: 40.9930, lng: 29.0282, visits: [{ partner: 'Selin A.', at: iso(-2 * DAY), outcome: 'JOINED', note: '', photoUrl: null }] },
      { id: 203, name: 'Örnek Elektrik (demo)', lat: 40.9918, lng: 29.0262, visits: [{ partner: 'Selin A.', at: iso(-10 * DAY), outcome: 'CLOSED', note: '', photoUrl: null }] },
    ],
  };
}