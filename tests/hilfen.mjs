// Gemeinsame Hilfen für die Tests. Nur eingebaute Node-Module.

import { readFileSync } from "node:fs";
import { createHash, webcrypto } from "node:crypto";
import vm from "node:vm";

export const SEITE = new URL("../docs/index.html", import.meta.url);

export function ladeSeite() {
  return readFileSync(SEITE, "utf8");
}

/** Alle Elemente eines Tags mit Attributtext und Inhalt. */
export function elemente(html, tag) {
  const muster = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "gi");
  return [...html.matchAll(muster)].map((m) => ({ attribute: m[1] ?? "", inhalt: m[2] }));
}

/** Wie oft ein Tag geöffnet wird, unabhängig davon, ob er geschlossen wird. */
export function anzahlTags(html, tag) {
  return (html.match(new RegExp(`<${tag}\\b`, "gi")) ?? []).length;
}

/** CSP-Quelle für einen Inline-Block: sha256 über den exakten Inhalt. */
export function hashQuelle(text) {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

/** Content-Security-Policy aus dem meta-Tag, als Map Richtlinie → Werte. */
export function leseCsp(html) {
  const m = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*>/i);
  if (!m) return null;
  const richtlinien = new Map();
  for (const teil of m[1].split(";")) {
    const [name, ...werte] = teil.trim().split(/\s+/);
    if (name) richtlinien.set(name, werte);
  }
  return { roh: m[1], richtlinien, position: m.index };
}

/** HTML ohne die Inhalte von script- und style-Blöcken. */
export function ohneBloecke(html) {
  return html
    .replace(/(<script(\s[^>]*)?>)[\s\S]*?(<\/script>)/gi, "$1$3")
    .replace(/(<style(\s[^>]*)?>)[\s\S]*?(<\/style>)/gi, "$1$3");
}

/** Der Inhalt des einzigen script-Blocks. */
export function skript(html = ladeSeite()) {
  const bloecke = elemente(html, "script");
  if (bloecke.length !== 1) throw new Error(`erwartet genau einen script-Block, gefunden: ${bloecke.length}`);
  return bloecke[0].inhalt;
}

/** Code zwischen den Markierungen `// ==== NAME ANFANG ====` und `… ENDE ====`. */
export function markierterBlock(code, name) {
  const anfang = `// ==== ${name} ANFANG ====`;
  const ende = `// ==== ${name} ENDE ====`;
  const a = code.split(anfang);
  const e = code.split(ende);
  if (a.length !== 2 || e.length !== 2) {
    throw new Error(`Block ${name} muss genau einmal markiert sein`);
  }
  const start = code.indexOf(anfang) + anfang.length;
  const stopp = code.indexOf(ende);
  if (stopp < start) throw new Error(`Block ${name}: ENDE steht vor ANFANG`);
  return code.slice(start, stopp);
}

/**
 * Führt einen markierten Block in einem eigenen Kontext ohne Seite aus.
 * Verfügbar sind nur die Sprachmittel und, was der Block im Browser ohne
 * Seite auch hätte: WebCrypto, TextEncoder, TextDecoder, atob, btoa.
 * Mit `ausdruck` wird danach dieser Ausdruck im selben Kontext ausgewertet,
 * etwa der Name des Objekts, das der Block anlegt.
 */
export function ladeBlock(name, ausdruck) {
  const code = markierterBlock(skript(), name);
  const kontext = vm.createContext({ crypto: webcrypto, TextEncoder, TextDecoder, atob, btoa });
  vm.runInContext(`"use strict";\n${code}`, kontext, { filename: `index.html#${name}` });
  return ausdruck ? vm.runInContext(ausdruck, kontext) : kontext;
}

/**
 * Führt mehrere markierte Blöcke nacheinander im selben Kontext aus, so wie
 * sie auch im Browser zusammen laufen. Ergebnis: eine Funktion, die einen
 * Ausdruck in diesem Kontext auswertet.
 */
export function ladeBloecke(namen) {
  const code = skript();
  const kontext = vm.createContext({ crypto: webcrypto, TextEncoder, TextDecoder, atob, btoa });
  for (const name of namen) {
    vm.runInContext(`"use strict";\n${markierterBlock(code, name)}`, kontext, { filename: `index.html#${name}` });
  }
  return (ausdruck) => vm.runInContext(ausdruck, kontext);
}
