import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  type QueryDocumentSnapshot,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { FIELD_LIMITS, sanitizeString } from './validation';
import { cleanTaskCategory } from './taskCategoryHelpers';
import type {
  ActivityAction,
  ActivityEntityType,
  ActivityLogRecord,
  AlarmInput,
  AlarmRecord,
  AnnouncementInput,
  AnnouncementRecord,
  BookmarkRecord,
  CalendarEventRecord,
  CircularStatus,
  EventInput,
  ExamInput,
  ExamRecord,
  ExpenseInput,
  ExpenseRecord,
  JobApplicationInput,
  JobApplicationRecord,
  JobCircularInput,
  JobCircularRecord,
  JobSourceInput,
  JobSourceRecord,
  JobType,
  Language,
  NoteInput,
  NoteRecord,
  NotificationRecord,
  SavedJobInput,
  SavedJobRecord,
  SourceBookmarkRecord,
  TaskInput,
  TaskRecord,
  TaskStatus,
  ThemeMode,
  UserAccount,
  UserDocumentInput,
  UserDocumentRecord,
  UserPrivateProfile,
} from '../types/models';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to perform this action.');
  return uid;
}

// ---------------------------------------------------------------------------
// Activity Log Helper (non-sensitive only — never logs PII, tokens, contents)
// ---------------------------------------------------------------------------
export async function logActivity(params: {
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId?: string;
  summary: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = `users/${uid}/activityLogs`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      action: params.action,
      entityType: params.entityType,
      summary: sanitizeString(params.summary, FIELD_LIMITS.SUMMARY_MAX) || params.action,
      createdAt: serverTimestamp(),
    };
    if (params.entityId && params.entityId.length <= FIELD_LIMITS.ID_MAX) {
      payload.entityId = params.entityId;
    }
    await addDoc(collection(db, path), payload);
  } catch (error) {
    // Non-fatal: do not block user actions if audit write fails
    console.warn('Activity log write skipped:', error instanceof Error ? error.message : String(error));
  }
}

// ---------------------------------------------------------------------------
// User Account & Isolated Private Profile
// ---------------------------------------------------------------------------
export async function fetchUserAccount(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserAccount) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPrivateProfile(uid: string): Promise<UserPrivateProfile | null> {
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    return snap.exists() ? (snap.data() as UserPrivateProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user?.uid) return false;
  try {
    const token = await user.getIdTokenResult();
    if (token.claims?.admin === true || token.claims?.role === 'admin') {
      return true;
    }
  } catch {
    // Ignore token claim read failures and fall through to Firestore checks.
  }

  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists() && userSnap.data()?.role === 'admin') {
      return true;
    }
  } catch {
    // Ignore read failures.
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function saveUserOnboarding(params: {
  displayName: string;
  photoUrl?: string;
  language: Language;
  theme: ThemeMode;
  timezone: string;
  phone?: string;
  dateOfBirth?: string;
  bio?: string;
}): Promise<void> {
  const uid = requireUid();
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;
  const existing = await fetchUserAccount(uid);

  const accountPayload: Record<string, unknown> = {
    uid,
    displayName: sanitizeString(params.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX),
    photoUrl: sanitizeString(params.photoUrl ?? '', FIELD_LIMITS.PHOTO_URL_MAX),
    language: params.language,
    theme: params.theme,
    timezone: sanitizeString(params.timezone, FIELD_LIMITS.TIMEZONE_MAX) || 'Asia/Dhaka',
    onboardingCompleted: true,
    quietHoursEnabled: existing?.quietHoursEnabled ?? false,
    quietHoursStart: existing?.quietHoursStart ?? '23:00',
    quietHoursEnd: existing?.quietHoursEnd ?? '07:00',
    pushEnabled: existing?.pushEnabled ?? false,
    updatedAt: serverTimestamp(),
  };

  try {
    if (!existing) {
      await setDoc(doc(db, 'users', uid), {
        ...accountPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        displayName: accountPayload.displayName,
        photoUrl: accountPayload.photoUrl,
        language: accountPayload.language,
        theme: accountPayload.theme,
        timezone: accountPayload.timezone,
        onboardingCompleted: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const existingPrivate = await fetchPrivateProfile(uid);
    const piiPayload: Record<string, unknown> = {
      email: sanitizeString(auth.currentUser?.email ?? '', FIELD_LIMITS.EMAIL_MAX),
      phone: sanitizeString(params.phone ?? existingPrivate?.phone ?? '', FIELD_LIMITS.PHONE_MAX),
      dateOfBirth: sanitizeString(
        params.dateOfBirth ?? existingPrivate?.dateOfBirth ?? '',
        FIELD_LIMITS.DOB_MAX,
      ),
      bio: sanitizeString(params.bio ?? existingPrivate?.bio ?? '', FIELD_LIMITS.BIO_MAX),
      updatedAt: serverTimestamp(),
    };
    if (!existingPrivate) {
      await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
        uid,
        ...piiPayload,
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'private', 'profile'), piiPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  await logActivity({
    action: 'profile_updated',
    entityType: 'profile',
    entityId: uid,
    summary: 'Updated profile and workspace preferences',
  });
}

export async function updateUserPreferences(
  updates: Partial<{
    displayName: string;
    photoUrl: string;
    language: Language;
    theme: ThemeMode;
    timezone: string;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    pushEnabled: boolean;
  }>,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    clean.displayName = sanitizeString(updates.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX);
  }
  if (updates.photoUrl !== undefined) {
    clean.photoUrl = sanitizeString(updates.photoUrl, FIELD_LIMITS.PHOTO_URL_MAX);
  }
  if (updates.language !== undefined) clean.language = updates.language;
  if (updates.theme !== undefined) clean.theme = updates.theme;
  if (updates.timezone !== undefined) {
    clean.timezone = sanitizeString(updates.timezone, FIELD_LIMITS.TIMEZONE_MAX);
  }
  if (updates.quietHoursEnabled !== undefined) clean.quietHoursEnabled = updates.quietHoursEnabled;
  if (updates.quietHoursStart !== undefined) clean.quietHoursStart = updates.quietHoursStart;
  if (updates.quietHoursEnd !== undefined) clean.quietHoursEnd = updates.quietHoursEnd;
  if (updates.pushEnabled !== undefined) clean.pushEnabled = updates.pushEnabled;

  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setGoogleCalendarConnectionState(connected: boolean): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      googleCalendarConnected: connected,
      googleCalendarConnectedAt: connected ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setGoogleDriveConnectionState(
  connected: boolean,
  folderId?: string | null,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    googleDriveConnected: connected,
    googleDriveConnectedAt: connected ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  };
  if (folderId !== undefined) {
    payload.googleDriveFolderId = folderId;
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setProfileMediaDriveMetadata(updates: {
  profilePhotoDriveFileId?: string | null;
  profilePhotoObjectKey?: string | null;
  profilePhotoFileName?: string | null;
  signatureDriveFileId?: string | null;
  signatureObjectKey?: string | null;
  signatureFileName?: string | null;
  googleDriveFolderId?: string | null;
}): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.profilePhotoDriveFileId !== undefined) {
    payload.profilePhotoDriveFileId = updates.profilePhotoDriveFileId;
  }
  if (updates.profilePhotoObjectKey !== undefined) {
    payload.profilePhotoObjectKey = updates.profilePhotoObjectKey
      ? sanitizeString(updates.profilePhotoObjectKey, 256)
      : null;
  }
  if (updates.profilePhotoFileName !== undefined) {
    payload.profilePhotoFileName = updates.profilePhotoFileName
      ? sanitizeString(updates.profilePhotoFileName, 200)
      : null;
  }
  if (updates.signatureDriveFileId !== undefined) {
    payload.signatureDriveFileId = updates.signatureDriveFileId;
  }
  if (updates.signatureObjectKey !== undefined) {
    payload.signatureObjectKey = updates.signatureObjectKey
      ? sanitizeString(updates.signatureObjectKey, 256)
      : null;
  }
  if (updates.signatureFileName !== undefined) {
    payload.signatureFileName = updates.signatureFileName
      ? sanitizeString(updates.signatureFileName, 200)
      : null;
  }
  if (updates.googleDriveFolderId !== undefined) {
    payload.googleDriveFolderId = updates.googleDriveFolderId;
  }
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePrivateProfileDetails(details: {
  phone: string;
  dateOfBirth: string;
  bio: string;
}): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/private/profile`;
  const existing = await fetchPrivateProfile(uid);
  const payload = {
    email: sanitizeString(auth.currentUser?.email ?? '', FIELD_LIMITS.EMAIL_MAX),
    phone: sanitizeString(details.phone, FIELD_LIMITS.PHONE_MAX),
    dateOfBirth: sanitizeString(details.dateOfBirth, FIELD_LIMITS.DOB_MAX),
    bio: sanitizeString(details.bio, FIELD_LIMITS.BIO_MAX),
    updatedAt: serverTimestamp(),
  };
  try {
    if (!existing) {
      await setDoc(doc(db, 'users', uid, 'private', 'profile'), { uid, ...payload });
    } else {
      await updateDoc(doc(db, 'users', uid, 'private', 'profile'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Tasks CRUD + Pagination + Recycle Bin
// ---------------------------------------------------------------------------
export interface PagedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function listTasks(options?: {
  includeDeleted?: boolean;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<PagedResult<TaskRecord>> {
  const uid = requireUid();
  const path = `users/${uid}/tasks`;
  const pageSize = Math.min(options?.pageSize ?? 50, 100);
  try {
    const constraints = [
      where('ownerId', '==', uid),
      where('isDeleted', '==', Boolean(options?.includeDeleted)),
      orderBy('dueAt', 'asc'),
      ...(options?.cursor ? [startAfter(options.cursor)] : []),
      limit(pageSize + 1),
    ];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskRecord, 'id'>) }));
    return {
      items,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    // Fallback query without composite index while indexes finish building
    try {
      const fallbackSnap = await getDocs(
        query(collection(db, path), where('ownerId', '==', uid), limit(100)),
      );
      const filtered = fallbackSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskRecord, 'id'>) }))
        .filter((t) => t.isDeleted === Boolean(options?.includeDeleted))
        .sort((a, b) => (a.dueAt?.toMillis?.() ?? 0) - (b.dueAt?.toMillis?.() ?? 0));
      return { items: filtered, lastDoc: null, hasMore: false };
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

export async function createTask(input: TaskInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/tasks`;
  const ref = doc(collection(db, path));
  const title = sanitizeString(input.title, FIELD_LIMITS.TASK_TITLE_MAX);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title,
    description: sanitizeString(input.description, FIELD_LIMITS.TASK_DESC_MAX),
    category: cleanTaskCategory(input.category).slice(0, FIELD_LIMITS.CATEGORY_MAX),
    priority: input.priority,
    status: input.status,
    timezone: sanitizeString(input.timezone, FIELD_LIMITS.TIMEZONE_MAX) || 'Asia/Dhaka',
    startAt: input.startAt ? Timestamp.fromDate(input.startAt) : null,
    dueAt: Timestamp.fromDate(input.dueAt),
    completedAt: input.status === 'completed' ? serverTimestamp() : null,
    isDeleted: false,
    deletedAt: null,
    googleCalendarEventId: input.googleCalendarEventId ?? null,
    googleCalendarSyncEnabled: Boolean(input.googleCalendarSyncEnabled),
    ...(Array.isArray(input.reminderOffsetsMinutes)
      ? {
          reminderOffsetsMinutes: input.reminderOffsetsMinutes
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, 12),
        }
      : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
  await logActivity({
    action: 'task_created',
    entityType: 'task',
    entityId: ref.id,
    summary: `Created task: ${title}`,
  });
  return ref.id;
}

export async function updateTask(taskId: string, input: TaskInput): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  const title = sanitizeString(input.title, FIELD_LIMITS.TASK_TITLE_MAX);
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title,
      description: sanitizeString(input.description, FIELD_LIMITS.TASK_DESC_MAX),
      category: cleanTaskCategory(input.category).slice(0, FIELD_LIMITS.CATEGORY_MAX),
      priority: input.priority,
      status: input.status,
      timezone: sanitizeString(input.timezone, FIELD_LIMITS.TIMEZONE_MAX) || 'Asia/Dhaka',
      startAt: input.startAt ? Timestamp.fromDate(input.startAt) : null,
      dueAt: Timestamp.fromDate(input.dueAt),
      completedAt: input.status === 'completed' ? serverTimestamp() : null,
      ...(input.googleCalendarEventId !== undefined
        ? { googleCalendarEventId: input.googleCalendarEventId }
        : {}),
      ...(input.googleCalendarSyncEnabled !== undefined
        ? { googleCalendarSyncEnabled: input.googleCalendarSyncEnabled }
        : {}),
      ...(Array.isArray(input.reminderOffsetsMinutes)
        ? {
            reminderOffsetsMinutes: input.reminderOffsetsMinutes
              .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
              .slice(0, 12),
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'task_updated',
    entityType: 'task',
    entityId: taskId,
    summary: `Updated task: ${title}`,
  });
}

export async function setTaskStatus(taskId: string, title: string, status: TaskStatus): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status,
      completedAt: status === 'completed' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: status === 'completed' ? 'task_completed' : 'task_reopened',
    entityType: 'task',
    entityId: taskId,
    summary: `${status === 'completed' ? 'Completed' : 'Reopened'} task: ${title}`,
  });
}

export async function linkTaskCalendarEvent(
  taskId: string,
  eventId: string | null,
  syncEnabled: boolean,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      googleCalendarEventId: eventId,
      googleCalendarSyncEnabled: syncEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteTask(
  taskId: string,
  title: string,
  clearCalendarId = false,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      ...(clearCalendarId ? { googleCalendarEventId: null } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'task_deleted',
    entityType: 'task',
    entityId: taskId,
    summary: `Moved task to recycle bin: ${title}`,
  });
}

export async function restoreTask(taskId: string, title: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isDeleted: false,
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'task_restored',
    entityType: 'task',
    entityId: taskId,
    summary: `Restored task: ${title}`,
  });
}

export async function permanentlyDeleteTask(taskId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Calendar Events CRUD
// ---------------------------------------------------------------------------
export async function listEvents(includeDeleted = false): Promise<CalendarEventRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/events`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(100)),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEventRecord, 'id'>) }))
      .filter((e) => e.isDeleted === includeDeleted)
      .sort((a, b) => (a.startAt?.toMillis?.() ?? 0) - (b.startAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createEvent(input: EventInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/events`;
  const ref = doc(collection(db, path));
  const title = sanitizeString(input.title, FIELD_LIMITS.EVENT_TITLE_MAX);
  try {
    await setDoc(ref, {
      ownerId: uid,
      title,
      description: sanitizeString(input.description, FIELD_LIMITS.EVENT_DESC_MAX),
      location: sanitizeString(input.location, FIELD_LIMITS.EVENT_LOCATION_MAX),
      category: sanitizeString(input.category, FIELD_LIMITS.CATEGORY_MAX) || 'Schedule',
      timezone: sanitizeString(input.timezone, FIELD_LIMITS.TIMEZONE_MAX) || 'Asia/Dhaka',
      startAt: Timestamp.fromDate(input.startAt),
      endAt: Timestamp.fromDate(input.endAt),
      allDay: input.allDay,
      isDeleted: false,
      deletedAt: null,
      googleCalendarEventId: input.googleCalendarEventId ?? null,
      googleCalendarSyncEnabled: Boolean(input.googleCalendarSyncEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
  await logActivity({
    action: 'event_created',
    entityType: 'event',
    entityId: ref.id,
    summary: `Added event: ${title}`,
  });
  return ref.id;
}

export async function updateEvent(eventId: string, input: EventInput): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/events/${eventId}`;
  const title = sanitizeString(input.title, FIELD_LIMITS.EVENT_TITLE_MAX);
  try {
    await updateDoc(doc(db, 'users', uid, 'events', eventId), {
      title,
      description: sanitizeString(input.description, FIELD_LIMITS.EVENT_DESC_MAX),
      location: sanitizeString(input.location, FIELD_LIMITS.EVENT_LOCATION_MAX),
      category: sanitizeString(input.category, FIELD_LIMITS.CATEGORY_MAX) || 'Schedule',
      timezone: sanitizeString(input.timezone, FIELD_LIMITS.TIMEZONE_MAX) || 'Asia/Dhaka',
      startAt: Timestamp.fromDate(input.startAt),
      endAt: Timestamp.fromDate(input.endAt),
      allDay: input.allDay,
      ...(input.googleCalendarEventId !== undefined
        ? { googleCalendarEventId: input.googleCalendarEventId }
        : {}),
      ...(input.googleCalendarSyncEnabled !== undefined
        ? { googleCalendarSyncEnabled: input.googleCalendarSyncEnabled }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'event_updated',
    entityType: 'event',
    entityId: eventId,
    summary: `Updated event: ${title}`,
  });
}

export async function linkEventCalendarEvent(
  eventId: string,
  calendarEventId: string | null,
  syncEnabled: boolean,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'events', eventId), {
      googleCalendarEventId: calendarEventId,
      googleCalendarSyncEnabled: syncEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteEvent(
  eventId: string,
  title: string,
  clearCalendarId = false,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'events', eventId), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      ...(clearCalendarId ? { googleCalendarEventId: null } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'event_deleted',
    entityType: 'event',
    entityId: eventId,
    summary: `Moved event to recycle bin: ${title}`,
  });
}

export async function restoreEvent(eventId: string, title: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'events', eventId), {
      isDeleted: false,
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await logActivity({
    action: 'event_restored',
    entityType: 'event',
    entityId: eventId,
    summary: `Restored event: ${title}`,
  });
}

export async function permanentlyDeleteEvent(eventId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Notifications & Activity Logs
// ---------------------------------------------------------------------------
export async function listNotifications(): Promise<NotificationRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/notifications`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(50)),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string, read: boolean): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function snoozeNotification(notificationId: string, snoozedUntil: Date): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      snoozedUntil: Timestamp.fromDate(snoozedUntil),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listActivityLogs(max = 20): Promise<ActivityLogRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/activityLogs`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 50))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .slice(0, max);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Public Job Circulars & Bookmarks
// ---------------------------------------------------------------------------
export async function listApprovedCirculars(options?: {
  jobType?: JobType | 'all';
  max?: number;
}): Promise<JobCircularRecord[]> {
  const path = 'jobCirculars';
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('status', '==', 'approved'),
        limit(Math.min(options?.max ?? 50, 100)),
      ),
    );
    let items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobCircularRecord, 'id'>) }));
    if (options?.jobType && options.jobType !== 'all') {
      items = items.filter((c) => c.jobType === options.jobType);
    }
    return items.sort((a, b) => (a.deadlineAt?.toMillis?.() ?? 0) - (b.deadlineAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdminCircular(input: JobCircularInput): Promise<string> {
  const path = 'jobCirculars';
  const ref = doc(collection(db, path));
  const normalizedKey = `${input.organization.trim().toLowerCase()}|${input.title.trim().toLowerCase()}|${input.deadlineAt.toISOString().slice(0, 10)}`;
  const dedupeHash = normalizedKey.replace(/[^a-z0-9|]/g, '').slice(0, 120);
  try {
    await setDoc(ref, {
      title: sanitizeString(input.title, FIELD_LIMITS.CIRCULAR_TITLE_MAX),
      organization: sanitizeString(input.organization, FIELD_LIMITS.CIRCULAR_ORG_MAX),
      category: sanitizeString(input.category, FIELD_LIMITS.CIRCULAR_CATEGORY_MAX) || 'General',
      jobType: input.jobType,
      location: sanitizeString(input.location, FIELD_LIMITS.CIRCULAR_LOCATION_MAX),
      summary: sanitizeString(input.summary, FIELD_LIMITS.CIRCULAR_SUMMARY_MAX),
      sourceName: sanitizeString(input.sourceName, FIELD_LIMITS.CIRCULAR_SOURCE_NAME_MAX),
      sourceUrl: sanitizeString(input.sourceUrl, FIELD_LIMITS.CIRCULAR_SOURCE_URL_MAX),
      dedupeHash,
      status: input.status as CircularStatus,
      publishedAt: serverTimestamp(),
      deadlineAt: Timestamp.fromDate(input.deadlineAt),
      collectedAt: serverTimestamp(),
      lastCheckedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
  return ref.id;
}

export async function listBookmarks(): Promise<BookmarkRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `users/${uid}/bookmarks`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(100)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookmarkRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleCircularBookmark(
  circular: JobCircularRecord,
  isCurrentlySaved: boolean,
): Promise<boolean> {
  const uid = requireUid();
  const path = `users/${uid}/bookmarks/${circular.id}`;
  try {
    if (isCurrentlySaved) {
      await deleteDoc(doc(db, 'users', uid, 'bookmarks', circular.id));
      await logActivity({
        action: 'bookmark_removed',
        entityType: 'circular',
        entityId: circular.id,
        summary: `Removed saved circular: ${circular.title}`,
      });
      return false;
    }
    await setDoc(doc(db, 'users', uid, 'bookmarks', circular.id), {
      ownerId: uid,
      circularId: circular.id,
      title: sanitizeString(circular.title, FIELD_LIMITS.CIRCULAR_TITLE_MAX),
      organization: sanitizeString(circular.organization, FIELD_LIMITS.CIRCULAR_ORG_MAX),
      createdAt: serverTimestamp(),
    });
    await logActivity({
      action: 'bookmark_added',
      entityType: 'circular',
      entityId: circular.id,
      summary: `Saved circular: ${circular.title}`,
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Documents Metadata (Owner-only pointers to user's private Google Drive)
// ---------------------------------------------------------------------------
export async function listDocuments(max = 100): Promise<UserDocumentRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/documents`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('ownerId', '==', uid),
        limit(Math.min(max, 100)),
      ),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UserDocumentRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDocumentMetadata(input: UserDocumentInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/documents`;
  const ref = doc(collection(db, path));
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: sanitizeString(input.name, 200),
    mimeType: sanitizeString(input.mimeType, 128) || 'application/octet-stream',
    sizeBytes: Math.max(1, Math.min(Math.round(input.sizeBytes), 52428800)),
    driveFileId: sanitizeString(input.driveFileId, 256),
    category: input.category,
    notes: sanitizeString(input.notes ?? '', 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.webViewLink && input.webViewLink.startsWith('https://')) {
    payload.webViewLink = sanitizeString(input.webViewLink, 500);
  }
  try {
    await setDoc(ref, payload);
    await logActivity({
      action: 'document_uploaded',
      entityType: 'document',
      entityId: ref.id,
      summary: `Uploaded document: ${payload.name as string}`,
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteDocumentMetadata(docId: string, docName: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', docId));
    await logActivity({
      action: 'document_deleted',
      entityType: 'document',
      entityId: docId,
      summary: `Removed document metadata: ${docName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Bangladesh Government Job Source Directory & Source Bookmarks
// ---------------------------------------------------------------------------
export async function listJobSources(options?: {
  includeDisabled?: boolean;
}): Promise<JobSourceRecord[]> {
  const path = 'jobSources';
  try {
    const q = options?.includeDisabled
      ? query(collection(db, path), limit(250))
      : query(collection(db, path), where('enabled', '==', true), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        nameEn: String(data.nameEn ?? ''),
        nameBn: String(data.nameBn ?? ''),
        category: data.category as JobSourceRecord['category'],
        orgType: data.orgType as JobSourceRecord['orgType'],
        officialUrl: String(data.officialUrl ?? ''),
        ...(data.circularUrl ? { circularUrl: String(data.circularUrl) } : {}),
        division: data.division as JobSourceRecord['division'],
        ...(data.district ? { district: String(data.district) } : {}),
        educationLevel: data.educationLevel as JobSourceRecord['educationLevel'],
        verificationStatus: data.verificationStatus as JobSourceRecord['verificationStatus'],
        enabled: Boolean(data.enabled),
        ...(data.notes ? { notes: String(data.notes) } : {}),
        lastCheckedAt: String(data.lastCheckedAt ?? ''),
        isSeeded: Boolean(data.isSeeded),
        origin: 'firestore' as const,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function slugifySourceId(value: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || `source-${Date.now()}`;
}

export async function upsertAdminJobSource(input: JobSourceInput): Promise<string> {
  const id = (input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id))
    ? input.id
    : slugifySourceId(input.nameEn);
  const path = `jobSources/${id}`;
  const ref = doc(db, 'jobSources', id);
  const basePayload: Record<string, unknown> = {
    id,
    nameEn: sanitizeString(input.nameEn, 200),
    nameBn: sanitizeString(input.nameBn, 200),
    category: input.category,
    orgType: input.orgType,
    officialUrl: sanitizeString(input.officialUrl, 500),
    division: input.division,
    educationLevel: input.educationLevel,
    verificationStatus: input.verificationStatus,
    enabled: Boolean(input.enabled),
    lastCheckedAt: /^\d{4}-\d{2}-\d{2}$/.test(input.lastCheckedAt)
      ? input.lastCheckedAt
      : new Date().toISOString().slice(0, 10),
    updatedAt: serverTimestamp(),
  };
  if (input.circularUrl && input.circularUrl.trim()) {
    basePayload.circularUrl = sanitizeString(input.circularUrl, 500);
  }
  if (input.district && input.district.trim()) {
    basePayload.district = sanitizeString(input.district, 80);
  }
  if (input.notes && input.notes.trim()) {
    basePayload.notes = sanitizeString(input.notes, 500);
  }

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload = { ...basePayload };
      delete updatePayload.id;
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        ...basePayload,
        isSeeded: false,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCuratedJobSources(
  items: JobSourceRecord[],
): Promise<{ created: number; skipped: number }> {
  const existingSnap = await getDocs(query(collection(db, 'jobSources'), limit(250)));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const missing = items.filter((item) => !existingIds.has(item.id));
  if (missing.length === 0) {
    return { created: 0, skipped: items.length };
  }

  const chunkSize = 40;
  let created = 0;
  for (let i = 0; i < missing.length; i += chunkSize) {
    const chunk = missing.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, 'jobSources', item.id);
      const payload: Record<string, unknown> = {
        id: item.id,
        nameEn: sanitizeString(item.nameEn, 200),
        nameBn: sanitizeString(item.nameBn, 200),
        category: item.category,
        orgType: item.orgType,
        officialUrl: sanitizeString(item.officialUrl, 500),
        division: item.division,
        educationLevel: item.educationLevel,
        verificationStatus: item.verificationStatus,
        enabled: item.enabled,
        lastCheckedAt: /^\d{4}-\d{2}-\d{2}$/.test(item.lastCheckedAt)
          ? item.lastCheckedAt
          : new Date().toISOString().slice(0, 10),
        isSeeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (item.circularUrl) payload.circularUrl = sanitizeString(item.circularUrl, 500);
      if (item.district) payload.district = sanitizeString(item.district, 80);
      if (item.notes) payload.notes = sanitizeString(item.notes, 500);
      batch.set(ref, payload);
      created += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'jobSources');
    }
  }
  return { created, skipped: items.length - created };
}

export async function listSourceBookmarks(): Promise<SourceBookmarkRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = `users/${uid}/sourceBookmarks`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(200)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SourceBookmarkRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleSourceBookmark(
  source: JobSourceRecord,
  isCurrentlySaved: boolean,
): Promise<boolean> {
  const uid = requireUid();
  const path = `users/${uid}/sourceBookmarks/${source.id}`;
  try {
    if (isCurrentlySaved) {
      await deleteDoc(doc(db, 'users', uid, 'sourceBookmarks', source.id));
      await logActivity({
        action: 'source_unbookmarked',
        entityType: 'source',
        entityId: source.id,
        summary: `Removed saved source: ${source.nameEn}`,
      });
      return false;
    }
    await setDoc(doc(db, 'users', uid, 'sourceBookmarks', source.id), {
      ownerId: uid,
      sourceId: source.id,
      nameEn: sanitizeString(source.nameEn, 200),
      nameBn: sanitizeString(source.nameBn, 200),
      category: source.category,
      officialUrl: sanitizeString(source.officialUrl, 500),
      createdAt: serverTimestamp(),
    });
    await logActivity({
      action: 'source_bookmarked',
      entityType: 'source',
      entityId: source.id,
      summary: `Saved official source: ${source.nameEn}`,
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Personal Subcollections: Expenses, Exams, Alarms, Notes, Job Applications, Saved Jobs
// (Strictly owner-only under users/{uid}/...)
// ---------------------------------------------------------------------------
export async function listExpenses(max = 200): Promise<ExpenseRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/expenses`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 300))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createExpense(input: ExpenseInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/expenses`;
  const ref = doc(collection(db, path));
  const payload = {
    ownerId: uid,
    place: sanitizeString(input.place, 160),
    amountBdt: Math.max(0.01, Math.round(input.amountBdt * 100) / 100),
    date: /^\d{4}-\d{2}-\d{2}$/.test(input.date)
      ? input.date
      : new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(ref, payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listExams(max = 100): Promise<ExamRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/exams`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 200))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamRecord, 'id'>) }))
      .sort((a, b) => (a.startAt?.toMillis?.() ?? 0) - (b.startAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createExam(input: ExamInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/exams`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: sanitizeString(input.title, 160),
      subject: sanitizeString(input.subject ?? '', 120),
      room: sanitizeString(input.room ?? '', 120),
      notes: sanitizeString(input.notes ?? '', 1000),
      startAt: Timestamp.fromDate(input.startAt),
      reminderOffsetsMinutes: Array.isArray(input.reminderOffsetsMinutes)
        ? input.reminderOffsetsMinutes
            .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
            .slice(0, 12)
        : [],
      googleCalendarEventId: input.googleCalendarEventId ?? null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteExam(examId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/exams/${examId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'exams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAlarms(max = 100): Promise<AlarmRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/alarms`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 200))),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlarmRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAlarmRecord(id: string, input: AlarmInput): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/alarms/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'alarms', id),
      {
        ownerId: uid,
        title: sanitizeString(input.title, 160),
        timeHHMM: /^\d{2}:\d{2}$/.test(input.timeHHMM) ? input.timeHHMM : '07:00',
        ...(input.dateYmd ? { dateYmd: sanitizeString(input.dateYmd, 10) } : {}),
        repeat: input.repeat,
        enabled: Boolean(input.enabled),
        kind: input.kind,
        ...(typeof input.leadMinutes === 'number' ? { leadMinutes: input.leadMinutes } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAlarmRecord(alarmId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/alarms/${alarmId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alarms', alarmId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listNotes(max = 100): Promise<NoteRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/notes`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 200))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NoteRecord, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNote(input: NoteInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/notes`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: sanitizeString(input.title, 160),
      body: sanitizeString(input.body, 5000),
      pinned: Boolean(input.pinned),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteNote(noteId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listJobApplications(max = 100): Promise<JobApplicationRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/jobApplications`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 200))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<JobApplicationRecord, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createJobApplication(input: JobApplicationInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/jobApplications`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: sanitizeString(input.title, 200),
      organization: sanitizeString(input.organization, 160),
      status: input.status,
      ...(input.deadlineYmd ? { deadlineYmd: sanitizeString(input.deadlineYmd, 10) } : {}),
      ...(input.sourceUrl ? { sourceUrl: sanitizeString(input.sourceUrl, 500) } : {}),
      ...(input.notes ? { notes: sanitizeString(input.notes, 1000) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function listSavedJobs(max = 100): Promise<SavedJobRecord[]> {
  const uid = requireUid();
  const path = `users/${uid}/savedJobs`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(Math.min(max, 200))),
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SavedJobRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSavedJob(input: SavedJobInput): Promise<string> {
  const uid = requireUid();
  const path = `users/${uid}/savedJobs`;
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      ownerId: uid,
      title: sanitizeString(input.title, 200),
      organization: sanitizeString(input.organization, 160),
      ...(input.sourceUrl ? { sourceUrl: sanitizeString(input.sourceUrl, 500) } : {}),
      ...(input.deadlineYmd ? { deadlineYmd: sanitizeString(input.deadlineYmd, 10) } : {}),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

// ---------------------------------------------------------------------------
// Public Announcements (Read: signed-in / published public; Write: admin only)
// ---------------------------------------------------------------------------
export async function listAnnouncements(max = 50): Promise<AnnouncementRecord[]> {
  const path = 'announcements';
  try {
    const snap = await getDocs(query(collection(db, path), limit(Math.min(max, 100))));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncement(input: AnnouncementInput): Promise<string> {
  const path = 'announcements';
  const ref = doc(collection(db, path));
  try {
    await setDoc(ref, {
      titleEn: sanitizeString(input.titleEn, 200),
      titleBn: sanitizeString(input.titleBn, 200),
      bodyEn: sanitizeString(input.bodyEn, 2000),
      bodyBn: sanitizeString(input.bodyBn, 2000),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function updateAnnouncementStatus(
  announcementId: string,
  status: 'published' | 'draft',
): Promise<void> {
  const path = `announcements/${announcementId}`;
  try {
    await updateDoc(doc(db, 'announcements', announcementId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  const path = `announcements/${announcementId}`;
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Export & Full Account Data Cleanup
// ---------------------------------------------------------------------------
export async function exportUserWorkspaceData(): Promise<Record<string, unknown>> {
  const uid = requireUid();
  const [
    account,
    privateProfile,
    activeTasks,
    deletedTasks,
    activeEvents,
    deletedEvents,
    expenses,
    exams,
    alarms,
    notes,
    jobApplications,
    savedJobs,
    documents,
    sourceBookmarks,
    logs,
  ] = await Promise.all([
    fetchUserAccount(uid),
    fetchPrivateProfile(uid),
    listTasks({ includeDeleted: false, pageSize: 100 }),
    listTasks({ includeDeleted: true, pageSize: 100 }),
    listEvents(false),
    listEvents(true),
    listExpenses(200).catch(() => []),
    listExams(100).catch(() => []),
    listAlarms(100).catch(() => []),
    listNotes(100).catch(() => []),
    listJobApplications(100).catch(() => []),
    listSavedJobs(100).catch(() => []),
    listDocuments(100),
    listSourceBookmarks(),
    listActivityLogs(50),
  ]);
  await logActivity({
    action: 'data_exported',
    entityType: 'account',
    entityId: uid,
    summary: 'Exported workspace data JSON',
  });
  return {
    exportedAt: new Date().toISOString(),
    disclaimer:
      'User-initiated export. Documents export includes Drive metadata only; actual files stay in your Google Drive.',
    account,
    privateProfile,
    tasks: [...activeTasks.items, ...deletedTasks.items],
    events: [...activeEvents, ...deletedEvents],
    expenses,
    exams,
    alarms,
    notes,
    jobApplications,
    savedJobs,
    documents,
    sourceBookmarks,
    activityLogs: logs,
  };
}

export async function purgeUserFirestoreData(): Promise<void> {
  const uid = requireUid();
  const subcollections = [
    'tasks',
    'events',
    'expenses',
    'exams',
    'alarms',
    'notes',
    'jobApplications',
    'savedJobs',
    'documents',
    'notifications',
    'activityLogs',
    'bookmarks',
    'sourceBookmarks',
  ];
  for (const sub of subcollections) {
    const snap = await getDocs(
      query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(100)),
    );
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  await deleteDoc(doc(db, 'users', uid, 'private', 'profile')).catch(() => {});
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});
}
