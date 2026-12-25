import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { getSessionUser } from '@/lib/gcp/auth-server';

export const dynamic = 'force-dynamic';

/**
 * Server-Sent Events (SSE) stream for live background job updates.
 * Uses server-side @google-cloud/firestore onSnapshot (zero Socket.IO, zero Redis, zero Firebase client SDK).
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ jobId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { jobId } = await context.params;
  const docRef = getFirestore().collection(COLLECTIONS.JOBS).doc(jobId);
  const initialSnap = await docRef.get();
  if (!initialSnap.exists) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }
  if (initialSnap.data()?.userId !== user.uid) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // stream already closed
        }
      };

      const close = () => {
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      unsubscribe = docRef.onSnapshot(
        (snapshot) => {
          if (!snapshot.exists) {
            close();
            return;
          }
          const data = snapshot.data()!;
          send(data);
          if (
            data.status === 'completed' ||
            data.status === 'failed' ||
            data.status === 'cancelled'
          ) {
            close();
          }
        },
        () => close()
      );

      request.signal.addEventListener('abort', close);
    },
    cancel() {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
