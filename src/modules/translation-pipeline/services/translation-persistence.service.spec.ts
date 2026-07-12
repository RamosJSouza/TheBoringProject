import { TranslationPersistenceService } from './translation-persistence.service';
import type { TenantDatabaseService } from '@/tenant/tenant-database.service';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

describe('TranslationPersistenceService', () => {
  const ast: ApplicationSchema = {
    metadata: { originalFilename: 'f.xlsx', sheetNames: ['S'], namedRanges: {} },
    dataModel: { inferredTables: [] },
    businessLogic: { formulas: [] },
  };

  function buildTenantDb(returnApp: Record<string, unknown> | undefined) {
    const tx = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => (returnApp ? [returnApp] : []) }) }) }),
      update: () => ({ set: () => ({ where: async () => undefined }) }),
    };
    const tenantDb = {
      async withTenant<T>(_org: string, fn: (tx: unknown) => Promise<T>): Promise<T> {
        return fn(tx);
      },
    };
    return tenantDb as unknown as TenantDatabaseService;
  }

  it('loads the schema AST for a tenant app', async () => {
    const tenantDb = buildTenantDb({ id: 'app-1', schemaAst: ast });
    const service = new TranslationPersistenceService(tenantDb);
    await expect(service.loadSchemaAst('app-1', 'org-1')).resolves.toEqual(ast);
  });

  it('throws NotFoundException when the app is missing', async () => {
    const tenantDb = buildTenantDb(undefined);
    const service = new TranslationPersistenceService(tenantDb);
    await expect(service.loadSchemaAst('app-1', 'org-1')).rejects.toThrow('Workspace app not found');
  });

  it('throws when the app has no AST yet', async () => {
    const tenantDb = buildTenantDb({ id: 'app-1', schemaAst: null });
    const service = new TranslationPersistenceService(tenantDb);
    await expect(service.loadSchemaAst('app-1', 'org-1')).rejects.toThrow('Workspace app has no parsed AST');
  });

  it('saves generated artifacts and marks translation translated', async () => {
    let saved: Record<string, unknown> | undefined;
    const tx = {
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            saved = values;
          },
        }),
      }),
    };
    const tenantDb = {
      async withTenant<T>(_org: string, fn: (tx: unknown) => Promise<T>): Promise<T> {
        return fn(tx);
      },
    } as unknown as TenantDatabaseService;
    const service = new TranslationPersistenceService(tenantDb);
    await service.saveArtifacts('app-1', 'org-1', { tables: [] } as never, { functions: [] } as never);
    expect(saved).toMatchObject({ translationStatus: 'translated' });
    expect(saved).toHaveProperty('generatedSchema');
    expect(saved).toHaveProperty('generatedFunctions');
    expect(saved).toHaveProperty('translatedAt');
  });

  it('marks translation failed with an error message', async () => {
    let saved: Record<string, unknown> | undefined;
    const tx = {
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            saved = values;
          },
        }),
      }),
    };
    const tenantDb = {
      async withTenant<T>(_org: string, fn: (tx: unknown) => Promise<T>): Promise<T> {
        return fn(tx);
      },
    } as unknown as TenantDatabaseService;
    const service = new TranslationPersistenceService(tenantDb);
    await service.markFailed('app-1', 'org-1', 'boom');
    expect(saved).toMatchObject({ translationStatus: 'failed', translationError: 'boom' });
  });
});
