import { GoogleGenAI } from '@google/genai';

const globalForGenAI = globalThis as unknown as { __careerLensGenAI?: GoogleGenAI };

/**
 * Returns a unified @google/genai client singleton.
 * - Uses Express Mode API key if GOOGLE_API_KEY (or GEMINI_API_KEY) is set.
 * - Otherwise uses IAM / Application Default Credentials (recommended on Cloud Run).
 */
export function getGenAIClient(): GoogleGenAI {
  if (!globalForGenAI.__careerLensGenAI) {
    const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_GENAI_API_KEY;
    if (apiKey) {
      globalForGenAI.__careerLensGenAI = new GoogleGenAI({
        enterprise: true,
        apiKey,
      });
    } else {
      globalForGenAI.__careerLensGenAI = new GoogleGenAI({
        enterprise: true,
        project: process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
      });
    }
  }
  return globalForGenAI.__careerLensGenAI;
}
