import { z } from "zod";
import { assertAdmin, type Handler } from "../router";
import { jsonResponse, errorResponse } from "../envelope";

const Req = z.object({}).optional();

export const pauseHandler: Handler = async (req, ctx) => {
  assertAdmin(ctx);
  const body = await req.json().catch(() => ({}));
  const parsed = Req.safeParse(body);
  if (!parsed.success) return errorResponse(400, "invalid_request", parsed.error.message, ctx.requestId);

  ctx.modeController.pause();

  return jsonResponse(200, { mode: "paused" });
};
