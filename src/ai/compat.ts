import type { z } from 'zod';
import { generateJSON, generateText } from './generate';
import { AI_MODELS } from './models';

export { z } from 'zod';

/**
 * Minimal pure-@google/genai prompt template renderer supporting
 * {{{var}}}, {{var}}, {{#if key}}...{{else}}...{{/if}}, and {{#each key}}...{{/each}}.
 */
function renderTemplate(template: string, data: Record<string, unknown> = {}): string {
  let out = template;

  // {{#each arr}}...{{/each}}
  out = out.replace(/\{\{#each\s+(\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g, (_, key: string, body: string) => {
    const arr = data[key];
    if (!Array.isArray(arr)) return '';
    return arr
      .map((item) =>
        body
          .replace(/\{\{\{this\}\}\}/g, String(item ?? ''))
          .replace(/\{\{this\}\}/g, String(item ?? ''))
      )
      .join('');
  });

  // {{#if key}}...{{else}}...{{/if}}
  out = out.replace(
    /\{\{#if\s+(\w+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_, key: string, truthy: string, falsy: string = '') => {
      const val = data[key];
      const isTruthy = Array.isArray(val) ? val.length > 0 : Boolean(val);
      return isTruthy ? truthy : falsy;
    }
  );

  // {{{var}}} and {{var}}
  out = out.replace(/\{\{\{?(\w+)\}?\}\}/g, (_, key: string) => {
    const val = data[key];
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });

  return out;
}

export function resolveModel(requested?: string): string {
  if (!requested) return AI_MODELS.FAST;
  const normalized = requested.replace(/^googleai\//, '').toLowerCase();
  if (normalized.includes('neon')) return AI_MODELS.REASONING;
  if (normalized.includes('helium') || normalized.includes('pro')) return AI_MODELS.DEFAULT;
  return AI_MODELS.FAST;
}

interface ModelConfig {
  temperature?: number;
  topP?: number;
  topK?: number;
  maxOutputTokens?: number;
  safetySettings?: unknown[];
}

interface PromptConfig<TIn = Record<string, unknown>, TOut = unknown> {
  name: string;
  system?: string;
  input?: { schema?: z.ZodType<TIn, z.ZodTypeDef, unknown> };
  output?: { schema?: z.ZodType<TOut, z.ZodTypeDef, unknown>; format?: string };
  prompt: string;
  model?: string;
  config?: ModelConfig;
}

interface FlowConfig<TIn = unknown, TOut = unknown> {
  name: string;
  inputSchema?: z.ZodType<TIn, z.ZodTypeDef, unknown>;
  outputSchema?: z.ZodType<TOut, z.ZodTypeDef, unknown>;
}

interface GenerateInput<TOut = unknown> {
  prompt: string | Array<{ text?: string }>;
  system?: string;
  model?: string;
  output?: { schema?: z.ZodType<TOut, z.ZodTypeDef, unknown>; format?: string };
  config?: ModelConfig;
}

function normalizePromptText(prompt: GenerateInput['prompt']): string {
  if (typeof prompt === 'string') return prompt;
  return prompt.map((p) => p.text || '').join('\n');
}

export const ai = {
  definePrompt<TIn = Record<string, unknown>, TOut = unknown>(cfg: PromptConfig<TIn, TOut>) {
    return async (input: TIn): Promise<{ output: TOut | null; text: string }> => {
      const validatedInput = cfg.input?.schema ? cfg.input.schema.parse(input) : input;
      const rendered = renderTemplate(cfg.prompt, (validatedInput || {}) as Record<string, unknown>);
      const model = resolveModel(cfg.model);

      if (cfg.output?.schema) {
        const output = await generateJSON(rendered, cfg.output.schema, {
          model,
          systemInstruction: cfg.system,
          temperature: cfg.config?.temperature,
          topP: cfg.config?.topP,
          topK: cfg.config?.topK,
          maxOutputTokens: cfg.config?.maxOutputTokens,
        });
        return { output, text: JSON.stringify(output) };
      }

      const text = await generateText(rendered, {
        model,
        systemInstruction: cfg.system,
        temperature: cfg.config?.temperature,
        topP: cfg.config?.topP,
        topK: cfg.config?.topK,
        maxOutputTokens: cfg.config?.maxOutputTokens,
      });
      return { output: null, text };
    };
  },

  defineFlow<TIn = unknown, TOut = unknown>(
    cfg: FlowConfig<TIn, TOut>,
    handler: (input: TIn) => Promise<TOut>
  ) {
    return async (input: TIn): Promise<TOut> => {
      const validatedIn = cfg.inputSchema ? cfg.inputSchema.parse(input) : input;
      const result = await handler(validatedIn);
      return cfg.outputSchema ? cfg.outputSchema.parse(result) : result;
    };
  },

  async generate<TOut = unknown>(
    input: GenerateInput<TOut>
  ): Promise<{ output: TOut | null; text: string }> {
    const promptText = normalizePromptText(input.prompt);
    const model = resolveModel(input.model);

    if (input.output?.schema) {
      const output = await generateJSON(promptText, input.output.schema, {
        model,
        systemInstruction: input.system,
        temperature: input.config?.temperature,
        topP: input.config?.topP,
        topK: input.config?.topK,
        maxOutputTokens: input.config?.maxOutputTokens,
      });
      return { output, text: JSON.stringify(output) };
    }

    const text = await generateText(promptText, {
      model,
      systemInstruction: input.system,
      temperature: input.config?.temperature,
      topP: input.config?.topP,
      topK: input.config?.topK,
      maxOutputTokens: input.config?.maxOutputTokens,
    });
    return { output: null, text };
  },
};
