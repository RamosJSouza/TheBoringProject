import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  ServiceUnavailableException,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { createReadStream } from 'fs';
import { JwtAuthGuard } from '@/auth/strategy/jwt-auth.guard';
import { TenantGuard } from '@/tenant/tenant.guard';
import { RequireTenant } from '@/tenant/require-tenant.decorator';
import { RequestContext } from '@/logger/request-context';
import { Auditable } from '@/modules/audit/decorators/auditable.decorator';
import { FILE_STORAGE, IFileStorage } from './ports/file-storage.port';
import { ParserPersistenceService } from './services/parser-persistence.service';
import { ParserProducer } from './producers/parser.producer';
import type { WorkspaceApp } from '@/database/schema/workspace-apps.schema';
import { UploadWorkspaceAppResponseDto, WorkspaceAppResponseDto } from './dto/workspace-app.dto';
import { ParserUploadInterceptor } from './interceptors/parser-upload.interceptor';
import { MulterExceptionFilter, removeTempFile } from './filters/multer-exception.filter';

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

@ApiTags('Workspace Apps')
@ApiBearerAuth()
@Controller('workspace-apps')
@UseGuards(JwtAuthGuard, TenantGuard)
@RequireTenant()
@UseFilters(MulterExceptionFilter)
export class ParserController {
  private readonly logger = new Logger(ParserController.name);

  constructor(
    @Inject(FILE_STORAGE) private readonly fileStorage: IFileStorage,
    private readonly persistence: ParserPersistenceService,
    @Optional() private readonly producer?: ParserProducer,
  ) {}

  @Post('upload')
  @UseInterceptors(ParserUploadInterceptor)
  @HttpCode(HttpStatus.ACCEPTED)
  @Auditable('workspace_app.upload', 'workspace_app', { entityIdFromResult: 'id' })
  @ApiOperation({
    summary: 'Upload spreadsheet for parsing',
    description:
      'Accepts a multipart `.xlsx` file, stores it in S3, creates a workspace_apps row, and enqueues the parse job. ' +
      'When parsing completes, the translation pipeline is triggered automatically via `parser.schema.ready`. ' +
      'Requires a JWT whose user is linked to an organization (tenant).',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Excel workbook (.xlsx only)',
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Spreadsheet file (application/vnd.openxmlformats-officedocument.spreadsheetml.sheet)',
        },
      },
    },
  })
  @ApiAcceptedResponse({
    description: 'File accepted and parse job enqueued',
    type: UploadWorkspaceAppResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Missing file, unsupported MIME type, or file too large' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Tenant context required (user must belong to an organization)' })
  @ApiServiceUnavailableResponse({ description: 'Queue unavailable to process the file' })
  async upload(@UploadedFile() file: Express.Multer.File | undefined): Promise<UploadWorkspaceAppResponseDto> {
    if (!file?.path) {
      throw new BadRequestException(file ? 'Uploaded file has no readable body' : 'File is required');
    }

    const tempPath = file.path;
    try {
      const organizationId = this.requireOrganizationId();
      const bucket = this.fileStorage.getBucket();
      const s3Key = this.fileStorage.buildKey(organizationId);
      const correlationId = RequestContext.getCorrelationId();

      const { id } = await this.persistence.createPendingApp({
        organizationId,
        originalFilename: file.originalname,
        s3Bucket: bucket,
        s3Key,
        correlationId,
        createdById: RequestContext.getUserId(),
      });

      try {
        await this.fileStorage.uploadStream(s3Key, createReadStream(tempPath), file.mimetype);
      } catch (err) {
        this.logger.error(`S3 upload failed for ${id}: ${errorMessage(err)}`);
        await this.persistence.markFailed(id, organizationId, 'Failed to store uploaded spreadsheet');
        throw err;
      }

      const producer = this.producer;
      if (!producer) {
        await this.rejectQueueUnavailable(
          id,
          organizationId,
          `Parse queue unavailable for ${id}; file stored at s3://${bucket}/${s3Key}`,
        );
      }

      try {
        await producer.enqueueParseJob({
          workspaceAppId: id,
          organizationId,
          originalFilename: file.originalname,
          correlationId,
        });
      } catch (err) {
        await this.rejectQueueUnavailable(
          id,
          organizationId,
          `Failed to enqueue parse job for ${id}: ${errorMessage(err)}. File stored at s3://${bucket}/${s3Key}`,
        );
      }

      return { id, status: 'pending', originalFilename: file.originalname, s3Key };
    } finally {
      await removeTempFile(tempPath, (message) => this.logger.warn(message));
    }
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get workspace app by ID',
    description:
      'Returns the tenant-scoped workspace app, including parse status (`status` / `schemaAst`) and ' +
      'AI translation status (`translationStatus` / `generatedSchema` / `generatedFunctions`).',
  })
  @ApiParam({
    name: 'id',
    description: 'Workspace app UUID',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @ApiOkResponse({ description: 'Workspace app found', type: WorkspaceAppResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Tenant context required' })
  @ApiNotFoundResponse({ description: 'Workspace app not found for this tenant' })
  @ApiBadRequestResponse({ description: 'Invalid UUID' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<WorkspaceApp> {
    return this.persistence.findOneForTenant(id, this.requireOrganizationId());
  }

  private requireOrganizationId(): string {
    const organizationId = RequestContext.getOrganizationId();
    if (!organizationId) {
      throw new ForbiddenException('Tenant organization is required');
    }
    return organizationId;
  }

  private async rejectQueueUnavailable(id: string, organizationId: string, detail: string): Promise<never> {
    this.logger.error(detail);
    await this.persistence.markFailed(id, organizationId, 'Queue unavailable to process the file');
    throw new ServiceUnavailableException('Queue unavailable to process the file');
  }
}
