import type { DomainEventPayload } from '@/common/events/domain-event.types';

export interface ParserSchemaReadyPayload extends DomainEventPayload<{ workspaceAppId: string; originalFilename: string }> {
  event: 'parser.schema.ready';
}
