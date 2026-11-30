// lib/campaign.ts
// Kampanya ayarları: banner ve diğer sayfalar buradan okur.
// Şimdilik sabit değerler. Backend kurulunca admin panelinden gelecek.

export const CAMPAIGN = {
  active: true,
  badge: 'KURUCU ESNAF KAMPANYASI',
  totalPrice: 3000, // KDV dahil, tek seferlik
  paidMonths: 4,
  giftMonths: 2,
  quota: 100, // İlk kaç esnaf
  endDate: '2026-12-31', // Bu günün sonuna kadar geçerli
  endDateLabel: '31 Aralık 2026',
  renewalMonthlyPrice: 1500, // Kampanya sonrası aylık ücret, KDV dahil
  refundDays: 14,
  // Gerçek veritabanı olmadan sahte sayaç göstermiyoruz.
  // Backend kurulunca true yapıp remainingQuota'yı gerçek veriden besle.
  showQuotaCounter: false,
  remainingQuota: null as number | null,
};

export const totalMonths = CAMPAIGN.paidMonths + CAMPAIGN.giftMonths;

// 3000 -> "3.000"
export function formatTL(amount: number): string {
  return amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function isCampaignRunning(now: Date = new Date()): boolean {
  if (!CAMPAIGN.active) return false;
  const end = new Date(`${CAMPAIGN.endDate}T23:59:59`);
  return now <= end;
}