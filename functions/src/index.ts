import * as admin from 'firebase-admin';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { auth as authV1 } from 'firebase-functions/v1';
import { computeReminderSchedule, isInsideQuietHours } from './reminders';

admin.initializeApp();
const db = admin.firestore();

/**
 * OPTIONAL / ARCHIVED REFERENCE ONLY — NOT REQUIRED ON FIREBASE SPARK (FREE) PLAN.
 * Do NOT deploy this directory on Spark free tier. Reminders run free client-side
 * via /src/lib/reminders.ts when the user opens the app (with optional open-tab
 * Browser Notification API). Only use this if you later opt into a paid plan.
 *
 * Uses deterministic idempotency keys as document IDs inside
 * users/{uid}/notifications/{safeKey} to guarantee duplicate prevention.
 */
export const dispatchDueReminders = onSchedule('every 15 minutes', async () => {
  const now = new Date();
  const windowStartMs = now.getTime() - 15 * 60 * 1000;
  const usersSnap = await db.collection('users').limit(200).get();

  for (const userDoc of usersSnap.docs) {
    const uid = userDoc.id;
    const account = userDoc.data();
    const tz = typeof account.timezone === 'string' ? account.timezone : 'Asia/Dhaka';

    if (
      isInsideQuietHours(
        now,
        tz,
        Boolean(account.quietHoursEnabled),
        account.quietHoursStart,
        account.quietHoursEnd,
      )
    ) {
      continue;
    }

    const tasksSnap = await db
      .collection(`users/${uid}/tasks`)
      .where('isDeleted', '==', false)
      .where('status', 'in', ['pending', 'in_progress'])
      .limit(100)
      .get();

    for (const taskDoc of tasksSnap.docs) {
      const task = taskDoc.data();
      const dueAt = task.dueAt?.toDate?.();
      const createdAt = task.createdAt?.toDate?.() ?? now;
      if (!dueAt || dueAt.getTime() <= now.getTime()) continue;

      const slots = computeReminderSchedule({
        itemId: taskDoc.id,
        createdAt,
        dueAt,
        timezone: task.timezone || tz,
        status: task.status,
        isDeleted: task.isDeleted,
      });

      for (const slot of slots) {
        const triggerMs = slot.triggerAt.getTime();
        if (triggerMs > windowStartMs && triggerMs <= now.getTime()) {
          const safeId = slot.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
          const notifRef = db.doc(`users/${uid}/notifications/${safeId}`);
          await notifRef.create({
            ownerId: uid,
            title: `Upcoming deadline: ${String(task.title).slice(0, 120)}`,
            body: `Scheduled ${slot.cadence.replace(/_/g, ' ')} reminder before ${dueAt.toISOString()}.`,
            itemType: 'task',
            itemId: taskDoc.id,
            idempotencyKey: slot.idempotencyKey,
            scheduledFor: admin.firestore.Timestamp.fromDate(slot.triggerAt),
            read: false,
            snoozedUntil: null,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }).catch(() => {
            // ALREADY_EXISTS safely enforces idempotency
          });
        }
      }
    }
  }
});

/**
 * Authorized job circular feed ingestion placeholder.
 * Only runs when AUTHORIZED_CIRCULAR_FEED_URL is configured via Firebase Secrets
 * and explicitly permitted by the provider's terms of service.
 * Never performs unrestricted scraping.
 */
export const ingestAuthorizedCirculars = onSchedule('every 6 hours', async () => {
  const feedUrl = process.env.AUTHORIZED_CIRCULAR_FEED_URL;
  if (!feedUrl) {
    // Manual admin entry remains the primary workflow when no feed is configured
    return;
  }
  // Connect your authorized JSON/RSS parser here with dedupeHash checks and status: 'pending'
});

/**
 * Automatic account data cleanup trigger on Firebase Auth user deletion.
 */
export const cleanupDeletedUserData = authV1.user().onDelete(async (user) => {
  const uid = user.uid;
  const subcollections = ['tasks', 'events', 'notifications', 'activityLogs', 'bookmarks', 'private'];
  for (const sub of subcollections) {
    const snap = await db.collection(`users/${uid}/${sub}`).limit(500).get();
    if (!snap.empty) {
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  await db.doc(`users/${uid}`).delete().catch(() => {});
});
