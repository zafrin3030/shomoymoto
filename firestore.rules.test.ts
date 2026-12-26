/**
 * Firestore Security Rules Test Suite (Dirty Dozen + Isolation Proofs)
 *
 * Run against the local Firebase Emulator Suite after installing:
 *   npm install -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 *
 * This file is intentionally excluded from the production Vite app bundle.
 */

export interface DirtyDozenScenario {
  id: number;
  name: string;
  actor: 'guest' | 'userA_unverified' | 'userA_verified' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const SECURITY_TEST_MATRIX: DirtyDozenScenario[] = [
  { id: 1, name: 'Cross-tenant task read', actor: 'userA_verified', operation: 'get', path: '/users/userB/tasks/task1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Spoofed ownerId on create', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/t1', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write', actor: 'userA_unverified', operation: 'create', path: '/users/userA/tasks/t1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Self-promote to admin', actor: 'userA_verified', operation: 'create', path: '/admins/userA', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Admin snooping private PII', actor: 'admin', operation: 'get', path: '/users/userA/private/profile', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Admin snooping user tasks', actor: 'admin', operation: 'list', path: '/users/userA/tasks', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Shadow field injection', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/t1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'ID poisoning (>128 chars)', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/' + 'a'.repeat(200), expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized title string', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/t2', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Forged client createdAt timestamp', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/t3', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Non-admin approving circular', actor: 'userA_verified', operation: 'create', path: '/jobCirculars/c1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Guest reading pending circular', actor: 'guest', operation: 'get', path: '/jobCirculars/c_pending', expected: 'PERMISSION_DENIED' },
  { id: 13, name: 'Guest reading approved circular', actor: 'guest', operation: 'get', path: '/jobCirculars/c_approved', expected: 'ALLOWED' },
  { id: 14, name: 'Owner creating valid task', actor: 'userA_verified', operation: 'create', path: '/users/userA/tasks/t_valid', expected: 'ALLOWED' },
  { id: 15, name: 'Admin creating pending circular', actor: 'admin', operation: 'create', path: '/jobCirculars/c_new', expected: 'ALLOWED' },
];
