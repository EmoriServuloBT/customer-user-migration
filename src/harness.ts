import http from 'http';
import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { handler } from './index';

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
  const isLogin        = req.method === 'POST' && req.url === '/login';
  const isManualTrigger = req.method === 'POST' && req.url === '/trigger';
  const isLambdaInvoke  = req.method === 'POST' && !!req.url && LAMBDA_INVOKE.test(req.url);

  if (!isLogin && !isManualTrigger && !isLambdaInvoke) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', async () => {
    try {
      const payload = JSON.parse(body);

      // ── POST /login — calls cognito-local InitiateAuth and returns tokens ──
      if (isLogin) {
        const { username, password } = payload as { username: string; password: string };
        const result = await cognitoClient.send(new InitiateAuthCommand({
          AuthFlow: 'USER_PASSWORD_AUTH',
          ClientId: CLIENT_ID,
          AuthParameters: { USERNAME: username, PASSWORD: password },
        }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result.AuthenticationResult, null, 2));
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
  console.log(`[harness] POST /trigger                                      → manual trigger call`);
  console.log(`[harness] POST /2015-03-31/functions/:name/invocations       → cognito-local invoke`);
});
