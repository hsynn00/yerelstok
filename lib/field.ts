// lib/field.ts
// Saha ortakları için rota planı kuralları. Şimdilik demo veri.
// Canlıda bu kuralların hepsi sunucuda zorlanmalı.

export const FIELD = {
  claimHours: 3, // Rezervasyon süresi
  maxActiveClaims: 1, // Aynı anda kaç dükkan rezerve edilebilir
  maxDistanceM: 150, // Ziyareti tamamlamak için dükkana en fazla bu kadar yakın olmalı
  demoSkipGeo: true, // DEMO: konum kontrolünü atla. CANLIYA ÇIKARKEN false YAP!
};

export type VisitOutcome = 'JOINED' | 'INTERESTED' | 'NOT_INTERESTED' | 'CLOSED' | 'DO_NOT_VISIT';

export const OUTCOMES: Record<
  VisitOutcome,
  { label: string; hint: string; cooldownDays: number | null }
> = {
  CLOSED: { label: 'Dükkan kapalıydı / yetkili yoktu', hint: 'Ertesi gün tekrar denenebilir', cooldownDays: 1 },
  INTERESTED: { label: 'İlgilendi, tekrar gelin dedi', hint: '7 gün sonra tekrar ziyaret edilebilir', cooldownDays: 7 },
  NOT_INTERESTED: { label: 'İlgilenmedi', hint: '60 gün boyunca kimse rahatsız etmez', cooldownDays: 60 },
  DO_NOT_VISIT: { label: 'Bir daha ziyaret istemiyor', hint: 'Esnaf listeden çıkar', cooldownDays: null },
  JOINED: { label: 'Esnaf kaydoldu (referans kodumla)', hint: 'Esnaf tamamlandı olarak işaretlenir', cooldownDays: null },
};

export type Claim = { partner: string; until: string }; // until: ISO tarih
export type LastVisit = {
  partner: string;
  at: string; // ISO tarih
  outcome: VisitOutcome;
  photoUrl: string | null; // Fotoğrafı sadece ziyareti yapan kişi ve yönetim görür
};
export type FieldShop = {
  id: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  claim: Claim | null;
  lastVisit: LastVisit | null;
};

export type ShopState = 'FREE' | 'MY_CLAIM' | 'CLAIMED' | 'COOLDOWN' | 'JOINED' | 'BLOCKED';
export type ShopInfo = { state: ShopState; by?: string; until?: Date };

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export function getShopInfo(shop: FieldShop, me: string, now: Date = new Date()): ShopInfo {
  const v = shop.lastVisit;
  if (v?.outcome === 'JOINED') return { state: 'JOINED', by: v.partner };
  if (v?.outcome === 'DO_NOT_VISIT') return { state: 'BLOCKED' };

  if (shop.claim && new Date(shop.claim.until) > now) {
    return {
      state: shop.claim.partner === me ? 'MY_CLAIM' : 'CLAIMED',
      by: shop.claim.partner,
      until: new Date(shop.claim.until),
    };
  }

  if (v) {
    const days = OUTCOMES[v.outcome].cooldownDays ?? 0;
    const freeAt = new Date(new Date(v.at).getTime() + days * DAY);
    if (freeAt > now) return { state: 'COOLDOWN', by: v.partner, until: freeAt };
  }
  return { state: 'FREE' };
}

// "2 sa 15 dk" / "5 gün"
export function formatRemaining(until: Date, now: Date = new Date()): string {
  const ms = Math.max(0, until.getTime() - now.getTime());
  const mins = Math.ceil(ms / 60000);
  if (mins < 60) return `${mins} dk`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const m = mins % 60;
    return m ? `${hours} sa ${m} dk` : `${hours} sa`;
  }
  return `${Math.ceil(ms / DAY)} gün`;
}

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

export function claimUntil(now: Date = new Date()): string {
  return new Date(now.getTime() + FIELD.claimHours * HOUR).toISOString();
}

// Demo veri (tarihler "şimdi"ye göre hesaplanır, demo hep canlı kalsın diye)
export function makeDemoShops(now: Date = new Date()): FieldShop[] {
  const t = now.getTime();
  const iso = (offsetMs: number) => new Date(t + offsetMs).toISOString();
  return [
    { id: 1, name: 'Yılmaz Oto Yedek Parça', address: 'Kadıköy Sanayi Sit. No: 14', lat: 40.9923, lng: 29.0270, claim: null, lastVisit: null },
    { id: 2, name: 'Öztürk Hırdavat', address: 'Bostancı Sanayi C Blok No: 8', lat: 40.9540, lng: 29.0960, claim: { partner: 'Mehmet K.', until: iso(2.2 * HOUR) }, lastVisit: null },
    { id: 3, name: 'Çetin Elektrik', address: 'Ümraniye Sanayi No: 42', lat: 41.0200, lng: 29.1300, claim: null, lastVisit: { partner: 'Selin A.', at: iso(-2 * DAY), outcome: 'INTERESTED', photoUrl: null } },
    { id: 4, name: 'Demir Cıvata', address: 'İkitelli OSB No: 12', lat: 41.0700, lng: 28.7900, claim: null, lastVisit: { partner: 'Mehmet K.', at: iso(-10 * DAY), outcome: 'NOT_INTERESTED', photoUrl: null } },
    { id: 5, name: 'Anadolu Hırdavat', address: 'Maslak Sanayi A Blok No: 3', lat: 41.1100, lng: 29.0200, claim: null, lastVisit: { partner: 'Selin A.', at: iso(-3 * DAY), outcome: 'JOINED', photoUrl: null } },
    { id: 6, name: 'Güneş Oto Elektrik', address: 'Maslak Sanayi C Blok No: 4', lat: 41.1120, lng: 29.0220, claim: null, lastVisit: { partner: 'Mehmet K.', at: iso(-2 * DAY), outcome: 'CLOSED', photoUrl: null } },
    { id: 7, name: 'Mega Oto Yedek Parça', address: 'Kadıköy Sanayi Sit. No: 22', lat: 40.9930, lng: 29.0280, claim: null, lastVisit: null },
  ];
}