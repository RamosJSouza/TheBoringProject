import type { ZodType } from 'zod';

export const LLM_CLIENT = Symbol('LLM_CLIENT');

export interface GenerateObjectOptions<T> {
  schema: ZodType<T>;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
}

export interface LlmObjectResult<T> {
  object: T;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
}

export interface ILlmClient {
  generateObject<T>(options: GenerateObjectOptions<T>): Promise<LlmObjectResult<T>>;
}
