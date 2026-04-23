import {
  CognitoIdentityProviderClient,
  AdminUpdateUserAttributesCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { PostAuthenticationTriggerEvent } from 'aws-lambda';

import { findCustomerProfile as findInFreud } from '../db/freud';
import { findCustomerProfile as findInOriginacion } from '../db/originacion';
import type { CustomerProfileData } from '../types';

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  ...(process.env.COGNITO_ENDPOINT && { endpoint: process.env.COGNITO_ENDPOINT }),
});

export async function handlePostAuthenticationAuthentication(
  event: PostAuthenticationTriggerEvent,
): Promise<PostAuthenticationTriggerEvent> {
  const { userName, userPoolId } = event;
  const current = event.request.userAttributes;

  const identifier = current['custom:agreement_number'] || current['custom:customerId'];
  if (!identifier) return event;

  // ── Step 1: fetch profile from FREUD → Originacion (best-effort) ──────
  let profile: CustomerProfileData | null = null;
  try {
    profile = (await findInFreud(identifier)) ?? (await findInOriginacion(identifier));
  } catch (err) {
    console.warn(JSON.stringify({ event: 'post_auth_enrichment_failed', userName, err }));
    return event;
  }

  if (!profile) return event;

  // ── Step 2: diff — collect only attributes that changed or are missing ─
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

  if (updates.length === 0) return event;

  // ── Step 3: persist changes in Cognito (best-effort — never block login) ─
  try {
    await cognitoClient.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId:     userPoolId,
        Username:       userName,
        UserAttributes: updates,
      }),
    );
    console.log(
      JSON.stringify({
        event:  'post_auth_profile_updated',
        userName,
        fields: updates.map(u => u.Name),
      }),
    );
  } catch (err) {
    console.warn(JSON.stringify({ event: 'post_auth_cognito_update_failed', userName, err }));
  }

  return event;
}
