import path from 'node:path';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

const GIB = 1024 ** 3;

export const config = {
  port: Number(process.env.PORT ?? 4000),
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:8080').replace(/\/+$/, ''),
  jwtSecret: required('JWT_SECRET'),
  jwtTtlSeconds: 7 * 24 * 3600,
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  dataDir: path.resolve(process.env.DATA_DIR ?? './data'),
  quotaBytes: BigInt(Number(process.env.USER_QUOTA_GB ?? 30) * GIB),
  github: {
    clientId: process.env.GITHUB_CLIENT_ID ?? '',
    clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
  },
};

export const githubEnabled = Boolean(config.github.clientId && config.github.clientSecret);
