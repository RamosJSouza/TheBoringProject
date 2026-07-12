import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataArchitectAgent } from '../agents/data-architect.agent';
import { LogicTranslatorAgent } from '../agents/logic-translator.agent';
import { CodeValidatorAgent } from '../agents/code-validator.agent';
import { TranslationPersistenceService } from './translation-persistence.service';
import { TRANSLATION_COMPLETED_EVENT } from '../translation-pipeline.constants';
import type { CodeValidatorOutput, LogicTranslatorOutput, DataArchitectOutput } from '../types/agent-output.types';
import { assertSafeGeneratedCode } from '../utils/forbidden-code.util';
import { toSchemaHandoff } from '../types/schema-handoff.types';

interface TranslationConfig {
  maxRepairAttempts: number;
}

@Injectable()
export class TranslationPipelineService {
  private readonly logger = new Logger(TranslationPipelineService.name);

  constructor(
    private readonly dataArchitect: DataArchitectAgent,
    private readonly logicTranslator: LogicTranslatorAgent,
    private readonly codeValidator: CodeValidatorAgent,
    private readonly persistence: TranslationPersistenceService,
    private readonly eventEmitter: EventEmitter2,
    private readonly config: TranslationConfig,
  ) {}

  async run(workspaceAppId: string, organizationId: string): Promise<void> {
    this.logger.log(`Translation pipeline started for ${workspaceAppId}`);
    try {
      const ast = await this.persistence.loadSchemaAst(workspaceAppId, organizationId);
      await this.persistence.markTranslating(workspaceAppId, organizationId);

      const generatedSchema: DataArchitectOutput = await this.dataArchitect.run(ast.dataModel);
      const schemaHandoff = toSchemaHandoff(generatedSchema.tables);

      let translatorOutput: LogicTranslatorOutput = await this.logicTranslator.run(
        ast.businessLogic,
        undefined,
        schemaHandoff,
      );

      let validation: CodeValidatorOutput = await this.codeValidator.run(translatorOutput);
      let attempt = 0;

      while (validation.status === 'rejected' && attempt < this.config.maxRepairAttempts) {
        const repairContext = this.buildRepairContext(validation);
        if (!repairContext) {
          this.logger.warn(`Empty repair context for ${workspaceAppId}; stopping self-healing`);
          break;
        }
        attempt += 1;
        this.logger.warn(`Self-healing attempt ${attempt}/${this.config.maxRepairAttempts} for ${workspaceAppId}`);
        const repaired = await this.logicTranslator.run(ast.businessLogic, repairContext, schemaHandoff);
        translatorOutput = this.mergeTranslatorOutputs(translatorOutput, repaired);
        validation = await this.codeValidator.run(translatorOutput);
      }

      if (validation.status !== 'approved') {
        throw new Error(
          `Translation rejected after ${attempt} repair attempts (${validation.issues.length} issues)`,
        );
      }

      translatorOutput = this.filterApproved(translatorOutput, validation);
      if (translatorOutput.functions.length === 0) {
        throw new Error('Validator approved zero functions');
      }

      assertSafeGeneratedCode(translatorOutput);

      await this.persistence.saveArtifacts(workspaceAppId, organizationId, generatedSchema, translatorOutput);
      this.eventEmitter.emit(TRANSLATION_COMPLETED_EVENT, {
        event: TRANSLATION_COMPLETED_EVENT,
        organizationId,
        data: { workspaceAppId },
        timestamp: new Date().toISOString(),
      });
      this.logger.log(`Translation pipeline completed for ${workspaceAppId}`);
    } catch (err) {
      const message = (err as Error).message ?? 'Unknown translation error';
      this.logger.error(`Translation pipeline failed for ${workspaceAppId}: ${message}`);
      await this.persistence.markFailed(workspaceAppId, organizationId, message);
      throw err;
    }
  }

  private buildRepairContext(validation: CodeValidatorOutput): string {
    return validation.issues
      .filter((i) => i.severity === 'error')
      .map(
        (i) =>
          `ruleId=${i.ruleId} severity=${i.severity} category=${i.category} message=${i.message}${
            i.suggestedFix ? ` fix=${i.suggestedFix}` : ''
          }`,
      )
      .join('\n');
  }

  private filterApproved(
    output: LogicTranslatorOutput,
    validation: CodeValidatorOutput,
  ): LogicTranslatorOutput {
    const approved = new Set(validation.approvedFunctions);
    return { functions: output.functions.filter((fn) => approved.has(fn.ruleId)) };
  }

  private mergeTranslatorOutputs(
    previous: LogicTranslatorOutput,
    repaired: LogicTranslatorOutput,
  ): LogicTranslatorOutput {
    const byId = new Map(previous.functions.map((fn) => [fn.ruleId, fn]));
    for (const fn of repaired.functions) byId.set(fn.ruleId, fn);
    return { functions: [...byId.values()] };
  }
}
