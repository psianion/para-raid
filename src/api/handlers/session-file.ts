import { assertOwnership, type Handler } from "../router";
import { errorResponse } from "../envelope";
import { sessionFilePath } from "../../workdir/files";

/** GET /v1/sessions/:id/file?path=… — one file from the session's folder. */
export const sessionFileHandler: Handler = async (req, ctx, params) => {
  const sess = ctx.db.raw.query<{ adapter_id: string; cwd: string }, [string]>(
    "SELECT adapter_id, cwd FROM sessions WHERE id = ?",
  ).get(params.id ?? "");
  if (!sess) return errorResponse(404, "not_found", "no session with that id", ctx.requestId);
  assertOwnership(ctx, sess.adapter_id);

  const path = sessionFilePath(sess.cwd, new URL(req.url).searchParams.get("path") ?? "");
  if (!path) return errorResponse(404, "not_found", "no such file in the session's folder", ctx.requestId);
  return new Response(Bun.file(path), { headers: { "Content-Type": "application/octet-stream" } });
};
