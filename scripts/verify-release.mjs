import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = resolve(
  repoRoot,
  "apps/desktop/src-tauri/resources/widgets/widget-catalog.json"
);
const widgetResourceDir = dirname(catalogPath);
const widgetCli = resolve(repoRoot, "packages/widget-tools/dist/cli.js");

if (!existsSync(catalogPath)) {
  fail(`widget catalog was not found: ${catalogPath}`);
}

if (!existsSync(widgetCli)) {
  fail("widget tools CLI was not built. Run pnpm build before release verification.");
}

const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
if (!Array.isArray(catalog.widgets) || catalog.widgets.length === 0) {
  fail("widget catalog must contain at least one widget");
}

for (const widget of catalog.widgets) {
  if (!widget.id || !widget.version || !widget.fileName || !widget.sha256) {
    fail(`widget catalog entry is incomplete: ${JSON.stringify(widget)}`);
  }

  const zipPath = resolve(widgetResourceDir, widget.fileName);
  if (!existsSync(zipPath)) {
    fail(`widget zip was not found: ${zipPath}`);
  }

  const actualHash = sha256File(zipPath);
  if (actualHash !== widget.sha256) {
    fail(`widget hash mismatch for ${widget.fileName}: ${actualHash} != ${widget.sha256}`);
  }

  const result = spawnSync(process.execPath, [widgetCli, "inspect", zipPath], {
    cwd: repoRoot,
    encoding: "utf8"
  });
  if (result.status !== 0 || !result.stdout.includes("Valid: yes")) {
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    fail(`widget inspect failed for ${widget.fileName}`);
  }
}

console.log(`Verified ${catalog.widgets.length} preinstalled widget packages.`);

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

