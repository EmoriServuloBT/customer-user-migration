if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

import type { UserMigrationTriggerEvent } from 'aws-lambda';

import { loadEnvFromSecrets } from './utils/secrets';
import { buildCognitoAttributes } from './utils/attributes';
import { findUser, validatePassword } from './db/jwtprovident';
import { findCustomerProfile as findInFreud } from './db/freud';
import { findCustomerProfile as findInOriginacion } from './db/originacion';
import type { AccountFindData, CustomerProfileData } from './types';

const initPromise = loadEnvFromSecrets();

export const handler = async (
  event: UserMigrationTriggerEvent,
): Promise<UserMigrationTriggerEvent> => {
  await initPromise;

  const { triggerSource, userName, request } = event;

  console.log(JSON.stringify({ event: 'migration_start', triggerSource, userName }));

  if (triggerSource !== 'UserMigration_Authentication') {
    throw new Error('TriggerNotSupported');
  }

  // ── Step 1: look up user in jwt_usuario ───────────────────────────────
  const jwtUser = await findUser(userName);

  if (!jwtUser) {
    console.warn(JSON.stringify({ event: 'user_not_found', userName }));
    throw new Error('UserNotFound');
  }

  if (!jwtUser.activo) {
    console.warn(JSON.stringify({ event: 'user_inactive', userName }));
    throw new Error('UserInactive');
  }

  // ── Step 2: validate password with bcrypt ─────────────────────────────
  const passwordValid = await validatePassword(request.password, jwtUser.password);

  if (!passwordValid) {
    console.warn(JSON.stringify({ event: 'bad_credentials', userName }));
    throw new Error('BadCredentials');
  }

  // ── Step 3: enrich profile from FREUD / Originacion (best-effort) ───────
  // Runs before resolving accountData so customerId can be used as fallback.
  let profileData: CustomerProfileData | null = null;
  if (jwtUser.numClienteContrato) {
    try {
      profileData =
        (await findInFreud(jwtUser.numClienteContrato)) ??
        (await findInOriginacion(jwtUser.numClienteContrato));
    } catch (err) {
      console.warn(JSON.stringify({ event: 'profile_enrichment_failed', err }));
    }
  }

  // ── Step 4: resolve account IDs — jwt_usuario first, profile as fallback ─
  const accountData: AccountFindData = {
    idCliente: 0,
    customerId: jwtUser.numCliente || profileData?.customerId || jwtUser.numClienteContrato || '',
    agreementNum: jwtUser.numClienteContrato || '',
  };

  // ── Step 5: build attributes and return to Cognito ────────────────────
  event.response = {
    userAttributes: buildCognitoAttributes(jwtUser, accountData, profileData),
    finalUserStatus: 'CONFIRMED',
    messageAction: 'SUPPRESS',
    desiredDeliveryMediums: ['EMAIL'],
    forceAliasCreation: false,
  };

  console.log(JSON.stringify({ event: 'migration_success', userName }));

  return event;
};
