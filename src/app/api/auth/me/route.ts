import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/gcp/auth-server';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  return NextResponse.json({ user });
}
