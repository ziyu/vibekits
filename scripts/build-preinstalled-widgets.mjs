import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = resolve(repoRoot, "preinstalled-widgets.json");
const outputDir = resolve(repoRoot, "apps/desktop/src-tauri/resources/widgets");
const sourceCatalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const widgetCatalog = { widgets: [] };

rmSync(outputDir, { force: true, recursive: true });
mkdirSync(outputDir, { recursive: true });

for (const entry of sourceCatalog.widgets) {
  const widgetDir = resolve(repoRoot, entry.package);
  run("corepack", ["pnpm", "--dir", widgetDir, "package:widget"]);

  const manifest = JSON.parse(readFileSync(resolve(widgetDir, "manifest.json"), "utf8"));
  const fileName = `${manifest.id}-${manifest.version}.vibekits-widget.zip`;
  const artifactPath = resolve(repoRoot, "dist/widgets", fileName);
  const targetPath = resolve(outputDir, fileName);
  const sha256 = sha256File(artifactPath);

  if (manifest.id !== entry.id) {
    throw new Error(`preinstalled catalog id mismatch: ${entry.id} != ${manifest.id}`);
  }

  copyFileSync(artifactPath, targetPath);
  widgetCatalog.widgets.push({
    id: manifest.id,
    version: manifest.version,
    fileName,
    sha256
  });
}

writeFileSync(resolve(outputDir, "widget-catalog.json"), `${JSON.stringify(widgetCatalog, null, 2)}\n`);

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    stdio: "inherit"
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status ?? "unknown"}`);
  }
}

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}
