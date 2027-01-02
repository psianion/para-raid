import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { changedFiles, sessionFilePath } from "./files";

let root: string, cwd: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "pararaid-files-"));
  cwd = join(root, "work");
  mkdirSync(join(cwd, "docs"), { recursive: true });
  mkdirSync(join(cwd, ".config"));
  mkdirSync(join(root, "work-other"));
  writeFileSync(join(cwd, "post.md"), "hello");
  writeFileSync(join(cwd, "docs", "a.txt"), "a");
  writeFileSync(join(cwd, ".mcp.json"), "{}");
  writeFileSync(join(cwd, ".config", "x"), "x");
  writeFileSync(join(root, "work-other", "secret.txt"), "s");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("lists files changed since a time, without hidden ones", () => {
  utimesSync(join(cwd, "docs", "a.txt"), 1000, 1000);
  expect(changedFiles(cwd, 2_000_000)).toEqual([{ path: "post.md", size: 5 }]);
  expect(changedFiles(cwd, 0).map((f) => f.path)).toEqual(["post.md", "docs/a.txt"]);
  expect(changedFiles(join(root, "gone"), 0)).toEqual([]);
});

test("only resolves files inside the folder that aren't hidden", () => {
  expect(sessionFilePath(cwd, "docs/a.txt")).toEndWith("a.txt");
  for (const path of ["../work-other/secret.txt", join(root, "work-other", "secret.txt"), ".mcp.json", ".config/x", "docs/../.mcp.json", "docs", "", "gone.txt"]) {
    expect(sessionFilePath(cwd, path)).toBeNull();
  }
});

test("doesn't follow a link out of the folder", () => {
  symlinkSync(join(root, "work-other"), join(cwd, "link"), "junction");
  expect(sessionFilePath(cwd, "link/secret.txt")).toBeNull();
  expect(changedFiles(cwd, 0).map((f) => f.path)).not.toContain("link/secret.txt");
});
