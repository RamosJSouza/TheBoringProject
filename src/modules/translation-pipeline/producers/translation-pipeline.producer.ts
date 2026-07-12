import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TRANSLATION_QUEUE, TRANSLATE_APP_JOB } from '../translation-pipeline.constants';
import type { TranslateAppJobData } from '../types/translation-job.types';

@Injectable()
export class TranslationPipelineProducer {
  private readonly logger = new Logger(TranslationPipelineProducer.name);

  constructor(@InjectQueue(TRANSLATION_QUEUE) private readonly queue: Queue) {}

  async enqueueTranslateJob(data: TranslateAppJobData): Promise<void> {
    await this.queue.add(TRANSLATE_APP_JOB, data, {
      attempts: 1,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    });
    this.logger.log(`Enqueued translation job for workspace app ${data.workspaceAppId}`);
  }
}
