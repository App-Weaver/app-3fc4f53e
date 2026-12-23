import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import type { GameProgressReport } from "@/lib/hub-bridge";
import { ensureVendBenchSchema } from "@/lib/schema";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { synced: false, reason: "unauthorized", reports: [] as GameProgressReport[] },
      { status: 401 },
    );
  }

  const rawDays = Number(req.nextUrl.searchParams.get("days") ?? 14);
  const days = Number.isFinite(rawDays) ? Math.min(60, Math.max(1, Math.floor(rawDays))) : 14;

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      synced: true,
      days,
      reports: [] as GameProgressReport[],
    });
  }

  try {
    await ensureVendBenchSchema();
    const userIds = getSessionUserIds(session);

    const [runs, saves] = await Promise.all([
      sql`
        SELECT seed, final_net_worth::numeric::float8 AS final_net_worth, medal, days_survived, created_at
        FROM completed_runs
        WHERE user_id = ANY(${userIds})
          AND mode = 'daily'
          AND created_at >= NOW() - (${days} * INTERVAL '1 day')
        ORDER BY created_at DESC
      `,
      sql`
        SELECT seed, day, updated_at
        FROM game_saves
        WHERE user_id = ANY(${userIds})
          AND mode = 'daily'
          AND updated_at >= NOW() - (${days} * INTERVAL '1 day')
      `,
    ]);

    const byDate = new Map<string, GameProgressReport>();

    for (const s of saves) {
      const date = String(s.seed ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      byDate.set(date, {
        date,
        status: "in-progress",
        summaryNote: `Day ${Number(s.day ?? 1)}/30`,
        updatedAt: new Date(String(s.updated_at)).toISOString(),
      });
    }

    for (const r of runs) {
      const date = String(r.seed ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const nw = Math.round(Number(r.final_net_worth ?? 0));
      const medal = String(r.medal ?? "none");
      byDate.set(date, {
        date,
        status: "solved",
        summaryNote: `$${nw.toLocaleString()} NW`,
        metrics: {
          score: nw,
          medal: medal !== "none" ? medal : undefined,
        },
        updatedAt: new Date(String(r.created_at)).toISOString(),
      });
    }

    return NextResponse.json({
      synced: true,
      days,
      reports: Array.from(byDate.values()),
    });
  } catch (err) {
    console.error("[api/hub-summary GET]", err);
    return NextResponse.json({
      synced: false,
      days,
      reports: [] as GameProgressReport[],
    });
  }
}
