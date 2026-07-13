import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthCheckError, HealthIndicatorResult, HealthIndicatorService } from '@nestjs/terminus';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisHealthIndicator {
  constructor(
    private readonly healthIndicator: HealthIndicatorService,
    private readonly configService: ConfigService,
  ) {}

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicator.check(key);

    if (this.configService.get<string>('DISABLE_REDIS') === 'true') {
      return indicator.up({ message: 'Redis disabled, skipping' });
    }

    const host = this.configService.get<string>('redis.host', 'localhost');
    const port = this.configService.get<number>('redis.port') ?? 6379;
    const password = this.configService.get<string>('redis.password');

    let client: RedisClientType | null = null;
    try {
      client = createClient({
        socket: { host, port, connectTimeout: 5000 },
        ...(password ? { password } : {}),
      });
      await client.connect();
      await client.ping();
      return indicator.up();
    } catch (error) {
      throw new HealthCheckError(
        'Redis check failed',
        indicator.down({
          message: error instanceof Error ? error.message : 'Redis ping failed',
        }),
      );
    } finally {
      if (client?.isOpen) await client.quit();
    }
  }
}
