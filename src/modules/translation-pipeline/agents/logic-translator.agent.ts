import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ApplicationSchema, FormulaEntry } from '@/database/schema/application-schema.types';
import { LLM_CLIENT, ILlmClient } from '../ports/llm-client.port';
import { logicTranslatorOutputSchema, LogicTranslatorOutput } from '../schemas/logic-translator.schema';
import { LOGIC_TRANSLATOR_SYSTEM_PROMPT, buildLogicTranslatorUserPrompt } from '../prompts/logic-translator.prompt';
import { topologicalSortFormulas } from '../utils/topological-sort.util';
import { TRANSLATION_FORMULA_BATCH_SIZE } from '../translation-pipeline.constants';
import type { SchemaHandoff } from '../types/schema-handoff.types';

const REPAIR_RULE_ID_PATTERN = /ruleId=([^\s]+)/g;

@Injectable()
export class LogicTranslatorAgent {
  private readonly logger = new Logger(LogicTranslatorAgent.name);

  constructor(@Inject(LLM_CLIENT) private readonly llm: ILlmClient) {}

  async run(
    businessLogic: ApplicationSchema['businessLogic'] | { formulas: FormulaEntry[] },
    repairContext?: string,
    schemaHandoff?: SchemaHandoff,
  ): Promise<LogicTranslatorOutput> {
    const sorted = topologicalSortFormulas(businessLogic.formulas);
    const formulasToTranslate = repairContext ? this.filterByRepairRuleIds(sorted, repairContext) : sorted;

    if (formulasToTranslate.length === 0) {
      this.logger.warn('Logic Translator received zero formulas; returning empty functions');
      return { functions: [] };
    }

    this.logger.log(
      `Logic Translator agent started (${formulasToTranslate.length} formulas${repairContext ? ', repair mode' : ''})`,
    );

    const handoffJson = schemaHandoff ? JSON.stringify(schemaHandoff) : undefined;
    const merged: LogicTranslatorOutput = { functions: [] };

    for (let i = 0; i < formulasToTranslate.length; i += TRANSLATION_FORMULA_BATCH_SIZE) {
      const batch = formulasToTranslate.slice(i, i + TRANSLATION_FORMULA_BATCH_SIZE);
      const userPrompt = buildLogicTranslatorUserPrompt(JSON.stringify(batch), repairContext, handoffJson);
      const result = await this.llm.generateObject({
        schema: logicTranslatorOutputSchema,
        systemPrompt: LOGIC_TRANSLATOR_SYSTEM_PROMPT,
        userPrompt,
      });
      merged.functions.push(...result.object.functions);
    }

    this.logger.log(`Logic Translator agent finished (${merged.functions.length} functions)`);
    return merged;
  }

  private filterByRepairRuleIds(formulas: FormulaEntry[], repairContext: string): FormulaEntry[] {
    const ruleIds = new Set<string>();
    let match: RegExpExecArray | null;
    const pattern = new RegExp(REPAIR_RULE_ID_PATTERN.source, 'g');
    while ((match = pattern.exec(repairContext)) !== null) ruleIds.add(match[1]);
    return formulas.filter((f) => ruleIds.has(f.cell));
  }
}
