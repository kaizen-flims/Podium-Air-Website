import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { handle } from '../supabase/functions/community/index.js';

export async function board() {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(await readFile(new URL('../supabase/community.sql', import.meta.url), 'utf8'));
  const admin = (await db.query('select pa_board.issue_key() as key')).rows[0].key;
  await db.exec('set role service_role');
  const rpc = async ({ payload, visitor, network, operator_hash }) => {
    const query = await db.query('select public.pa_community($1::jsonb,$2,$3,$4) as result', [
      JSON.stringify(payload),
      visitor,
      network,
      operator_hash,
    ]);
    return query.rows[0].result;
  };
  return { db, admin, run: (req) => handle(req, { rpc, secret: 'local-only', local: true }) };
}
