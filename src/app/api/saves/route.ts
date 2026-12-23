import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureVendBenchSchema } from "@/lib/schema";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ save: null, authenticated: false }, { status: 200 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ save: null, authenticated: true, dbConfigured: false });
  }

  try {
    await ensureVendBenchSchema();
    const userIds = getSessionUserIds(session);
    const mode = req.nextUrl.searchParams.get("mode");
    const seed = req.nextUrl.searchParams.get("seed");

    const rows =
      mode && seed
        ? await sql`
            SELECT user_id, mode, seed, day, state_json, updated_at
            FROM game_saves
            WHERE user_id = ANY(${userIds})
              AND mode = ${mode}
              AND seed = ${seed}
            ORDER BY updated_at DESC
            LIMIT 1
          `
        : await sql`
            SELECT user_id, mode, seed, day, state_json, updated_at
            FROM game_saves
            WHERE user_id = ANY(${userIds})
            ORDER BY updated_at DESC
            LIMIT 1
          `;

    return NextResponse.json({
      save: rows[0] ?? null,
      authenticated: true,
      dbConfigured: true,
    });
  } catch (err) {
    console.error("[api/saves GET]", err);
    return NextResponse.json({ error: "Failed to load save" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ saved: false, reason: "unauthorized" }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, reason: "db_unconfigured" }, { status: 200 });
  }

  try {
    await ensureVendBenchSchema();
    const body = (await req.json()) as {
      mode?: string;
      seed?: string;
      day?: number;
      stateJson?: unknown;
    };
    const mode = body.mode === "freeplay" ? "freeplay" : "daily";
    const seed = typeof body.seed === "string" ? body.seed.slice(0, 64) : "";
    const day = Number.isFinite(body.day) ? Math.max(1, Math.min(31, Math.floor(body.day!))) : 1;

    if (!seed || !body.stateJson || typeof body.stateJson !== "object") {
      return NextResponse.json({ error: "Invalid save payload" }, { status: 400 });
    }

    await sql`
      INSERT INTO game_saves (user_id, mode, seed, day, state_json, updated_at)
      VALUES (${session.user.id}, ${mode}, ${seed}, ${day}, ${JSON.stringify(body.stateJson)}::jsonb, NOW())
      ON CONFLICT (user_id, mode, seed)
      DO UPDATE SET
        day = EXCLUDED.day,
        state_json = EXCLUDED.state_json,
        updated_at = NOW()
    `;

    return NextResponse.json({ saved: true });
  } catch (err) {
    console.error("[api/saves PUT]", err);
    return NextResponse.json({ error: "Failed to save game" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ deleted: false }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ deleted: false, reason: "db_unconfigured" });
  }

  try {
    await ensureVendBenchSchema();
    const userIds = getSessionUserIds(session);
    const mode = req.nextUrl.searchParams.get("mode");
    const seed = req.nextUrl.searchParams.get("seed");

    if (mode && seed) {
      await sql`
        DELETE FROM game_saves
        WHERE user_id = ANY(${userIds}) AND mode = ${mode} AND seed = ${seed}
      `;
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("[api/saves DELETE]", err);
    return NextResponse.json({ error: "Failed to delete save" }, { status: 500 });
  }
}
