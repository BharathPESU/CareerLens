'use client';

export const TABLES = {
  USERS: 'users',
  ACTIVITIES: 'careerActivities',
  CAREER_GRAPHS: 'careerGraphs',
  COLLEGES: 'colleges',
  CAREER_UPDATES: 'careerUpdates',
  MARKET_DATA: 'jobMarketData',
  RESOURCES: 'resources',
  COMMUNITY_REVIEWS: 'reviews',
} as const;

export const isDynamoConfigured = true;

function extractDocId(key: Record<string, unknown>): string {
  const val = key.id ?? key.userId ?? key.uid ?? Object.values(key)[0];
  return String(val ?? '');
}

export async function getItem<T = any>(
  tableName: string,
  key: Record<string, any>
): Promise<T | null> {
  if (typeof window === 'undefined') return null;
  const id = extractDocId(key);
  if (!id) return null;
  try {
    const res = await fetch(
      `/api/data/${encodeURIComponent(tableName)}?id=${encodeURIComponent(id)}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return (data.item as T) || null;
  } catch {
    return null;
  }
}

export async function putItem(
  tableName: string,
  item: Record<string, any> | object
): Promise<void> {
  if (typeof window === 'undefined') return;
  const res = await fetch(`/api/data/${encodeURIComponent(tableName)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });
  if (!res.ok) {
    throw new Error(`Failed to persist record to ${tableName}`);
  }
}

export async function queryItems<T = any>(
  tableName: string,
  _keyConditionExpression: string,
  _expressionAttributeValues: Record<string, any>,
  options?: {
    limit?: number;
    scanIndexForward?: boolean;
    indexName?: string;
    expressionAttributeNames?: Record<string, string>;
  }
): Promise<T[]> {
  if (typeof window === 'undefined') return [];
  try {
    const limit = options?.limit || 100;
    const res = await fetch(
      `/api/data/${encodeURIComponent(tableName)}?limit=${limit}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.items as T[]) || [];
  } catch {
    return [];
  }
}

export async function scanItems<T = Record<string, unknown>>(
  tableName: string,
  options?: { limit?: number }
): Promise<T[]> {
  return queryItems<T>(tableName, '', {}, options);
}

export async function deleteItem(
  tableName: string,
  key: Record<string, unknown>
): Promise<void> {
  const id = extractDocId(key);
  if (!id) return;
  await fetch(
    `/api/data/${encodeURIComponent(tableName)}?id=${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}
