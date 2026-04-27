import {
  CognitoIdentityProviderClient,
  AdminUpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { PostAuthenticationTriggerEvent } from 'aws-lambda';

import { findCustomerProfile as findInFreud } from '../db/freud';
import { findCustomerProfile as findInOriginacion } from '../db/originacion';

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.COGNITO_ENDPOINT && { endpoint: process.env.COGNITO_ENDPOINT }),
});

async function enrichAndUpdate(
  userPoolId: string,
  userName: string,
  current: Record<string, string>,
): Promise<void> {
  const identifier = current['custom:agreement_number'] || current['custom:customerId'];
  const birthDate  = (current['birthdate'] ?? '').slice(0, 10);
  if (!identifier || !birthDate) return;

  let profile = null;
  try { profile = await findInFreud(identifier, birthDate); }
  catch (err) { console.warn(JSON.stringify({ event: 'post_auth_freud_failed', userName, err })); }

  if (!profile) {
    try { profile = await findInOriginacion(identifier, birthDate); }
    catch (err) { console.warn(JSON.stringify({ event: 'post_auth_originacion_failed', userName, err })); }
  }

  if (!profile) return;

  const updates: { Name: string; Value: string }[] = [];

  function maybeUpdate(attr: string, incoming: string | null | undefined): void {
    if (incoming && incoming !== current[attr]) {
      updates.push({ Name: attr, Value: incoming });
    }
  }

  maybeUpdate('custom:customerId',      profile.customerId);
  maybeUpdate('given_name',             profile.firstName);
  maybeUpdate('family_name',            profile.lastName);
  maybeUpdate('custom:rfc',             profile.rfc);
  maybeUpdate('phone_number',           profile.cellphone);
  maybeUpdate('address',                profile.address);
  maybeUpdate('custom:customer_status', profile.customerStatus);

  if (profile.email && profile.email !== current['email']) {
    updates.push({ Name: 'email',          Value: profile.email });
    updates.push({ Name: 'email_verified', Value: 'true' });
  }

  if (updates.length === 0) return;

  try {
    await cognitoClient.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId:     userPoolId,
        Username:       userName,
        UserAttributes: updates,
      }),
    );
    console.log(JSON.stringify({ event: 'post_auth_profile_updated', userName, fields: updates.map(u => u.Name) }));
  } catch (err) {
    console.warn(JSON.stringify({ event: 'post_auth_cognito_update_failed', userName, err }));
  }
}

export async function handlePostAuthenticationAuthentication(
  event: PostAuthenticationTriggerEvent,
): Promise<PostAuthenticationTriggerEvent> {
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 5_000));

  await Promise.race([
    enrichAndUpdate(event.userPoolId, event.userName, event.request.userAttributes)
      .catch(err => console.warn(JSON.stringify({ event: 'post_auth_bg_error', userName: event.userName, err }))),
    timeout,
  ]);

  return event;
}
