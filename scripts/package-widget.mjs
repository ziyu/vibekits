import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const widgetRoot = resolve(process.argv[2] ?? process.cwd());
const outputDir = resolve(repoRoot, "dist/widgets");
const widgetToolsEntry = resolve(repoRoot, "packages/widget-tools/dist/index.js");

if (!existsSync(widgetToolsEntry)) {
  run("corepack", ["pnpm", "--filter", "@vibekits/shared", "build"]);
  run("corepack", ["pnpm", "--filter", "@vibekits/widget-tools", "build"]);
}

const { packageWidget } = await import(`file://${widgetToolsEntry}`);
const result = packageWidget(widgetRoot, { outDir: outputDir });
console.log(result.outputPath);

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    stdio: "inherit"
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with status ${result.status ?? "unknown"}`);
  }
}
