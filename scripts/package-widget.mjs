import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const widgetRoot = resolve(process.argv[2] ?? process.cwd());
const manifestPath = resolve(widgetRoot, "manifest.json");

if (!existsSync(manifestPath)) {
  throw new Error(`manifest.json was not found in ${widgetRoot}`);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const packageName = basename(widgetRoot);
const stagingRoot = resolve(widgetRoot, ".widget-package");
const packageRoot = resolve(stagingRoot, packageName);
const outputDir = resolve(repoRoot, "dist/widgets");
const outputFile = `${manifest.id}-${manifest.version}.vibekits-widget.zip`;
const outputPath = resolve(outputDir, outputFile);

if (!existsSync(resolve(widgetRoot, "dist"))) {
  throw new Error(`dist/ was not found in ${widgetRoot}. Run the widget build first.`);
}

rmSync(stagingRoot, { force: true, recursive: true });
rmSync(outputPath, { force: true });
mkdirSync(packageRoot, { recursive: true });
mkdirSync(outputDir, { recursive: true });

copyFileSync(manifestPath, resolve(packageRoot, "manifest.json"));
copyIfExists(resolve(widgetRoot, "README.md"), resolve(packageRoot, "README.md"));
copyIfExists(resolve(widgetRoot, "package.json"), resolve(packageRoot, "package.json"));
cpSync(resolve(widgetRoot, "dist"), resolve(packageRoot, "dist"), { recursive: true });

const result = spawnSync("zip", ["-qr", outputPath, packageName], {
  cwd: stagingRoot,
  stdio: "inherit"
});

if (result.status !== 0) {
  throw new Error(`zip failed with status ${result.status ?? "unknown"}`);
}

console.log(outputPath);

function copyIfExists(source, destination) {
  if (existsSync(source)) copyFileSync(source, destination);
}
