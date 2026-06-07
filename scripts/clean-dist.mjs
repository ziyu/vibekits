import { rmSync } from "node:fs";
import { resolve } from "node:path";

const target = resolve(process.argv[2] ?? "dist");
rmSync(target, { force: true, recursive: true });
