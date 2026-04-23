// Bootstrap cognito-local user pool — run with: npm run bootstrap:cognito-local
// Requires cognito-local running on localhost:9229 (npm run cognito:local)
import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  CreateUserPoolClientCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const ENDPOINT    = 'http://localhost:9229';
const REGION      = 'us-east-1';
const POOL_NAME   = 'provident-local-user-pool';
const CLIENT_NAME = 'provident-local-app-client';

(async () => {
  const client = new CognitoIdentityProviderClient({
    region: REGION,
    endpoint: ENDPOINT,
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });

  // ── 1. Create User Pool ────────────────────────────────────────────────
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

  // ── 2. Create App Client ───────────────────────────────────────────────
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

  // ── 3. Attach Lambda triggers ──────────────────────────────────────────
  await client.send(new UpdateUserPoolCommand({
    UserPoolId: USER_POOL_ID,
    LambdaConfig: {
      UserMigration:      'provident-migration',
      PostAuthentication: 'provident-migration',
    },
  }));
  console.log('Lambda triggers attached');

  console.log(`
════════════════════════════════════════════
  cognito-local — Ready
════════════════════════════════════════════
  Endpoint:        ${ENDPOINT}
  UserPoolId:      ${USER_POOL_ID}
  AppClientId:     ${APP_CLIENT_ID}
════════════════════════════════════════════

Add to .env:
  COGNITO_ENDPOINT=${ENDPOINT}
  COGNITO_USER_POOL_ID=${USER_POOL_ID}
  COGNITO_APP_CLIENT_ID=${APP_CLIENT_ID}

Postman — InitiateAuth:
  POST ${ENDPOINT}
  Header: X-Amz-Target: AWSCognitoIdentityProviderService.InitiateAuth
  Body:
  {
    "AuthFlow": "USER_PASSWORD_AUTH",
    "ClientId": "${APP_CLIENT_ID}",
    "AuthParameters": {
      "USERNAME": "<usuario_legacy>",
      "PASSWORD": "<password>"
    }
  }
`);
})();
