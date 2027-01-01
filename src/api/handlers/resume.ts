import { z } from "zod";
import { assertAdmin, type Handler } from "../router";
import { jsonResponse, errorResponse } from "../envelope";

const Req = z.object({}).optional();

export const resumeHandler: Handler = async (req, ctx) => {
  assertAdmin(ctx);
  const body = await req.json().catch(() => ({}));
  const parsed = Req.safeParse(body);
  if (!parsed.success) return errorResponse(400, "invalid_request", parsed.error.message, ctx.requestId);

  ctx.modeController.resume();

  return jsonResponse(200, { mode: "running" });
};
