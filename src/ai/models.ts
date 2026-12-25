/**
 * Single source of truth for current Gemini model IDs on Gemini platform.
 * Updated per official google/skills `gemini-api` v1.0.8 guidance.
 */
export const AI_MODELS = {
  FAST: 'gemini-3.5-flash-lite', // High-frequency, low-latency, 1M context
  DEFAULT: 'gemini-helium',      // Balanced general text, multimodal, coding, agents
  REASONING: 'gemini-4-neon',    // Deep reasoning for complex analysis
} as const;

export type AIModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS];
