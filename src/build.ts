import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
for (const script of ["khmer", "myanmar", "lao"]) {
  const font = new URL("../node_modules/@fontsource/noto-sans-" + script + "/", import.meta.url);
  const subset = "files/noto-sans-" + script + "-" + script + "-400-normal.woff2";
  cpSync(new URL(subset, font), new URL("desktop/" + script + ".woff2", output));
  cpSync(new URL("LICENSE", font), new URL("desktop/" + script + "-license.txt", output));
}
const locales = new URL("desktop/locales/", output);
const keys = Object.keys(JSON.parse(readFileSync(new URL("en.json", locales), "utf8")));
const placeholders = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort().join(",");
for (const file of readdirSync(locales)) {
  const messages = JSON.parse(readFileSync(new URL(file, locales), "utf8"));
  for (const key of keys) {
    if (typeof messages[key] !== "string" || !messages[key].trim() || placeholders(messages[key]) !== placeholders(key)) {
      throw new Error("Invalid translation in " + file + " for " + key);
    }
  }
}
const html = readFileSync(index, "utf8");
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error("Missing desktop version");
}
const escapeText = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const history = readFileSync(new URL("../RELEASE_NOTES.md", import.meta.url), "utf8").trim();
const versions = new Intl.Collator("en", { numeric: true });
let previousVersion = "";
const releases = history.split(/\r?\n(?=## )/).map((section) => {
  const [heading, ...notes] = section.trim().split(/\r?\n/);
  const match = heading.match(/^## (?:.+ )?(\d+\.\d+\.\d+)$/);
  if (!match || !notes.length || notes.some(note => !note.startsWith("- ") || !note.slice(2).trim())) {
    throw new Error("Expected a version heading and release notes for " + heading);
  }
  if (!previousVersion && heading !== "## " + releaseName + " " + version) {
    throw new Error("The first release must match the current name and version");
  }
  if (previousVersion && versions.compare(match[1], previousVersion) >= 0) {
    throw new Error("Release versions must be unique and newest first");
  }
  previousVersion = match[1];
  const items = notes.map(note => "<li>" + escapeText(note.slice(2)) + "</li>").join("");
  return "<h4>" + escapeText(heading.slice(3)) + "</h4><ul>" + items + "</ul>";
});
writeFileSync(index, html
  .replaceAll("{{RELEASE_NAME}}", () => escapeText(releaseName))
  .replaceAll("{{VERSION}}", version)
  .replace("{{RELEASE_NOTES}}", () => releases.join("\n")));
