import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WebhookProducer } from './webhook.producer';
import { WebhookProcessor } from './webhook.processor';
import { DomainEventBridgeListener } from './domain-event-bridge.listener';
import { WEBHOOK_QUEUE } from './webhooks.constants';

@Module({
  imports: [BullModule.registerQueue({ name: WEBHOOK_QUEUE })],
  providers: [WebhookProducer, WebhookProcessor, DomainEventBridgeListener],
})
export class WebhooksModule {}
