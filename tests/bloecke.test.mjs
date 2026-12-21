// Die markierten Blöcke, die die Tests ohne Browser ausführen (SPEC 8).

import { test } from "node:test";
import assert from "node:assert/strict";
import { skript, markierterBlock, ladeBlock } from "./hilfen.mjs";

for (const name of ["RECHENKERN", "TRESOR", "GITHUB", "ABLAUF", "DATEN", "ABRECHNUNG"]) {
  test(`Block ${name} ist genau einmal markiert`, () => {
    assert.doesNotThrow(() => markierterBlock(skript(), name));
  });

  test(`Block ${name} läuft ohne Seite`, () => {
    assert.doesNotThrow(() => ladeBlock(name));
  });

  test(`Block ${name} greift nicht auf die Seite zu`, () => {
    const code = markierterBlock(skript(), name);
    assert.ok(!/\b(document|window|localStorage|sessionStorage|fetch|navigator)\b/.test(code),
      `${name} benutzt Browser-Objekte außerhalb der Rechen- oder Kryptologik`);
  });
}

test("Blöcke stehen in der Reihenfolge, in der sie einander brauchen", () => {
  const code = skript();
  const stellen = ["RECHENKERN", "TRESOR", "GITHUB", "ABLAUF", "DATEN", "ABRECHNUNG"].map((n) => code.indexOf(`// ==== ${n} ANFANG ====`));
  assert.deepEqual([...stellen].sort((a, b) => a - b), stellen);
});
