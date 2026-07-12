import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ApplicationSchema, FormulaEntry } from '@/database/schema/application-schema.types';
import { LLM_CLIENT, ILlmClient } from '../ports/llm-client.port';
import { logicTranslatorOutputSchema, LogicTranslatorOutput } from '../schemas/logic-translator.schema';
import { LOGIC_TRANSLATOR_SYSTEM_PROMPT, buildLogicTranslatorUserPrompt } from '../prompts/logic-translator.prompt';
import { topologicalSortFormulas } from '../utils/topological-sort.util';

const REPAIR_RULE_ID_PATTERN = /ruleId=([^\s]+)/g;

@Injectable()
export class LogicTranslatorAgent {
  private readonly logger = new Logger(LogicTranslatorAgent.name);

  constructor(@Inject(LLM_CLIENT) private readonly llm: ILlmClient) {}

  async run(
    businessLogic: ApplicationSchema['businessLogic'] | { formulas: FormulaEntry[] },
    repairContext?: string,
  ): Promise<LogicTranslatorOutput> {
    const sorted = topologicalSortFormulas(businessLogic.formulas);
    const formulasToTranslate = repairContext ? this.filterByRepairRuleIds(sorted, repairContext) : sorted;
    this.logger.log(
      `Logic Translator agent started (${formulasToTranslate.length} formulas${repairContext ? ', repair mode' : ''})`,
    );

    const userPrompt = buildLogicTranslatorUserPrompt(
      JSON.stringify(formulasToTranslate),
      repairContext,
    );
    const result = await this.llm.generateObject({
      schema: logicTranslatorOutputSchema,
      systemPrompt: LOGIC_TRANSLATOR_SYSTEM_PROMPT,
      userPrompt,
    });
    this.logger.log(`Logic Translator agent finished (tokens: ${result.totalTokens})`);
    return result.object;
  }

  private filterByRepairRuleIds(formulas: FormulaEntry[], repairContext: string): FormulaEntry[] {
    const ruleIds = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = REPAIR_RULE_ID_PATTERN.exec(repairContext)) !== null) ruleIds.add(match[1]);
    return formulas.filter((f) => ruleIds.has(f.cell));
  }
}
