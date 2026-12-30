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
const escapeText = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const notes = readFileSync(new URL("../RELEASE_NOTES.md", import.meta.url), "utf8").trim().split(/\r?\n/);
if (notes.some(note => !note.startsWith("- ") || !note.slice(2).trim())) {
  throw new Error("Expected a list of release notes");
}
const items = notes.map(note => "<li>" + escapeText(note.slice(2)) + "</li>").join("");
writeFileSync(index, html
  .replaceAll("{{RELEASE_NAME}}", () => escapeText(releaseName))
  .replaceAll("{{VERSION}}", version)
  .replace("{{RELEASE_NOTES}}", () => items));
