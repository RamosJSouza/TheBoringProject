import { Module } from '@nestjs/common';
import { FILE_STORAGE } from './ports/file-storage.port';
import { S3FileStorageAdapter } from './adapters/s3-file-storage.adapter';
import { ExcelExtractorService } from './services/excel-extractor.service';
import { DependencyGraphService } from './services/dependency-graph.service';
import { ParserPersistenceService } from './services/parser-persistence.service';
import { ParserController } from './parser.controller';
import { ParserUploadInterceptor } from './interceptors/parser-upload.interceptor';

@Module({
  controllers: [ParserController],
  providers: [
    { provide: FILE_STORAGE, useClass: S3FileStorageAdapter },
    ExcelExtractorService,
    DependencyGraphService,
    ParserPersistenceService,
    ParserUploadInterceptor,
  ],
  exports: [FILE_STORAGE, ExcelExtractorService, DependencyGraphService, ParserPersistenceService],
})
export class ParserModule {}
