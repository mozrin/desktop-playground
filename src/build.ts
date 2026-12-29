import { cpSync } from "node:fs";

cpSync(new URL("../public", import.meta.url), new URL("./desktop", import.meta.url), {
  recursive: true,
});
