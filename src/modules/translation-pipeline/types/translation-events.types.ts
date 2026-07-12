export interface TranslationEventPayload {
  event: string;
  organizationId: string;
  data: { workspaceAppId: string };
  timestamp: string;
}

export interface TranslationCompletedPayload extends TranslationEventPayload {
  event: 'translation.completed';
}
