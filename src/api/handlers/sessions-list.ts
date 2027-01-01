import { ADMIN_ID, type Handler } from "../router";
import { jsonResponse, errorResponse } from "../envelope";

interface SessionRow {
  id: string;
  adapter_id: string;
  adapter_ref: string;
  status: string;
  cwd: string;
  created_at: number;
  updated_at: number;
  last_turn_at: number | null;
  recovery_expires_at: number | null;
  mcp_bundle: string;
  /** When the running turn started; null = idle. */
  running_since: number | null;
  queued_turns: number;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export const sessionsListHandler: Handler = async (req, ctx) => {
  const url = new URL(req.url);
  // Admin may filter by any adapter_id (or none); a regular adapter is forced
  // to its own rows regardless of the query param.
  const adapterId = ctx.adapter_id === ADMIN_ID
    ? url.searchParams.get("adapter_id")
    : (ctx.adapter_id ?? null);
  const status = url.searchParams.get("status");
  const limitRaw = url.searchParams.get("limit");
  const cursorRaw = url.searchParams.get("cursor");

  let limit = DEFAULT_LIMIT;
  if (limitRaw !== null) {
    const n = Number(limitRaw);
    if (!Number.isFinite(n) || n <= 0) return errorResponse(400, "invalid_request", "limit must be a positive integer", ctx.requestId);
    limit = Math.min(Math.floor(n), MAX_LIMIT);
  }

  let cursor: number | null = null;
  if (cursorRaw !== null) {
    const c = Number(cursorRaw);
    if (!Number.isFinite(c)) return errorResponse(400, "invalid_request", "cursor must be a number", ctx.requestId);
    cursor = c;
  }

  const where: string[] = [];
  const args: Array<string | number> = [];
  if (cursor !== null) { where.push("created_at < ?"); args.push(cursor); }
  if (adapterId)       { where.push("adapter_id = ?"); args.push(adapterId); }
  if (status)          { where.push("status = ?");     args.push(status); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const sql = `SELECT id, adapter_id, adapter_ref, status, cwd,
                      created_at, updated_at, last_turn_at, recovery_expires_at, mcp_bundle,
                      (SELECT MIN(dispatched_at) FROM turns WHERE session_id = sessions.id AND status = 'dispatching') AS running_since,
                      (SELECT COUNT(*) FROM turns WHERE session_id = sessions.id AND status IN ('pending','queued')) AS queued_turns
               FROM sessions ${whereSql}
               ORDER BY created_at DESC
               LIMIT ?`;
  args.push(limit);

  const rows = ctx.db.raw.query<SessionRow, typeof args>(sql).all(...args) as SessionRow[];
  const nextCursor = rows.length === limit ? rows[rows.length - 1].created_at : null;

  return jsonResponse(200, { sessions: rows, next_cursor: nextCursor, worker: ctx.config.worker });
};
