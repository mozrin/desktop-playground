import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const output = new URL("../dist/", import.meta.url);
const compiler = new URL("../node_modules/typescript/bin/tsc", import.meta.url);

// Start fresh so a moved app cannot leave a second copy of its script behind.
rmSync(output, { recursive: true, force: true });
execFileSync(process.execPath, [fileURLToPath(compiler)], { stdio: "inherit" });
cpSync(new URL("../public", import.meta.url), new URL("desktop/", output), { recursive: true });

const releaseName = readFileSync(new URL("../RELEASE_NAME", import.meta.url), "utf8").trim();
if (!releaseName) {
  throw new Error("Missing release name");
}
const index = new URL("desktop/index.html", output);
const html = readFileSync(index, "utf8");
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error("Missing desktop version");
}
const label = releaseName.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
writeFileSync(index, html.replace("{{RELEASE_NAME}}", () => label).replace("{{VERSION}}", version));
