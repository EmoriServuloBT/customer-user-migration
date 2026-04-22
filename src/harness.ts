import http from 'http';
import { handler } from './index';
import type { UserMigrationTriggerEvent } from 'aws-lambda';

const PORT = parseInt(process.env.HARNESS_PORT || '3004', 10);

const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/trigger') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', async () => {
    try {
      const event = JSON.parse(body) as UserMigrationTriggerEvent;
      const result = await handler(event);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result, null, 2));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'MigrationFailed';
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: message }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`[harness] listening on http://localhost:${PORT}/trigger`);
});
