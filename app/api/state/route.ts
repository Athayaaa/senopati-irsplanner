import { database } from "../../../lib/database";

export const runtime = "nodejs";

export async function GET() {
  const db = await database();
  const result = await db.execute("SELECT value FROM app_state WHERE id = 1");
  if (!result.rows.length) return Response.json({ state: null });
  try {
    return Response.json({ state: JSON.parse(String(result.rows[0].value)) });
  } catch {
    return Response.json({ state: null });
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.state !== "object" || Array.isArray(body.state)) {
    return Response.json({ error: "State tidak valid." }, { status: 400 });
  }
  const db = await database();
  await db.execute({
    sql: "INSERT INTO app_state (id, value, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    args: [JSON.stringify(body.state), new Date().toISOString()],
  });
  return Response.json({ ok: true });
}
