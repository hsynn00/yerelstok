// lib/referral.ts
// Referans / prim kuralları. Prim ve admin sayfaları buradan okur.
// Şimdilik demo veri. Gerçek kurallar backend kurulunca sunucuda çalışmalı.

import { CAMPAIGN } from './campaign';

export const REFERRAL = {
  rewardTl: 1000, // Yeni kayıtlar için prim (KDV'siz brüt tutar olarak düşün, vergiyi mali müşavire sor)
  holdDays: CAMPAIGN.refundDays, // Esnaf ödemesinden sonra bu kadar gün prim çekilemez
  minPayoutTl: 500, // Minimum çekim tutarı
};

export type PayoutStatus = 'NONE' | 'REQUESTED' | 'PAID';

export type ReferralRecord = {
  id: number;
  shopName: string;
  registeredAt: string; // YYYY-MM-DD
  paidAt: string | null; // Esnafın ödeme yaptığı gün, ödemediyse null
  rewardTl: number; // Kayıt anındaki prim tutarı (sonradan değişse etkilenmez)
  isVip: boolean; // VIP / ücretsiz kodla geldiyse prim yok
  payoutStatus: PayoutStatus;
};

export type RewardStatus =
  | 'UNPAID' // Esnaf henüz ödemedi
  | 'HOLD' // Ödedi, iade süresi bekleniyor
  | 'EARNED' // Prim kazanıldı, çekilebilir
  | 'REQUESTED' // Ödeme talebi iletildi
  | 'PAID' // Primci hesabına ödendi
  | 'NO_REWARD'; // VIP kodlu, prim yok

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

export function releaseDate(r: ReferralRecord): Date | null {
  if (!r.paidAt) return null;
  return new Date(parseDay(r.paidAt).getTime() + REFERRAL.holdDays * DAY_MS);
}

export function daysUntilRelease(r: ReferralRecord, now: Date = new Date()): number {
  const rel = releaseDate(r);
  if (!rel) return 0;
  return Math.max(0, Math.ceil((rel.getTime() - now.getTime()) / DAY_MS));
}

export function getRewardStatus(r: ReferralRecord, now: Date = new Date()): RewardStatus {
  if (r.isVip || r.rewardTl <= 0) return 'NO_REWARD';
  if (r.payoutStatus === 'PAID') return 'PAID';
  if (!r.paidAt) return 'UNPAID';
  if (r.payoutStatus === 'REQUESTED') return 'REQUESTED';
  const rel = releaseDate(r);
  if (rel && now < rel) return 'HOLD';
  return 'EARNED';
}

// '2026-10-18' -> '18.10.2026'
export function formatDateTr(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// ---- IBAN yardımcıları ----
export function normalizeIban(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

// TR + 24 rakam = 26 karakter, mod-97 kontrolü
export function isValidTrIban(value: string): boolean {
  const iban = normalizeIban(value);
  if (!/^TR\d{24}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (let i = 0; i < numeric.length; i++) {
    remainder = (remainder * 10 + Number(numeric[i])) % 97;
  }
  return remainder === 1;
}

export function maskIban(value: string): string {
  const iban = normalizeIban(value);
  if (iban.length < 8) return iban;
  return `${iban.slice(0, 4)} •••• •••• •••• •••• ${iban.slice(-2)}`;
}

// ---- Demo veri ----
// İlk iki kayıt eski prim tutarıyla (750 ₺) kaldı: tutar değişse de eski kayıtlar etkilenmez.
export const DEMO_REFERRALS: ReferralRecord[] = [
  { id: 1, shopName: 'Yılmaz Oto Yedek Parça', registeredAt: '2026-10-18', paidAt: '2026-10-18', rewardTl: 750, isVip: false, payoutStatus: 'PAID' },
  { id: 2, shopName: 'Öztürk Hırdavat', registeredAt: '2026-10-21', paidAt: '2026-10-21', rewardTl: 750, isVip: false, payoutStatus: 'NONE' },
  { id: 3, shopName: 'Çetin Elektrik', registeredAt: '2026-10-25', paidAt: null, rewardTl: 1000, isVip: false, payoutStatus: 'NONE' },
  { id: 4, shopName: 'Anadolu Hırdavat', registeredAt: '2026-11-26', paidAt: '2026-11-27', rewardTl: 1000, isVip: false, payoutStatus: 'NONE' },
  { id: 5, shopName: 'Demir Cıvata (VIP kodlu)', registeredAt: '2026-11-20', paidAt: null, rewardTl: 0, isVip: true, payoutStatus: 'NONE' },
];