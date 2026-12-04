interface Env {
  FIREBASE_PROJECT_ID: string;
  GOOGLE_SERVICE_ACCOUNT_JSON: string;
  FIRESTORE_EMULATOR_HOST?: string;
}
interface ScheduledController { cron?: string }
interface ExecutionContext { waitUntil(promise: Promise<unknown>): void }
interface ServiceAccount { client_email: string; private_key: string; token_uri?: string }
interface FirestoreValue { stringValue?: string; booleanValue?: boolean; timestampValue?: string }
interface FirestoreDocument { name: string; fields?: Record<string, FirestoreValue> }

const enc = new TextEncoder();
function base64url(bytes: Uint8Array) {
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function pemBytes(pem: string) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  return Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
}
async function accessToken(env: Env): Promise<string> {
  const account: ServiceAccount = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64url(enc.encode(JSON.stringify({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging', aud: account.token_uri || 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })));
  const data = `${header}.${claim}`;
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(account.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(data)));
  const response = await fetch(account.token_uri || 'https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${data}.${base64url(signature)}` }) });
  if (!response.ok) throw new Error(`OAuth request failed (${response.status})`);
  return (await response.json() as { access_token: string }).access_token;
}
function firestoreBase(env: Env) { return env.FIRESTORE_EMULATOR_HOST ? `http://${env.FIRESTORE_EMULATOR_HOST}/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents` : `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`; }
async function request(url: string, token: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init?.headers } });
  if (!response.ok) throw new Error(`Google API request failed (${response.status})`);
  return response;
}
function getString(doc: FirestoreDocument, field: string) { return doc.fields?.[field]?.stringValue ?? ''; }
async function queryDocuments(base: string, token: string, parent: string, structuredQuery: unknown): Promise<FirestoreDocument[]> {
  const response = await request(`${base}${parent ? `/${parent}` : ''}:runQuery`, token, { method: 'POST', body: JSON.stringify({ structuredQuery }) });
  const rows = await response.json() as Array<{ document?: FirestoreDocument }>;
  return rows.flatMap((row) => row.document ? [row.document] : []);
}
async function sendDueReminders(env: Env, fetcher = fetch) {
  const token = await accessToken(env);
  const base = firestoreBase(env);
  const now = new Date().toISOString();
  const tasks = await queryDocuments(base, token, '', {
    from: [{ collectionId: 'tasks', allDescendants: true }],
    where: { compositeFilter: { op: 'AND', filters: [
      { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'active' } } },
      { fieldFilter: { field: { fieldPath: 'deletedAt' }, op: 'EQUAL', value: { nullValue: null } } },
      { fieldFilter: { field: { fieldPath: 'reminderSentAt' }, op: 'EQUAL', value: { nullValue: null } } },
      { fieldFilter: { field: { fieldPath: 'reminderAt' }, op: 'LESS_THAN_OR_EQUAL', value: { timestampValue: now } } },
    ] } }, orderBy: [{ field: { fieldPath: 'reminderAt' }, direction: 'ASCENDING' }], limit: 100,
  });
  const outcomes: Array<'sent' | 'skipped'> = [];
  for (const task of tasks) {
    const match = task.name.match(/documents\/users\/([^/]+)\/tasks\/([^/]+)$/);
    if (!match) continue;
    const [, uid] = match;
    const tokenDocs = await queryDocuments(base, token, `users/${uid}`, { from: [{ collectionId: 'notificationTokens' }], where: { fieldFilter: { field: { fieldPath: 'enabled' }, op: 'EQUAL', value: { booleanValue: true } } }, limit: 20 });
    if (tokenDocs.length === 0) { outcomes.push('skipped'); continue; }
    let sent = false;
    for (const tokenDoc of tokenDocs) {
      const fcmToken = getString(tokenDoc, 'token');
      const message = await fetcher(`https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ message: { token: fcmToken, data: { title: 'Rappel de tâche', body: getString(task, 'title'), link: '/' }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } } }) });
      if (message.ok) sent = true;
      else {
        const error = await message.json().catch(() => ({})) as { error?: { status?: string; details?: Array<{ errorCode?: string }> } };
        if (message.status === 404 || error.error?.status === 'UNREGISTERED' || error.error?.details?.some((detail) => detail.errorCode === 'UNREGISTERED')) {
          await request(`${base}/${tokenDoc.name.split('/documents/').at(-1)}`, token, { method: 'DELETE' });
        }
      }
    }
    if (sent) {
      const taskPath = task.name.split('/documents/').at(-1);
      if (taskPath) await request(`${base}/${taskPath}?updateMask.fieldPaths=reminderSentAt`, token, { method: 'PATCH', body: JSON.stringify({ fields: { reminderSentAt: { timestampValue: new Date().toISOString() } } }) });
      outcomes.push('sent');
    } else outcomes.push('skipped');
  }
  return outcomes;
}

export default {
  async scheduled(_event: ScheduledController, env: Env, context: ExecutionContext) {
    context.waitUntil(sendDueReminders(env));
  },
  async fetch(request: Request) {
    if (new URL(request.url).pathname !== '/health') return new Response('Not found', { status: 404 });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
    return Response.json({ status: 'ok' });
  },
};
