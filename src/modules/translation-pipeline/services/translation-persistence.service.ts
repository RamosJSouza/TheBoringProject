import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { TenantDatabaseService } from '@/tenant/tenant-database.service';
import { workspaceApps } from '@/database/schema/workspace-apps.schema';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';
import type { DataArchitectOutput, LogicTranslatorOutput } from '../types/agent-output.types';

@Injectable()
export class TranslationPersistenceService {
  constructor(private readonly tenantDb: TenantDatabaseService) {}

  loadSchemaAst(workspaceAppId: string, organizationId: string): Promise<ApplicationSchema> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      const [app] = await tx
        .select()
        .from(workspaceApps)
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)))
        .limit(1);
      if (!app) throw new NotFoundException('Workspace app not found');
      if (!app.schemaAst) throw new Error('Workspace app has no parsed AST');
      return app.schemaAst;
    });
  }

  markTranslating(workspaceAppId: string, organizationId: string): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({ translationStatus: 'translating', updatedAt: new Date() })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  saveArtifacts(
    workspaceAppId: string,
    organizationId: string,
    generatedSchema: DataArchitectOutput,
    generatedFunctions: LogicTranslatorOutput,
  ): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({
          generatedSchema,
          generatedFunctions,
          translationStatus: 'translated',
          translationError: null,
          translatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  markFailed(workspaceAppId: string, organizationId: string, errorMessage: string): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({ translationStatus: 'failed', translationError: errorMessage, updatedAt: new Date() })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  loadGeneratedFunctions(workspaceAppId: string, organizationId: string): Promise<LogicTranslatorOutput> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      const [app] = await tx
        .select({
          generatedFunctions: workspaceApps.generatedFunctions,
          translationStatus: workspaceApps.translationStatus,
        })
        .from(workspaceApps)
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)))
        .limit(1);
      if (!app) throw new NotFoundException('Workspace app not found');
      if (!app.generatedFunctions) throw new Error('Workspace app has no generated functions');
      if (app.translationStatus !== 'translated') {
        throw new Error(`Workspace app translation not ready (status=${app.translationStatus})`);
      }
      return app.generatedFunctions;
    });
  }
}
