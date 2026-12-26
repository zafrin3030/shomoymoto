/**
 * Pure filtering, sorting, and counting helpers for the Bangladesh Government
 * Job Source Directory (zero Firebase imports so it runs directly in Node tests).
 */

import type {
  BdDivision,
  EducationRelevance,
  JobSourceCategory,
  JobSourceRecord,
  JobSourceType,
} from '../types/models';

export type JobSourceSort = 'az' | 'za' | 'recently_checked' | 'category';
export type JobSourceStatusFilter = 'all' | 'verified' | 'to_verify' | 'saved';

export interface JobSourceFilterState {
  keyword: string;
  category: 'all' | JobSourceCategory;
  orgType: 'all' | JobSourceType;
  division: 'all' | BdDivision;
  educationLevel: 'all' | EducationRelevance;
  statusFilter: JobSourceStatusFilter;
  sortBy: JobSourceSort;
  includeDisabled?: boolean;
  savedIds?: Set<string>;
}

export function filterAndSortJobSources(
  sources: JobSourceRecord[],
  filters: JobSourceFilterState,
): JobSourceRecord[] {
  const q = filters.keyword.trim().toLowerCase();

  const filtered = sources.filter((src) => {
    if (!filters.includeDisabled && !src.enabled) return false;

    if (filters.category !== 'all' && src.category !== filters.category) return false;
    if (filters.orgType !== 'all' && src.orgType !== filters.orgType) return false;

    if (filters.division !== 'all') {
      if (src.division !== filters.division && src.division !== 'National') {
        return false;
      }
    }

    if (filters.educationLevel !== 'all') {
      if (src.educationLevel !== filters.educationLevel && src.educationLevel !== 'any') {
        return false;
      }
    }

    if (filters.statusFilter === 'verified' && src.verificationStatus !== 'verified') return false;
    if (filters.statusFilter === 'to_verify' && src.verificationStatus !== 'to_verify') return false;
    if (filters.statusFilter === 'saved' && !filters.savedIds?.has(src.id)) return false;

    if (q) {
      const haystack = [
        src.nameEn,
        src.nameBn,
        src.category,
        src.orgType,
        src.division,
        src.district || '',
        src.officialUrl,
        src.circularUrl || '',
        src.notes || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    if (filters.sortBy === 'za') return b.nameEn.localeCompare(a.nameEn);
    if (filters.sortBy === 'recently_checked') {
      return (b.lastCheckedAt || '').localeCompare(a.lastCheckedAt || '') || a.nameEn.localeCompare(b.nameEn);
    }
    if (filters.sortBy === 'category') {
      return a.category.localeCompare(b.category) || a.nameEn.localeCompare(b.nameEn);
    }
    return a.nameEn.localeCompare(b.nameEn);
  });
}

export function countSourcesByCategory(
  sources: JobSourceRecord[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of sources) {
    counts[s.category] = (counts[s.category] || 0) + 1;
  }
  return counts;
}

export function mergeCuratedAndFirestoreSources(
  curated: JobSourceRecord[],
  remote: JobSourceRecord[],
): JobSourceRecord[] {
  const map = new Map<string, JobSourceRecord>();
  for (const item of curated) {
    map.set(item.id, { ...item, origin: 'curated' });
  }
  for (const item of remote) {
    map.set(item.id, { ...item, origin: 'firestore' });
  }
  return Array.from(map.values());
}
