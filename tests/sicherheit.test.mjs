// Sicherheitsregeln an docs/index.html (SPEC 3.9 und 8).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ladeSeite, elemente, anzahlTags, hashQuelle, leseCsp, ohneBloecke, skript,
} from "./hilfen.mjs";

const html = ladeSeite();
const csp = leseCsp(html);

test("Content-Security-Policy steht im head vor allen Stilen und Skripten", () => {
  assert.ok(csp, "kein CSP-meta-Tag gefunden");
  const kopf = html.slice(0, html.search(/<\/head>/i));
  assert.ok(csp.position < kopf.length, "CSP steht nicht im head");
  for (const tag of ["<style", "<script", "<link"]) {
    const stelle = html.toLowerCase().indexOf(tag);
    if (stelle !== -1) assert.ok(csp.position < stelle, `CSP steht nach ${tag}`);
  }
});

test("Content-Security-Policy enthält genau die Richtlinien aus der SPEC", () => {
  const erwartet = {
    "default-src": ["'none'"],
    "img-src": ["'self'", "data:"],
    "connect-src": ["https://api.github.com"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
    "require-trusted-types-for": ["'script'"],
  };
  const namen = [...csp.richtlinien.keys()].sort();
  assert.deepEqual(namen, [...Object.keys(erwartet), "script-src", "style-src"].sort());
  for (const [name, werte] of Object.entries(erwartet)) {
    assert.deepEqual(csp.richtlinien.get(name), werte, name);
  }
});

test("Content-Security-Policy erlaubt nichts Pauschales", () => {
  for (const verboten of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'", "*", "http:", "https:"]) {
    for (const [name, werte] of csp.richtlinien) {
      assert.ok(!werte.includes(verboten), `${name} enthält ${verboten}`);
    }
  }
});

test("genau ein script- und ein style-Block, beide inline", () => {
  assert.equal(anzahlTags(html, "script"), 1);
  assert.equal(anzahlTags(html, "style"), 1);
  assert.equal(anzahlTags(html, "link"), 0);
  assert.equal(anzahlTags(html, "iframe"), 0);
  assert.equal(anzahlTags(html, "object"), 0);
  assert.equal(anzahlTags(html, "embed"), 0);
  for (const tag of ["script", "style"]) {
    const [block] = elemente(html, tag);
    assert.ok(!/\bsrc\s*=/i.test(block.attribute), `${tag} hat ein src-Attribut`);
  }
});

test("CSP-Hashes passen zu Skript und Stilen", () => {
  const [stil] = elemente(html, "style");
  assert.deepEqual(csp.richtlinien.get("script-src"), [hashQuelle(skript(html))],
    "script-src passt nicht, node scripts/csp-hashes.mjs ausführen");
  assert.deepEqual(csp.richtlinien.get("style-src"), [hashQuelle(stil.inhalt)],
    "style-src passt nicht, node scripts/csp-hashes.mjs ausführen");
});

test("keine fremden Adressen", () => {
  // Erlaubt: die GitHub-Schnittstelle, Verweise auf github.com in Hilfetexten
  // und der SVG-Namensraum, der nur ein Name ist und nie geladen wird.
  const erlaubt = [/^https:\/\/api\.github\.com(\/|$)/, /^https:\/\/github\.com\//, /^http:\/\/www\.w3\.org\/2000\/svg$/];
  const adressen = html.match(/\b(?:https?|wss?|ftp):\/\/[^\s"'`<>);]+/gi) ?? [];
  for (const adresse of adressen) {
    assert.ok(erlaubt.some((muster) => muster.test(adresse)), `nicht erlaubte Adresse: ${adresse}`);
  }
  assert.ok(!/["'(]\s*\/\//.test(html), "protokollrelative Adresse gefunden");
});

test("keine gefährlichen Aufrufe im Skript", () => {
  const code = skript(html);
  const verboten = [
    [/\binnerHTML\b/, "innerHTML"],
    [/\bouterHTML\b/, "outerHTML"],
    [/\binsertAdjacentHTML\b/, "insertAdjacentHTML"],
    [/\bdocument\.write(ln)?\b/, "document.write"],
    [/\beval\s*\(/, "eval"],
    [/\bnew\s+Function\b/, "new Function"],
    [/\bset(Timeout|Interval)\s*\(\s*["'`]/, "setTimeout/setInterval mit Text"],
    [/\bconsole\s*\./, "console"],
  ];
  for (const [muster, name] of verboten) {
    assert.ok(!muster.test(code), `${name} im Skript gefunden`);
  }
});

test("keine Inline-Handler und keine style-Attribute im HTML", () => {
  const nurHtml = ohneBloecke(html);
  assert.ok(!/\son[a-z]+\s*=/i.test(nurHtml), "Inline-Handler gefunden");
  assert.ok(!/\sstyle\s*=/i.test(nurHtml), "style-Attribut gefunden");
  assert.ok(!/javascript:/i.test(nurHtml), "javascript:-Adresse gefunden");
});

test("Frame-Sperre: Seite ist unsichtbar, bis das Skript sie freigibt", () => {
  const [stil] = elemente(html, "style");
  assert.match(stil.inhalt, /^\s*(\/\*[\s\S]*?\*\/\s*)?html\s*\{\s*display:\s*none;?\s*\}/,
    "der Stilblock beginnt nicht mit html { display: none; }");
  assert.match(skript(html), /if\s*\(\s*window\.self\s*===\s*window\.top\s*\)/);
});

test("Referrer und Suchmaschinen ausgeschlossen", () => {
  assert.match(html, /<meta\s+name="referrer"\s+content="no-referrer">/);
  assert.match(html, /<meta\s+name="robots"\s+content="noindex, nofollow">/);
});
