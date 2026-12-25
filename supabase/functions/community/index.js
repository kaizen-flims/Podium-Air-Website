// Public API. Browser input is never forwarded as RPC arguments or table names.
const origins = new Set(['https://podiumair.pages.dev', 'https://kaizen-flims.github.io']);
const encoder = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (str) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(str)));
const maxBytes = 1450000;
class Invalid extends Error {}
function validate(raw, mod) {
  const field = (key, max, optional = false) => {
    const val = raw[key] ?? '';
    if (
      typeof val !== 'string' ||
      val.length > max ||
      /[\0\u202a-\u202e\u2066-\u2069]/u.test(val) ||
      (!optional && !val.trim())
    )
      throw new Invalid('Check the ' + key + ' field.');
    return val.trim();
  };
  const choice = (key, values) => {
    if (!values.includes(raw[key])) throw new Invalid('Choose a valid ' + key + '.');
    return raw[key];
  };
  const number = (k, min = 1) => {
    const n = raw[k];
    if (!Number.isSafeInteger(n) || n < min || n > 2147483647) throw new Invalid('Invalid ' + k + '.');
    return n;
  };
  const op = choice('op', [
    'list',
    'detail',
    'submit',
    'comment',
    'flag',
    'vote',
    ...(mod ? ['update', 'merge', 'remove', 'dismiss'] : []),
  ]);
  const p = { op };
  if (op !== 'list' && op !== 'submit') p.id = number('id');
  if (['detail', 'list'].includes(op)) p.offset = number('offset', 0);
  if (op === 'list') {
    p.q = field('q', 120, true);
    p.sort = choice('sort', [
      'Latest',
      'Most affected',
      'Trending',
      'My reports',
      'Resolved',
      ...(mod ? ['Review', 'All'] : []),
    ]);
    if (raw.kind) p.kind = choice('kind', ['bug', 'idea']);
  }
  if (op === 'comment' || op === 'submit') {
    p.name = field('name', 40, true) || 'Anonymous';
    if (
      /^(podiumair|developer|admin|moderator|kaizen)$/i.test(
        p.name.normalize('NFKC').replace(/[^a-z]/gi, ''),
      )
    )
      throw new Invalid('Choose another display name.');
  }
  if (op === 'submit') {
    p.kind = choice('kind', ['bug', 'idea']);
    p.title = field('title', 120);
    p.description = field('description', 2500);
    p.category = choice('category', [
      'Playback',
      'Audio quality',
      'Lyrics',
      'Cloud',
      'Interface',
      'Widgets',
      'Downloads',
      'Crashes',
      'Data loss',
      'Library',
      'Other',
    ]);
    if (p.kind === 'bug') {
      p.steps = field('steps', 1500);
      p.version = field('version', 40);
      p.device = field('device', 100);
      p.android = field('android', 32);
      p.frequency = choice('frequency', ['Every time', 'Frequently', 'Occasionally', 'Only once']);
    }
    p.images = raw.images ?? [];
    if (
      !Array.isArray(p.images) ||
      p.images.length > 2 ||
      p.images.some(
        (s) =>
          typeof s !== 'string' ||
          s.length > 700000 ||
          !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s),
      )
    )
      throw new Invalid('Attach up to two smaller screenshots.');
  }
  if (op === 'vote') {
    if (typeof raw.active !== 'boolean') throw new Invalid('Invalid vote.');
    p.active = raw.active;
  }
  if (op === 'comment') p.body = field('body', 1500);
  if (['flag', 'remove', 'dismiss'].includes(op)) p.comment = number('comment');
  if (op === 'update') {
    p.status = choice('status', [
      'Pending',
      'Open',
      'Investigating',
      'In progress',
      'Fix ready',
      'Resolved',
      'Hidden',
    ]);
    p.release = field('release', 60, true) || null;
    p.priority = raw.priority ? choice('priority', ['Low', 'Medium', 'High', 'Critical']) : null;
  }
  if (op === 'merge') p.target = number('target');
  return p;
}

export async function handle(req, { secret, rpc, local = false }) {
  const origin = req.headers.get('origin');
  const allowed = origins.has(origin) || (local && origin === 'http://localhost:8080');
  const headers = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Origin': allowed ? origin : 'null',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const send = (obj, status = 200) => Response.json(obj, { status, headers });
  const fail = (error, status) => send({ error }, status);
  if (!allowed) return fail('Unsupported origin.', 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json'))
    return fail('Expected JSON.', 400);
  try {
    if (!secret) throw new Error();
    const reader = req.body?.getReader();
    if (!reader) throw new Invalid('Missing request.');
    const decoder = new TextDecoder();
    let body = '',
      bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return fail('Attachments too large.', 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    const raw = JSON.parse(body + decoder.decode());
    if (!/^[a-f0-9-]{36}$/.test(raw?.visitor)) throw new Invalid('Invalid browser ID.');
    if (raw.admin && (typeof raw.admin !== 'string' || raw.admin.length !== 72))
      return fail('Invalid developer key.', 403);
    // SQL authorizes every privileged action, including reads.
    const operator_hash = raw.admin ? await hash(raw.admin) : null;
    const access = ['login', 'logout', 'setup'].includes(raw.op);
    const payload = access ? null : validate(raw, Boolean(operator_hash));
    const address = req.headers.get('x-forwarded-for')?.split(',').at(-1).trim() || 'unknown';
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const network = hex(
      await crypto.subtle.sign(
        'HMAC',
        key,
        encoder.encode(new Date().toISOString().slice(0, 10) + '|' + address),
      ),
    );
    if (access) {
      if (!local && origin !== 'https://podiumair.pages.dev')
        return fail('Use Developer access on the official website.', 403);
      const action = raw.op;
      if (action === 'logout') {
        return send(
          await rpc({ action, network, proof: operator_hash, credential: null, session_hash: null }),
        );
      }
      if (typeof raw.password !== 'string' || !raw.password.trim() || raw.password.length > 256)
        throw new Invalid('Enter a valid password.');
      if (
        action === 'setup' &&
        (raw.password.length < 11 || typeof raw.code !== 'string' || raw.code.length !== 72)
      )
        throw new Invalid('Enter a setup code and a password of at least 11 characters.');
      // A domain-separated HMAC keeps plaintext out of SQL and handles long UTF-8
      // passwords without truncating bcrypt inputs. Only this server has the key.
      const credential = hex(
        await crypto.subtle.sign('HMAC', key, encoder.encode('developer-password-v1|' + raw.password)),
      );
      const token = crypto.randomUUID() + crypto.randomUUID();
      const result = await rpc({
        action,
        network,
        credential,
        proof: action === 'setup' ? await hash(raw.code) : null,
        session_hash: await hash(token),
      });
      if (!result.ok)
        return fail(result.error || 'Sign-in failed.', result.error?.startsWith('Too many') ? 429 : 403);
      return send({ token });
    }
    const result = await rpc({ payload, visitor: await hash(raw.visitor), network, operator_hash });
    return send(result, result.error ? (result.error.startsWith('Too many') ? 429 : 400) : 200);
  } catch (e) {
    if (e instanceof Invalid) return fail(e.message, 400);
    if (e instanceof SyntaxError) return fail('Invalid request.', 400);
    return fail('Community is temporarily unavailable. Please retry.', 503);
  }
}

if (typeof Deno !== 'undefined') {
  const env = (k) => Deno.env.get(k);
  const secret =
    env('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default;
  const rpc = async (args) => {
    const headers = { 'Content-Type': 'application/json', apikey: secret };
    if (secret.startsWith('eyJ')) headers.Authorization = 'Bearer ' + secret;
    const response = await fetch(
      env('SUPABASE_URL') + '/rest/v1/rpc/' + (args.action ? 'pa_developer' : 'pa_community'),
      {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
      },
    );
    if (!response.ok) throw new Error();
    return response.json();
  };
  Deno.serve((req) => handle(req, { secret, rpc }));
}
