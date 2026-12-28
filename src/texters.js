// Who texted this phone for the first time and is in nobody's address book: for the "unknown number" alert.

/** The part of a number that is the same however it is written; "" for short codes (banks, sign-in codes) and names. */
const key = (n) => {
  const digits = String(n || "").replace(/\D/g, "");
  return digits.length >= 7 && !/[a-z]/i.test(String(n)) ? digits.slice(-9) : "";
};

/** New incoming texts, one per number, from numbers never seen before; `from`: texts older than this are not news. */
export function newTexters(fresh, before, allowed, contacts, from) {
  const known = new Set([...(before || []), ...(allowed || []), ...(contacts || [])].map((x) => key(x && x.number)).filter(Boolean));
  const out = [];
  for (const x of Array.isArray(fresh) ? fresh.slice(0, 150) : []) {
    const k = key(x && x.number);
    if (!k || known.has(k)) continue;
    known.add(k); // answered or told once: not told again
    if (x.type !== "in" || x.name || !(Number(x.at) >= from)) continue;
    out.push({ number: String(x.number).slice(0, 40), text: typeof x.text === "string" ? x.text : "" });
  }
  return out;
}
