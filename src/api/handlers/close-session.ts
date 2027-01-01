import { z } from "zod";
import { closeSession } from "../../sessions/closer";
import { assertOwnership, type Handler } from "../router";
import { jsonResponse, errorResponse } from "../envelope";
import { enqueueWebhook } from "../../publisher/enqueue";

const Req = z.object({ session_id: z.string().uuid() });

export const closeSessionHandler: Handler = async (req, ctx) => {
  const parsed = Req.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "invalid_request", parsed.error.message, ctx.requestId);
  const sess = ctx.db.raw.query<{ cwd: string; webhook_url: string; adapter_id: string }, [string]>(
    "SELECT cwd, webhook_url, adapter_id FROM sessions WHERE id = ? AND status IN ('live','launching','recovering')"
  ).get(parsed.data.session_id) as any;
  if (!sess) return errorResponse(404, "not_found", "no live session with that id", ctx.requestId);
  assertOwnership(ctx, sess.adapter_id);

  // Stop a running turn first: closing stdin alone lets it work on until closeSession's timeout.
  const busy = ctx.db.raw.query("SELECT 1 FROM turns WHERE session_id = ? AND status = 'dispatching'").get(parsed.data.session_id);
  if (busy) {
    try { ctx.runtime.get(parsed.data.session_id)?.interrupt(); } catch { /* worker already gone */ }
  }

  // Async close; respond immediately. closeSession returns once the worker
  // has actually exited (or been killed), so no teardown poll is needed.
  (async () => {
    try {
      await closeSession({ runtime: ctx.runtime, sessionId: parsed.data.session_id, workdir: sess.cwd, timeoutMs: 10_000 });
      ctx.db.raw.run("UPDATE sessions SET status = 'closed', updated_at = ? WHERE id = ?", [Date.now(), parsed.data.session_id]);
      enqueueWebhook(ctx.db, {
        eventType: "session_closed",
        sessionId: parsed.data.session_id,
        adapterId: sess.adapter_id,
        webhookUrl: sess.webhook_url,
      });
    } catch (err) {
      ctx.logger.error("close_session.async_failed", { session_id: parsed.data.session_id, error: String(err) });
    }
  })();
  return jsonResponse(200, { session_id: parsed.data.session_id, status: "closing" });
};
