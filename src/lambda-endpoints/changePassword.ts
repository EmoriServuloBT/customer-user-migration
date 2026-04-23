import {
  CognitoIdentityProviderClient,
  ListUsersCommand,
  AdminSetUserPasswordCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { findUserByIdentifier, updatePassword } from '../db/jwtprovident';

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

export async function handleChangePassword(body: {
  customerId?: string;
  agreementNumber?: string;
  newPassword: string;
}): Promise<{ username: string; source: 'cognito' | 'jwtprovident' }> {
  const customerId      = body.customerId      ?? null;
  const agreementNumber = body.agreementNumber ?? null;
  const { newPassword } = body;

  if (!customerId && !agreementNumber) {
    throw Object.assign(new Error('customerId or agreementNumber is required'), { statusCode: 400 });
  }
  if (!newPassword) {
    throw Object.assign(new Error('newPassword is required'), { statusCode: 400 });
  }

  const cognitoUsername = await findInCognito(customerId, agreementNumber);
  if (cognitoUsername) {
    await cognitoClient.send(new AdminSetUserPasswordCommand({
      UserPoolId: process.env.COGNITO_USER_POOL_ID!,
      Username:   cognitoUsername,
      Password:   newPassword,
      Permanent:  true,
    }));
    return { username: cognitoUsername, source: 'cognito' };
  }

  const jwtUser = await findUserByIdentifier(customerId, agreementNumber);
  if (jwtUser) {
    await updatePassword(jwtUser.usuario, newPassword);
    return { username: jwtUser.usuario, source: 'jwtprovident' };
  }

  throw Object.assign(new Error('UserNotFound'), { statusCode: 404 });
}
