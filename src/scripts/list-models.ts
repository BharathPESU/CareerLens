import { getGenAIClient } from '../ai/client';
import { AI_MODELS } from '../ai/models';

async function main() {
  console.log('Configured Gemini models:', AI_MODELS);
  const client = getGenAIClient();
  console.log('Unified @google/genai client initialized:', Boolean(client));
}
main().catch(console.error);
