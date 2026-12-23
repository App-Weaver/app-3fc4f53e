import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { validateDailySeedOnServer } from "@/lib/dates";
import { getSql } from "@/lib/db";
import { sanitizeDisplayName } from "@/lib/handles";
import { ensureVendBenchSchema } from "@/lib/schema";

export async function GET(req: NextRequest) {
  const sql = getSql();
  const scope = req.nextUrl.searchParams.get("scope") ?? "daily";
  const seed = req.nextUrl.searchParams.get("seed") ?? "";

  if (!sql) {
    return NextResponse.json({
      entries: [],
      personalBests: [],
      dbConfigured: false,
    });
  }

  try {
    await ensureVendBenchSchema();
    const session = await getServerSession();

    const entries =
      scope === "daily" && seed
        ? await sql`
            SELECT
              r.id,
              COALESCE(p.display_name, r.display_name) AS display_name,
              r.mode,
              r.hard_mode,
              r.seed,
              r.final_net_worth::numeric::float8 AS final_net_worth,
              r.beat_frontier,
              r.days_survived,
              r.medal,
              r.user_id,
              r.guest_id,
              r.created_at
            FROM completed_runs r
            LEFT JOIN player_profiles p ON p.user_id = r.user_id
            WHERE r.mode = 'daily'
              AND r.seed = ${seed}
              AND r.is_official = TRUE
            ORDER BY r.final_net_worth DESC, r.created_at ASC
            LIMIT 25
          `
        : await sql`
            SELECT
              r.id,
              COALESCE(p.display_name, r.display_name) AS display_name,
              r.mode,
              r.hard_mode,
              r.seed,
              r.final_net_worth::numeric::float8 AS final_net_worth,
              r.beat_frontier,
              r.days_survived,
              r.medal,
              r.user_id,
              r.guest_id,
              r.created_at
            FROM completed_runs r
            LEFT JOIN player_profiles p ON p.user_id = r.user_id
            WHERE r.is_official = TRUE
            ORDER BY r.final_net_worth DESC, r.created_at ASC
            LIMIT 25
          `;

    let personalBests: unknown[] = [];
    if (session) {
      const userIds = getSessionUserIds(session);
      personalBests = await sql`
        SELECT
          id, mode, hard_mode, seed,
          final_net_worth::numeric::float8 AS final_net_worth,
          beat_frontier, days_survived, medal, is_official, created_at
        FROM completed_runs
        WHERE user_id = ANY(${userIds})
        ORDER BY created_at DESC
        LIMIT 20
      `;
    }

    return NextResponse.json({
      entries,
      personalBests,
      dbConfigured: true,
    });
  } catch (err) {
    console.error("[api/runs GET]", err);
    return NextResponse.json({ error: "Failed to load leaderboard" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ recorded: false, dbConfigured: false }, { status: 200 });
  }

  try {
    await ensureVendBenchSchema();
    const session = await getServerSession();
    const body = (await req.json()) as {
      id?: string;
      guestId?: string;
      displayName?: string;
      mode?: string;
      hardMode?: boolean;
      isPractice?: boolean;
      seed?: string;
      finalNetWorth?: number;
      beatFrontier?: boolean;
      daysSurvived?: number;
      medal?: string;
      receiptJson?: unknown;
    };

    const mode = body.mode === "freeplay" ? "freeplay" : "daily";
    const seed = typeof body.seed === "string" ? body.seed.trim().slice(0, 64) : "";
    const hardMode = Boolean(body.hardMode);
    const finalNetWorth = Number.isFinite(body.finalNetWorth)
      ? Math.round(body.finalNetWorth!)
      : 0;
    const beatFrontier = Boolean(body.beatFrontier);
    const daysSurvived = Number.isFinite(body.daysSurvived)
      ? Math.max(1, Math.min(30, Math.floor(body.daysSurvived!)))
      : 1;
    const medal =
      typeof body.medal === "string" &&
      ["none", "bronze", "silver", "gold", "frontier"].includes(body.medal)
        ? body.medal
        : "none";

    if (!seed) {
      return NextResponse.json({ error: "Missing seed" }, { status: 400 });
    }

    let isOfficial = !body.isPractice;
    if (mode === "daily") {
      const check = validateDailySeedOnServer(seed, true);
      if (!check.valid) {
        return NextResponse.json({ error: "Invalid daily seed date" }, { status: 400 });
      }
      if (!check.isOfficialWindow) {
        isOfficial = false;
      }
    }

    const userId = session?.user.id ?? null;
    const guestId =
      !userId && typeof body.guestId === "string" && body.guestId.trim()
        ? body.guestId.trim().slice(0, 64)
        : null;

    if (!userId && !guestId) {
      return NextResponse.json({ error: "Player identifier required" }, { status: 400 });
    }

    // Resolve display name: custom profile name > provided sanitized name > session name > Operator
    let displayName = sanitizeDisplayName(body.displayName);
    if (userId) {
      const userIds = getSessionUserIds(session!);
      const profileRows = await sql`
        SELECT display_name FROM player_profiles WHERE user_id = ANY(${userIds}) LIMIT 1
      `;
      const profileName = profileRows[0]?.display_name;
      if (typeof profileName === "string" && profileName.trim()) {
        displayName = profileName.trim();
      } else if (!displayName) {
        displayName = sanitizeDisplayName(session!.user.name) ?? "Operator";
      }
    } else if (!displayName) {
      displayName = "GuestVendor";
    }

    // Enforce 1 official scored attempt per player per daily seed
    if (mode === "daily" && isOfficial) {
      const existing = userId
        ? await sql`
            SELECT id FROM completed_runs
            WHERE user_id = ANY(${getSessionUserIds(session!)})
              AND mode = 'daily'
              AND seed = ${seed}
              AND is_official = TRUE
            LIMIT 1
          `
        : await sql`
            SELECT id FROM completed_runs
            WHERE guest_id = ${guestId}
              AND mode = 'daily'
              AND seed = ${seed}
              AND is_official = TRUE
            LIMIT 1
          `;
      if (existing.length > 0) {
        isOfficial = false;
      }
    }

    const id =
      typeof body.id === "string" && body.id.trim().length > 0
        ? body.id.trim().slice(0, 64)
        : randomUUID();

    await sql`
      INSERT INTO completed_runs (
        id, user_id, guest_id, display_name, mode, hard_mode, is_official,
        seed, final_net_worth, beat_frontier, days_survived, medal, receipt_json
      )
      VALUES (
        ${id},
        ${userId},
        ${guestId},
        ${displayName},
        ${mode},
        ${hardMode},
        ${isOfficial},
        ${seed},
        ${finalNetWorth},
        ${beatFrontier},
        ${daysSurvived},
        ${medal},
        ${JSON.stringify(body.receiptJson ?? {})}::jsonb
      )
      ON CONFLICT (id) DO NOTHING
    `;

    // Clear active save for that run once completed
    if (userId) {
      await sql`
        DELETE FROM game_saves
        WHERE user_id = ANY(${getSessionUserIds(session!)})
          AND mode = ${mode}
          AND seed = ${seed}
      `;
    }

    return NextResponse.json({ recorded: true, id, isOfficial, displayName });
  } catch (err) {
    console.error("[api/runs POST]", err);
    return NextResponse.json({ error: "Failed to record run" }, { status: 500 });
  }
}
