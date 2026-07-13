import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const port = config.get<number>('compute.grpcPort') ?? 50051;

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'execution',
      protoPath: join(__dirname, 'proto/execution.proto'),
      url: `0.0.0.0:${port}`,
      maxReceiveMessageLength: 1 * 1024 * 1024,
    },
  });

  await app.startAllMicroservices();
  new Logger('ComputeNode').log(`QuickJS Compute Plane gRPC on :${port}`);
}

bootstrap();
