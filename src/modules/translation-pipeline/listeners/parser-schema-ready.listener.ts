import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TranslationPipelineProducer } from '../producers/translation-pipeline.producer';
import { PARSER_SCHEMA_READY_EVENT } from '@/modules/parser/parser.constants';
import type { ParserSchemaReadyPayload } from '@/modules/parser/types/parser-events.types';

@Injectable()
export class ParserSchemaReadyListener {
  private readonly logger = new Logger(ParserSchemaReadyListener.name);

  constructor(private readonly producer: TranslationPipelineProducer) {}

  @OnEvent(PARSER_SCHEMA_READY_EVENT, { async: true })
  async handleSchemaReady(payload: ParserSchemaReadyPayload): Promise<void> {
    try {
      await this.producer.enqueueTranslateJob({
        workspaceAppId: payload.data.workspaceAppId,
        organizationId: payload.organizationId,
        correlationId: payload.correlationId,
      });
    } catch (err) {
      this.logger.error(`Failed to enqueue translation job for ${payload.data.workspaceAppId}: ${(err as Error).message}`);
    }
  }
}
