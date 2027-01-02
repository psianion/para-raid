import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { sessionFileHandler } from "./session-file";
import { createDb } from "../../db";
import type { HandlerCtx } from "../router";

let cwd: string;
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "pararaid-file-"));
  writeFileSync(join(cwd, "a b.md"), "hello");
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

function get(path: string, adapterId = "test", id = "s1") {
  const db = createDb(":memory:");
  db.raw.run(
    "INSERT INTO sessions (id, adapter_id, adapter_ref, status, cwd, mcp_bundle, webhook_url, created_at, updated_at) VALUES ('s1','test','r','live',?,'','http://x',1,1)",
    [cwd],
  );
  const req = new Request(`http://x/v1/sessions/${id}/file?path=${encodeURIComponent(path)}`);
  return sessionFileHandler(req, { db, adapter_id: adapterId } as unknown as HandlerCtx, { id });
}

test("serves a file from the session's folder", async () => {
  const res = await get("a b.md");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("hello");
});

test("404s for an unknown file or session, 403s for another adapter", async () => {
  expect((await get("../x")).status).toBe(404);
  expect((await get("a b.md", "test", "nope")).status).toBe(404);
  expect(get("a b.md", "intruder")).rejects.toThrow(/own this session/);
});
