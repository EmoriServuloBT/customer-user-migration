if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

import type { UserMigrationTriggerEvent, PostAuthenticationTriggerEvent, PreSignUpTriggerEvent } from 'aws-lambda';

import { loadEnvFromSecrets } from './utils/secrets';
import { handleUserMigrationAuthentication, handleUserMigrationForgotPassword } from './triggers/userMigrationAuthentication';
import { handlePostAuthenticationAuthentication } from './triggers/postAuthenticationAuthentication';
import { handlePreSignUpSignUp }                from './triggers/preSignUpAuthentication';

type CognitoTriggerEvent = UserMigrationTriggerEvent | PostAuthenticationTriggerEvent | PreSignUpTriggerEvent;

const initPromise = loadEnvFromSecrets();

export const handler = async (
  event: CognitoTriggerEvent,
): Promise<CognitoTriggerEvent> => {
  await initPromise;

  const { triggerSource, userName } = event;

  console.log(JSON.stringify({ event: 'trigger_received', triggerSource, userName }));

  switch (triggerSource) {
    case 'UserMigration_Authentication':
      return handleUserMigrationAuthentication(event as UserMigrationTriggerEvent);

    case 'UserMigration_ForgotPassword':
      return handleUserMigrationForgotPassword(event as UserMigrationTriggerEvent);

    case 'PostAuthentication_Authentication':
      return handlePostAuthenticationAuthentication(event as PostAuthenticationTriggerEvent);

    case 'PreSignUp_SignUp':
      return handlePreSignUpSignUp(event as PreSignUpTriggerEvent);

    // Add new triggers here — one case per triggerSource

    default:
      throw new Error('TriggerNotSupported');
  }
};
