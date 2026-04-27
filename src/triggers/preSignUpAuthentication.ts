import {
  CognitoIdentityProviderClient,
  AdminUpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { PreSignUpTriggerEvent } from 'aws-lambda';

import { findCustomerProfile as findInFreud }       from '../db/freud';
import { findCustomerProfile as findInOriginacion } from '../db/originacion';

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.COGNITO_ENDPOINT && { endpoint: process.env.COGNITO_ENDPOINT }),
});

// Normalizes Mexican cell numbers to E.164 (+52XXXXXXXXXX)
function toE164Mexico(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10)                              return `+52${digits}`;
  if (digits.length === 12 && digits.startsWith('52'))  return `+${digits}`;
  if (digits.length === 13 && digits.startsWith('521')) return `+${digits}`;
  return null;
}

export async function handlePreSignUpSignUp(
  event: PreSignUpTriggerEvent,
): Promise<PreSignUpTriggerEvent> {
  const { userPoolId, userName } = event;
  const attrs = event.request.userAttributes;

  const identifier = attrs['custom:agreement_number'] || attrs['custom:customerId'];
  const birthDate  = (attrs['birthdate'] ?? '').slice(0, 10);

  if (!identifier || !birthDate) {
    throw new Error('Se requiere número de contrato/cliente y fecha de nacimiento');
  }

  // ── Buscar perfil en FREUD → Originacion ────────────────────────────────
  let profile = null;

  try { profile = await findInFreud(identifier, birthDate); }
  catch (err) { console.warn(JSON.stringify({ event: 'pre_signup_freud_failed', userName, err })); }

  if (!profile) {
    try { profile = await findInOriginacion(identifier, birthDate); }
    catch (err) { console.warn(JSON.stringify({ event: 'pre_signup_originacion_failed', userName, err })); }
  }

  if (!profile) {
    throw new Error(
      'No encontramos tu información. Verifica tu número de contrato y fecha de nacimiento.',
    );
  }

  // ── Guardar campos del perfil en Cognito ────────────────────────────────
  const updates: { Name: string; Value: string }[] = [];

  updates.push({ Name: 'preferred_username', Value: userName });

  const phone = profile.cellphone ? toE164Mexico(profile.cellphone.trim()) : null;
  if (phone) {
    updates.push({ Name: 'phone_number',          Value: phone });
    updates.push({ Name: 'phone_number_verified', Value: 'true' });
  }
  if (profile.customerId)       updates.push({ Name: 'custom:customerId',      Value: String(profile.customerId) });
  if (profile.firstName)        updates.push({ Name: 'given_name',             Value: profile.firstName });
  if (profile.lastName)         updates.push({ Name: 'family_name',            Value: profile.lastName });
  if (profile.rfc)              updates.push({ Name: 'custom:rfc',             Value: profile.rfc });
  if (profile.address)          updates.push({ Name: 'address',                Value: profile.address });
  if (profile.customerStatus)   updates.push({ Name: 'custom:customer_status', Value: profile.customerStatus });

  const email = profile.email?.trim() || attrs['email']?.trim() || null;
  if (email) {
    updates.push({ Name: 'email',          Value: email });
    updates.push({ Name: 'email_verified', Value: 'false' });
  }

  if (updates.length > 0) {
    await cognitoClient.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId:     userPoolId,
        Username:       userName,
        UserAttributes: updates,
      }),
    );
  }

  console.log(JSON.stringify({
    event:  'pre_signup_profile_enriched',
    userName,
    fields: updates.map(u => u.Name),
  }));

  if (!phone && process.env.NODE_ENV === 'production') {
    throw new Error('No encontramos un número de teléfono asociado a tu cuenta. Contacta a soporte.');
  }

  // En producción Cognito envía OTP por SMS al phone_number.
  // En dev (cognito-local) auto-confirmamos para evitar el paso de SMS.
  const isDev = process.env.NODE_ENV !== 'production';
  event.response.autoConfirmUser = isDev;
  event.response.autoVerifyPhone = isDev && !!phone;

  return event;
}
