import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertWidgetManifest,
  validateWidgetManifest,
  type WidgetContributionDescriptor,
  type WidgetManifest
} from "@vibekits/shared";
import { createZip, readZip } from "./zip.js";

export interface DiagnosticResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface ValidateOptions {
  checkFiles?: boolean;
}

export interface PackageOptions {
  outDir: string;
  includeSource?: boolean;
  includeLockfiles?: boolean;
}

export interface PackageResult {
  outputPath: string;
  manifest: WidgetManifest;
  warnings: string[];
}

export interface InspectResult extends DiagnosticResult {
  manifest?: WidgetManifest;
  files: string[];
  rootDir?: string;
}

export interface InitOptions {
  renderer: "module" | "iframe";
  id?: string;
  name?: string;
}

const LOCKFILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb"
]);

const DEFAULT_EXCLUDES = new Set(["node_modules", ".git", ".widget-package"]);

export function validateWidgetPackage(target: string, options: ValidateOptions = {}): DiagnosticResult {
  const packageDir = resolve(target);
  const manifestPath = resolveManifestPath(packageDir);
  const warnings: string[] = [];

  if (!existsSync(manifestPath)) {
    return { ok: false, errors: [`manifest.json was not found at ${manifestPath}`], warnings };
  }

  const manifestResult = readManifest(manifestPath);
  if (!manifestResult.ok) return manifestResult;

  const result = validateWidgetManifest(manifestResult.manifest);
  const errors = [...result.errors];
  const manifest = result.ok ? assertWidgetManifest(manifestResult.manifest) : undefined;

  if (manifest && options.checkFiles !== false) {
    errors.push(...validateManifestFiles(dirname(manifestPath), manifest));
    errors.push(...validateContributionSurfaces(manifest));
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function inspectWidgetZip(zipPath: string): InspectResult {
  const absoluteZip = resolve(zipPath);
  const warnings: string[] = [];
  if (!existsSync(absoluteZip)) {
    return { ok: false, errors: [`zip file was not found: ${absoluteZip}`], warnings, files: [] };
  }

  let entries: ReturnType<typeof readZip>;
  try {
    entries = readZip(readFileSync(absoluteZip));
  } catch (error) {
    return { ok: false, errors: [`failed to read zip: ${formatError(error)}`], warnings, files: [] };
  }

  const files = entries.map((entry) => entry.path);
  const manifestEntry = findManifestEntry(files);
  if (!manifestEntry) {
    return { ok: false, errors: ["manifest.json was not found in the zip"], warnings, files };
  }

  const manifestFile = entries.find((entry) => entry.path === manifestEntry);
  if (!manifestFile) return { ok: false, errors: ["manifest.json was not found in the zip"], warnings, files };

  const parsed = parseJson(manifestFile.data.toString("utf8"), "manifest.json");
  if (!parsed.ok) return { ok: false, errors: parsed.errors, warnings, files };

  const validation = validateWidgetManifest(parsed.value);
  const rootDir = manifestEntry.endsWith("/manifest.json") ? manifestEntry.slice(0, -"manifest.json".length) : "";
  const manifest = validation.ok ? assertWidgetManifest(parsed.value) : undefined;
  const errors = [...validation.errors];

  if (manifest) {
    errors.push(...validateManifestEntries(files, rootDir, manifest));
    errors.push(...validateContributionSurfaces(manifest));
  }

  if (files.some((file) => file.includes("/node_modules/") || file.startsWith("node_modules/"))) {
    warnings.push("zip contains node_modules; widget packages should ship built assets only");
  }

  return { ok: errors.length === 0, errors, warnings, files, rootDir, manifest };
}

export function packageWidget(packageDir: string, options: PackageOptions): PackageResult {
  const widgetRoot = resolve(packageDir);
  const manifestPath = resolve(widgetRoot, "manifest.json");
  const validation = validateWidgetPackage(widgetRoot);
  if (!validation.ok) {
    throw new Error(validation.errors.join("\n"));
  }

  const manifest = assertWidgetManifest(JSON.parse(readFileSync(manifestPath, "utf8")));
  const packageName = safePackageDirName(manifest.id);
  const stagingRoot = resolve(widgetRoot, ".widget-package");
  const packageRoot = resolve(stagingRoot, packageName);
  const outputDir = resolve(options.outDir);
  const outputPath = resolve(outputDir, `${manifest.id}-${manifest.version}.vibekits-widget.zip`);

  rmSync(stagingRoot, { force: true, recursive: true });
  rmSync(outputPath, { force: true });
  mkdirSync(packageRoot, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  copyPackageFiles(widgetRoot, packageRoot, manifest, {
    includeSource: options.includeSource === true,
    includeLockfiles: options.includeLockfiles === true
  });

  const zip = createZip(collectZipFiles(stagingRoot, packageName));
  writeFileSync(outputPath, zip);
  rmSync(stagingRoot, { force: true, recursive: true });

  return { outputPath, manifest, warnings: validation.warnings };
}

export function initWidgetPackage(targetDir: string, options: InitOptions): string {
  const destination = resolve(targetDir);
  if (existsSync(destination) && readdirSync(destination).length > 0) {
    throw new Error(`target directory is not empty: ${destination}`);
  }

  const templateRoot = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../templates",
    options.renderer === "iframe" ? "iframe" : "module-js"
  );
  mkdirSync(destination, { recursive: true });
  cpSync(templateRoot, destination, { recursive: true });

  const fallbackName = humanizeName(basename(destination));
  const name = options.name ?? fallbackName;
  const id = options.id ?? `com.example.${slugify(name)}`;
  const manifestPath = resolve(destination, "manifest.json");
  const packageJsonPath = resolve(destination, "package.json");

  rewriteJson(manifestPath, (manifest) => ({
    ...manifest,
    id,
    name,
    description: `${name} widget.`
  }));
  rewriteJson(packageJsonPath, (pkg) => ({
    ...pkg,
    name: slugify(name)
  }));

  return destination;
}

export function formatInspectResult(result: InspectResult): string {
  if (!result.manifest) {
    return [`Valid: ${result.ok ? "yes" : "no"}`, ...formatDiagnostics(result)].join("\n");
  }

  const manifest = result.manifest;
  const lines = [
    `ID: ${manifest.id}`,
    `Name: ${manifest.name}`,
    `Version: ${manifest.version}`,
    `Permissions: ${manifest.permissions.length > 0 ? manifest.permissions.join(", ") : "(none)"}`,
    `Surfaces: ${Object.keys(manifest.surfaces ?? {}).join(", ") || "(entry only)"}`,
    `Contributions: ${formatContributions(manifest.contributions ?? [])}`,
    `Files: ${result.files.length}`,
    `Valid: ${result.ok ? "yes" : "no"}`
  ];

  return [...lines, ...formatDiagnostics(result)].join("\n");
}

export function formatDiagnostics(result: DiagnosticResult): string[] {
  const lines: string[] = [];
  for (const error of result.errors) lines.push(`Error: ${error}`);
  for (const warning of result.warnings) lines.push(`Warning: ${warning}`);
  return lines;
}

function validateManifestFiles(root: string, manifest: WidgetManifest): string[] {
  const errors: string[] = [];
  const entries = manifestEntries(manifest);
  for (const entry of entries) {
    const absolute = resolve(root, entry);
    if (!isInside(root, absolute)) {
      errors.push(`entry escapes package directory: ${entry}`);
    } else if (!existsSync(absolute)) {
      errors.push(`declared entry does not exist: ${entry}`);
    } else if (!statSync(absolute).isFile()) {
      errors.push(`declared entry is not a file: ${entry}`);
    }
  }
  return errors;
}

function validateManifestEntries(files: string[], rootDir: string, manifest: WidgetManifest): string[] {
  const fileSet = new Set(files);
  const errors: string[] = [];
  for (const entry of manifestEntries(manifest)) {
    const zipEntry = `${rootDir}${entry}`.replaceAll("\\", "/");
    if (!fileSet.has(zipEntry)) errors.push(`declared entry is missing from zip: ${entry}`);
  }
  return errors;
}

function validateContributionSurfaces(manifest: WidgetManifest): string[] {
  const errors: string[] = [];
  const surfaces = new Set(["main", "entry", ...Object.keys(manifest.surfaces ?? {})]);
  for (const contribution of manifest.contributions ?? []) {
    if (!surfaces.has(contribution.surface)) {
      errors.push(`contribution references an unknown surface: ${contribution.id} -> ${contribution.surface}`);
    }
  }
  return errors;
}

function manifestEntries(manifest: WidgetManifest): string[] {
  return Array.from(
    new Set([
      manifest.entry,
      ...Object.values(manifest.surfaces ?? {}).map((surface) => surface.entry)
    ])
  );
}

function copyPackageFiles(
  sourceRoot: string,
  targetRoot: string,
  manifest: WidgetManifest,
  options: { includeSource: boolean; includeLockfiles: boolean }
) {
  copyFileSync(resolve(sourceRoot, "manifest.json"), resolve(targetRoot, "manifest.json"));
  copyIfExists(resolve(sourceRoot, "README.md"), resolve(targetRoot, "README.md"));
  copyIfExists(resolve(sourceRoot, "package.json"), resolve(targetRoot, "package.json"));

  if (existsSync(resolve(sourceRoot, "dist"))) {
    cpSync(resolve(sourceRoot, "dist"), resolve(targetRoot, "dist"), {
      recursive: true,
      filter: (source) => shouldCopy(sourceRoot, source, options)
    });
  }

  for (const entry of manifestEntries(manifest)) {
    const source = resolve(sourceRoot, entry);
    const target = resolve(targetRoot, entry);
    if (!isInside(sourceRoot, source)) continue;
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }

  if (options.includeSource && existsSync(resolve(sourceRoot, "src"))) {
    cpSync(resolve(sourceRoot, "src"), resolve(targetRoot, "src"), {
      recursive: true,
      filter: (source) => shouldCopy(sourceRoot, source, options)
    });
  }

  if (options.includeLockfiles) {
    for (const lockfile of LOCKFILES) {
      copyIfExists(resolve(sourceRoot, lockfile), resolve(targetRoot, lockfile));
    }
  }
}

function shouldCopy(sourceRoot: string, source: string, options: { includeLockfiles: boolean }) {
  const name = basename(source);
  const rel = relative(sourceRoot, source);
  if (rel.split(sep).some((part) => DEFAULT_EXCLUDES.has(part))) return false;
  if (name.endsWith(".vibekits-widget.zip") || name.endsWith(".wk-widget.zip")) return false;
  if (!options.includeLockfiles && LOCKFILES.has(name)) return false;
  return true;
}

function collectZipFiles(root: string, packageName: string) {
  const packageRoot = resolve(root, packageName);
  const files: Array<{ path: string; data: Buffer }> = [];
  visit(packageRoot);
  files.sort((left, right) => left.path.localeCompare(right.path));
  return files;

  function visit(dir: string) {
    for (const name of readdirSync(dir).sort()) {
      const absolute = resolve(dir, name);
      const stats = statSync(absolute);
      if (stats.isDirectory()) {
        visit(absolute);
      } else if (stats.isFile()) {
        files.push({
          path: `${packageName}/${relative(packageRoot, absolute).replaceAll("\\", "/")}`,
          data: readFileSync(absolute)
        });
      }
    }
  }
}

function resolveManifestPath(target: string): string {
  if (extname(target) === ".json") return target;
  return resolve(target, "manifest.json");
}

function findManifestEntry(files: string[]) {
  if (files.includes("manifest.json")) return "manifest.json";
  return files.find((file) => /^[^/]+\/manifest\.json$/.test(file));
}

function readManifest(path: string): DiagnosticResult & { manifest?: unknown } {
  const parsed = parseJson(readFileSync(path, "utf8"), path);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, warnings: [] };
  return { ok: true, errors: [], warnings: [], manifest: parsed.value };
}

function parseJson(text: string, label: string): { ok: true; value: unknown } | { ok: false; errors: string[] } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, errors: [`${label} is not valid JSON: ${String(error)}`] };
  }
}

function rewriteJson(path: string, update: (value: Record<string, unknown>) => Record<string, unknown>) {
  const value = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  writeFileSync(path, `${JSON.stringify(update(value), null, 2)}\n`);
}

function formatContributions(contributions: WidgetContributionDescriptor[]) {
  if (contributions.length === 0) return "(none)";
  return contributions.map((item) => `${item.slot}:${item.id}`).join(", ");
}

function formatError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isInside(root: string, target: string) {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !rel.includes(`..${sep}`) && !isAbsolute(rel));
}

function copyIfExists(source: string, destination: string) {
  if (!existsSync(source)) return;
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

function safePackageDirName(id: string) {
  return id.replace(/[^a-z0-9.-]/g, "-");
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "my-widget";
}

function humanizeName(text: string) {
  return slugify(text)
    .split("-")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}
