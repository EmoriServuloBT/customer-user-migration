import type { JwtUser, AccountFindData, CustomerProfileData, CognitoAttributes } from '../types';

export function buildCognitoAttributes(
  jwtUser: JwtUser,
  accountData: AccountFindData,
  profileData?: CustomerProfileData | null,
): CognitoAttributes {
  const email = profileData?.email?.trim() || jwtUser.email?.trim() || null;

  const attrs: CognitoAttributes = {
    preferred_username:        jwtUser.usuario,
    'custom:customerId':       String(accountData.customerId),
    'custom:agreement_number': String(accountData.agreementNum),
    birthdate:                 jwtUser.fecNacimiento ?? '',
    'custom:terms_accepted':   jwtUser.aceptoTermino    ? 'true' : 'false',
    'custom:privacy_accepted': jwtUser.aceptoPrivacidad ? 'true' : 'false',
    email_verified:            'false',
  };

  if (email) attrs.email = email;

  const firstName = profileData?.firstName || jwtUser.nombre || null;
  const lastName  = profileData?.lastName  || jwtUser.apellido || null;
  if (firstName)                    attrs['given_name']              = firstName;
  if (lastName)                     attrs['family_name']             = lastName;
  if (profileData?.rfc)             attrs['custom:rfc']              = profileData.rfc;
  if (profileData?.cellphone) {
    attrs['phone_number']            = profileData.cellphone;
    attrs['phone_number_verified']   = 'true';
  }
  if (profileData?.address)         attrs['address']                 = profileData.address;
  if (profileData?.customerStatus)  attrs['custom:customer_status']  = profileData.customerStatus;

  return attrs;
}
