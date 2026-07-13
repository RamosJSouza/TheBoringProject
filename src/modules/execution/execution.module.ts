import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { join } from 'path';
import { TranslationPipelineModule } from '@/modules/translation-pipeline/translation-pipeline.module';
import { EXECUTION_PACKAGE, EXECUTION_CLIENT_CONFIG } from './execution.constants';
import { ExecutionClientService, type ExecutionClientConfig } from './execution-client.service';
import { ExecutionController } from './execution.controller';
import { CodePrepService } from './code-prep/code-prep.service';
import { InputValidatorService } from './code-prep/input-validator.service';

@Module({
  imports: [
    TranslationPipelineModule,
    ClientsModule.registerAsync([
      {
        name: EXECUTION_PACKAGE,
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.GRPC,
          options: {
            package: 'execution',
            protoPath: join(__dirname, 'proto/execution.proto'),
            url: config.get<string>('execution.computeNodeUrl'),
            maxReceiveMessageLength: 1 * 1024 * 1024,
          },
        }),
      },
    ]),
  ],
  controllers: [ExecutionController],
  providers: [
    CodePrepService,
    InputValidatorService,
    ExecutionClientService,
    {
      provide: EXECUTION_CLIENT_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ExecutionClientConfig => ({
        timeoutMs: config.get<number>('execution.timeoutMs') ?? 100,
        memoryMb: config.get<number>('execution.memoryMb') ?? 8,
      }),
    },
  ],
  exports: [ExecutionClientService],
})
export class ExecutionModule {}
