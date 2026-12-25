import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import {
  verifyPassword,
  signSessionToken,
  setSessionCookie,
  type AuthUser,
} from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

const LoginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  try {
    const { email, password } = LoginSchema.parse(await req.json());
    const normalizedEmail = email.trim().toLowerCase();
    const db = getFirestore();

    const snap = await db
      .collection(COLLECTIONS.USERS)
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const doc = snap.docs[0].data();
    if (typeof doc.passwordHash !== 'string' || !verifyPassword(password, doc.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const user: AuthUser = {
      uid: doc.uid || snap.docs[0].id,
      email: doc.email || normalizedEmail,
      displayName: doc.displayName || normalizedEmail.split('@')[0],
      photoURL: doc.photoURL || null,
      emailVerified: Boolean(doc.emailVerified),
    };

    const token = await signSessionToken(user);
    const res = NextResponse.json({ user });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid email or password format' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}
