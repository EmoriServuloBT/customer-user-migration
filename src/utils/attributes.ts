import type { JwtUser, AccountFindData, CustomerProfileData, CognitoAttributes } from '../types';

export function buildCognitoAttributes(
  jwtUser: JwtUser,
  accountData: AccountFindData,
  profile: CustomerProfileData | null,
): CognitoAttributes {
  const email = profile?.email?.trim() || jwtUser.email?.trim() || null;

  const attrs: CognitoAttributes = {
    'custom:username':         jwtUser.usuario,
    'custom:customerId':       String(accountData.customerId),
    'custom:agreement_number': String(accountData.agreementNum),
    'custom:birth_date':       jwtUser.fecNacimiento ?? '',
    'custom:terms_accepted':   'false',
    'custom:privacy_accepted': 'false',
    email_verified:            email ? 'true' : 'false',
  };

  if (email) attrs.email = email;

  if (profile?.firstname)      attrs['custom:first_name']      = profile.firstname;
  if (profile?.lastname)       attrs['custom:last_name']       = profile.lastname;
  if (profile?.rfc)            attrs['custom:rfc']             = profile.rfc;
  if (profile?.cellphone)      attrs['custom:cellphone']       = profile.cellphone;
  if (profile?.address)        attrs['custom:address']         = profile.address;
  if (profile?.customerStatus) attrs['custom:customer_status'] = profile.customerStatus;

  return attrs;
}
