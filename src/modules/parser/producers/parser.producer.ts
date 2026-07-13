import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PARSER_QUEUE, PARSE_SPREADSHEET_JOB } from '../parser.constants';
import type { ParseSpreadsheetJobData } from '../types/parser-job.types';

@Injectable()
export class ParserProducer {
  private readonly logger = new Logger(ParserProducer.name);

  constructor(@InjectQueue(PARSER_QUEUE) private readonly queue: Queue) {}

  async enqueueParseJob(data: ParseSpreadsheetJobData): Promise<void> {
    await this.queue.add(PARSE_SPREADSHEET_JOB, data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    });
    this.logger.log(`Enqueued parse job for workspace app ${data.workspaceAppId}`);
  }
}
