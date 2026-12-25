import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { verifyInternalOidc } from '@/lib/gcp/oidc';
import { logger } from '@/lib/gcp/logger';

/**
 * Invoked every 5 minutes by Google Cloud Scheduler (OIDC-authenticated).
 * Replaces functions/event-reminders.ts and AWS lambda/career-intel-cron.ts.
 */
export async function POST(req: NextRequest) {
  const authorized = await verifyInternalOidc(req);
  if (!authorized) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const db = getFirestore();
    const now = new Date();
    const windowEnd = new Date(now.getTime() + 5 * 60 * 1000).toISOString();

    const snap = await db
      .collection(COLLECTIONS.REMINDERS)
      .where('sent', '==', false)
      .where('remindAt', '<=', windowEnd)
      .limit(100)
      .get();

    let processed = 0;
    const batch = db.batch();

    for (const doc of snap.docs) {
      const reminder = doc.data();
      const notifRef = db.collection(COLLECTIONS.NOTIFICATIONS).doc();
      batch.set(notifRef, {
        id: notifRef.id,
        userId: reminder.userId,
        title: reminder.title || 'Upcoming Career Event',
        message: reminder.message || `Reminder for ${reminder.eventTitle || 'your scheduled event'}`,
        eventId: reminder.eventId || null,
        read: false,
        createdAt: now.toISOString(),
      });
      batch.set(doc.ref, { sent: true, sentAt: now.toISOString() }, { merge: true });
      processed++;
    }

    if (processed > 0) {
      await batch.commit();
    }

    logger.info('Checked event reminders', { processed });
    return NextResponse.json({ ok: true, processed });
  } catch (err) {
    logger.error('Failed checking reminders', {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ ok: false, error: 'Reminder check failed' }, { status: 500 });
  }
}
