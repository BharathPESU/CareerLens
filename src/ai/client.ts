import { GoogleGenAI } from '@google/genai';

const globalForGenAI = globalThis as unknown as { __careerLensGenAI?: GoogleGenAI };

/**
 * Returns a unified @google/genai client singleton.
 * - On Cloud Run / GCP (when GCP_PROJECT_ID or GOOGLE_CLOUD_PROJECT is set),
 *   always prefers IAM / Application Default Credentials (no API key needed!).
 *   (Passing a Vertex/AI Studio API key overrides ADC and causes 401 on aiplatform.googleapis.com.)
 * - Falls back to API key only for local non-ADC development.
 */
export function getGenAIClient(): GoogleGenAI {
  if (!globalForGenAI.__careerLensGenAI) {
    const project = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
    if (project) {
      globalForGenAI.__careerLensGenAI = new GoogleGenAI({
        enterprise: true,
        project,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
      });
    } else {
      const apiKey =
        process.env.GOOGLE_API_KEY ||
        process.env.GEMINI_API_KEY ||
        process.env.GOOGLE_GENAI_API_KEY;
      globalForGenAI.__careerLensGenAI = new GoogleGenAI({ apiKey });
    }
  }
  return globalForGenAI.__careerLensGenAI;
}
