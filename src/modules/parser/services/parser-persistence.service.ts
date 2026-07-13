import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { TenantDatabaseService } from '@/tenant/tenant-database.service';
import { workspaceApps, WorkspaceApp } from '@/database/schema/workspace-apps.schema';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

interface CreatePendingAppInput {
  organizationId: string;
  originalFilename: string;
  s3Bucket: string;
  s3Key: string;
  correlationId?: string;
  createdById?: string;
}

@Injectable()
export class ParserPersistenceService {
  constructor(private readonly tenantDb: TenantDatabaseService) {}

  createPendingApp(input: CreatePendingAppInput): Promise<{ id: string }> {
    return this.tenantDb.withTenant(input.organizationId, async (tx) => {
      const [row] = await tx
        .insert(workspaceApps)
        .values({
          organizationId: input.organizationId,
          originalFilename: input.originalFilename,
          s3Bucket: input.s3Bucket,
          s3Key: input.s3Key,
          status: 'pending',
          correlationId: input.correlationId,
          createdById: input.createdById,
        })
        .returning({ id: workspaceApps.id });
      return { id: row.id };
    });
  }

  markProcessing(workspaceAppId: string, organizationId: string): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({ status: 'processing', updatedAt: new Date() })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  saveSchema(workspaceAppId: string, organizationId: string, schema: ApplicationSchema): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({ schemaAst: schema, status: 'completed', parsedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  markFailed(workspaceAppId: string, organizationId: string, errorMessage: string): Promise<void> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      await tx
        .update(workspaceApps)
        .set({ status: 'failed', errorMessage, updatedAt: new Date() })
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)));
    });
  }

  findOneForTenant(workspaceAppId: string, organizationId: string): Promise<WorkspaceApp> {
    return this.tenantDb.withTenant(organizationId, async (tx) => {
      const [app] = await tx
        .select()
        .from(workspaceApps)
        .where(and(eq(workspaceApps.id, workspaceAppId), eq(workspaceApps.organizationId, organizationId)))
        .limit(1);
      if (!app) throw new NotFoundException('Workspace app not found');
      return app;
    });
  }
}
