// main.ts — the entry program: copy game/ + screenshots/ to /output and write dossier.json.
// Node 22, standard library only. Runs twice; both runs must write the same bytes.
import { buildDossier } from "./vendor/makefun-game.ts";
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const gameDir = join(repoRoot, "game");
const shotsDir = join(repoRoot, "screenshots");
if (!existsSync(gameDir)) throw new Error("main.ts: game/ is missing from the repository");
if (!existsSync(shotsDir)) throw new Error("main.ts: screenshots/ is missing from the repository");

// Empty only the CONTENTS of the output directory. Removing the directory
// itself needs write permission on its parent, which the grader user
// (uid 65534, cwd /) does not have — that was an EPERM exit 1 in round 1.
// A previous run's copies inherit the repo's read-only modes, so make each
// child writable first; otherwise the second run dies with EACCES.
function forceRemove(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) {
    rmSync(path, { force: true });
    return;
  }
  if (st.isDirectory()) {
    chmodSync(path, 0o755);
    for (const child of readdirSync(path)) forceRemove(join(path, child));
  } else {
    chmodSync(path, 0o644);
  }
  rmSync(path, { recursive: true, force: true });
}
if (existsSync(outDir)) {
  for (const child of readdirSync(outDir)) {
    forceRemove(join(outDir, child));
  }
}
mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, "game"), { recursive: true });
cpSync(shotsDir, join(outDir, "screenshots"), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log("wrote " + outDir + "/dossier.json (" + dossier.length + " bytes)");
