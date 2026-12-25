import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { getSessionUser } from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { jobId } = await context.params;
  const ref = getFirestore().collection(COLLECTIONS.JOBS).doc(jobId);
  const snap = await ref.get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  const data = snap.data()!;
  if (data.userId !== user.uid) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await ref.set(
    {
      status: 'cancelled',
      progress: { percent: data.progress?.percent || 0, message: 'Cancelled by user' },
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  return NextResponse.json({ success: true, jobId, status: 'cancelled' });
}
