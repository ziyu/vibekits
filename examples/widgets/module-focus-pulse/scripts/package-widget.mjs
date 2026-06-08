import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageName = "module-focus-pulse";
const packageRoot = resolve(root, ".widget-package", packageName);
const outputDir = resolve(root, "../../../dist/widgets");
const outputFile = "com.example.module-focus-pulse-1.0.0.vibekits-widget.zip";

if (!existsSync(resolve(root, "dist/module.js"))) {
  throw new Error("Run pnpm build before packaging the widget.");
}

rmSync(resolve(root, ".widget-package"), { force: true, recursive: true });
rmSync(resolve(outputDir, outputFile), { force: true });
mkdirSync(resolve(packageRoot, "dist"), { recursive: true });
mkdirSync(outputDir, { recursive: true });

copyFileSync(resolve(root, "manifest.json"), resolve(packageRoot, "manifest.json"));
copyFileSync(resolve(root, "README.md"), resolve(packageRoot, "README.md"));
copyFileSync(resolve(root, "package.json"), resolve(packageRoot, "package.json"));
copyFileSync(resolve(root, "dist/module.js"), resolve(packageRoot, "dist/module.js"));
copyFileSync(resolve(root, "dist/module.d.ts"), resolve(packageRoot, "dist/module.d.ts"));

const result = spawnSync("zip", ["-r", resolve(outputDir, outputFile), packageName], {
  cwd: resolve(root, ".widget-package"),
  stdio: "inherit"
});

if (result.status !== 0) {
  throw new Error(`zip failed with status ${result.status ?? "unknown"}`);
}
