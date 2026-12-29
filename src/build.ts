import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const output = new URL("../dist/", import.meta.url);
const compiler = new URL("../node_modules/typescript/bin/tsc", import.meta.url);

// Start fresh so a moved app cannot leave a second copy of its script behind.
rmSync(output, { recursive: true, force: true });
execFileSync(process.execPath, [fileURLToPath(compiler)], { stdio: "inherit" });
cpSync(new URL("../public", import.meta.url), new URL("desktop/", output), { recursive: true });
