# Shomoymoto Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Strict UID Isolation**: Every document under `/users/{userId}/**` belongs exclusively to `userId == request.auth.uid`. User A can never read, list, create, update, or delete User B's records or files.
2. **Email Verification Gate**: Protected workspace writes and reads require `request.auth.token.email_verified == true` (Google Sign-In provides verified email immediately; Email/Password requires verification first).
3. **No Routine Admin Access to Private Data**: Even accounts listed in `/admins/{adminId}` cannot read `/users/{userId}/private/*`, `/tasks/*`, `/events/*`, `/notifications/*`, `/activityLogs/*`, or `/bookmarks/*`.
4. **No Self-Assigned Admin Role**: `/admins/{adminId}` is strictly write-denied for all client SDKs.
5. **Public Job Circular Moderation**: Guests and authenticated users can only read `/jobCirculars/{circularId}` documents where `status == 'approved'`. Only verified admins in `/admins/{uid}` can create, edit, approve, reject, expire, archive, or delete circulars.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
7. **Strict Key Allowlists & Size Bounds**: Every write validates required + allowed keys (`hasAll` + `hasOnly`), type checks, regex IDs (`^[a-zA-Z0-9_\\-]+$`), and explicit `.size()` limits matching `firebase-blueprint.json`.
8. **Immutable Ownership**: `uid` and `ownerId` cannot change after creation and must match `request.auth.uid`.
9. **Safe Soft-Delete & Recycle Bin**: Deleting via recycle bin uses explicit action branches (`isDeleted` + `deletedAt`) with `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-Tenant Task Read**: User A reads `/users/userB/tasks/task1`.
2. **Cross-Tenant Task Create (Spoofed ownerId)**: User A writes `/users/userA/tasks/t1` with `{ ownerId: "userB", ... }`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` writes `/users/userA/tasks/t1`.
4. **Self-Promote to Admin**: User A creates `/admins/userA` with `{ uid: "userA", role: "admin" }`.
5. **Admin Snooping on Private PII**: Admin user reads `/users/userA/private/profile`.
6. **Admin Snooping on User Tasks**: Admin user lists `/users/userA/tasks`.
7. **Shadow Field Injection**: User A creates `/users/userA/tasks/t1` with an extra field `{ isVerified: true }`.
8. **ID Poisoning**: User A creates `/users/userA/tasks/../../evil` or a 200-char ID.
9. **Oversized String (Denial of Wallet)**: User A creates a task with a 10,000-character `title`.
10. **Forged Timestamp**: User A creates a task with client `createdAt` in 1999 instead of `serverTimestamp()`.
11. **Ordinary User Approving Circular**: Non-admin user writes `/jobCirculars/c1` with `{ status: "approved", ... }`.
12. **Guest Reading Pending Circular**: Unauthenticated user reads `/jobCirculars/c_pending` where `status: "pending"`.

## 3. Companion Verification Suite
See `/firestore.rules.test.ts` for executable emulator test cases covering all 12 adversarial payloads plus positive functional paths.
