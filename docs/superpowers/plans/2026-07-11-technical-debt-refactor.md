# Refatoração de Dívida Técnica — Camada de Controllers/Services Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminar código morto, remover duplicação DRY via ExceptionFilter global e decorators de controller, e corrigir o bug de auditoria em `assignPermissions` — alinhando a camada de controllers/services ao design DDD sem alterar contratos HTTP públicos.

**Architecture:** Três fases independentes e sequenciais. **Fase 1** remove dead code e redundâncias no-op (zero risco de comportamento). **Fase 2** introduz um `DrizzleExceptionFilter` global (registrado via `APP_FILTER` para suportar DI) que traduz códigos SQLSTATE Postgres em HTTP exceptions, eliminando try/catch manuais nos services. **Fase 3** extrai `@CurrentUser()` e `@ClientInfo()` param decorators e um decorator compositor Swagger, removendo 45+ decorators duplicados e 5 guardas manuais em controllers. A **camada de Repository** (ports & adapters para desacoplar services do Drizzle) é deliberadamente excluída deste plano — exige brainstorming por contexto limitado (rbac, auth, users, webhooks) e será planejada em separado.

**Tech Stack:** NestJS 11.1.13, Drizzle ORM 0.44.7, Jest 30 + ts-jest, `@nestjs/testing`, supertest 7.2.2, class-validator/class-transformer, `@nestjs/swagger` 11.2.6. Padrões de DI: `APP_FILTER` + `useClass` para filtros globais com DI (cf. docs NestJS). Custom param decorators via `createParamDecorator`. AsyncLocalStorage já disponível em `src/logger/request-context.ts`.

**Pré-requisitos de execução:**
- Executar numa **git worktree dedicada** (ver superpowers:using-git-worktrees): `git worktree add ../secure-nestjs-drizzle-template-debt-refactor -b refactor/technical-debt-cleanup`
- Suite de testes atualmente verde: `npm test`
- `npm run type-check` sem erros antes de iniciar.

**Spec fonte:** Auditoria AST de 2026-07-11 (relatório consolidado em chat) — 11 padrões DRY, 8 itens de dead code, 6 anti-padrões de acoplamento. Este plano cobre **D1, D2, D3, D4, D7, D9, D10, C1, C3, C4** e a correção do bug de auditoria C3. **D5, D6, D8, A3-A6** (acessor `db()`, logger manual, revogação de sessões, acoplamento services↔Drizzle) requerem a camada de Repository — plano separado. **C2** (stubs CRUD do `TasksService`) é coberto por C1 (eliminação do módulo). **C5** (`getHello` scaffold) é mantido como endpoint de smoke mínimo. **C6, C7, C8** são falsos positivos da auditoria (sem ação).

**Convenções de commit:** Conventional Commits (commitlint já configurado). Cada tarefa termina com commit. Verbs: `chore`, `refactor`, `feat`, `test`.

---

## File Structure

### Ficheiros a criar

| Ficheiro | Responsabilidade |
|---|---|
| `src/common/filters/drizzle-exception.filter.ts` | `ExceptionFilter` global que traduz erros Drizzle/Postgres (SQLSTATE) em `HttpException` NestJS |
| `src/common/filters/drizzle-exception.filter.spec.ts` | Testes unitários do filtro (cada código SQLSTATE → status HTTP esperado) |
| `src/common/filters/drizzle-error-codes.ts` | Mapa constante `SQLSTATE → { status, message }` (single source of truth) |
| `src/common/decorators/current-user.decorator.ts` | `@CurrentUser()` param decorator — extrai `req.user.id`, lança `UnauthorizedException` se ausente |
| `src/common/decorators/current-user.decorator.spec.ts` | Testes do decorator (user presente / ausente) |
| `src/common/decorators/client-info.decorator.ts` | `@ClientInfo()` param decorator — extrai `{ ip, userAgent }` do `Request` |
| `src/common/decorators/client-info.decorator.spec.ts` | Testes do decorator (com proxy, sem proxy, sem user-agent) |
| `src/common/decorators/api-rbac-endpoint.decorator.ts` | Decorator compositor Swagger + permissões RBAC (reduz 45 decorators repetidos) |
| `src/common/decorators/api-rbac-endpoint.decorator.spec.ts` | Testes do compositor (metadados aplicados corretamente) |
| `src/common/common.module.ts` | Módulo `@Global()` que registra `DrizzleExceptionFilter` via `APP_FILTER` |

### Ficheiros a modificar

| Ficheiro | Alteração |
|---|---|
| `src/app.module.ts` | Importar `CommonModule`; remover `getPremiumEcho`-relacionado (em app.controller) |
| `src/app.controller.ts` | Remover endpoint scaffold `getPremiumEcho` e imports não usados |
| `src/app.controller.spec.ts` | Remover teste de `getPremiumEcho` se existir |
| `src/tasks/*` (módulo inteiro) | **Eliminar** — `tasks.module.ts`, `tasks.controller.ts`, `tasks.service.ts`, `tasks.controller.spec.ts`, `tasks.service.spec.ts`, `dto/create-task.dto.ts`, `dto/update-task.dto.ts` |
| `src/auth/auth.controller.ts` | Usar `@CurrentUser()` + `@ClientInfo()`; remover extração IP/UA duplicada (3x) e guardas `UnauthorizedException` manuais (2x) |
| `src/auth/auth.service.ts` | Remover no-ops `ip ?? undefined`/`userAgent ?? undefined` nas 5 chamadas de `auditLogService.log` |
| `src/modules/rbac/services/role.service.ts` | Remover parâmetro `currentUserId` de `assignPermissions`; usar `RequestContext.getUserId()` no log |
| `src/modules/rbac/controllers/role.controller.ts` | Atualizar chamada `assignPermissions(id, dto)` (sem 3.º arg); aplicar `@ApiRbacEndpoint` |
| `src/modules/rbac/services/feature.service.ts` | Remover try/catch manual em `create` e `remove` (filtro global trata) |
| `src/modules/rbac/services/permission.service.ts` | Remover try/catch manual em `create` e `remove` |
| `src/modules/rbac/services/feature.service.spec.ts` | Atualizar: service agora propaga erro raw (não `ConflictException`); filtro traduz no edge HTTP |
| `src/modules/rbac/services/permission.service.spec.ts` | Idem |
| `src/modules/rbac/controllers/feature.controller.ts` | Aplicar `@ApiRbacEndpoint` (remover ~16 decorators Swagger duplicados) |
| `src/modules/rbac/controllers/permission.controller.ts` | Aplicar `@ApiRbacEndpoint` (remover ~10 decorators Swagger duplicados) |

### Ficheiros NÃO tocados (fora do scope)

`src/database/*`, `src/tenant/*`, `src/webhooks/webhook.{producer,processor}.ts`, `src/security/*` — acoplamento ao Drizzle (A3-A6) será tratado no plano da camada de Repository.

---

## Task Structure

# FASE 1 — Dead Code & Redundância (zero risco comportamental)

### Task 1: Eliminar módulo `tasks` órfão

**Contexto:** `TasksModule` nunca é importado em `app.module.ts` (confirmado via `rg TasksModule src` — só referências internas a `src/tasks/`). Todo o módulo — controller, service, stubs CRUD, handlers `@Cron`/`@Interval`/`@Timeout` — está morto. `ScheduleModule.forRoot()` está registado mas o `TasksService` nunca é instanciado, pelo que os handlers cron nunca disparam.

**Files:**
- Delete: `src/tasks/tasks.module.ts`
- Delete: `src/tasks/tasks.controller.ts`
- Delete: `src/tasks/tasks.service.ts`
- Delete: `src/tasks/tasks.controller.spec.ts`
- Delete: `src/tasks/tasks.service.spec.ts`
- Delete: `src/tasks/dto/create-task.dto.ts`
- Delete: `src/tasks/dto/update-task.dto.ts`
- Delete: `src/tasks/dto/` (diretório vazio após remoção)
- Delete: `src/tasks/` (diretório vazio após remoção)

- [ ] **Step 1: Confirmar que nada fora de `src/tasks/` referencia o módulo**

Run: `rg -n "TasksModule|TasksService|TasksController|@tasks/" src --glob '!src/tasks/**'`
Expected: output vazio (exit code 1). Se houver matches, PARAR — investigar antes de eliminar.

- [ ] **Step 2: Eliminar os ficheiros**

```bash
git rm src/tasks/tasks.module.ts src/tasks/tasks.controller.ts src/tasks/tasks.service.ts src/tasks/tasks.controller.spec.ts src/tasks/tasks.service.spec.ts src/tasks/dto/create-task.dto.ts src/tasks/dto/update-task.dto.ts
```

- [ ] **Step 3: Verificar que o diretório ficou vazio e removê-lo**

Run: `git status --porcelain src/tasks`
Expected: todos os ficheiros listados como deleted. Se `src/tasks/` ainda contiver ficheiros não rastreados, avaliar caso a caso.

- [ ] **Step 4: Type-check + testes + lint**

Run: `npm run type-check`
Expected: 0 erros (confirma que nada importava o módulo eliminado).

Run: `npm test -- --testPathIgnorePatterns`
Expected: verde (testes do tasks removidos, nenhum outro teste quebra).

Run: `npm run ci:lint`
Expected: 0 erros.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(tasks): remove orphan tasks module never registered in AppModule

The entire tasks module (controller, service, stub CRUD methods, cron/interval/
timeout handlers) was scaffold from `nest g resource` but never imported in
app.module.ts. TasksService was never instantiated by the DI container, so the
scheduled handlers never fired and the CRUD endpoints were unreachable."
```

---

### Task 2: Remover endpoint scaffold `getPremiumEcho` do AppController

**Contexto:** `getPremiumEcho` é um endpoint de demonstração que devolve o body sem tipagem (`@Body() body` é `any`), sem DTO, sem validação. Não tem propósito funcional.

**Files:**
- Modify: `src/app.controller.ts`
- Modify: `src/app.controller.spec.ts` (se testar `getPremiumEcho`)

- [ ] **Step 1: Inspecionar o spec atual**

Run: `rg -n "getPremiumEcho|premium-echo" src/app.controller.spec.ts`
Expected: identificar se há teste a remover.

- [ ] **Step 2: Remover o método e imports não usados**

Em `src/app.controller.ts`, eliminar o método `getPremiumEcho` (linhas 15-20) e, se `Body`, `UseGuards`, `JwtAuthGuard`, `PermissionGuard`, `RequirePermissions` ficarem sem uso, removê-los dos imports. O resultado deve conter apenas `getHello`.

```typescript
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): object {
    return this.appService.getHello();
  }
}
```

- [ ] **Step 3: Atualizar o spec se necessário**

Remover qualquer teste referente a `getPremiumEcho` em `src/app.controller.spec.ts`. Manter o teste de `getHello`.

- [ ] **Step 4: Verificar**

Run: `npm run type-check && npm test src/app.controller.spec.ts`
Expected: verde.

- [ ] **Step 5: Commit**

```bash
git add src/app.controller.ts src/app.controller.spec.ts
git commit -m "refactor(app): remove untyped premium-echo scaffold endpoint"
```

---

### Task 3: Remover no-ops `ip ?? undefined` / `userAgent ?? undefined` no AuthService

**Contexto:** O `AuditLogService.log` já aceita `ip?: string` e `userAgent?: string` e normaliza internamente para `null` (`ip: entry.ip ?? null`, ver `src/modules/audit/audit-log.service.ts:35-36`). As expressões `ip ?? undefined` e `userAgent ?? undefined` em `auth.service.ts` são no-ops (`string | undefined ?? undefined` → `string | undefined`). Confirmado via `rg`: **5 ocorrências** de `ip ?? undefined` (linhas 165, 242, 285, 300, 501) e **5** de `userAgent ?? undefined` (linhas 166, 243, 286, 301, 502).

**Files:**
- Modify: `src/auth/auth.service.ts` (linhas 165-166, 242-243, 285-286, 300-301, 501-502)

- [ ] **Step 1: Escrever teste que documenta o comportamento inalterado do audit**

Em `src/auth/auth.service.spec.ts` (criar se não existir), adicionar teste que verifica que `login` chama `auditLogService.log` com `ip` e `userAgent` diretamente (sem `?? undefined`). Nota: se o spec já existe e mocka `auditLogService.log`, apenas atualizar as asserções.

- [ ] **Step 2: Aplicar a substituição**

Em `src/auth/auth.service.ts`, substituir todas as ocorrências de `ip: ip ?? undefined,` por `ip,` e `userAgent: userAgent ?? undefined,` por `userAgent,` dentro de chamadas `auditLogService.log({...})`. Usar a substitution exata — há 5 ocorrências de cada.

- [ ] **Step 3: Verificar**

Run: `npm run type-check && npm test src/auth`
Expected: verde. O TypeScript confirma que `string | undefined` é compatível com `ip?: string`.

- [ ] **Step 4: Commit**

```bash
git add src/auth/auth.service.ts src/auth/auth.service.spec.ts
git commit -m "refactor(auth): remove redundant ip/userAgent nullish coalescing no-ops

AuditLogService.log already accepts string|undefined and normalizes to null
internally (audit-log.service.ts:35-36). The \`ip ?? undefined\` expressions
were identity operations on string|undefined."
```

---

### Task 4: Corrigir bug de auditoria em `RoleService.assignPermissions` (remover parâmetro `currentUserId` morto)

**Contexto:** `RoleService.assignPermissions(roleId, dto, currentUserId?: string)` tem um 3.º parâmetro que **nunca é passado** pelo controller (`role.controller.ts:131` chama `this.roleService.assignPermissions(id, dto)` — 2 args). Resultado: `currentUserId` é sempre `undefined`, o audit log regista `actorUserId: undefined` e a mensagem diz "by system". O `AuditLogService` já resolve `actorUserId` via fallback `RequestContext.getUserId() ?? null` (ALS populado pelo `RequestContextInterceptor`). Correção: remover o parâmetro morto e usar `RequestContext.getUserId()` na mensagem de log.

**Files:**
- Modify: `src/modules/rbac/services/role.service.ts:131-177`
- Modify: `src/modules/rbac/controllers/role.controller.ts:130-132`
- Modify: `src/modules/rbac/services/role.service.spec.ts:112-122`

- [ ] **Step 1: Atualizar o teste para validar o fix (TDD)**

Em `src/modules/rbac/services/role.service.spec.ts`, reestruturar o setup para capturar o spy do `AuditLogService.log` e adicionar um teste que valida o fix do bug: o service NÃO passa `actorUserId` explícito (delegando ao fallback ALS do `AuditLogService`), e executa dentro de um contexto ALS com `userId` definido.

No `beforeEach`, substituir o provider inline por um spy capturável:

```typescript
let auditLogSpy: jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  mockRbacService = { invalidateRoleCache: jest.fn() };
  auditLogSpy = jest.fn().mockResolvedValue(undefined);
  // ... mocks de DB existentes mantêm-se ...
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      RoleService,
      { provide: DatabaseService, useValue: mockDatabaseService },
      { provide: RbacService, useValue: mockRbacService },
      { provide: AuditLogService, useValue: { log: auditLogSpy } },
    ],
  }).compile();
  service = module.get<RoleService>(RoleService);
});
```

Adicionar o novo teste (e importar `RequestContext` de `@/logger/request-context`):

```typescript
it('should delegate actor to RequestContext (no explicit actorUserId in audit entry)', async () => {
  mockDb.query.roles.findFirst.mockResolvedValue({ id: 'role-1', name: 'Admin' });
  mockTx.delete.mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) });
  mockTx.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) });
  mockDb.transaction.mockImplementation((fn: any) => fn(mockTx));

  await RequestContext.run({ correlationId: 'corr-1', userId: 'user-actor' }, () =>
    service.assignPermissions('role-1', { permissionIds: ['p1', 'p2'] }),
  );

  expect(mockRbacService.invalidateRoleCache).toHaveBeenCalledWith('role-1');
  expect(auditLogSpy).toHaveBeenCalledTimes(1);
  const entry = auditLogSpy.mock.calls[0][0];
  // Fix do bug: o service NÃO passa actorUserId explícito (era sempre undefined antes).
  // O AuditLogService resolve o actor via RequestContext.getUserId() fallback.
  expect(entry).not.toHaveProperty('actorUserId');
  expect(entry.metadata).toEqual(expect.objectContaining({ total: 2 }));
});
```

- [ ] **Step 2: Verificar que o teste falha contra a implementação atual**

Run: `npm test src/modules/rbac/services/role.service.spec.ts`
Expected: FAIL — a implementação atual passa `actorUserId: currentUserId` (que é `undefined`), pelo que `entry` TEM a propriedade `actorUserId` (com valor `undefined`). A asserção `not.toHaveProperty('actorUserId')` falha, provando o bug.

- [ ] **Step 3: Modificar o service — remover `currentUserId` e usar `RequestContext`**

Em `src/modules/rbac/services/role.service.ts`:

```typescript
import { RequestContext } from '@/logger/request-context';

// ...

async assignPermissions(
  roleId: string,
  dto: AssignPermissionsDto,
): Promise<void> {
  await this.findOne(roleId);

  const before = await this.db
    .select({ permissionId: rolePermissions.permissionId })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, roleId));
  const beforeIds = before.map((r) => r.permissionId);

  const uniquePermissions = [...new Set(dto.permissionIds)];

  await this.db.transaction(async (tx) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    if (uniquePermissions.length > 0) {
      await tx.insert(rolePermissions).values(
        uniquePermissions.map((permissionId) => ({
          roleId,
          permissionId,
          granted: true,
        })),
      );
    }
  });

  await this.rbacService.invalidateRoleCache(roleId);

  const added = uniquePermissions.filter((id) => !beforeIds.includes(id));
  const removed = beforeIds.filter((id) => !uniquePermissions.includes(id));
  const actor = RequestContext.getUserId() ?? 'system';

  this.logger.log(
    `Permissions updated for role ${roleId} by ${actor}: +${added.length} added, -${removed.length} removed`,
  );

  await this.auditLogService.log({
    action: 'rbac.role.permissions_assigned',
    entityType: 'Role',
    entityId: roleId,
    metadata: { added, removed, total: uniquePermissions.length },
    // actorUserId omitido — AuditLogService resolve via RequestContext.getUserId()
  });
}
```

- [ ] **Step 4: Verificar que o teste passa**

Run: `npm test src/modules/rbac/services/role.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Confirmar que o controller já chama com 2 args (sem alteração necessária)**

Run: `rg -n "assignPermissions" src/modules/rbac/controllers/role.controller.ts`
Expected: `this.roleService.assignPermissions(id, dto);` — já correto.

- [ ] **Step 6: Type-check + testes completos**

Run: `npm run type-check && npm test`
Expected: verde.

- [ ] **Step 7: Commit**

```bash
git add src/modules/rbac/services/role.service.ts src/modules/rbac/services/role.service.spec.ts
git commit -m "fix(rbac): remove dead currentUserId param from assignPermissions

The currentUserId parameter was never passed by RoleController, so audit logs
always recorded actorUserId: undefined and the log message said 'by system'.
Remove the dead parameter and let AuditLogService resolve the actor via
RequestContext.getUserId() (AsyncLocalStorage), which is populated by the
request context interceptor. This fixes a latent RBAC audit-trail bug where
the actor of permission-assignment changes was lost."
```

---

# FASE 2 — `DrizzleExceptionFilter` global (elimina try/catch manuais)

### Task 5: Criar mapa de códigos SQLSTATE Postgres

**Files:**
- Create: `src/common/filters/drizzle-error-codes.ts`

- [ ] **Step 1: Criar o ficheiro com o mapa constante**

```typescript
import { HttpStatus } from '@nestjs/common';

export interface DrizzleErrorMapping {
  status: HttpStatus;
  error: string; // HTTP reason phrase (matches Nest default body shape), e.g. 'Conflict'
  message: string; // fallback message when the exception has no message of its own
}

/**
 * Mapa de códigos SQLSTATE do PostgreSQL para respostas HTTP.
 * Single source of truth para tradução de erros de BD.
 * `error` é a HTTP reason phrase (alinhada com o shape default do Nest:
 * `{ statusCode, message, error }`); `message` é fallback — em runtime o
 * filtro prefere a mensagem original do erro Postgres.
 * Referência: https://www.postgresql.org/docs/current/errcodes-appendix.html
 */
export const DRIZZLE_ERROR_CODES: Record<string, DrizzleErrorMapping> = {
  '23505': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'Resource already exists with the same unique value',
  },
  '23503': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'Operation violates a foreign key constraint',
  },
  '23502': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'A required field is missing (NOT NULL violation)',
  },
  '23514': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'Operation violates a check constraint',
  },
  '22P02': {
    status: HttpStatus.BAD_REQUEST,
    error: 'Bad Request',
    message: 'Invalid text representation',
  },
  '40001': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'Serialization failure — retry the operation',
  },
  '40P01': {
    status: HttpStatus.CONFLICT,
    error: 'Conflict',
    message: 'Deadlock detected — retry the operation',
  },
};
```

- [ ] **Step 2: Type-check**

Run: `npm run type-check`
Expected: 0 erros.

- [ ] **Step 3: Commit**

```bash
git add src/common/filters/drizzle-error-codes.ts
git commit -m "feat(common): add Postgres SQLSTATE to HTTP status mapping"
```

---

### Task 6: Escrever testes do `DrizzleExceptionFilter` (TDD)

**Files:**
- Create: `src/common/filters/drizzle-exception.filter.spec.ts`

- [ ] **Step 1: Escrever os testes antes da implementação**

```typescript
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { DrizzleExceptionFilter } from './drizzle-exception.filter';

describe('DrizzleExceptionFilter', () => {
  let filter: DrizzleExceptionFilter;
  let mockHost: ArgumentsHost;
  let response: { status: jest.Mock; json: jest.Mock };
  let request: { url: string; method: string };

  beforeEach(async () => {
    response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    request = { url: '/roles', method: 'POST' };

    mockHost = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as unknown as ArgumentsHost;

    const moduleRef = await Test.createTestingModule({
      providers: [DrizzleExceptionFilter, { provide: Logger, useValue: { error: jest.fn(), warn: jest.fn() } }],
    }).compile();
    filter = moduleRef.get(DrizzleExceptionFilter);
  });

  const pgError = (code: string, message = 'db error'): Error & { code: string } => {
    const err = new Error(message) as Error & { code: string };
    err.code = code;
    return err;
  };

  it('maps 23505 unique_violation to 409 Conflict with Nest-default body shape', () => {
    filter.catch(pgError('23505', 'duplicate key violates unique constraint'), mockHost);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: HttpStatus.CONFLICT,
      message: 'duplicate key violates unique constraint',
      error: 'Conflict',
    });
  });

  it('maps 23503 foreign_key_violation to 409 Conflict', () => {
    filter.catch(pgError('23503', 'fk violation'), mockHost);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: HttpStatus.CONFLICT, error: 'Conflict' }),
    );
  });

  it('maps 23502 not_null_violation to 400 Bad Request', () => {
    filter.catch(pgError('23502', 'not null'), mockHost);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: HttpStatus.BAD_REQUEST, error: 'Bad Request' }),
    );
  });

  it('rethrows HttpException unchanged (lets Nest default layer handle)', () => {
    const httpEx = new HttpException('forbidden', HttpStatus.FORBIDDEN);
    expect(() => filter.catch(httpEx, mockHost)).toThrow(httpEx);
  });

  it('returns 500 with Internal Server Error for unmapped errors and logs them', () => {
    const logger = { error: jest.fn(), warn: jest.fn() };
    filter = new DrizzleExceptionFilter(logger as unknown as Logger);
    filter.catch(pgError('99999', 'unknown'), mockHost);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, error: 'Internal Server Error' }),
    );
    expect(logger.error).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Verificar que os testes falham (filter não existe)**

Run: `npm test src/common/filters/drizzle-exception.filter.spec.ts`
Expected: FAIL — `Cannot find module './drizzle-exception.filter'`.

---

### Task 7: Implementar `DrizzleExceptionFilter`

**Files:**
- Create: `src/common/filters/drizzle-exception.filter.ts`

- [ ] **Step 1: Implementar o filtro**

```typescript
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import { DRIZZLE_ERROR_CODES } from './drizzle-error-codes';

/**
 * Traduz erros do Drizzle/Postgres (identificados pelo campo `code` SQLSTATE)
 * em respostas HTTP apropriadas. Filtro global registrado via APP_FILTER para
 * suportar injeção de Logger.
 *
 * - HttpException já existentes são re-lançadas para o layer default do Nest,
 *   preservando o comportamento de guards/filtros específicos.
 * - O body da resposta segue o shape default do Nest: `{ statusCode, message, error }`
 *   — `message` é a mensagem original do erro Postgres; `error` é a reason phrase
 *   do HTTP status. Isto preserva o contrato HTTP público (status + shape).
 */
@Catch()
export class DrizzleExceptionFilter implements ExceptionFilter {
  constructor(@Inject(Logger) private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof HttpException) {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<{ status: (code: number) => void; json: (body: unknown) => void }>();
    const request = ctx.getRequest<{ url: string; method: string }>();

    const code = (exception as { code?: string })?.code;
    const mapping = code ? DRIZZLE_ERROR_CODES[code] : undefined;

    const status = mapping?.status ?? HttpStatus.INTERNAL_SERVER_ERROR;
    const reasonPhrase = mapping?.error ?? 'Internal Server Error';
    const message =
      exception instanceof Error
        ? exception.message
        : mapping?.message ?? 'Internal server error';

    if (!mapping) {
      this.logger.error(
        `Unhandled exception: ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
        'DrizzleExceptionFilter',
      );
    } else {
      this.logger.warn(
        `DB error ${code} on ${request.method} ${request.url}: ${message}`,
        'DrizzleExceptionFilter',
      );
    }

    response.status(status).json({ statusCode: status, message, error: reasonPhrase });
  }
}
```

- [ ] **Step 2: Verificar que os testes passam**

Run: `npm test src/common/filters/drizzle-exception.filter.spec.ts`
Expected: PASS (5 testes).

- [ ] **Step 3: Commit**

```bash
git add src/common/filters/drizzle-exception.filter.ts src/common/filters/drizzle-exception.filter.spec.ts
git commit -m "feat(common): add global DrizzleExceptionFilter translating SQLSTATE to HTTP"
```

---

### Task 8: Registrar o filtro globalmente via `CommonModule` + `APP_FILTER`

**Files:**
- Create: `src/common/common.module.ts`
- Modify: `src/app.module.ts`

- [ ] **Step 1: Criar `CommonModule`**

```typescript
import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from '@/logger/logger.module';
import { DrizzleExceptionFilter } from './filters/drizzle-exception.filter';

@Global()
@Module({
  imports: [LoggerModule],
  providers: [
    {
      provide: APP_FILTER,
      useClass: DrizzleExceptionFilter,
    },
  ],
})
export class CommonModule {}
```

- [ ] **Step 2: Importar `CommonModule` no `AppModule`**

Em `src/app.module.ts`, adicionar `import { CommonModule } from './common/common.module';` e colocar `CommonModule` no topo do array `imports` (deve ser registado antes dos módulos de feature para que o filtro esteja disponível).

- [ ] **Step 3: Teste de integração — verificar que o filtro traduz erro de BD em 409**

Criar `src/common/filters/drizzle-exception.filter.e2e-spec.ts` (ou adicionar a um e2e existente) que sobe a app com `Test.createTestingModule` + supertest e simula um endpoint que lança um erro com `code: '23505'`. Confirmar resposta 409. Se a infraestrutura e2e não existir, marcar como follow-up e confiar nos testes unitários + verificação manual.

- [ ] **Step 4: Type-check + testes**

Run: `npm run type-check && npm test`
Expected: verde.

- [ ] **Step 5: Commit**

```bash
git add src/common/common.module.ts src/app.module.ts
git commit -m "feat(common): register DrizzleExceptionFilter globally via APP_FILTER"
```

---

### Task 9: Remover try/catch manual do `FeatureService` e `PermissionService`

**Contexto:** O `DrizzleExceptionFilter` agora traduz `23505`→409 e `23503`→409 no edge HTTP. Os services podem deixar os erros raw do Drizzle propagar — o filtro trata. Isto elimina D7 e D10.

**Files:**
- Modify: `src/modules/rbac/services/feature.service.ts:22-33, 94-105`
- Modify: `src/modules/rbac/services/permission.service.ts:22-33, 64-75`
- Modify: `src/modules/rbac/services/feature.service.spec.ts`
- Modify: `src/modules/rbac/services/permission.service.spec.ts`

- [ ] **Step 1: Atualizar testes do `FeatureService` (TDD — expectar erro raw em vez de ConflictException)**

Nos specs, substituir asserções `rejects.toThrow(ConflictException)` por `rejects.toMatchObject({ code: '23505' })` e `rejects.toMatchObject({ code: '23503' })`. O service passa a propagar o erro do Drizzle.

- [ ] **Step 2: Verificar que os testes falham**

Run: `npm test src/modules/rbac/services/feature.service.spec.ts`
Expected: FAIL — o service ainda lança `ConflictException`.

- [ ] **Step 3: Remover try/catch do `FeatureService`**

```typescript
async create(dto: CreateFeatureDto): Promise<Feature> {
  this.logger.debug(`Creating feature: ${dto.key}`);
  const [feature] = await this.db.insert(features).values(dto).returning();
  return feature;
}

async remove(id: string): Promise<void> {
  await this.db.delete(features).where(eq(features.id, id));
}
```

- [ ] **Step 4: Remover try/catch do `PermissionService`**

```typescript
async create(dto: CreatePermissionDto): Promise<Permission> {
  this.logger.debug(`Creating permission: ${dto.featureId}:${dto.action}`);
  const [permission] = await this.db.insert(permissions).values(dto).returning();
  return permission;
}

async remove(id: string): Promise<void> {
  await this.db.delete(permissions).where(eq(permissions.id, id));
}
```

- [ ] **Step 5: Verificar que os testes passam**

Run: `npm test src/modules/rbac/services/feature.service.spec.ts src/modules/rbac/services/permission.service.spec.ts`
Expected: PASS.

- [ ] **Step 6: Confirmar que o import de `ConflictException` pode ser removido**

Após remover os usos, se `ConflictException` não for mais referenciado nos ficheiros, removê-lo dos imports do `@nestjs/common`.

- [ ] **Step 7: Type-check + lint + testes completos**

Run: `npm run type-check && npm run ci:lint && npm test`
Expected: verde.

- [ ] **Step 8: Commit**

```bash
git add src/modules/rbac/services/feature.service.ts src/modules/rbac/services/permission.service.ts src/modules/rbac/services/feature.service.spec.ts src/modules/rbac/services/permission.service.spec.ts
git commit -m "refactor(rbac): remove manual try/catch — DrizzleExceptionFilter handles SQLSTATE

FeatureService and PermissionService no longer catch and rethrow as
ConflictException. The global DrizzleExceptionFilter (registered via APP_FILTER)
translates 23505/23503 to 409 at the HTTP edge, keeping services focused on
domain logic instead of error-code mapping."
```

---

# FASE 3 — Decorators de Controller (`@CurrentUser`, `@ClientInfo`, `@ApiRbacEndpoint`)

### Task 10: `@CurrentUser()` param decorator

**Contexto:** Elimina as 2 guardas manuais `if (!userId) throw new UnauthorizedException('User not authenticated')` em `auth.controller.ts` (D3). `req.user` é populado pelo `JwtAuthGuard`.

**Files:**
- Create: `src/common/decorators/current-user.decorator.ts`
- Create: `src/common/decorators/current-user.decorator.spec.ts`

- [ ] **Step 1: Escrever testes (TDD)**

```typescript
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { CurrentUser } from './current-user.decorator';

describe('@CurrentUser()', () => {
  const makeCtx = (user: unknown) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) } as unknown as ExecutionContext);

  it('returns the user id when present', () => {
    expect(CurrentUser(undefined, makeCtx({ id: 'u-1' }))).toBe('u-1');
  });

  it('throws UnauthorizedException when user is absent', () => {
    expect(() => CurrentUser(undefined, makeCtx(undefined))).toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when user.id is missing', () => {
    expect(() => CurrentUser(undefined, makeCtx({}))).toThrow(UnauthorizedException);
  });
});
```

- [ ] **Step 2: Verificar que falha**

Run: `npm test src/common/decorators/current-user.decorator.spec.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar**

```typescript
import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';

/**
 * Extrai o ID do usuário autenticado de `req.user`. Lança UnauthorizedException
 * se `req.user` ou `req.user.id` estiverem ausentes — substitui as guardas
 * manuais `if (!userId) throw new UnauthorizedException(...)` nos controllers.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<{ user?: { id?: string } }>();
    const userId = request.user?.id;
    if (!userId) {
      throw new UnauthorizedException('User not authenticated');
    }
    return userId;
  },
);
```

- [ ] **Step 4: Verificar que passa**

Run: `npm test src/common/decorators/current-user.decorator.spec.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/common/decorators/current-user.decorator.ts src/common/decorators/current-user.decorator.spec.ts
git commit -m "feat(common): add @CurrentUser() param decorator with auth guard"
```

---

### Task 11: `@ClientInfo()` param decorator

**Contexto:** Elimina as 3 duplicações de `const ip = req.ip ?? req.socket?.remoteAddress` e 3 de `req.get('user-agent')` em `auth.controller.ts` (D1, D2).

**Files:**
- Create: `src/common/decorators/client-info.decorator.ts`
- Create: `src/common/decorators/client-info.decorator.spec.ts`

- [ ] **Step 1: Escrever testes (TDD)**

```typescript
import { ExecutionContext } from '@nestjs/common';
import { ClientInfo, ClientContext } from './client-info.decorator';

describe('@ClientInfo()', () => {
  const makeCtx = (req: Partial<{ ip: string; socket: { remoteAddress?: string }; headers: Record<string, string> }>) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          ip: req.ip,
          socket: req.socket,
          get: (name: string) => req.headers[name.toLowerCase()],
        }),
      }),
    } as unknown as ExecutionContext);

  it('extracts ip and user-agent from request', () => {
    const ctx = makeCtx({ ip: '1.2.3.4', headers: { 'user-agent': 'curl/8' } });
    expect(ClientInfo(undefined, ctx)).toEqual<ClientContext>({ ip: '1.2.3.4', userAgent: 'curl/8' });
  });

  it('falls back to socket.remoteAddress when ip is undefined', () => {
    const ctx = makeCtx({ socket: { remoteAddress: '5.6.7.8' }, headers: {} });
    expect(ClientInfo(undefined, ctx).ip).toBe('5.6.7.8');
  });

  it('returns undefined for missing user-agent', () => {
    const ctx = makeCtx({ ip: '1.2.3.4', headers: {} });
    expect(ClientInfo(undefined, ctx).userAgent).toBeUndefined();
  });
});
```

- [ ] **Step 2: Verificar que falha**

Run: `npm test src/common/decorators/client-info.decorator.spec.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar**

```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface ClientContext {
  ip: string | undefined;
  userAgent: string | undefined;
}

/**
 * Extrai `{ ip, userAgent }` do Request Express, com fallback para
 * `socket.remoteAddress` (útil atrás de proxy sem `trust proxy` configurado).
 * Substitui a extração manual repetida em auth.controller.
 */
export const ClientInfo = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ClientContext => {
    const req = ctx.switchToHttp().getRequest<{
      ip?: string;
      socket?: { remoteAddress?: string };
      get: (name: string) => string | undefined;
    }>();
    return {
      ip: req.ip ?? req.socket?.remoteAddress,
      userAgent: req.get('user-agent'),
    };
  },
);
```

- [ ] **Step 4: Verificar que passa**

Run: `npm test src/common/decorators/client-info.decorator.spec.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/common/decorators/client-info.decorator.ts src/common/decorators/client-info.decorator.spec.ts
git commit -m "feat(common): add @ClientInfo() param decorator extracting ip and userAgent"
```

---

### Task 12: Refatorar `AuthController` para usar os decorators

**Files:**
- Modify: `src/auth/auth.controller.ts`

- [ ] **Step 1: Substituir extração manual e guardas pelos decorators**

```typescript
import {
  Body, Controller, Post, HttpCode, HttpStatus, UseGuards,
} from '@nestjs/common';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse,
  ApiBadRequestResponse, ApiUnauthorizedResponse, ApiForbiddenResponse, ApiNoContentResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from './strategy/jwt-auth.guard';
import { PermissionGuard, RequirePermissions } from '@/common/guards/permission.guard';
import { Auditable } from '@/modules/audit/decorators/auditable.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ClientInfo, ClientContext } from '@/common/decorators/client-info.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'User login', description: 'Authenticates a user and returns access and refresh tokens.' })
  @ApiOkResponse({ description: 'Login successful, returns access_token and refresh_token' })
  @ApiBadRequestResponse({ description: 'Invalid email or password' })
  async login(@Body() dto: LoginDto, @ClientInfo() client: ClientContext) {
    return this.authService.login(dto, client.ip, client.userAgent);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ auth: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Refresh access token', description: 'Exchanges a valid refresh token for new access and refresh tokens.' })
  @ApiOkResponse({ description: 'New access_token and refresh_token' })
  @ApiBadRequestResponse({ description: 'Invalid or expired refresh token' })
  async refresh(@Body() dto: RefreshDto, @ClientInfo() client: ClientContext) {
    return this.authService.refresh(dto, client.ip, client.userAgent);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout', description: 'Revokes the provided refresh token, invalidating the current session.' })
  @ApiNoContentResponse({ description: 'Session revoked successfully' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async logout(@Body() dto: RefreshDto, @CurrentUser() userId: string) {
    await this.authService.logout(userId, dto.refresh_token);
  }

  @Post('register')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  @ApiTags('auth', 'Users')
  @ApiOperation({ summary: 'Create user (admin only)', description: 'Registers a new user. Requires users:create permission.' })
  @ApiCreatedResponse({ description: 'User created successfully' })
  @ApiBadRequestResponse({ description: 'Invalid request body or validation error' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'User lacks users:create permission' })
  @RequirePermissions('users:create')
  @Auditable('user.create', 'User', { entityIdFromResult: 'userId' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password', description: 'Changes the password of the authenticated user.' })
  @ApiOkResponse({ description: 'Password changed successfully' })
  @ApiBadRequestResponse({ description: 'Invalid password format' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @Auditable('user.change_password', 'User', { entityIdFromResult: 'userId' })
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() userId: string,
    @ClientInfo() client: ClientContext,
  ) {
    return this.authService.changePassword(userId, dto.currentPassword, dto.newPassword, client.ip, client.userAgent);
  }
}
```

- [ ] **Step 2: Remover imports não usados**

Após a substituição, `UnauthorizedException`, `Request` de `express` já não são usados — removê-los dos imports.

- [ ] **Step 3: Atualizar/atualizar spec do controller**

Se `auth.controller.spec.ts` existir, garantir que os mocks de `req.user` e `req.ip`/`req.get` estão em vigor. Caso contrário, criar spec mínimo que verifica que `login` chama `authService.login` com ip e userAgent extraídos via decorator.

- [ ] **Step 4: Type-check + testes**

Run: `npm run type-check && npm test src/auth`
Expected: verde.

- [ ] **Step 5: Commit**

```bash
git add src/auth/auth.controller.ts
git commit -m "refactor(auth): use @CurrentUser and @ClientInfo decorators in AuthController

Removes 3x duplicated IP/User-Agent extraction and 2x manual
UnauthorizedException guards. Controller methods now declare their
dependencies via param decorators."
```

---

### Task 13: `@ApiRbacEndpoint()` decorator compositor Swagger (template — aplicar a RoleController)

**Contexto:** Os 3 controllers RBAC repetem `@ApiUnauthorizedResponse({ description: 'Authentication required' })` e `@ApiForbiddenResponse({ description: 'User lacks ... permission' })` em cada roota (45 ocorrências no total). O compositor junta `@RequirePermissions` + respostas Swagger padrão num único decorator.

**Files:**
- Create: `src/common/decorators/api-rbac-endpoint.decorator.ts`
- Create: `src/common/decorators/api-rbac-endpoint.decorator.spec.ts`
- Modify: `src/modules/rbac/controllers/role.controller.ts` (aplicar como template)

- [ ] **Step 1: Escrever testes (TDD) — verificar que os metadados de permissão são aplicados**

```typescript
import 'reflect-metadata';
import { ApiRbacEndpoint } from './api-rbac-endpoint.decorator';
import { PERMISSION_KEY } from '@/common/guards/permission.guard';

class FakeController {
  @ApiRbacEndpoint({ permission: 'rbac:create' })
  create() {}
}

describe('@ApiRbacEndpoint', () => {
  it('records the required permission in metadata via PERMISSION_KEY', () => {
    const perms = Reflect.getMetadata(PERMISSION_KEY, FakeController.prototype.create);
    expect(perms).toEqual(['rbac:create']);
  });

  // Nota: a aplicação dos decorators Api*Response do @nestjs/swagger é validada
  // via smoke test do schema OpenAPI gerado (Task 14 Step 4), não por reflexão
  // direta sobre a metadata key interna 'swagger/apiResponse' (frágil e não
  // faz parte da API pública do @nestjs/swagger).
});
```

- [ ] **Step 2: Verificar que falha**

Run: `npm test src/common/decorators/api-rbac-endpoint.decorator.spec.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar o compositor**

```typescript
import { applyDecorators } from '@nestjs/common';
import {
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import { RequirePermissions } from '@/common/guards/permission.guard';

export interface ApiRbacEndpointOptions {
  permission: string;
  badRequest?: boolean;
  notFound?: string;
  conflict?: string;
}

/**
 * Compõe @RequirePermissions com as respostas Swagger padrão para endpoints RBAC.
 * Reduz ~15 decorators repetidos por controller para 1 por rota.
 */
export function ApiRbacEndpoint(options: ApiRbacEndpointOptions): MethodDecorator {
  const { permission, badRequest, notFound, conflict } = options;
  const decorators: MethodDecorator[] = [
    RequirePermissions(permission),
    ApiUnauthorizedResponse({ description: 'Authentication required' }),
    ApiForbiddenResponse({ description: `User lacks ${permission} permission` }),
  ];
  if (badRequest) decorators.push(ApiBadRequestResponse({ description: badRequest }));
  if (notFound) decorators.push(ApiNotFoundResponse({ description: notFound }));
  if (conflict) decorators.push(ApiConflictResponse({ description: conflict }));
  return applyDecorators(...decorators);
}
```

- [ ] **Step 4: Verificar que o teste passa**

Run: `npm test src/common/decorators/api-rbac-endpoint.decorator.spec.ts`
Expected: PASS.

- [ ] **Step 5: Aplicar ao `RoleController` (template)**

Substituir cada bloco `@RequirePermissions(...) + @ApiUnauthorizedResponse + @ApiForbiddenResponse` por `@ApiRbacEndpoint({ permission: 'rbac:...', ... })`. Exemplo para `create`:

```typescript
@Post()
@ApiRbacEndpoint({ permission: 'rbac:create', badRequest: 'Invalid request body', conflict: 'Role name already exists' })
@Auditable('role.create', 'Role')
@ApiOperation({ summary: 'Create a new role', description: 'Creates a new role. Requires rbac:create permission.' })
@ApiCreatedResponse({ description: 'Role created successfully', type: RoleResponseDto })
create(@Body() dto: CreateRoleDto) {
  return this.roleService.create(dto);
}
```

- [ ] **Step 6: Type-check + testes (após aplicar ao RoleController)**

Run: `npm run type-check && npm test src/modules/rbac`
Expected: verde.

- [ ] **Step 7: Commit**

```bash
git add src/common/decorators/api-rbac-endpoint.decorator.ts src/common/decorators/api-rbac-endpoint.decorator.spec.ts src/modules/rbac/controllers/role.controller.ts
git commit -m "refactor(rbac): compose Swagger + permission decorators via @ApiRbacEndpoint in RoleController

Replaces ~18 duplicated ApiUnauthorized/ApiForbidden/Api* response decorators
in RoleController with a single compositor that also applies @RequirePermissions."
```

---

### Task 14: Aplicar `@ApiRbacEndpoint` ao `FeatureController` e `PermissionController`

**Contexto:** Replicar a substituição da Task 13 nos restantes 2 controllers RBAC (~26 decorators removidos no total). Tarefa mecânica — mesma transformação da Task 13 Step 5.

**Files:**
- Modify: `src/modules/rbac/controllers/feature.controller.ts`
- Modify: `src/modules/rbac/controllers/permission.controller.ts`

- [ ] **Step 1: Aplicar `@ApiRbacEndpoint` ao `FeatureController`**

Substituir cada bloco `@RequirePermissions(...) + @ApiUnauthorizedResponse + @ApiForbiddenResponse` (e os `@ApiBadRequestResponse`/`@ApiNotFoundResponse`/`@ApiConflictResponse` aplicáveis) por `@ApiRbacEndpoint({ permission: 'rbac:...', badRequest?, notFound?, conflict? })`. Manter `@ApiOperation`, `@ApiCreatedResponse`/`@ApiOkResponse`/`@ApiNoContentResponse` (respostas de sucesso não são cobertas pelo compositor).

- [ ] **Step 2: Aplicar `@ApiRbacEndpoint` ao `PermissionController`**

Idem. Note que `PermissionController` usa `@ApiResponse` genérico em vez de `@ApiBadRequestResponse` etc. — converter para a forma específica alinhada com o compositor.

- [ ] **Step 3: Type-check + lint + testes**

Run: `npm run type-check && npm run ci:lint && npm test`
Expected: verde.

- [ ] **Step 4: Verificar schema OpenAPI inalterado (smoke check)**

Run: `npm run dev` e abrir `http://localhost:3000/api/docs` — confirmar que as respostas 401/403/409 para endpoints roles/features/permissions permanecem documentadas. Alternativamente, gerar o JSON via `SwaggerModule.createDocument` num script e diffar contra a versão pré-refactor (se houver baseline).

- [ ] **Step 5: Commit**

```bash
git add src/modules/rbac/controllers/feature.controller.ts src/modules/rbac/controllers/permission.controller.ts
git commit -m "refactor(rbac): apply @ApiRbacEndpoint to Feature and Permission controllers

Completes the replacement of ~45 duplicated Swagger response decorators across
all three RBAC controllers with the @ApiRbacEndpoint compositor."
```

---

### Task 15: Verificação final — type-check, lint, testes, build

- [ ] **Step 1: Type-check**

Run: `npm run type-check`
Expected: 0 erros.

- [ ] **Step 2: Lint + format check**

Run: `npm run ci:lint`
Expected: 0 erros.

- [ ] **Step 3: Testes com cobertura**

Run: `npm run ci:test`
Expected: verde, cobertura dos novos ficheiros `src/common/filters/*` e `src/common/decorators/*` ≥ 90%.

- [ ] **Step 4: Build de produção**

Run: `npm run build`
Expected: sucesso, `dist/` gerado.

- [ ] **Step 5: Smoke test manual (opcional mas recomendado)**

Run: `npm run dev` e exercitar `/auth/login`, `/auth/refresh`, `/auth/change-password`, `/roles` (CRUD), `/permissions` (CRUD), `/features` (CRUD). Verificar que:
- erros de duplicate key devolvem 409 (via `DrizzleExceptionFilter`)
- audit logs em `/roles/:id/permissions` registam o actor correto (não "system")
- `@CurrentUser` lança 401 se token ausente

- [ ] **Step 6: Commit final de estabilização (se houver ajustes)**

```bash
git commit --allow-empty -m "chore: technical-debt refactor phase 1-3 complete

- Removed orphan tasks module, premium-echo scaffold, redundant no-ops
- Added global DrizzleExceptionFilter (SQLSTATE -> HTTP)
- Added @CurrentUser, @ClientInfo, @ApiRbacEndpoint decorators
- Fixed RBAC audit-trail bug in assignPermissions (actor now from RequestContext)
Repository layer (services<->Drizzle decoupling) tracked separately."
```

---

## Fora do Scope — Plano Separado: Camada de Repository

Os itens **D5** (acessor `db()`), **D6** (logger manual), **D8** (revogação de sessões), **A3-A6** (services acoplados ao Drizzle) exigem introduzir ports & adapters (`RoleRepository`, `PermissionRepository`, `FeatureRepository`, `UserRepository`, `SessionRepository`, `WebhookEndpointRepository`) com interfaces de domínio e implementações Drizzle em `infrastructure/`. Isto é uma refatoração arquitetónica que:

- Toca 9 services + `webhook.producer/processor` + `tenant-database.service`
- Requer definir entidades de domínio vs. schemas Drizzle (atualmente fundidos)
- Deve ser planeada por **contexto limitado** (rbac, auth/sessions, users, webhooks) — cada um produz software testável isoladamente
- Recomenda-se brainstorming prévio (superpowers:brainstorming) para validar a estratégia de ports (interfaces puras vs. abstract classes) e o padrão de Unit-of-Work para transações multi-repositório

**Próximo passo recomendado:** Após merge das Fases 1-3, correr `/brainstorming repository-layer-refactor` para gerar o spec, depois `/writing-plans` por contexto limitado.

---

## Riscos & Mitigações

| Risco | Mitigação |
|---|---|
| `DrizzleExceptionFilter` captura erros que outros filtros deveriam tratar | Filtro re-lança `HttpException` (passo 7) — guards/filtros específicos continuam a funcionar |
| Remoção de try/catch muda contrato de erro do service (raw pg error em vez de ConflictException) | Filtro traduz no edge HTTP; specs atualizados em Task 9; **status HTTP e shape do body preservados** (`{ statusCode, message, error }` = default Nest). O **texto da `message`** passa a ser a mensagem original do Postgres (era customizada no service, e.g. `Permission "X" for this feature already exists` → `duplicate key value violates unique constraint "..."`) — mudança de detail aceitável e auditável no smoke test |
| `@CurrentUser` lança dentro de param decorator — comportamento em e2e | Validado por teste unitário; Nest propaga a exceção do decorator corretamente (documentado) |
| `@ApiRbacEndpoint` pode omitir metadados Swagger extras | Teste verifica metadata 401/403; comparar OpenAPI gerada antes/depois no smoke test |
| Eliminar `tasks` pode quebrar imports de teste e2e | Step 1 da Task 1 confirma com `rg` que nada referencia o módulo |

## Test Plan (checklist de aceitação)

- [ ] `npm test` verde
- [ ] `npm run type-check` sem erros
- [ ] `npm run ci:lint` sem erros
- [ ] `npm run build` sucesso
- [ ] Módulo `tasks` eliminado — `rg TasksModule src` vazio
- [ ] `DrizzleExceptionFilter` traduz 23505/23503/23502 corretamente (testes unitários)
- [ ] `FeatureService`/`PermissionService` sem try/catch de erro de BD
- [ ] `AuthController` sem extração manual de IP/UA nem guardas `UnauthorizedException`
- [ ] `RoleService.assignPermissions` sem parâmetro `currentUserId`; audit log captura actor via ALS
- [ ] Controllers RBAC usam `@ApiRbacEndpoint`; OpenAPI mantém respostas 401/403/409
- [ ] Nenhum endpoint HTTP público removido (exceto `getPremiumEcho` scaffold)
