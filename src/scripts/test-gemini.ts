import { generateText } from '../ai/generate';
import { AI_MODELS } from '../ai/models';

async function main() {
  const text = await generateText('Reply with OK', { model: AI_MODELS.FAST });
  console.log('Gemini response:', text);
}
main().catch(console.error);
