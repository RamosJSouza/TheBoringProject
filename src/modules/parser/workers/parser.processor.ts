import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RequestContext } from '@/logger/request-context';
import { createDomainEvent } from '@/common/events/domain-event.types';
import { PARSER_QUEUE, PARSE_SPREADSHEET_JOB, PARSER_SCHEMA_READY_EVENT } from '../parser.constants';
import type { ParseSpreadsheetJobData } from '../types/parser-job.types';
import { FILE_STORAGE, type IFileStorage } from '../ports/file-storage.port';
import { ExcelExtractorService } from '../services/excel-extractor.service';
import { DependencyGraphService } from '../services/dependency-graph.service';
import { ParserPersistenceService } from '../services/parser-persistence.service';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function clientFacingParseError(message: string): string {
  const leaksInfraDetail =
    message.includes('S3') || message.includes('AWS') || message.includes('stream');
  return leaksInfraDetail ? 'Failed to process uploaded spreadsheet' : message;
}

@Processor(PARSER_QUEUE)
export class ParserProcessor extends WorkerHost {
  private readonly logger = new Logger(ParserProcessor.name);

  constructor(
    @Inject(FILE_STORAGE) private readonly fileStorage: IFileStorage,
    private readonly excelExtractor: ExcelExtractorService,
    private readonly dependencyGraph: DependencyGraphService,
    private readonly persistence: ParserPersistenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job<ParseSpreadsheetJobData>): Promise<void> {
    if (job.name !== PARSE_SPREADSHEET_JOB) return;

    const { organizationId, correlationId } = job.data;

    await RequestContext.run(
      {
        correlationId: correlationId ?? job.id ?? 'no-correlation',
        organizationId,
      },
      () => this.runParse(job),
    );
  }

  private async runParse(job: Job<ParseSpreadsheetJobData>): Promise<void> {
    const { workspaceAppId, organizationId, originalFilename, correlationId } = job.data;

    this.logger.log(`Parse started for workspace app ${workspaceAppId}`);

    try {
      await this.persistence.markProcessing(workspaceAppId, organizationId);
      await job.updateProgress({ stage: 'processing', percent: 0 });

      const app = await this.persistence.findOneForTenant(workspaceAppId, organizationId);
      const { s3Key } = app;
      if (!s3Key.startsWith(`${organizationId}/`)) {
        throw new Error('Stored object key does not match tenant organization');
      }

      const stream = await this.fileStorage.downloadStream(s3Key);
      try {
        stream.on('error', (err) => this.logger.warn(`S3 stream error for ${s3Key}: ${err.message}`));

        const extracted = await this.excelExtractor.extract(stream, originalFilename, async (sheetIndex) => {
          await job.updateProgress({ stage: 'extracting', sheetIndex });
        });
        await job.updateProgress({ stage: 'dependency-graph', percent: 50 });

        const formulas = await this.dependencyGraph.buildFormulaEntries(
          extracted.rawFormulas,
          extracted.metadata.namedRanges,
        );

        const schema: ApplicationSchema = {
          metadata: extracted.metadata,
          dataModel: extracted.dataModel,
          businessLogic: { formulas },
        };

        await this.persistence.saveSchema(workspaceAppId, organizationId, schema);
        await job.updateProgress({ stage: 'completed', percent: 100 });

        this.eventEmitter.emit(
          PARSER_SCHEMA_READY_EVENT,
          createDomainEvent({
            event: PARSER_SCHEMA_READY_EVENT,
            organizationId,
            data: { workspaceAppId, originalFilename },
            correlationId: correlationId ?? job.id,
          }),
        );

        this.logger.log(`Parse completed for workspace app ${workspaceAppId}`);
      } finally {
        stream.destroy();
      }
    } catch (err) {
      const message = errorMessage(err);
      this.logger.error(`Parse failed for workspace app ${workspaceAppId}: ${message}`);
      await this.persistence.markFailed(workspaceAppId, organizationId, clientFacingParseError(message));
      throw err;
    }
  }
}
