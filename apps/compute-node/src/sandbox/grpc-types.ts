export interface GrpcExecutionRequest {
  script_source: string;
  payload_json: string;
  timeout_ms: number;
  memory_limit_mb: number;
  correlation_id?: string;
  runtime_version?: string;
}

export interface GrpcExecutionResponse {
  success: boolean;
  result_json: string;
  error_message: string;
  execution_time_ms: string;
  error_code: string;
}
