import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';

const client = new SecretsManagerClient({ region: process.env.AWS_REGION });
const cache: Record<string, Record<string, string>> = {};

async function getSecret(name: string): Promise<Record<string, string>> {
  if (cache[name]) return cache[name];
  const res = await client.send(new GetSecretValueCommand({ SecretId: name }));
  if (!res.SecretString) throw new Error(`Secret ${name} is empty or binary`);
  cache[name] = JSON.parse(res.SecretString) as Record<string, string>;
  return cache[name];
}

export async function loadEnvFromSecrets(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') return;

  const stage = process.env.STAGE;
  if (!stage) throw new Error('STAGE env var is required in production');

  const prefix = `${stage}/customer-auth`;

  const [jwt, freud, orig] = await Promise.all([
    getSecret(`${prefix}/jwtprovident-db`),
    getSecret(`${prefix}/freud-db`),
    getSecret(`${prefix}/originacion-db`),
  ]);

  process.env.JWT_DB_USER      = jwt.JWT_DB_USER;
  process.env.JWT_DB_PASSWORD  = jwt.JWT_DB_PASSWORD;
  process.env.FREUD_DB_USER    = freud.FREUD_DB_USER;
  process.env.FREUD_DB_PASSWORD = freud.FREUD_DB_PASSWORD;
  process.env.ORIG_DB_USER     = orig.ORIG_DB_USER;
  process.env.ORIG_DB_PASSWORD = orig.ORIG_DB_PASSWORD;
}
