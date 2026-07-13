import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { DomainEventPayload } from '@/common/events/domain-event.types';
import { PARSER_SCHEMA_READY_EVENT } from '@/modules/parser/parser.constants';
import { TRANSLATION_COMPLETED_EVENT } from '@/modules/translation-pipeline/translation-pipeline.constants';
import type { WebhookEventPayload } from './types/webhook-event.types';

@Injectable()
export class DomainEventBridgeListener {
  private readonly logger = new Logger(DomainEventBridgeListener.name);

  constructor(private readonly eventEmitter: EventEmitter2) {}

  @OnEvent(PARSER_SCHEMA_READY_EVENT)
  @OnEvent(TRANSLATION_COMPLETED_EVENT)
  onDomainEvent(payload: DomainEventPayload): void {
    const webhookEvent = `webhook.${payload.event}`;
    const bridged: WebhookEventPayload = { ...payload, event: webhookEvent };
    this.logger.debug(`Bridging ${payload.event} → ${webhookEvent}`);
    this.eventEmitter.emit(webhookEvent, bridged);
  }
}
