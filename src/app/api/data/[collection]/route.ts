import { NextRequest, NextResponse } from 'next/server';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { getSessionUser } from '@/lib/gcp/auth-server';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';

const PUBLIC_READ_COLLECTIONS = new Set<string>([
  COLLECTIONS.COLLEGES,
  COLLECTIONS.CAREER_UPDATES,
  COLLECTIONS.RESOURCES,
  COLLECTIONS.REVIEWS,
  COLLECTIONS.MENTORS,
  COLLECTIONS.JOB_MARKET_DATA,
  COLLECTIONS.RESUME_KEYWORDS,
  COLLECTIONS.CAREER_INSIGHTS,
  COLLECTIONS.CACHE,
]);

const ALLOWED_COLLECTIONS = new Set<string>(Object.values(COLLECTIONS));

const COLLECTION_MAP: Record<string, string> = {
  CareerLens_Users: COLLECTIONS.USERS,
  CareerLens_Activities: COLLECTIONS.ACTIVITIES,
  CareerLens_CareerGraphs: COLLECTIONS.CAREER_GRAPHS,
  CareerLens_Colleges: COLLECTIONS.COLLEGES,
  CareerLens_CareerUpdates: COLLECTIONS.CAREER_UPDATES,
  CareerLens_MarketData: COLLECTIONS.JOB_MARKET_DATA,
  CareerLens_Resources: COLLECTIONS.RESOURCES,
  CareerLens_Reviews: COLLECTIONS.REVIEWS,
};

function resolveCollection(name: string): string | null {
  const mapped = COLLECTION_MAP[name] || name;
  return ALLOWED_COLLECTIONS.has(mapped) ? mapped : null;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ collection: string }> }
) {
  const { collection: rawName } = await context.params;
  const collection = resolveCollection(rawName);
  if (!collection) {
    return NextResponse.json({ error: 'Unknown collection' }, { status: 400 });
  }

  const user = await getSessionUser(req);
  if (!PUBLIC_READ_COLLECTIONS.has(collection) && !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  const limitParam = Math.min(Number(req.nextUrl.searchParams.get('limit') || '100'), 200);
  const db = getFirestore();

  if (id) {
    const snap = await db.collection(collection).doc(id).get();
    if (!snap.exists) return NextResponse.json({ item: null });
    const data = snap.data() || {};
    if (
      !PUBLIC_READ_COLLECTIONS.has(collection) &&
      data.userId &&
      data.userId !== user?.uid &&
      snap.id !== user?.uid
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json({ item: { id: snap.id, ...data } });
  }

  let query = db.collection(collection).limit(limitParam);
  if (!PUBLIC_READ_COLLECTIONS.has(collection) && user) {
    query = db.collection(collection).where('userId', '==', user.uid).limit(limitParam);
  }
  const snap = await query.get();
  return NextResponse.json({
    items: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ collection: string }> }
) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { collection: rawName } = await context.params;
  const collection = resolveCollection(rawName);
  if (!collection) {
    return NextResponse.json({ error: 'Unknown collection' }, { status: 400 });
  }

  const body = (await req.json()) as Record<string, unknown>;
  const docId = String(body.id || body.userId || body.uid || `${user.uid}_${Date.now()}`);

  // Enforce ownership on user-scoped collections
  if (!PUBLIC_READ_COLLECTIONS.has(collection)) {
    const ownerId = body.userId || body.uid || docId;
    if (ownerId !== user.uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  await getFirestore()
    .collection(collection)
    .doc(docId)
    .set(
      {
        ...body,
        id: docId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

  return NextResponse.json({ success: true, id: docId });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ collection: string }> }
) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }
  const user = await getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { collection: rawName } = await context.params;
  const collection = resolveCollection(rawName);
  const id = req.nextUrl.searchParams.get('id');
  if (!collection || !id) {
    return NextResponse.json({ error: 'Collection and id required' }, { status: 400 });
  }

  const ref = getFirestore().collection(collection).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return NextResponse.json({ success: true });

  const data = snap.data() || {};
  if (data.userId && data.userId !== user.uid && snap.id !== user.uid) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await ref.delete();
  return NextResponse.json({ success: true });
}
