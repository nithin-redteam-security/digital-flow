// DIGITAL FLOW — Gmail free API setup helper.
// Run: npm run setup:gmail
// It writes GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI
// into .env.local on THIS machine only. The secret is never printed.
// You can also pass a downloaded Google credentials JSON:
//   node scripts/setup-gmail.mjs path/to/client_secret_....json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import readline from 'node:readline';
import { randomBytes } from 'node:crypto';

const REDIRECT = 'http://localhost:3000/api/integrations/gmail/callback';

function save(clientId, clientSecret) {
  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    console.error('Client ID format sari illa — it should end with .apps.googleusercontent.com');
    process.exit(1);
  }
  if (!clientSecret || clientSecret.length < 10) {
    console.error('Client secret romba chinna-dha iruku, check pannu.');
    process.exit(1);
  }
  let env = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '';
  const set = (k, v) => {
    const line = `${k}=${v}`;
    env = new RegExp(`^${k}=.*$`, 'm').test(env)
      ? env.replace(new RegExp(`^${k}=.*$`, 'm'), line)
      : env + (env.endsWith('\n') || !env ? '' : '\n') + line + '\n';
  };
  set('GOOGLE_CLIENT_ID', clientId);
  set('GOOGLE_CLIENT_SECRET', clientSecret);
  set('GOOGLE_REDIRECT_URI', REDIRECT);
  if (!/^SESSION_SECRET=.+$/m.test(env)) {
    set('SESSION_SECRET', randomBytes(32).toString('hex'));
  }
  writeFileSync('.env.local', env, { mode: 0o600 });
  console.log('✅ .env.local ready (secret print pannala, file-la mattum iruku).');
  console.log('Next: npm run dev  →  http://localhost:3000  →  login  →  Integrations  →  Connect Gmail  →  Sync now');
}

const jsonPath = process.argv[2];
if (jsonPath) {
  const j = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const web = j.web || j.installed;
  if (!web?.client_id || !web?.client_secret) { console.error('Indha JSON-la web client_id/client_secret illa.'); process.exit(1); }
  save(web.client_id, web.client_secret);
} else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((r) => rl.question(q, r));
  console.log('Google Cloud Console-la create panna OAuth Web Client details kodu.');
  console.log('Redirect URI anga exact-aa idhu irukanum:', REDIRECT);
  const id = (await ask('GOOGLE_CLIENT_ID: ')).trim();
  const secret = (await ask('GOOGLE_CLIENT_SECRET (screen-la theriyum, careful): ')).trim();
  rl.close();
  save(id, secret);
}
