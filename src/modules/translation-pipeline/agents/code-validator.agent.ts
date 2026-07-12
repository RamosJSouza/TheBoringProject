import { Inject, Injectable, Logger } from '@nestjs/common';
import { LLM_CLIENT, ILlmClient } from '../ports/llm-client.port';
import { codeValidatorOutputSchema, CodeValidatorOutput } from '../schemas/code-validator.schema';
import { CODE_VALIDATOR_SYSTEM_PROMPT, buildCodeValidatorUserPrompt } from '../prompts/code-validator.prompt';
import type { LogicTranslatorOutput } from '../types/agent-output.types';

@Injectable()
export class CodeValidatorAgent {
  private readonly logger = new Logger(CodeValidatorAgent.name);

  constructor(@Inject(LLM_CLIENT) private readonly llm: ILlmClient) {}

  async run(translatorOutput: LogicTranslatorOutput): Promise<CodeValidatorOutput> {
    this.logger.log(`Code Validator agent started (${translatorOutput.functions.length} functions)`);
    const userPrompt = buildCodeValidatorUserPrompt(JSON.stringify(translatorOutput.functions));
    const result = await this.llm.generateObject({
      schema: codeValidatorOutputSchema,
      systemPrompt: CODE_VALIDATOR_SYSTEM_PROMPT,
      userPrompt,
    });
    this.logger.log(
      `Code Validator agent finished (status: ${result.object.status}, issues: ${result.object.issues.length})`,
    );
    return result.object;
  }
}
