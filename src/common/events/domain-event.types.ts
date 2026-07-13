export interface DomainEventPayload<TData extends Record<string, unknown> = Record<string, unknown>> {
  event: string;
  organizationId: string;
  data: TData;
  timestamp: string;
  correlationId?: string;
}

export function createDomainEvent<TEvent extends string, TData extends Record<string, unknown>>(input: {
  event: TEvent;
  organizationId: string;
  data: TData;
  correlationId?: string;
}): DomainEventPayload<TData> & { event: TEvent } {
  return {
    event: input.event,
    organizationId: input.organizationId,
    data: input.data,
    timestamp: new Date().toISOString(),
    ...(input.correlationId !== undefined ? { correlationId: input.correlationId } : {}),
  };
}
