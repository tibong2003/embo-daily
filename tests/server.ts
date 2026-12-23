import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import type { Transport } from '../src/data/sync'

/** Postgres thật (WASM) với phần auth tối thiểu của Supabase, chạy đúng các migration sẽ triển khai. */
export async function startServer() {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;`)
  for (const f of ['20261223082256_core', '20261223082340_notifications', '20261223082458_reminder_config', '20261223092601_sheet_type', '20261223105528_library_ideas_goals', '20261223105548_review_reminder', '20261223105611_calendar', '20261223105645_daily_backup', '20261223105704_ai_usage']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  const as = <T = any>(uid: string | null, sql: string, params: unknown[] = [], role = uid ? 'authenticated' : 'anon') =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('app.uid', $1, true)`, [uid ?? ''])
      await tx.exec(`set local role ${role}`)
      return (await tx.query<T>(sql, params)).rows
    })
  const user = async () => (await db.query<{ id: string }>('insert into auth.users default values returning id')).rows[0].id
  const transport = (uid: string, net = { up: true }): Transport => ({
    async push(c) { if (!net.up) throw new Error('mất mạng'); await as(uid, 'select public.push_changes($1::jsonb)', [JSON.stringify(c)]) },
    async pull(s, l) { if (!net.up) throw new Error('mất mạng'); return as(uid, 'select * from public.pull_changes($1, $2)', [s, l]) },
  })
  return { db, as, user, transport }
}
