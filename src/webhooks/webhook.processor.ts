import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { createHmac } from 'crypto';
import axios from 'axios';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '@/database/database.service';
import { webhookDeliveries } from '@/database/schema/webhook-deliveries.schema';
import { WEBHOOK_QUEUE, WEBHOOK_DELIVER_JOB } from './webhooks.constants';

interface DeliverJobData {
  deliveryId: string;
  endpointUrl: string;
  secret: string;
  event: string;
  data: Record<string, unknown>;
  timestamp: string;
  correlationId?: string;
}

function truncateBody(value: unknown, max = 500): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function failureDetails(err: unknown): { statusCode?: number; responseBody: string; message: string } {
  if (axios.isAxiosError(err)) {
    return {
      statusCode: err.response?.status,
      responseBody: truncateBody(err.response?.data ?? err.message),
      message: err.message,
    };
  }
  const message = err instanceof Error ? err.message : 'Unknown error';
  return { responseBody: truncateBody(message), message };
}

@Processor(WEBHOOK_QUEUE)
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(private readonly dbService: DatabaseService) {
    super();
  }

  async process(job: Job<DeliverJobData>): Promise<void> {
    if (job.name !== WEBHOOK_DELIVER_JOB) return;

    const { deliveryId, endpointUrl, secret, event, data, timestamp, correlationId } = job.data;
    const body = JSON.stringify(data);
    const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    const attempts = job.attemptsMade + 1;

    try {
      const response = await axios.post(endpointUrl, data, {
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Event': event,
          'X-Webhook-Signature': `sha256=${signature}`,
          'X-Webhook-Timestamp': timestamp,
          ...(correlationId ? { 'X-Correlation-Id': correlationId } : {}),
        },
        timeout: 10_000,
      });

      await this.updateDelivery(deliveryId, {
        status: 'delivered',
        statusCode: response.status,
        responseBody: truncateBody(response.data),
        deliveredAt: new Date(),
        attempts,
      });
    } catch (err: unknown) {
      const { statusCode, responseBody, message } = failureDetails(err);
      await this.updateDelivery(deliveryId, { status: 'failed', statusCode, responseBody, attempts });
      this.logger.warn(`Webhook delivery ${deliveryId} failed: ${message}`);
      throw err;
    }
  }

  private async updateDelivery(
    deliveryId: string,
    values: {
      status: 'delivered' | 'failed';
      statusCode?: number;
      responseBody: string;
      attempts: number;
      deliveredAt?: Date;
    },
  ): Promise<void> {
    await this.dbService.db.update(webhookDeliveries).set(values).where(eq(webhookDeliveries.id, deliveryId));
  }
}
