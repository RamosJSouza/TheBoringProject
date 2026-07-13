import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { createDomainEvent } from '@/common/events/domain-event.types';
import { DataArchitectAgent } from '../agents/data-architect.agent';
import { LogicTranslatorAgent } from '../agents/logic-translator.agent';
import { CodeValidatorAgent } from '../agents/code-validator.agent';
import { TranslationPersistenceService } from './translation-persistence.service';
import { GeneratedCodeTypecheckService } from './generated-code-typecheck.service';
import { TRANSLATION_COMPLETED_EVENT } from '../translation-pipeline.constants';
import type { CodeValidatorOutput, LogicTranslatorOutput, DataArchitectOutput } from '../types/agent-output.types';
import { assertSafeGeneratedCode } from '../utils/forbidden-code.util';
import { toSchemaHandoff } from '../types/schema-handoff.types';

interface TranslationConfig {
  maxRepairAttempts: number;
}

type ValidationIssue = CodeValidatorOutput['issues'][number];

function deriveValidationStatus(issues: ValidationIssue[]): CodeValidatorOutput['status'] {
  return issues.some((issue) => issue.severity === 'error') ? 'rejected' : 'approved';
}

function errorIssues(validation: CodeValidatorOutput): ValidationIssue[] {
  return validation.issues.filter((issue) => issue.severity === 'error');
}

function errorRuleIds(validation: CodeValidatorOutput): Set<string> {
  return new Set(errorIssues(validation).map((issue) => issue.ruleId));
}

function replaceIssuesForRules(
  previous: ValidationIssue[],
  ruleIds: Set<string>,
  next: ValidationIssue[],
): ValidationIssue[] {
  return [...previous.filter((issue) => !ruleIds.has(issue.ruleId)), ...next];
}

@Injectable()
export class TranslationPipelineService {
  private readonly logger = new Logger(TranslationPipelineService.name);

  constructor(
    private readonly dataArchitect: DataArchitectAgent,
    private readonly logicTranslator: LogicTranslatorAgent,
    private readonly codeValidator: CodeValidatorAgent,
    private readonly persistence: TranslationPersistenceService,
    private readonly typecheck: GeneratedCodeTypecheckService,
    private readonly eventEmitter: EventEmitter2,
    private readonly config: TranslationConfig,
  ) {}

  async run(workspaceAppId: string, organizationId: string, correlationId?: string): Promise<void> {
    this.logger.log(`Translation pipeline started for ${workspaceAppId}`);
    try {
      const ast = await this.persistence.loadSchemaAst(workspaceAppId, organizationId);
      await this.persistence.markTranslating(workspaceAppId, organizationId);

      const generatedSchema: DataArchitectOutput = await this.dataArchitect.run(ast.dataModel);
      const schemaHandoff = toSchemaHandoff(generatedSchema.tables);

      let translatorOutput: LogicTranslatorOutput = await this.logicTranslator.run(ast.businessLogic, undefined, schemaHandoff);
      let validation = this.applyTypecheck(await this.codeValidator.run(translatorOutput), translatorOutput);
      let attempt = 0;

      while (validation.status === 'rejected' && attempt < this.config.maxRepairAttempts) {
        const repairContext = this.buildRepairContext(validation);
        if (!repairContext) {
          this.logger.warn(`Empty repair context for ${workspaceAppId}; stopping self-healing`);
          break;
        }

        attempt += 1;
        this.logger.warn(`Self-healing attempt ${attempt}/${this.config.maxRepairAttempts} for ${workspaceAppId}`);

        const allowedRuleIds = errorRuleIds(validation);
        const repaired = await this.logicTranslator.run(ast.businessLogic, repairContext, schemaHandoff);
        const repairedScoped: LogicTranslatorOutput = {
          functions: repaired.functions.filter((fn) => allowedRuleIds.has(fn.ruleId)),
        };
        if (repairedScoped.functions.length === 0) {
          this.logger.warn(`Repair returned no allowed ruleIds for ${workspaceAppId}; stopping self-healing`);
          break;
        }

        translatorOutput = this.mergeTranslatorOutputs(translatorOutput, repairedScoped, allowedRuleIds);
        const partial = this.applyTypecheck(await this.codeValidator.run(repairedScoped), repairedScoped);
        validation = this.mergeValidation(validation, partial, repairedScoped);
      }

      if (validation.status !== 'approved') {
        throw new Error(`Translation rejected after ${attempt} repair attempts (${validation.issues.length} issues)`);
      }

      const approved = new Set(validation.approvedFunctions);
      translatorOutput = { functions: translatorOutput.functions.filter((fn) => approved.has(fn.ruleId)) };
      if (translatorOutput.functions.length === 0) {
        throw new Error('Validator approved zero functions');
      }

      assertSafeGeneratedCode(translatorOutput);

      await this.persistence.saveArtifacts(workspaceAppId, organizationId, generatedSchema, translatorOutput);
      this.eventEmitter.emit(
        TRANSLATION_COMPLETED_EVENT,
        createDomainEvent({
          event: TRANSLATION_COMPLETED_EVENT,
          organizationId,
          data: { workspaceAppId },
          correlationId,
        }),
      );
      this.logger.log(`Translation pipeline completed for ${workspaceAppId}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Translation pipeline failed for ${workspaceAppId}: ${message}`);
      await this.persistence.markFailed(workspaceAppId, organizationId, 'Translation pipeline failed');
      throw err;
    }
  }

  private applyTypecheck(validation: CodeValidatorOutput, output: LogicTranslatorOutput): CodeValidatorOutput {
    const tscIssues = this.typecheck.run(output);
    if (tscIssues.length === 0) return validation;

    const failedRuleIds = new Set(tscIssues.map((issue) => issue.ruleId));
    const issues = replaceIssuesForRules(validation.issues, failedRuleIds, tscIssues);
    return {
      status: deriveValidationStatus(issues),
      issues,
      approvedFunctions: validation.approvedFunctions.filter((id) => !failedRuleIds.has(id)),
    };
  }

  private buildRepairContext(validation: CodeValidatorOutput): string | null {
    const lines = errorIssues(validation).map((issue) => {
      const fix = issue.suggestedFix ? ` fix=${issue.suggestedFix}` : '';
      return `ruleId=${issue.ruleId} severity=${issue.severity} category=${issue.category} message=${issue.message}${fix}`;
    });
    return lines.length > 0 ? lines.join('\n') : null;
  }

  private mergeTranslatorOutputs(
    previous: LogicTranslatorOutput,
    repaired: LogicTranslatorOutput,
    allowedRuleIds: Set<string>,
  ): LogicTranslatorOutput {
    const byId = new Map(previous.functions.map((fn) => [fn.ruleId, fn]));
    for (const fn of repaired.functions) {
      if (allowedRuleIds.has(fn.ruleId) && byId.has(fn.ruleId)) {
        byId.set(fn.ruleId, fn);
      }
    }
    return { functions: [...byId.values()] };
  }

  private mergeValidation(
    previous: CodeValidatorOutput,
    partial: CodeValidatorOutput,
    repaired: LogicTranslatorOutput,
  ): CodeValidatorOutput {
    const repairedRuleIds = new Set(repaired.functions.map((fn) => fn.ruleId));
    const issues = replaceIssuesForRules(previous.issues, repairedRuleIds, partial.issues);
    return {
      status: deriveValidationStatus(issues),
      issues,
      approvedFunctions: [
        ...new Set([
          ...previous.approvedFunctions.filter((id) => !repairedRuleIds.has(id)),
          ...partial.approvedFunctions,
        ]),
      ],
    };
  }
}
