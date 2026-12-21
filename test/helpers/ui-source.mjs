// The dashboard page's source (src/ui.js and its parts) as one text, for the checks that look something up in it.
import fs from "node:fs";
const dir = new URL("../../src/", import.meta.url);
export const uiSource = () => fs.readdirSync(dir).filter((f) => /^ui(-[a-z-]+)?[.]js$/.test(f)).sort().map((f) => fs.readFileSync(new URL(f, dir), "utf8").replace(/\r\n/g, "\n")).join("\n");
