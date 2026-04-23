// Bootstrap local Cognito (Moto) — run with: npm run bootstrap:local
// Requires Moto running on localhost:4566 (docker compose up in Azure-Provident/cognito)
import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  CreateUserPoolClientCommand,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const ENDPOINT    = 'http://localhost:4566';
const REGION      = 'us-east-1';
const POOL_NAME   = 'provident-local-user-pool';
const CLIENT_NAME = 'provident-local-app-client';
const TEST_USER   = 'testuser@example.com';
const TEST_PASS   = 'Test1234!';

(async () => {
  const client = new CognitoIdentityProviderClient({
    region: REGION,
    endpoint: ENDPOINT,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
  });

  // ── 1. Create User Pool ──────────────────────────────────────────────────
  const poolRes = await client.send(new CreateUserPoolCommand({
    PoolName: POOL_NAME,
    AutoVerifiedAttributes: ['email'],
    Schema: [
      { Name: 'email',                   AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:username',         AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:customerId',       AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:agreement_number', AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:birth_date',       AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:terms_accepted',   AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:privacy_accepted', AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:active',           AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:first_name',       AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:last_name',        AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:rfc',              AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:cellphone',        AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:address',          AttributeDataType: 'String', Mutable: true, Required: false },
      { Name: 'custom:customer_status',  AttributeDataType: 'String', Mutable: true, Required: false },
    ],
  }));

  const USER_POOL_ID = poolRes.UserPool!.Id!;
  console.log(`User Pool created: ${USER_POOL_ID}`);

  // ── 2. Create App Client ─────────────────────────────────────────────────
  const clientRes = await client.send(new CreateUserPoolClientCommand({
    UserPoolId: USER_POOL_ID,
    ClientName: CLIENT_NAME,
    GenerateSecret: false,
    ExplicitAuthFlows: [
      'ALLOW_USER_PASSWORD_AUTH',
      'ALLOW_REFRESH_TOKEN_AUTH',
      'ALLOW_USER_SRP_AUTH',
    ],
  }));

  const APP_CLIENT_ID = clientRes.UserPoolClient!.ClientId!;
  console.log(`App Client created: ${APP_CLIENT_ID}`);

  // ── 3. Create test user ──────────────────────────────────────────────────
  await client.send(new AdminCreateUserCommand({
    UserPoolId: USER_POOL_ID,
    Username: TEST_USER,
    UserAttributes: [
      { Name: 'email',                   Value: TEST_USER },
      { Name: 'email_verified',          Value: 'true' },
      { Name: 'custom:username',         Value: 'testuser' },
      { Name: 'custom:customerId',       Value: '1234567890123' },
      { Name: 'custom:agreement_number', Value: '9000001234' },
      { Name: 'custom:birth_date',       Value: '1990-01-01' },
      { Name: 'custom:terms_accepted',   Value: 'true' },
      { Name: 'custom:privacy_accepted', Value: 'true' },
      { Name: 'custom:active',           Value: 'true' },
    ],
    TemporaryPassword: TEST_PASS,
    MessageAction: 'SUPPRESS',
  }));

  await client.send(new AdminSetUserPasswordCommand({
    UserPoolId: USER_POOL_ID,
    Username: TEST_USER,
    Password: TEST_PASS,
    Permanent: true,
  }));

  console.log(`Test user created: ${TEST_USER} / ${TEST_PASS}`);
  console.log(`
════════════════════════════════════════════
  Cognito Local (Moto) — Ready
════════════════════════════════════════════
  COGNITO_ENDPOINT=${ENDPOINT}
  COGNITO_USER_POOL_ID=${USER_POOL_ID}
  COGNITO_APP_CLIENT_ID=${APP_CLIENT_ID}
  Test: ${TEST_USER} / ${TEST_PASS}
════════════════════════════════════════════

Add to .env:
  COGNITO_USER_POOL_ID=${USER_POOL_ID}
  COGNITO_APP_CLIENT_ID=${APP_CLIENT_ID}
`);
})();
