import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RequestContext } from '@/logger/request-context';
import { TRANSLATION_QUEUE, TRANSLATE_APP_JOB } from '../translation-pipeline.constants';
import type { TranslateAppJobData } from '../types/translation-job.types';
import { TranslationPipelineService } from '../services/translation-pipeline.service';

@Processor(TRANSLATION_QUEUE)
export class TranslationPipelineProcessor extends WorkerHost {
  private readonly logger = new Logger(TranslationPipelineProcessor.name);

  constructor(@Inject(TranslationPipelineService) private readonly pipeline: TranslationPipelineService) {
    super();
  }

  async process(job: Job<TranslateAppJobData>): Promise<void> {
    if (job.name !== TRANSLATE_APP_JOB) return;
    const { workspaceAppId, organizationId, correlationId } = job.data;

    await RequestContext.run(
      {
        correlationId: correlationId ?? job.id ?? 'no-correlation',
        organizationId,
      },
      async () => {
        this.logger.log(`Translation job started for ${workspaceAppId}`);
        await job.updateProgress({ stage: 'translating', percent: 0 });
        await this.pipeline.run(workspaceAppId, organizationId);
        await job.updateProgress({ stage: 'completed', percent: 100 });
        this.logger.log(`Translation job completed for ${workspaceAppId}`);
      },
    );
  }
}
