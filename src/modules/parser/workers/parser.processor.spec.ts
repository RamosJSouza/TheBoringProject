import { Readable } from 'stream';
import { ParserProcessor } from './parser.processor';
import { ExcelExtractorService } from '../services/excel-extractor.service';
import { DependencyGraphService } from '../services/dependency-graph.service';
import { ParserPersistenceService } from '../services/parser-persistence.service';
import type { IFileStorage } from '../ports/file-storage.port';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job } from 'bullmq';
import type { ParseSpreadsheetJobData } from '../types/parser-job.types';

describe('ParserProcessor tenant S3 key', () => {
  function buildProcessor(overrides: {
    persistence?: Partial<ParserPersistenceService>;
    fileStorage?: Partial<IFileStorage>;
  }) {
    const fileStorage = {
      downloadStream: jest.fn(async () => Readable.from([])),
      ...overrides.fileStorage,
    } as unknown as IFileStorage;
    const excelExtractor = {
      extract: jest.fn(async () => ({
        metadata: { originalFilename: 'f.xlsx', sheetNames: ['S'], namedRanges: {}, truncated: false },
        dataModel: { inferredTables: [] },
        rawFormulas: [],
      })),
    } as unknown as ExcelExtractorService;
    const dependencyGraph = {
      buildFormulaEntries: jest.fn(async () => []),
    } as unknown as DependencyGraphService;
    const persistence = {
      markProcessing: jest.fn(async () => undefined),
      findOneForTenant: jest.fn(async () => ({
        s3Key: 'org-1/uploads/file.xlsx',
      })),
      saveSchema: jest.fn(async () => undefined),
      markFailed: jest.fn(async () => undefined),
      ...overrides.persistence,
    } as unknown as ParserPersistenceService;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    return {
      processor: new ParserProcessor(fileStorage, excelExtractor, dependencyGraph, persistence, emitter),
      fileStorage,
      persistence,
    };
  }

  function job(data: Partial<ParseSpreadsheetJobData> = {}): Job<ParseSpreadsheetJobData> {
    return {
      name: 'parse-spreadsheet',
      id: 'job-1',
      data: {
        workspaceAppId: 'app-1',
        organizationId: 'org-1',
        originalFilename: 'f.xlsx',
        ...data,
      },
      updateProgress: jest.fn(async () => undefined),
    } as unknown as Job<ParseSpreadsheetJobData>;
  }

  it('downloads using s3Key from DB under tenant, not job payload', async () => {
    const { processor, fileStorage, persistence } = buildProcessor({});
    await processor.process(job());
    expect(persistence.findOneForTenant).toHaveBeenCalledWith('app-1', 'org-1');
    expect(fileStorage.downloadStream).toHaveBeenCalledWith('org-1/uploads/file.xlsx');
  });

  it('fails when stored key does not match organization prefix', async () => {
    const { processor, persistence, fileStorage } = buildProcessor({
      persistence: {
        findOneForTenant: jest.fn(async () => ({ s3Key: 'other-org/file.xlsx' })) as never,
      },
    });
    await expect(processor.process(job())).rejects.toThrow(/tenant organization/);
    expect(fileStorage.downloadStream).not.toHaveBeenCalled();
    expect(persistence.markFailed).toHaveBeenCalledWith(
      'app-1',
      'org-1',
      expect.stringContaining('tenant organization'),
    );
  });

  it('sanitizes S3 errors before persisting client message', async () => {
    const { processor, persistence } = buildProcessor({
      fileStorage: {
        downloadStream: jest.fn(async () => {
          throw new Error('S3 AccessDenied for bucket secret-bucket');
        }),
      },
    });
    await expect(processor.process(job())).rejects.toThrow(/S3 AccessDenied/);
    expect(persistence.markFailed).toHaveBeenCalledWith('app-1', 'org-1', 'Failed to process uploaded spreadsheet');
  });
});
