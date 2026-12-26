import type { JobSourceRecord } from '../../types/models';

export type AdminTab = 'overview' | 'jobs' | 'announcements' | 'reports' | 'settings';
export type AdminRange = 'week' | 'month' | 'year';

export interface AdminSeriesPoint {
  labelEn: string;
  labelBn: string;
  barValue: number;
  lineValue: number;
}

export interface AdminCategoryShare {
  id: string;
  labelEn: string;
  labelBn: string;
  count: number;
  pct: number;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toLocaleDigits(value: string | number, isBn: boolean): string {
  const str = String(value);
  if (!isBn) return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatLocaleNumber(value: number, isBn: boolean): string {
  const formatted = value.toLocaleString('en-US');
  return toLocaleDigits(formatted, isBn);
}

export function formatCompactNumber(value: number, isBn: boolean): string {
  if (value >= 1000) {
    const k = (value / 1000).toFixed(1).replace(/\.0$/, '');
    return isBn ? `${toLocaleDigits(k, true)} হাজার` : `${k}K`;
  }
  return toLocaleDigits(value, isBn);
}

export function computeJobCategoryShares(sources: JobSourceRecord[]): AdminCategoryShare[] {
  const total = sources.length;
  if (total === 0) {
    return [
      { id: 'government', labelEn: 'Government', labelBn: 'সরকারি', count: 0, pct: 0 },
      { id: 'banking', labelEn: 'Banking', labelBn: 'ব্যাংকিং', count: 0, pct: 0 },
      { id: 'academic_other', labelEn: 'Education & More', labelBn: 'শিক্ষা ও অন্যান্য', count: 0, pct: 0 },
    ];
  }

  let gov = 0;
  let banking = 0;
  let eduOther = 0;

  for (const s of sources) {
    if (s.category === 'banks') {
      banking += 1;
    } else if (
      s.category === 'bcs_psc' ||
      s.category === 'ministries' ||
      s.category === 'divisions' ||
      s.category === 'directorates' ||
      s.category === 'departments' ||
      s.category === 'city_corp' ||
      s.category === 'district_admin' ||
      s.category === 'defence_security' ||
      s.category === 'judiciary' ||
      s.category === 'regulatory'
    ) {
      gov += 1;
    } else {
      eduOther += 1;
    }
  }

  const govPct = Math.round((gov / total) * 100);
  const bankPct = Math.round((banking / total) * 100);
  const eduPct = Math.max(0, 100 - govPct - bankPct);

  return [
    {
      id: 'government',
      labelEn: 'Government',
      labelBn: 'সরকারি',
      count: gov,
      pct: govPct,
    },
    {
      id: 'banking',
      labelEn: 'Banking',
      labelBn: 'ব্যাংকিং',
      count: banking,
      pct: bankPct,
    },
    {
      id: 'academic_other',
      labelEn: 'Education & More',
      labelBn: 'শিক্ষা ও অন্যান্য',
      count: eduOther,
      pct: eduPct,
    },
  ];
}
