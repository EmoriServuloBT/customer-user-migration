if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

import type { UserMigrationTriggerEvent } from 'aws-lambda';

import { loadEnvFromSecrets } from './utils/secrets';
import { handleUserMigrationAuthentication } from './triggers/userMigrationAuthentication';

const initPromise = loadEnvFromSecrets();

export const handler = async (
  event: UserMigrationTriggerEvent,
): Promise<UserMigrationTriggerEvent> => {
  await initPromise;

  const { triggerSource, userName } = event;

  console.log(JSON.stringify({ event: 'trigger_received', triggerSource, userName }));

  switch (triggerSource) {
    case 'UserMigration_Authentication':
      return handleUserMigrationAuthentication(event);

    // Add new triggers here — one case per triggerSource
    // case 'UserMigration_ForgotPassword':
    //   return handleUserMigrationForgotPassword(event);

    default:
      throw new Error('TriggerNotSupported');
  }
};
