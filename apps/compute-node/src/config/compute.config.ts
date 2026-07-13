import { registerAs } from '@nestjs/config';

export default registerAs('compute', () => ({
  grpcPort: parseInt(process.env.COMPUTE_NODE_GRPC_PORT || '50051', 10),
  defaultTimeoutMs: parseInt(process.env.EXECUTION_TIMEOUT_MS || '100', 10),
  defaultMemoryMb: parseInt(process.env.EXECUTION_MEMORY_MB || '8', 10),
  maxConcurrent: parseInt(process.env.COMPUTE_MAX_CONCURRENT || '12', 10),
  runtimeVersion: '1',
}));
