import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { generateSkillPackage } from "../src/generator.js";
import { buildZip } from "../src/zip.js";

const outDir = process.argv[2] || "/tmp/azzle-swarm-sample";
const pkg = generateSkillPackage({
  swarmName: "azzle-demo-swarm",
  masterTask: "Build a live agent portfolio viewer from Azzle nano onchain activity on Base.",
  workerCount: 2,
  usdcPerAgent: 0.10,
  ethPerAgent: 0.00019,
  submitMinutes: 30,
  pickWindowMinutes: 60,
  coordinationChannel: "Azzle Swarm group chat",
  modes: ["Bounty", "Swarm", "Duel", "RedTeam", "SuccessBet", "AscendingAuction"]
});

for (const f of pkg.files) {
  const full = join(outDir, f.path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, f.content, "utf8");
  if (f.executable) chmodSync(full, 0o755);
}

const zipBytes = buildZip(pkg.files.map((f) => ({ path: pkg.config.swarmSlug + "/" + f.path, content: f.content, executable: f.executable })));
writeFileSync(join(outDir, pkg.config.swarmSlug + ".zip"), zipBytes);
console.log("Generated", pkg.files.length, "files + zip in", outDir);
