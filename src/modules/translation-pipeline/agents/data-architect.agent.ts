import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';
import { LLM_CLIENT, ILlmClient } from '../ports/llm-client.port';
import { dataArchitectOutputSchema, DataArchitectOutput } from '../schemas/data-architect.schema';
import { DATA_ARCHITECT_SYSTEM_PROMPT, buildDataArchitectUserPrompt } from '../prompts/data-architect.prompt';

@Injectable()
export class DataArchitectAgent {
  private readonly logger = new Logger(DataArchitectAgent.name);

  constructor(@Inject(LLM_CLIENT) private readonly llm: ILlmClient) {}

  async run(dataModel: ApplicationSchema['dataModel']): Promise<DataArchitectOutput> {
    this.logger.log('Data Architect agent started');
    const userPrompt = buildDataArchitectUserPrompt(JSON.stringify(dataModel));
    const result = await this.llm.generateObject({
      schema: dataArchitectOutputSchema,
      systemPrompt: DATA_ARCHITECT_SYSTEM_PROMPT,
      userPrompt,
    });
    this.logger.log(`Data Architect agent finished (tokens: ${result.totalTokens})`);
    return result.object;
  }
}
