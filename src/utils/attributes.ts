import type { JwtUser, AccountFindData, CognitoAttributes } from '../types';

export function buildCognitoAttributes(
  jwtUser: JwtUser,
  accountData: AccountFindData,
): CognitoAttributes {
  const email = jwtUser.email?.trim() || null;

  const attrs: CognitoAttributes = {
    preferred_username:        jwtUser.usuario,
    'custom:customerId':       String(accountData.customerId),
    'custom:agreement_number': String(accountData.agreementNum),
    birthdate:                 jwtUser.fecNacimiento ?? '',
    'custom:terms_accepted':   jwtUser.aceptoTermino    ? 'true' : 'false',
    'custom:privacy_accepted': jwtUser.aceptoPrivacidad ? 'true' : 'false',
    email_verified:            email ? 'true' : 'false',
  };

  if (email) attrs.email = email;

  return attrs;
}
