function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  webhookSecret: required('PAYMENT_WEBHOOK_SECRET'),
  corsOrigin: [...new Set([
    ...(process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()).filter(Boolean) ?? []),
    'https://swifthisab.pages.dev',
  ])] as string[],
  redisUrl: process.env.REDIS_URL || undefined,                   // optional: enables the response cache
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || undefined,   // optional: enables auto-translate of names
  translateModel: process.env.TRANSLATE_MODEL ?? 'claude-haiku-5-5',
  clientIpHeader: (process.env.CLIENT_IP_HEADER ?? 'cf-connecting-ip').toLowerCase(), // set by the proxy in front of the API; empty = none
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 20),
  accessTokenTtl: '15m',
  refreshTokenTtlDays: 30,
} as const;
