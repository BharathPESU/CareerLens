import type { z } from 'zod';
import { getGenAIClient } from './client';
import { AI_MODELS, type AIModelId } from './models';

export interface GenerateOptions {
  model?: AIModelId | string;
  systemInstruction?: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
  safetySettings?: unknown[];
}

/**
 * Generate plain text using the unified @google/genai SDK.
 */
export async function generateText(
  prompt: string,
  options: GenerateOptions = {}
): Promise<string> {
  const client = getGenAIClient();
  const hasConfig =
    options.systemInstruction !== undefined ||
    options.temperature !== undefined ||
    options.topP !== undefined ||
    options.topK !== undefined ||
    options.maxOutputTokens !== undefined;
  const response = await client.models.generateContent({
    model: options.model || AI_MODELS.FAST,
    contents: prompt,
    config: hasConfig
      ? {
          systemInstruction: options.systemInstruction,
          temperature: options.temperature,
          topP: options.topP,
          topK: options.topK,
          maxOutputTokens: options.maxOutputTokens,
        }
      : undefined,
  });

  return response.text ?? '';
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) return fenceMatch[1].trim();
  return trimmed;
}

/**
 * Generate structured JSON validated strictly against a Zod schema.
 */
export async function generateJSON<T>(
  prompt: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  options: GenerateOptions = {}
): Promise<T> {
  const client = getGenAIClient();
  const response = await client.models.generateContent({
    model: options.model || AI_MODELS.FAST,
    contents: prompt,
    config: {
      systemInstruction: options.systemInstruction,
      temperature: options.temperature,
      topP: options.topP,
      topK: options.topK,
      maxOutputTokens: options.maxOutputTokens,
      responseMimeType: 'application/json',
    },
  });

  const text = extractJsonText(response.text ?? '{}');
  const parsed = JSON.parse(text);
  return schema.parse(parsed);
}
