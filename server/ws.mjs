// Standalone WebSocket broadcaster for DIGITAL FLOW.
// The Next.js app streams live events over SSE at /api/stream (works on
// serverless). Run this alongside a Node host when you want raw WebSockets:
//   npm run ws        (WS_PORT, default 3001)
// Clients connect with ws://host:3001 and receive JSON activity events.
// External producers may POST JSON to http://host:3001/broadcast with header
// x-device-token matching DEVICE_INGEST_TOKEN; messages are fanned out to all
// connected clients. Persist events through POST /api/events/ingest on the app.
import { WebSocketServer } from 'ws';
import { createServer } from 'node:http';

const port = Number(process.env.WS_PORT || 3001);
const server = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/broadcast') {
    if (process.env.DEVICE_INGEST_TOKEN && req.headers['x-device-token'] !== process.env.DEVICE_INGEST_TOKEN) {
      res.writeHead(401).end('unauthorized'); return;
    }
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      let sent = 0;
      for (const client of wss.clients) if (client.readyState === 1) { client.send(body); sent++; }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, sent }));
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ service: 'digital-flow-ws', clients: wss.clients.size }));
});
const wss = new WebSocketServer({ server });
wss.on('connection', ws => ws.send(JSON.stringify({ type: 'ready', at: new Date().toISOString() })));
server.listen(port, () => console.log(`[digital-flow] WebSocket server on ws://localhost:${port}`));
