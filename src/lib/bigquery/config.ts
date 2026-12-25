import { isFirestoreConfigured, COLLECTIONS } from '../gcp/firestore';

/**
 * Market Data Configuration for CareerLens Resume Builder
 * Pure GCP: backed directly by Cloud Firestore (@google-cloud/firestore).
 */
export const BQ_CONFIG = {
  dataset: 'firestore',
  tables: {
    jobMarketData: COLLECTIONS.JOB_MARKET_DATA,
    resumeKeywords: COLLECTIONS.RESUME_KEYWORDS,
    careerInsights: COLLECTIONS.CAREER_INSIGHTS,
  },
};

export function getTableId(tableName: string): string {
  return tableName;
}

export function isBigQueryConfigured(): boolean {
  return isFirestoreConfigured;
}

export const bigQueryClient = null;
