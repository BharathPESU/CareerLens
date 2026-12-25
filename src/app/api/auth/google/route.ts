import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import {
  verifyGoogleIdToken,
  signSessionToken,
  setSessionCookie,
} from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

const GoogleAuthSchema = z.object({
  idToken: z.string().min(1),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  try {
    const body = GoogleAuthSchema.parse(await req.json());
    const user = await verifyGoogleIdToken(body.idToken);

    const db = getFirestore();
    await db
      .collection(COLLECTIONS.USERS)
      .doc(user.uid)
      .set(
        {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          emailVerified: true,
          provider: 'google',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

    const token = await signSessionToken(user);
    const res = NextResponse.json({ user });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Google Sign-In failed' },
      { status: 401 }
    );
  }
}
