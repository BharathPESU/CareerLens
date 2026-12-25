import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { getSessionUser } from '@/lib/gcp/auth-server';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { jobId } = await context.params;
  const snap = await getFirestore().collection(COLLECTIONS.JOBS).doc(jobId).get();
  if (!snap.exists) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  const data = snap.data()!;
  if (data.userId !== user.uid) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({ success: true, ...data });
}
