import { Firestore } from '@google-cloud/firestore';

const globalForFirestore = globalThis as unknown as { __careerLensFirestore?: Firestore };

export function getFirestore(): Firestore {
  if (!globalForFirestore.__careerLensFirestore) {
    globalForFirestore.__careerLensFirestore = new Firestore({
      projectId: process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || undefined,
      databaseId: process.env.FIRESTORE_DATABASE_ID || 'careerlens-db',
      ignoreUndefinedProperties: true,
    });
  }
  return globalForFirestore.__careerLensFirestore;
}

export const COLLECTIONS = {
  USERS: 'users',
  PROFILES: 'profiles',
  ACTIVITIES: 'careerActivities',
  CAREER_GRAPHS: 'careerGraphs',
  COLLEGES: 'colleges',
  CAREER_UPDATES: 'careerUpdates',
  RESOURCES: 'resources',
  REVIEWS: 'reviews',
  MENTORS: 'mentors',
  CHAT_ROOMS: 'chatRooms',
  MESSAGES: 'messages',
  REMINDERS: 'eventReminders',
  NOTIFICATIONS: 'notifications',
  JOBS: 'jobs',
  JOB_MARKET_DATA: 'jobMarketData',
  RESUME_KEYWORDS: 'resumeKeywords',
  CAREER_INSIGHTS: 'careerInsights',
  CACHE: 'cache',
} as const;

export const isFirestoreConfigured = Boolean(
  process.env.GCP_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.K_SERVICE
);

/**
 * Convenience helpers matching the previous repository service surface
 * while running purely on @google-cloud/firestore with IAM / ADC.
 */
export async function getDocData<T = Record<string, unknown>>(
  collection: string,
  docId: string
): Promise<T | null> {
  try {
    const snap = await getFirestore().collection(collection).doc(docId).get();
    if (!snap.exists) return null;
    return { id: snap.id, ...(snap.data() as object) } as T;
  } catch (err) {
    console.warn(`[Firestore] getDocData failed on ${collection}/${docId}:`, err);
    return null;
  }
}

export async function setDocData(
  collection: string,
  docId: string,
  data: Record<string, unknown>,
  merge = true
): Promise<void> {
  await getFirestore()
    .collection(collection)
    .doc(docId)
    .set(
      {
        ...data,
        updatedAt: new Date().toISOString(),
      },
      { merge }
    );
}

export async function deleteDocData(collection: string, docId: string): Promise<void> {
  await getFirestore().collection(collection).doc(docId).delete();
}

export async function listCollectionDocs<T = Record<string, unknown>>(
  collection: string,
  limit = 100
): Promise<T[]> {
  try {
    const snap = await getFirestore().collection(collection).limit(limit).get();
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (err) {
    console.warn(`[Firestore] listCollectionDocs failed on ${collection}:`, err);
    return [];
  }
}
