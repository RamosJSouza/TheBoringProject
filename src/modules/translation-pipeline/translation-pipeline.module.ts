import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LLM_CLIENT } from './ports/llm-client.port';
import { VercelAiLlmAdapter } from './adapters/vercel-ai-llm.adapter';
import { DataArchitectAgent } from './agents/data-architect.agent';
import { LogicTranslatorAgent } from './agents/logic-translator.agent';
import { CodeValidatorAgent } from './agents/code-validator.agent';
import { TranslationPersistenceService } from './services/translation-persistence.service';
import { GeneratedCodeTypecheckService } from './services/generated-code-typecheck.service';
import { TranslationPipelineService } from './services/translation-pipeline.service';

@Module({
  providers: [
    { provide: LLM_CLIENT, useClass: VercelAiLlmAdapter },
    DataArchitectAgent,
    LogicTranslatorAgent,
    CodeValidatorAgent,
    TranslationPersistenceService,
    GeneratedCodeTypecheckService,
    {
      provide: TranslationPipelineService,
      useFactory: (
        architect: DataArchitectAgent,
        translator: LogicTranslatorAgent,
        validator: CodeValidatorAgent,
        persistence: TranslationPersistenceService,
        typecheck: GeneratedCodeTypecheckService,
        emitter: EventEmitter2,
        config: ConfigService,
      ) =>
        new TranslationPipelineService(architect, translator, validator, persistence, typecheck, emitter, {
          maxRepairAttempts: config.get<number>('translation.maxRepairAttempts') ?? 3,
        }),
      inject: [
        DataArchitectAgent,
        LogicTranslatorAgent,
        CodeValidatorAgent,
        TranslationPersistenceService,
        GeneratedCodeTypecheckService,
        EventEmitter2,
        ConfigService,
      ],
    },
  ],
  exports: [TranslationPipelineService, TranslationPersistenceService],
})
export class TranslationPipelineModule {}
