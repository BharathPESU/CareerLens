import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }
  const res = NextResponse.json({ success: true });
  clearSessionCookie(res);
  return res;
}
