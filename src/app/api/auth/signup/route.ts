import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import {
  hashPassword,
  signSessionToken,
  setSessionCookie,
  type AuthUser,
} from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

const SignupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(80).optional(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  try {
    const { email, password, displayName } = SignupSchema.parse(await req.json());
    const normalizedEmail = email.trim().toLowerCase();
    const db = getFirestore();

    const existing = await db
      .collection(COLLECTIONS.USERS)
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();

    if (!existing.empty) {
      return NextResponse.json(
        { error: 'An account with this email already exists' },
        { status: 409 }
      );
    }

    const uid = `usr_${crypto.randomUUID()}`;
    const user: AuthUser = {
      uid,
      email: normalizedEmail,
      displayName: displayName?.trim() || normalizedEmail.split('@')[0],
      photoURL: null,
      emailVerified: false,
    };

    await db.collection(COLLECTIONS.USERS).doc(uid).set({
      ...user,
      passwordHash: hashPassword(password),
      provider: 'password',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const token = await signSessionToken(user);
    const res = NextResponse.json({ user }, { status: 201 });
    setSessionCookie(res, token);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.errors[0]?.message || 'Invalid input' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to create account' }, { status: 500 });
  }
}
