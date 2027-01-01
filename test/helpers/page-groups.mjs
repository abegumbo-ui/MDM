// Every page of a phone ("group/tab"), read from the list the dashboard itself uses.
import { UI_LAYOUT } from "../../src/ui-layout.js";

const src = UI_LAYOUT.slice(UI_LAYOUT.indexOf("const GROUPS="));
export const GROUPS_OF_PAGES = new Set(new Function(src.slice(0, src.indexOf("}];") + 3) + "return GROUPS")().flatMap((g) => g.subs.map((s) => g.key + "/" + s[0])));
