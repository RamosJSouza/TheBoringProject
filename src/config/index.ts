interface iConfig {
  env: string;
  port: number;
  app: {
    url: string;
  };
  keys: {
    privateKey: string;
    publicKey: string;
  };
  redis: {
    host: string;
    port: number;
    password: string | undefined;
  };
  rbac: {
    cacheTtl: number;
  };
  smtp: {
    host: string;
    port: number;
    user: string;
    pass: string;
    fromEmail: string;
    fromName: string;
  };
  tokens: {
    passwordResetTtlSeconds: number;
    emailVerificationTtlSeconds: number;
  };
  security: {
    passwordChangeGracePeriodHours: number;
    forgotPasswordMinResponseMs: number;
  };
  aws: {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    s3ParserBucket: string;
  };
  parser: {
    maxFileSizeMb: number;
  };
  ai: {
    provider: 'anthropic' | 'openai';
    model: string;
    apiKey: string;
    baseURL: string | undefined;
    temperature: number;
    maxTokens: number;
  };
  translation: {
    maxRepairAttempts: number;
  };
  execution: {
    computeNodeUrl: string;
    timeoutMs: number;
    memoryMb: number;
  };
}

export default (): Partial<iConfig> => ({
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  app: {
    url: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  },
  keys: {
    privateKey: (process.env.PRIVATE_KEY || '').replace(/\\n/gm, '\n'),
    publicKey: (process.env.PUBLIC_KEY || '').replace(/\\n/gm, '\n'),
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  rbac: {
    cacheTtl: parseInt(process.env.RBAC_CACHE_TTL || '300000', 10),
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    fromEmail: process.env.SMTP_FROM_EMAIL || 'noreply@localhost',
    fromName: process.env.SMTP_FROM_NAME || 'NestJS Security Pro',
  },
  tokens: {
    passwordResetTtlSeconds: parseInt(process.env.PASSWORD_RESET_TOKEN_TTL_SECONDS || '900', 10),
    emailVerificationTtlSeconds: parseInt(process.env.EMAIL_VERIFICATION_TOKEN_TTL_SECONDS || '86400', 10),
  },
  security: {
    passwordChangeGracePeriodHours: parseInt(process.env.PASSWORD_CHANGE_GRACE_PERIOD_HOURS || '24', 10),
    forgotPasswordMinResponseMs: parseInt(process.env.FORGOT_PASSWORD_MIN_RESPONSE_MS || '250', 10),
  },
  aws: {
    region: process.env.AWS_REGION || '',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    s3ParserBucket: process.env.S3_PARSER_BUCKET || '',
  },
  parser: {
    maxFileSizeMb: parseInt(process.env.PARSER_MAX_FILE_SIZE_MB || '50', 10),
  },
  ai: {
    provider: (process.env.AI_PROVIDER as 'anthropic' | 'openai') || 'anthropic',
    model: process.env.AI_MODEL || 'claude-3-5-sonnet-20241022',
    apiKey: process.env.AI_API_KEY || '',
    baseURL: process.env.AI_BASE_URL || undefined,
    temperature: parseFloat(process.env.AI_TEMPERATURE ?? '0'),
    maxTokens: parseInt(process.env.AI_MAX_TOKENS ?? '8192', 10),
  },
  translation: {
    maxRepairAttempts: parseInt(process.env.TRANSLATION_MAX_REPAIR_ATTEMPTS ?? '3', 10),
  },
  execution: {
    computeNodeUrl: process.env.COMPUTE_NODE_URL || '127.0.0.1:50051',
    timeoutMs: parseInt(process.env.EXECUTION_TIMEOUT_MS || '100', 10),
    memoryMb: parseInt(process.env.EXECUTION_MEMORY_MB || '8', 10),
  },
});
