// Trägt die sha256-Hashes des script- und des style-Blocks von
// docs/index.html in deren Content-Security-Policy ein.
//
//   node scripts/csp-hashes.mjs
//
// Nur eingebaute Node-Module.

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const pfad = new URL("../docs/index.html", import.meta.url);
const html = readFileSync(pfad, "utf8");

function einziger(tag) {
  const treffer = [...html.matchAll(new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "gi"))];
  if (treffer.length !== 1) {
    console.error(`docs/index.html muss genau einen ${tag}-Block haben, gefunden: ${treffer.length}`);
    process.exit(1);
  }
  return treffer[0][2];
}

const quelle = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
const skript = quelle(einziger("script"));
const stil = quelle(einziger("style"));

const neu = html.replace(
  /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")/i,
  (_, vor, inhalt, nach) => vor + inhalt
    .replace(/script-src\s+[^;]*/, `script-src ${skript}`)
    .replace(/style-src\s+[^;]*/, `style-src ${stil}`) + nach,
);

if (neu === html) {
  console.log("CSP-Hashes sind aktuell.");
} else {
  writeFileSync(pfad, neu);
  console.log("CSP-Hashes aktualisiert.");
}
