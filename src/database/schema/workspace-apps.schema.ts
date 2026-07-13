import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { organizations } from './organizations.schema';
import { users } from './users.schema';
import type { ApplicationSchema } from './application-schema.types';
import type { DataArchitectOutput } from '@/modules/translation-pipeline/types/agent-output.types';
import type { LogicTranslatorOutput } from '@/modules/translation-pipeline/types/agent-output.types';

export const WORKSPACE_APP_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
] as const;
export type WorkspaceAppStatus = (typeof WORKSPACE_APP_STATUSES)[number];

export const TRANSLATION_STATUSES = [
  'not_started',
  'translating',
  'translated',
  'failed',
] as const;
export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];

export const workspaceApps = pgTable(
  'workspace_apps',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    originalFilename: text('original_filename').notNull(),
    s3Bucket: text('s3_bucket').notNull(),
    s3Key: text('s3_key').notNull(),
    status: text('status').$type<WorkspaceAppStatus>().notNull().default('pending'),
    schemaAst: jsonb('schema_ast').$type<ApplicationSchema | null>(),
    generatedSchema: jsonb('generated_schema').$type<DataArchitectOutput | null>(),
    generatedFunctions: jsonb('generated_functions').$type<LogicTranslatorOutput | null>(),
    translationStatus: text('translation_status').$type<TranslationStatus>().notNull().default('not_started'),
    translationError: text('translation_error'),
    errorMessage: text('error_message'),
    correlationId: uuid('correlation_id'),
    createdById: uuid('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
    parsedAt: timestamp('parsed_at'),
    translatedAt: timestamp('translated_at'),
  },
  (table) => [
    index('workspace_apps_org_id_idx').on(table.organizationId),
    index('workspace_apps_status_idx').on(table.status),
    index('workspace_apps_translation_status_idx').on(table.translationStatus),
  ],
);

export type WorkspaceApp = typeof workspaceApps.$inferSelect;
export type NewWorkspaceApp = typeof workspaceApps.$inferInsert;
