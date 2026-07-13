import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateObject, NoObjectGeneratedError } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { ILlmClient, GenerateObjectOptions, LlmObjectResult } from '../ports/llm-client.port';

@Injectable()
export class VercelAiLlmAdapter implements ILlmClient {
  private readonly logger = new Logger(VercelAiLlmAdapter.name);
  private cachedModel: ReturnType<VercelAiLlmAdapter['createModel']> | undefined;

  constructor(private readonly config: ConfigService) {}

  async generateObject<T>(options: GenerateObjectOptions<T>): Promise<LlmObjectResult<T>> {
    try {
      const result = await generateObject({
        model: this.resolveModel(),
        schema: options.schema,
        instructions: options.systemPrompt,
        prompt: options.userPrompt,
        temperature: options.temperature ?? this.config.get<number>('ai.temperature') ?? 0,
        maxOutputTokens: options.maxTokens ?? this.config.get<number>('ai.maxTokens') ?? 8192,
      } as Parameters<typeof generateObject>[0]);
      return {
        object: result.object as T,
        totalTokens: result.usage.totalTokens ?? 0,
        promptTokens: result.usage.inputTokens ?? 0,
        completionTokens: result.usage.outputTokens ?? 0,
      };
    } catch (err) {
      if (err instanceof NoObjectGeneratedError) {
        this.logger.error(`LLM did not return a schema-valid object: ${(err.text ?? '').slice(0, 500)}`);
      }
      throw err;
    }
  }

  private resolveModel() {
    if (!this.cachedModel) {
      this.cachedModel = this.createModel();
    }
    return this.cachedModel;
  }

  private createModel() {
    const provider = this.config.get<'anthropic' | 'openai'>('ai.provider') ?? 'anthropic';
    const model = this.config.get<string>('ai.model') ?? 'claude-3-5-sonnet-20241022';
    const apiKey = this.config.get<string>('ai.apiKey') ?? '';
    const baseURL = this.config.get<string>('ai.baseURL');
    const env = this.config.get<string>('env') ?? process.env.NODE_ENV ?? 'development';

    if (!apiKey && env !== 'test') {
      throw new Error('AI_API_KEY is required for the translation pipeline');
    }

    const providerSettings = {
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    };

    if (provider === 'openai') {
      return createOpenAI(providerSettings)(model);
    }
    return createAnthropic(providerSettings)(model);
  }
}
