import fs from "node:fs";
import path from "node:path";

/**
 * Minimal .env loader for the command-line scripts.
 * Next.js loads .env.local on its own; plain node/tsx does not.
 */
export function loadEnvLocal(): void {
  for (const file of [".env.local", ".env"]) {
    const fullPath = path.join(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;

    for (const line of fs.readFileSync(fullPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;

      const [, key, rawValue] = match;
      let value = rawValue.trim();

      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      // Real environment variables win over the file.
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}
