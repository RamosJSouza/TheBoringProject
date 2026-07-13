import { DomainEventBridgeListener } from './domain-event-bridge.listener';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PARSER_SCHEMA_READY_EVENT } from '@/modules/parser/parser.constants';
import { TRANSLATION_COMPLETED_EVENT } from '@/modules/translation-pipeline/translation-pipeline.constants';

describe('DomainEventBridgeListener', () => {
  it('re-emits parser.schema.ready as webhook.parser.schema.ready with correlationId', () => {
    const emit = jest.fn();
    const listener = new DomainEventBridgeListener({ emit } as unknown as EventEmitter2);

    listener.onDomainEvent({
      event: PARSER_SCHEMA_READY_EVENT,
      organizationId: 'org-1',
      data: { workspaceAppId: 'app-1', originalFilename: 'f.xlsx' },
      timestamp: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-1',
    });

    expect(emit).toHaveBeenCalledWith('webhook.parser.schema.ready', {
      event: 'webhook.parser.schema.ready',
      organizationId: 'org-1',
      data: { workspaceAppId: 'app-1', originalFilename: 'f.xlsx' },
      timestamp: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-1',
    });
  });

  it('re-emits translation.completed as webhook.translation.completed with correlationId', () => {
    const emit = jest.fn();
    const listener = new DomainEventBridgeListener({ emit } as unknown as EventEmitter2);

    listener.onDomainEvent({
      event: TRANSLATION_COMPLETED_EVENT,
      organizationId: 'org-1',
      data: { workspaceAppId: 'app-1' },
      timestamp: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-2',
    });

    expect(emit).toHaveBeenCalledWith('webhook.translation.completed', {
      event: 'webhook.translation.completed',
      organizationId: 'org-1',
      data: { workspaceAppId: 'app-1' },
      timestamp: '2026-01-01T00:00:00.000Z',
      correlationId: 'corr-2',
    });
  });
});
