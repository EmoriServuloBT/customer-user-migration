import {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
} from '@aws-sdk/client-cognito-identity-provider';

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.COGNITO_ENDPOINT && { endpoint: process.env.COGNITO_ENDPOINT }),
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

export interface RegisterBody {
  username:         string;
  password:         string;
  customerId?:      string;
  agreementNumber?: string;
  birthDate?:       string;
  email?:           string;
  termsAccepted?:   boolean;
  privacyAccepted?: boolean;
}

export async function handleRegister(
  body: RegisterBody,
): Promise<{ username: string }> {
  const {
    username, password, customerId, agreementNumber,
    birthDate, email, termsAccepted, privacyAccepted,
  } = body;

  if (!username || !password) {
    throw Object.assign(new Error('username and password are required'), { statusCode: 400 });
  }
  if (!customerId && !agreementNumber) {
    throw Object.assign(new Error('customerId or agreementNumber is required'), { statusCode: 400 });
  }

  const userPoolId = process.env.COGNITO_USER_POOL_ID!;

  const userAttributes: { Name: string; Value: string }[] = [
    { Name: 'preferred_username',      Value: username },
    { Name: 'custom:terms_accepted',   Value: termsAccepted  ? 'true' : 'false' },
    { Name: 'custom:privacy_accepted', Value: privacyAccepted ? 'true' : 'false' },
  ];

  if (customerId)      userAttributes.push({ Name: 'custom:customerId',       Value: customerId });
  if (agreementNumber) userAttributes.push({ Name: 'custom:agreement_number', Value: agreementNumber });
  if (birthDate)       userAttributes.push({ Name: 'birthdate',               Value: birthDate });

  if (email) {
    userAttributes.push({ Name: 'email',          Value: email });
    userAttributes.push({ Name: 'email_verified', Value: 'true' });
  }

  await cognitoClient.send(new AdminCreateUserCommand({
    UserPoolId:        userPoolId,
    Username:          username,
    MessageAction:     'SUPPRESS',
    TemporaryPassword: password,
    UserAttributes:    userAttributes,
  }));

  await cognitoClient.send(new AdminSetUserPasswordCommand({
    UserPoolId: userPoolId,
    Username:   username,
    Password:   password,
    Permanent:  true,
  }));

  return { username };
}
