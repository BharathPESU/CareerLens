import { OAuth2Client } from 'google-auth-library';
import type { NextRequest } from 'next/server';

const oauthClient = new OAuth2Client();

export async function verifyInternalOidc(req: NextRequest): Promise<boolean> {
  if (
    process.env.NODE_ENV === 'development' &&
    process.env.ALLOW_LOCAL_INTERNAL === 'true'
  ) {
    return true;
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return false;

  const token = authHeader.slice(7).trim();
  const audience = process.env.CLOUD_RUN_URL?.replace(/\/$/, '');
  const expectedEmail = process.env.TASK_INVOKER_SA_EMAIL;

  if (!token || !audience || !expectedEmail) return false;

  try {
    const ticket = await oauthClient.verifyIdToken({ idToken: token, audience });
    const payload = ticket.getPayload();
    return Boolean(
      payload?.email === expectedEmail && payload?.email_verified === true
    );
  } catch {
    return false;
  }
}

export function verifySameOriginCsrf(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host) return true; // non-browser server-to-server requests

  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
