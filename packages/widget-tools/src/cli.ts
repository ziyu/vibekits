#!/usr/bin/env node
import {
  formatDiagnostics,
  formatInspectResult,
  initWidgetPackage,
  inspectWidgetZip,
  packageWidget,
  validateWidgetPackage
} from "./index.js";

const [, , command, ...args] = process.argv;
const jsonOutput = args.includes("--json");

try {
  if (command === "validate") {
    const target = requiredArg(args[0], "validate requires <package-or-manifest>");
    const result = validateWidgetPackage(target);
    writeResult(result, () => {
      console.log(`Valid: ${result.ok ? "yes" : "no"}`);
      for (const line of formatDiagnostics(result)) console.log(line);
    });
    process.exit(result.ok ? 0 : 1);
  }

  if (command === "inspect") {
    const target = requiredArg(args[0], "inspect requires <zip>");
    const result = inspectWidgetZip(target);
    writeResult(result, () => console.log(formatInspectResult(result)));
    process.exit(result.ok ? 0 : 1);
  }

  if (command === "package") {
    const target = requiredArg(args[0], "package requires <package-dir>");
    const outDir = optionValue(args, "--out") ?? "dist/widgets";
    const includeSource = args.includes("--include-source");
    const includeLockfiles = args.includes("--include-lockfiles");
    const result = packageWidget(target, { outDir, includeSource, includeLockfiles });
    writeResult(result, () => console.log(result.outputPath));
    process.exit(0);
  }

  if (command === "init") {
    const target = requiredArg(args[0], "init requires <dir>");
    const renderer = optionValue(args, "--renderer") ?? "module";
    if (renderer !== "module" && renderer !== "iframe") {
      throw new Error("--renderer must be module or iframe");
    }
    const destination = initWidgetPackage(target, {
      renderer,
      id: optionValue(args, "--id"),
      name: optionValue(args, "--name")
    });
    writeResult({ destination }, () => console.log(destination));
    process.exit(0);
  }

  console.log(helpText());
  process.exit(command ? 1 : 0);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (jsonOutput) {
    console.error(JSON.stringify({ ok: false, errors: [message] }, null, 2));
  } else {
    console.error(message);
  }
  process.exit(1);
}

function requiredArg(value: string | undefined, message: string) {
  if (!value) throw new Error(message);
  return value;
}

function optionValue(args: string[], name: string) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const parts: string[] = [];
  for (const value of args.slice(index + 1)) {
    if (value.startsWith("--")) break;
    parts.push(value);
  }
  return parts.length > 0 ? parts.join(" ") : undefined;
}

function helpText() {
  return [
    "Working Kit widget tools",
    "",
    "Commands:",
    "  working-kit-widget validate <package-or-manifest>",
    "  working-kit-widget inspect <zip>",
    "  working-kit-widget package <package-dir> --out <dir>",
    "  working-kit-widget init <dir> --renderer module|iframe",
    "",
    "Options:",
    "  --json    Print machine-readable JSON"
  ].join("\n");
}

function writeResult(value: unknown, writeText: () => void) {
  if (jsonOutput) {
    console.log(JSON.stringify(value, null, 2));
  } else {
    writeText();
  }
}
