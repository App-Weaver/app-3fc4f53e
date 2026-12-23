import { getSql } from "@/lib/db";

let schemaPromise: Promise<void> | null = null;

export async function ensureVendBenchSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;

  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS game_saves (
          user_id TEXT NOT NULL,
          mode TEXT NOT NULL,
          seed TEXT NOT NULL,
          day INTEGER NOT NULL,
          state_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, mode, seed)
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS completed_runs (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          guest_id TEXT,
          display_name TEXT NOT NULL,
          mode TEXT NOT NULL,
          hard_mode BOOLEAN NOT NULL DEFAULT FALSE,
          is_official BOOLEAN NOT NULL DEFAULT TRUE,
          seed TEXT NOT NULL,
          final_net_worth NUMERIC NOT NULL,
          beat_frontier BOOLEAN NOT NULL DEFAULT FALSE,
          days_survived INTEGER NOT NULL,
          medal TEXT NOT NULL DEFAULT 'none',
          receipt_json JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_completed_runs_mode_seed_score
        ON completed_runs (mode, seed, final_net_worth DESC)
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_completed_runs_user_created
        ON completed_runs (user_id, created_at DESC)
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS player_profiles (
          user_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }

  await schemaPromise;
  return true;
}
