import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import computeConfig from '../config/compute.config';
import { QuickJSSandboxService } from './quickjs-sandbox.service';
import { ExecutionSemaphore } from './execution-semaphore';
import { WasmExecutionController, WASM_EXECUTION_CONFIG } from './wasm-execution.controller';

@Module({
  imports: [ConfigModule.forFeature(computeConfig)],
  controllers: [WasmExecutionController],
  providers: [
    QuickJSSandboxService,
    {
      provide: ExecutionSemaphore,
      useFactory: (config: ConfigService) =>
        new ExecutionSemaphore(config.get<number>('compute.maxConcurrent') ?? 12),
      inject: [ConfigService],
    },
    {
      provide: WASM_EXECUTION_CONFIG,
      useFactory: (config: ConfigService) => ({
        defaultTimeoutMs: config.get<number>('compute.defaultTimeoutMs') ?? 100,
        defaultMemoryMb: config.get<number>('compute.defaultMemoryMb') ?? 8,
        runtimeVersion: config.get<string>('compute.runtimeVersion') ?? '1',
      }),
      inject: [ConfigService],
    },
  ],
})
export class SandboxModule {}
