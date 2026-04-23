import http from 'http';
import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  AdminGetUserCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { handler } from './index';
import { handleRecoveryUsername } from './lambda-endpoints/recoveryUsername';
import { handleChangePassword } from './lambda-endpoints/changePassword';
import { handleRegister } from './lambda-endpoints/register';

const PORT       = parseInt(process.env.HARNESS_PORT || '3004', 10);
const CLIENT_ID  = process.env.COGNITO_APP_CLIENT_ID!;
const CL_ENDPOINT = process.env.COGNITO_ENDPOINT || 'http://localhost:9229';

// Matches: POST /2015-03-31/functions/:name/invocations  (cognito-local Lambda invoke)
const LAMBDA_INVOKE = /^\/2015-03-31\/functions\/[^/]+\/invocations$/;

const cognitoClient = new CognitoIdentityProviderClient({
  region: process.env.AWS_REGION || 'us-east-1',
  endpoint: CL_ENDPOINT,
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

const server = http.createServer(async (req, res) => {
  const isLogin            = req.method === 'POST' && req.url === '/login';
  const isRegister         = req.method === 'POST' && req.url === '/register';
  const isRecoveryUsername = req.method === 'POST' && req.url === '/recovery-username';
  const isChangePassword   = req.method === 'POST' && req.url === '/change-password';
  const isManualTrigger    = req.method === 'POST' && req.url === '/trigger';
  const isLambdaInvoke     = req.method === 'POST' && !!req.url && LAMBDA_INVOKE.test(req.url);

  if (!isLogin && !isRegister && !isRecoveryUsername && !isChangePassword && !isManualTrigger && !isLambdaInvoke) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', async () => {
    try {
      const payload = JSON.parse(body);

      // ── POST /login — calls cognito-local InitiateAuth, returns tokens + profile ──
      if (isLogin) {
        const { username, password } = payload as { username: string; password: string };
        const authResult = await cognitoClient.send(new InitiateAuthCommand({
          AuthFlow: 'USER_PASSWORD_AUTH',
          ClientId: CLIENT_ID,
          AuthParameters: { USERNAME: username, PASSWORD: password },
        }));

        const tokens = authResult.AuthenticationResult!;

        // Decode username from AccessToken claim (no extra library needed)
        const tokenPayload = JSON.parse(
          Buffer.from(tokens.AccessToken!.split('.')[1], 'base64url').toString(),
        );
        const cognitoUsername: string = tokenPayload['username'] ?? tokenPayload['cognito:username'];

        const userResult = await cognitoClient.send(new AdminGetUserCommand({
          UserPoolId: process.env.COGNITO_USER_POOL_ID!,
          Username:   cognitoUsername,
        }));

        const attr: Record<string, string> = {};
        for (const a of userResult.UserAttributes ?? []) {
          if (a.Name && a.Value) attr[a.Name] = a.Value;
        }

        const response = {
          auth: {
            accessToken:  tokens.AccessToken,
            idToken:      tokens.IdToken,
            refreshToken: tokens.RefreshToken,
          },
          username:        attr['preferred_username']        ?? null,
          agreementNumber: attr['custom:agreement_number']  ?? null,
          customerId:      attr['custom:customerId']        ?? null,
          firstName:       attr['given_name']               ?? null,
          lastName:        attr['family_name']              ?? null,
          pin:             attr['custom:rfc']               ?? null,
          cellphone:       attr['phone_number']             ?? null,
          email:           attr['email']                    ?? null,
          address:         attr['address']                  ?? null,
          customerStatus:  attr['custom:customer_status']   ?? null,
          message:         'User logged in successfully',
        };

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(response, null, 2));
        return;
      }

      // ── POST /register ──
      if (isRegister) {
        try {
          const result = await handleRegister(payload);
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result, null, 2));
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
          const message    = err instanceof Error ? err.message : 'InternalError';
          res.writeHead(statusCode, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: message }));
        }
        return;
      }

      // ── POST /recovery-username ──
      if (isRecoveryUsername) {
        try {
          const result = await handleRecoveryUsername(payload);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result, null, 2));
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
          const message    = err instanceof Error ? err.message : 'InternalError';
          res.writeHead(statusCode, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: message }));
        }
        return;
      }

      // ── POST /change-password ──
      if (isChangePassword) {
        try {
          const result = await handleChangePassword(payload);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result, null, 2));
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
          const message    = err instanceof Error ? err.message : 'InternalError';
          res.writeHead(statusCode, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: message }));
        }
        return;
      }

      // ── Lambda invoke / manual trigger — runs the Lambda handler directly ──
      const result = await handler(payload);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result, null, 2));

    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'HandlerFailed';
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: message }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`[harness] POST /login                                        → triggers full auth flow`);
  console.log(`[harness] POST /register                                     → create new Cognito user`);
  console.log(`[harness] POST /recovery-username                            → find username by customerId or agreementNumber`);
  console.log(`[harness] POST /change-password                              → update password by customerId or agreementNumber`);
  console.log(`[harness] POST /trigger                                      → manual trigger call`);
  console.log(`[harness] POST /2015-03-31/functions/:name/invocations       → cognito-local invoke`);
});
