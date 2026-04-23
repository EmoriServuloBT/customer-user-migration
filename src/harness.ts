if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

import http from 'http';
import { handler } from './index';

const PORT = parseInt(process.env.HARNESS_PORT || '3004', 10);

// Matches: POST /2015-03-31/functions/:name/invocations  (cognito-local Lambda invoke)
const LAMBDA_INVOKE = /^\/2015-03-31\/functions\/[^/]+\/invocations$/;

const server = http.createServer(async (req, res) => {
  const isManualTrigger = req.method === 'POST' && req.url === '/trigger';
  const isLambdaInvoke  = req.method === 'POST' && !!req.url && LAMBDA_INVOKE.test(req.url);

  if (!isManualTrigger && !isLambdaInvoke) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', async () => {
    try {
      const payload = JSON.parse(body);
      const result  = await handler(payload);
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
  console.log(`[customer-user-migration] running on port ${PORT}`);
  console.log(`  POST /trigger                                      → manual trigger call`);
  console.log(`  POST /2015-03-31/functions/:name/invocations       → cognito-local invoke`);
});
