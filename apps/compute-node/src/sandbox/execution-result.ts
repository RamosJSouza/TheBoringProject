export type ErrorCode =
  | 'TIMEOUT'
  | 'MEMORY'
  | 'SCRIPT_ERROR'
  | 'INVALID_REQUEST'
  | 'INTERNAL';

export interface SandboxRequest {
  scriptSource: string;
  payloadJson: string;
  timeoutMs: number;
  memoryLimitMb: number;
}

export interface SandboxSuccess {
  success: true;
  resultJson: string;
  executionTimeMs: number;
}

export interface SandboxFailure {
  success: false;
  errorCode: ErrorCode;
  errorMessage: string;
  executionTimeMs: number;
}

export type SandboxResult = SandboxSuccess | SandboxFailure;
