export type ClientErrorCode =
  | 'TIMEOUT'
  | 'MEMORY'
  | 'SCRIPT_ERROR'
  | 'INVALID_REQUEST'
  | 'RUNTIME_VERSION_MISMATCH'
  | 'INTERNAL'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'RPC_ERROR';

export interface ExecutionClientSuccess {
  success: true;
  result: unknown;
  executionTimeMs: number;
}

export interface ExecutionClientFailure {
  success: false;
  errorCode: ClientErrorCode;
  errorMessage: string;
  executionTimeMs: number;
}

export type ExecutionClientResult = ExecutionClientSuccess | ExecutionClientFailure;
