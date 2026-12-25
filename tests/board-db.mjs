import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { handle } from '../supabase/functions/community/index.js';

export async function board() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(
    'create schema extensions; create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema extensions to service_role;',
  );
  await db.exec(await readFile(new URL('../supabase/community.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/developer-access.sql', import.meta.url), 'utf8'));
  const code = (await db.query('select pa_board.issue_key() as key')).rows[0].key;
  await db.exec('set role service_role');
  const rpc = async (args) => {
    const { payload, visitor, network, operator_hash, action, credential, proof, session_hash } = args;
    if (action)
      return (
        await db.query('select public.pa_developer($1,$2,$3,$4,$5) as result', [
          action,
          network,
          credential,
          proof,
          session_hash,
        ])
      ).rows[0].result;
    const query = await db.query('select public.pa_community($1::jsonb,$2,$3,$4) as result', [
      JSON.stringify(payload),
      visitor,
      network,
      operator_hash,
    ]);
    return query.rows[0].result;
  };
  const run = (req) => handle(req, { rpc, secret: 'local-only', local: true });
  const password = crypto.randomUUID();
  const bootstrap = await run(
    new Request('http://localhost:8080/api/community', {
      method: 'POST',
      headers: { Origin: 'http://localhost:8080', 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'setup', code, password, visitor: crypto.randomUUID() }),
    }),
  );
  const { token: admin } = await bootstrap.json();
  if (!admin) throw new Error('Test developer setup failed');
  return { db, admin, password, code, run };
}
