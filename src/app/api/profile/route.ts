import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { sanitizeDisplayName } from "@/lib/handles";
import { ensureVendBenchSchema } from "@/lib/schema";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      displayName: null,
    });
  }

  const sql = getSql();
  let customName: string | null = null;

  if (sql) {
    try {
      await ensureVendBenchSchema();
      const userIds = getSessionUserIds(session);
      const rows = await sql`
        SELECT display_name
        FROM player_profiles
        WHERE user_id = ANY(${userIds})
        ORDER BY updated_at DESC
        LIMIT 1
      `;
      if (rows[0] && typeof rows[0].display_name === "string") {
        customName = rows[0].display_name;
      }
    } catch (err) {
      console.error("[api/profile GET]", err);
    }
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    },
    displayName: customName ?? sanitizeDisplayName(session.user.name) ?? "Operator",
    hasCustomDisplayName: Boolean(customName),
  });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  const body = (await req.json()) as { displayName?: string; guestId?: string };
  const cleanName = sanitizeDisplayName(body.displayName);

  if (!cleanName) {
    return NextResponse.json(
      { error: "Display name must be 1–24 characters with no control characters." },
      { status: 400 },
    );
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: true, displayName: cleanName, dbConfigured: false });
  }

  try {
    await ensureVendBenchSchema();

    if (session) {
      const userIds = getSessionUserIds(session);
      await sql`
        INSERT INTO player_profiles (user_id, display_name, updated_at)
        VALUES (${session.user.id}, ${cleanName}, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET display_name = EXCLUDED.display_name, updated_at = NOW()
      `;

      // Reflect updated display name immediately on existing leaderboard runs
      await sql`
        UPDATE completed_runs
        SET display_name = ${cleanName}
        WHERE user_id = ANY(${userIds})
      `;

      return NextResponse.json({ saved: true, displayName: cleanName, authenticated: true });
    }

    // Guest name update: also reflect on existing guest leaderboard runs
    const guestId =
      typeof body.guestId === "string" && body.guestId.trim()
        ? body.guestId.trim().slice(0, 64)
        : null;
    if (guestId) {
      await sql`
        UPDATE completed_runs
        SET display_name = ${cleanName}
        WHERE guest_id = ${guestId}
      `;
    }

    return NextResponse.json({ saved: true, displayName: cleanName, authenticated: false });
  } catch (err) {
    console.error("[api/profile PUT]", err);
    return NextResponse.json({ error: "Failed to save display name" }, { status: 500 });
  }
}
