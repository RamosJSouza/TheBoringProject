import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TRANSLATION_QUEUE } from './translation-pipeline.constants';
import { TranslationPipelineModule } from './translation-pipeline.module';
import { TranslationPipelineProducer } from './producers/translation-pipeline.producer';
import { TranslationPipelineProcessor } from './workers/translation-pipeline.processor';
import { ParserSchemaReadyListener } from './listeners/parser-schema-ready.listener';

@Module({
  imports: [TranslationPipelineModule, BullModule.registerQueue({ name: TRANSLATION_QUEUE })],
  providers: [TranslationPipelineProducer, TranslationPipelineProcessor, ParserSchemaReadyListener],
  exports: [TranslationPipelineProducer],
})
export class TranslationPipelineQueueModule {}
