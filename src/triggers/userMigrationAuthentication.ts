import type { UserMigrationTriggerEvent } from 'aws-lambda';

import { buildCognitoAttributes } from '../utils/attributes';
import { findUser, validatePassword } from '../db/jwtprovident';
import { findCustomerProfile as findInFreud } from '../db/freud';
import { findCustomerProfile as findInOriginacion } from '../db/originacion';
import type { AccountFindData, CustomerProfileData } from '../types';

async function migrateUser(
  userName: string,
  event: UserMigrationTriggerEvent,
  skipPasswordCheck: boolean,
): Promise<UserMigrationTriggerEvent> {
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

  // ── Step 2: validate password (only for Authentication flow) ──────────
  if (!skipPasswordCheck) {
    const passwordValid = await validatePassword(event.request.password, jwtUser.password);
    if (!passwordValid) {
      console.warn(JSON.stringify({ event: 'bad_credentials', userName }));
      throw new Error('BadCredentials');
    }
  }

  // ── Step 3: enrich from FREUD → Originacion (best-effort, 8-second cap) ──
  let profileData: CustomerProfileData | null = null;
  const agreementNum = jwtUser.numClienteContrato;
  const birthDate    = jwtUser.fecNacimiento?.slice(0, 10) ?? '';
  if (agreementNum && birthDate) {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000));
    profileData = await Promise.race([
      (async () => {
        let data: CustomerProfileData | null = null;
        try { data = await findInFreud(agreementNum, birthDate); }
        catch (err) { console.warn(JSON.stringify({ event: 'freud_failed', err })); }
        if (!data) {
          try { data = await findInOriginacion(agreementNum, birthDate); }
          catch (err) { console.warn(JSON.stringify({ event: 'originacion_failed', err })); }
        }
        return data;
      })(),
      timeout,
    ]);
    if (!profileData) console.warn(JSON.stringify({ event: 'profile_enrichment_empty', userName }));
  }

  // ── Step 4: resolve account IDs ───────────────────────────────────────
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

  console.log(JSON.stringify({ event: 'migration_success', userName, trigger: event.triggerSource }));

  return event;
}

export async function handleUserMigrationAuthentication(
  event: UserMigrationTriggerEvent,
): Promise<UserMigrationTriggerEvent> {
  return migrateUser(event.userName, event, false);
}

export async function handleUserMigrationForgotPassword(
  event: UserMigrationTriggerEvent,
): Promise<UserMigrationTriggerEvent> {
  return migrateUser(event.userName, event, true);
}
