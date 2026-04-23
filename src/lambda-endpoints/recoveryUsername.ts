import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { findUserByIdentifier } from '../db/jwtprovident';

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.COGNITO_ENDPOINT && { endpoint: process.env.COGNITO_ENDPOINT }),
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

async function findInCognito(
  customerId: string | null,
  agreementNumber: string | null,
): Promise<string | null> {
  const userPoolId = process.env.COGNITO_USER_POOL_ID!;

  if (customerId) {
    const res = await cognitoClient.send(new ListUsersCommand({
      UserPoolId: userPoolId,
      Filter: `custom:customerId = "${customerId}"`,
      Limit: 1,
    }));
    if (res.Users?.[0]?.Username) return res.Users[0].Username;
  }

  if (agreementNumber) {
    const res = await cognitoClient.send(new ListUsersCommand({
      UserPoolId: userPoolId,
      Filter: `custom:agreement_number = "${agreementNumber}"`,
      Limit: 1,
    }));
    if (res.Users?.[0]?.Username) return res.Users[0].Username;
  }

  return null;
}

export async function handleRecoveryUsername(body: {
  customerId?: string;
  agreementNumber?: string;
}): Promise<{ username: string; source: 'cognito' | 'jwtprovident' }> {
  const customerId      = body.customerId      ?? null;
  const agreementNumber = body.agreementNumber ?? null;

  if (!customerId && !agreementNumber) {
    throw Object.assign(new Error('customerId or agreementNumber is required'), { statusCode: 400 });
  }

  const cognitoUsername = await findInCognito(customerId, agreementNumber);
  if (cognitoUsername) {
    return { username: cognitoUsername, source: 'cognito' };
  }

  const jwtUser = await findUserByIdentifier(customerId, agreementNumber);
  if (jwtUser) {
    return { username: jwtUser.usuario, source: 'jwtprovident' };
  }

  throw Object.assign(new Error('UserNotFound'), { statusCode: 404 });
}
