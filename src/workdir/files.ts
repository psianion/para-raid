// src/workdir/files.ts — the files a session made, for adapters to show.
import { readdirSync, realpathSync, statSync } from "fs";
import { join, relative, sep } from "path";

export interface SessionFile {
  path: string;   // relative to the session's folder, with forward slashes
  size: number;
}

const MAX_FILES = 50;
// Windows stamps files from a clock that ticks every 16 ms, so a new file can look a little older.
const CLOCK_SLACK_MS = 20;
const hidden = (name: string) => name.startsWith(".") || name === "node_modules";

/** Files changed since `since` (ms), newest first. Skips hidden ones (`.mcp.json`
 *  can hold credentials) and links. A folder that is gone reads as empty. */
export function changedFiles(cwd: string, since: number): SessionFile[] {
  const found: Array<SessionFile & { mtime: number }> = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (hidden(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const { mtimeMs, size } = statSync(full);
        if (mtimeMs >= since - CLOCK_SLACK_MS) found.push({ path: relative(cwd, full).split(sep).join("/"), size, mtime: mtimeMs });
      }
    }
  };
  try { walk(cwd); } catch { /* closed meanwhile, or a file vanished mid-walk */ }
  return found.sort((a, b) => b.mtime - a.mtime).slice(0, MAX_FILES).map(({ path, size }) => ({ path, size }));
}

/** The real path of a file changedFiles() could have listed, or null. */
export function sessionFilePath(cwd: string, path: string): string | null {
  try {
    const root = realpathSync(cwd);
    const full = realpathSync(join(root, path)); // follows links, so one pointing outside is refused
    const inside = relative(root, full).split(sep);
    if (!full.startsWith(root + sep) || inside.some(hidden) || !statSync(full).isFile()) return null;
    return full;
  } catch {
    return null;
  }
}
