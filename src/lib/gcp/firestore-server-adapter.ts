import { getFirestore, COLLECTIONS, isFirestoreConfigured } from './firestore';

export const TABLES = {
  USERS: COLLECTIONS.USERS,
  ACTIVITIES: COLLECTIONS.ACTIVITIES,
  CAREER_GRAPHS: COLLECTIONS.CAREER_GRAPHS,
  COLLEGES: COLLECTIONS.COLLEGES,
  CAREER_UPDATES: COLLECTIONS.CAREER_UPDATES,
  MARKET_DATA: COLLECTIONS.JOB_MARKET_DATA,
  RESOURCES: COLLECTIONS.RESOURCES,
  COMMUNITY_REVIEWS: COLLECTIONS.REVIEWS,
} as const;

export const isDynamoConfigured = isFirestoreConfigured;

function extractDocId(key: Record<string, unknown>): string {
  const val = key.id ?? key.userId ?? key.uid ?? key.job_id ?? key.keyword_id ?? key.insight_id ?? Object.values(key)[0];
  return String(val ?? '');
}

export async function getItem<T = any>(
  tableName: string,
  key: Record<string, any>
): Promise<T | null> {
  const docId = extractDocId(key);
  if (!docId) return null;
  try {
    const snap = await getFirestore().collection(tableName).doc(docId).get();
    if (!snap.exists) return null;
    return { id: snap.id, ...(snap.data() as object) } as T;
  } catch (err) {
    console.warn(`[Firestore] getItem failed on ${tableName}/${docId}:`, err);
    return null;
  }
}

export async function putItem(
  tableName: string,
  item: Record<string, any> | object
): Promise<void> {
  const record = item as Record<string, any>;
  const docId = extractDocId(record) || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await getFirestore()
    .collection(tableName)
    .doc(docId)
    .set(
      {
        ...record,
        id: docId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
}

export async function queryItems<T = any>(
  tableName: string,
  _keyConditionExpression: string,
  expressionAttributeValues: Record<string, any>,
  options?: {
    limit?: number;
    scanIndexForward?: boolean;
    indexName?: string;
    expressionAttributeNames?: Record<string, string>;
  }
): Promise<T[]> {
  try {
    const db = getFirestore();
    const firstVal = Object.values(expressionAttributeValues)[0];
    let q = db.collection(tableName).limit(options?.limit || 100);
    if (firstVal !== undefined) {
      q = db.collection(tableName).where('userId', '==', firstVal).limit(options?.limit || 100);
    }
    const snap = await q.get();
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (err) {
    console.warn(`[Firestore] queryItems failed on ${tableName}:`, err);
    return [];
  }
}

export async function scanItems<T = Record<string, unknown>>(
  tableName: string,
  options?: { limit?: number }
): Promise<T[]> {
  try {
    const snap = await getFirestore()
      .collection(tableName)
      .limit(options?.limit || 200)
      .get();
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (err) {
    console.warn(`[Firestore] scanItems failed on ${tableName}:`, err);
    return [];
  }
}

export async function deleteItem(
  tableName: string,
  key: Record<string, unknown>
): Promise<void> {
  const docId = extractDocId(key);
  if (!docId) return;
  await getFirestore().collection(tableName).doc(docId).delete();
}
