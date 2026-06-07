import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import {
  initWidgetPackage,
  inspectWidgetZip,
  packageWidget,
  validateWidgetPackage
} from "./index";

const tempRoots: string[] = [];

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe("widget tools", () => {
  it("rejects manifests with missing declared entries", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "manifest.json"),
      JSON.stringify(validManifest({ entry: "dist/module.js" }), null, 2)
    );

    const result = validateWidgetPackage(root);

    expect(result.ok).toBe(false);
    expect(result.errors).toContain("declared entry does not exist: dist/module.js");
  });

  it("creates a module starter that validates", () => {
    const root = tempDir();
    const target = join(root, "deep-breath");

    initWidgetPackage(target, {
      renderer: "module",
      id: "com.example.deep-breath",
      name: "Deep Breath"
    });

    const manifest = JSON.parse(readFileSync(join(target, "manifest.json"), "utf8"));
    const result = validateWidgetPackage(target);

    expect(manifest.id).toBe("com.example.deep-breath");
    expect(manifest.name).toBe("Deep Breath");
    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });

  const itWithZipTools = hasZipTools() ? it : it.skip;

  itWithZipTools("packages and inspects a widget zip", () => {
    const root = tempDir();
    const widgetRoot = join(root, "sample");
    const outDir = join(root, "out");
    mkdirSync(resolve(widgetRoot, "dist"), { recursive: true });
    writeFileSync(join(widgetRoot, "manifest.json"), JSON.stringify(validManifest(), null, 2));
    writeFileSync(join(widgetRoot, "dist/module.js"), "export function mount() {}\n");

    const packaged = packageWidget(widgetRoot, { outDir });
    const inspected = inspectWidgetZip(packaged.outputPath);

    expect(existsSync(packaged.outputPath)).toBe(true);
    expect(inspected.ok).toBe(true);
    expect(inspected.manifest?.id).toBe("com.example.sample");
    expect(inspected.files).toContain("com.example.sample/manifest.json");
    expect(inspected.files).toContain("com.example.sample/dist/module.js");
  });

  itWithZipTools("does not package previous widget zips from dist", () => {
    const root = tempDir();
    const widgetRoot = join(root, "sample");
    const outDir = join(widgetRoot, "dist/widgets");
    mkdirSync(resolve(widgetRoot, "dist"), { recursive: true });
    writeFileSync(join(widgetRoot, "manifest.json"), JSON.stringify(validManifest(), null, 2));
    writeFileSync(join(widgetRoot, "dist/module.js"), "export function mount() {}\n");

    const first = packageWidget(widgetRoot, { outDir });
    expect(existsSync(first.outputPath)).toBe(true);

    const second = packageWidget(widgetRoot, { outDir });
    const inspected = inspectWidgetZip(second.outputPath);

    expect(inspected.ok).toBe(true);
    expect(inspected.files.some((file) => file.endsWith(".wk-widget.zip"))).toBe(false);
  });
});

function tempDir() {
  const root = mkdtempSync(join(tmpdir(), "working-kit-widget-tools-"));
  tempRoots.push(root);
  return root;
}

function validManifest(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    id: "com.example.sample",
    name: "Sample",
    version: "1.0.0",
    description: "Sample widget.",
    author: "Working Kit Tests",
    entry: "dist/module.js",
    icon: "sparkles",
    permissions: ["storage", "overlay"],
    defaultWindow: {
      kind: "overlay",
      width: 320,
      height: 180,
      position: "bottom-right",
      transparent: true,
      clickThrough: false
    },
    settingsSchema: {},
    surfaces: {
      main: {
        entry: "dist/module.js",
        renderer: "module"
      }
    },
    contributions: [
      {
        id: "dashboard",
        slot: "dashboard.card",
        label: "Sample",
        surface: "main"
      }
    ],
    ...overrides
  };
}

function hasZipTools() {
  const zip = spawnSync("zip", ["-v"], { stdio: "ignore" });
  const unzip = spawnSync("unzip", ["-v"], { stdio: "ignore" });
  return zip.status === 0 && unzip.status === 0;
}
