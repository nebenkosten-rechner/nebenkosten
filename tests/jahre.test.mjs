// Kosten, Zählerstände und Zahlungen je Haus und Jahr (SPEC 4, 7). Alles erfunden.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ladeBloecke } from "./hilfen.mjs";

const wert = ladeBloecke(["RECHENKERN", "DATEN"]);
const D = wert("Daten");
const R = wert("Rechenkern");
const klar = (x) => JSON.parse(JSON.stringify(x));

function wirft(fn, code) {
  assert.throws(fn, (e) => {
    assert.equal(e.code, code);
    return true;
  });
}

/** Haus mit zwei Wohnungen; in der zweiten ein Mieterwechsel mit Leerstand. */
function haus() {
  const d = { schema: 1, revision: 0, vermieter: {}, haeuser: [], mietverhaeltnisse: [], jahre: [] };
  const h = D.hausAnlegen(d, { bezeichnung: "Musterweg 3", personenErfassen: true });
  const w1 = D.wohnungAnlegen(d, h, { bezeichnung: "Erdgeschoss", flaeche: 6000 });
  const w2 = D.wohnungAnlegen(d, h, { bezeichnung: "Dachgeschoss", flaeche: 4000 });
  const w3 = D.wohnungAnlegen(d, h, { bezeichnung: "Keller", flaeche: 2000 });
  const m1 = D.einzug(d, w1, { name: "Anna Beispiel", beginn: "2019-05-01", personen: 2, monatlich: 15000 });
  const m2 = D.einzug(d, w2, { name: "Bernd Probe", beginn: "2020-01-01", ende: "2025-03-31", personen: 1, monatlich: 9000 });
  const m3 = D.einzug(d, w2, { name: "Clara Test", beginn: "2025-05-01", personen: 1, monatlich: 9500 });
  return { d, h, w1, w2, w3, m1, m2, m3 };
}

describe("Jahre", () => {
  test("neues Jahr übernimmt die Positionen des Vorjahrs ohne Beträge", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2024);
    D.kostenAnlegen(d, h, 2024, { art: "Grundsteuer", betrag: 60000, schluessel: "flaeche" });
    D.kostenAnlegen(d, h, 2024, { art: "Wasser", teil: "Verbrauch", betrag: 90000, schluessel: "verbrauch", zaehler: "Wasser", gesamtverbrauch: 300000 });
    D.jahrAnlegen(d, h, 2025);
    const k = klar(D.jahr(d, h, 2025).kosten);
    assert.equal(k.length, 2);
    assert.deepEqual(k.map(({ id, ...rest }) => rest), [
      { art: "Grundsteuer", betrag: null, schluessel: "flaeche" },
      { art: "Wasser", teil: "Verbrauch", betrag: null, schluessel: "verbrauch", zaehler: "Wasser", gesamtverbrauch: null },
    ]);
    assert.notEqual(k[0].id, D.jahr(d, h, 2024).kosten[0].id);
    assert.deepEqual(klar(D.jahreVon(d, h)), [2024, 2025]);
    wirft(() => D.jahrAnlegen(d, h, 2025), "jahr-vorhanden");
    wirft(() => D.jahrAnlegen(d, h, 25), "jahr-ungueltig");
  });

  test("ein Jahr mit verschickten Abrechnungen lässt sich nicht löschen", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2025);
    D.jahr(d, h, 2025).abrechnungen.push({ mietverhaeltnis: "x" });
    wirft(() => D.jahrLoeschen(d, h, 2025), "jahr-verschickt");
    D.jahr(d, h, 2025).abrechnungen = [];
    D.jahrLoeschen(d, h, 2025);
    assert.deepEqual(klar(D.jahreVon(d, h)), []);
  });

  test("fehlende Beträge meldet der Rechenkern", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2025);
    const k = D.kostenAnlegen(d, h, 2025, { art: "Grundsteuer", schluessel: "flaeche" });
    const e = klar(R.abrechnen(d, h, 2025));
    assert.ok(e.fehler.some((f) => f.code === "betrag-ungueltig" && f.ref.kosten === k));
  });
});

describe("Kostenpositionen", () => {
  test("anlegen, ändern, löschen", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2025);
    const k = D.kostenAnlegen(d, h, 2025, { art: " Grundsteuer ", teil: " ", betrag: 63000, schluessel: "flaeche" });
    assert.deepEqual(klar(D.jahr(d, h, 2025).kosten[0]), { id: k, art: "Grundsteuer", betrag: 63000, schluessel: "flaeche" });
    D.kostenAendern(d, h, 2025, k, { schluessel: "verbrauch" });
    assert.deepEqual(klar(D.jahr(d, h, 2025).kosten[0]),
      { id: k, art: "Grundsteuer", betrag: 63000, schluessel: "verbrauch", zaehler: "Wasser", gesamtverbrauch: null });
    D.kostenAendern(d, h, 2025, k, { gesamtverbrauch: 350000, zaehler: "Gartenwasser" });
    D.kostenAendern(d, h, 2025, k, { schluessel: "einheiten", teil: "Grundgebühr" });
    assert.deepEqual(klar(D.jahr(d, h, 2025).kosten[0]),
      { id: k, art: "Grundsteuer", teil: "Grundgebühr", betrag: 63000, schluessel: "einheiten" });
    D.kostenAendern(d, h, 2025, k, { betrag: null });
    assert.equal(D.jahr(d, h, 2025).kosten[0].betrag, null);
    D.kostenLoeschen(d, h, 2025, k);
    assert.deepEqual(klar(D.jahr(d, h, 2025).kosten), []);
    wirft(() => D.kostenLoeschen(d, h, 2025, k), "kosten-fehlt");
  });

  test("Prüfungen", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2025);
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "", schluessel: "flaeche" }), "art-fehlt");
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Strom", betrag: -1, schluessel: "flaeche" }), "betrag-ungueltig");
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Strom", betrag: 1.5, schluessel: "flaeche" }), "betrag-ungueltig");
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Strom", schluessel: "wohnungen" }), "schluessel-ungueltig");
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Wasser", schluessel: "verbrauch", zaehler: " " }), "zaehler-fehlt");
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Wasser", schluessel: "verbrauch", zaehler: "Wasser", gesamtverbrauch: -3 }), "verbrauch-ungueltig");
    wirft(() => D.kostenAnlegen(d, h, 2026, { art: "Strom", schluessel: "flaeche" }), "jahr-fehlt");
    D.hausAendern(d, h, { personenErfassen: false });
    wirft(() => D.kostenAnlegen(d, h, 2025, { art: "Müll", schluessel: "personen" }), "personen-aus");
    assert.deepEqual(klar(D.jahr(d, h, 2025).kosten), []);
  });

  test("die Kostenarten nach BetrKV enthalten kein Kabelfernsehen", () => {
    const arten = D.KOSTENARTEN.map((k) => k.art.toLowerCase());
    assert.ok(arten.includes("grundsteuer"));
    assert.ok(!arten.some((a) => a.includes("kabel") || a.includes("fernseh") || a.includes("antenne")));
    for (const k of D.KOSTENARTEN) assert.ok(Object.hasOwn(D.SCHLUESSEL_NAMEN, k.schluessel), k.art);
  });
});

describe("Zählerstände", () => {
  test("Grenzen: Jahresbeginn, Auszug, Einzug, Jahresende; leere Wohnung braucht keine", () => {
    const { d, w1, w2, w3 } = haus();
    assert.deepEqual(klar(D.grenzenFuer(d, w1, 2025)).map((g) => [g.grenze, g.art]),
      [["2025-01-01", "jahresbeginn"], ["2026-01-01", "jahresende"]]);
    assert.deepEqual(klar(D.grenzenFuer(d, w2, 2025)), [
      { grenze: "2025-01-01", art: "jahresbeginn", namen: [] },
      { grenze: "2025-04-01", art: "auszug", namen: ["Bernd Probe"] },
      { grenze: "2025-05-01", art: "einzug", namen: ["Clara Test"] },
      { grenze: "2026-01-01", art: "jahresende", namen: [] },
    ]);
    assert.deepEqual(klar(D.grenzenFuer(d, w3, 2025)), []);
  });

  test("Wechsel am selben Tag ist eine Grenze", () => {
    const { d, w1, m1 } = haus();
    D.auszug(d, m1, "2025-06-30");
    D.einzug(d, w1, { name: "Dora Muster", beginn: "2025-07-01", personen: 1, monatlich: 1 });
    const g = klar(D.grenzenFuer(d, w1, 2025)).find((x) => x.grenze === "2025-07-01");
    assert.deepEqual(g, { grenze: "2025-07-01", art: "wechsel", namen: ["Anna Beispiel", "Dora Muster"] });
  });

  test("Stand setzen, ändern, entfernen; Vorjahresstand wird nicht verdoppelt", () => {
    const { d, h, w1 } = haus();
    D.jahrAnlegen(d, h, 2024);
    D.jahrAnlegen(d, h, 2025);
    D.ablesungSetzen(d, h, 2024, { wohnung: w1, zaehler: "Wasser", grenze: "2025-01-01", stand: 1000000 });
    D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-01-01", stand: 1000500 });
    assert.equal(D.jahr(d, h, 2025).ablesungen.length, 0, "steht weiter im Vorjahr");
    assert.equal(D.ablesungAn(d, h, w1, "Wasser", "2025-01-01").stand, 1000500);
    D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2026-01-01", stand: 1100000 });
    assert.equal(D.jahr(d, h, 2025).ablesungen.length, 1);
    D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-01-01", stand: null });
    assert.equal(D.ablesungAn(d, h, w1, "Wasser", "2025-01-01"), null);
    assert.equal(D.jahr(d, h, 2024).ablesungen.length, 0);
    wirft(() => D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-02-30", stand: 1 }), "datum-ungueltig");
    wirft(() => D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-03-01", stand: 1.5 }), "stand-ungueltig");
    wirft(() => D.ablesungSetzen(d, h, 2025, { wohnung: "gibtsnicht", zaehler: "Wasser", grenze: "2025-03-01", stand: 1 }), "wohnung-fehlt");
  });

  test("Zählerwechsel eintragen und entfernen", () => {
    const { d, h, w1 } = haus();
    D.jahrAnlegen(d, h, 2025);
    D.zaehlerwechsel(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-09-01", alt: 540000, neu: 0 });
    wirft(() => D.zaehlerwechsel(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-09-01", alt: 1, neu: 0 }), "ablesung-vorhanden");
    wirft(() => D.ablesungSetzen(d, h, 2025, { wohnung: w1, zaehler: "Wasser", grenze: "2025-09-01", stand: 5 }), "zaehlerwechsel-dort");
    D.zaehlerwechselEntfernen(d, h, w1, "Wasser", "2025-09-01");
    assert.deepEqual(klar(D.jahr(d, h, 2025).ablesungen), []);
  });

  test("Zähler im Jahr", () => {
    const { d, h } = haus();
    D.jahrAnlegen(d, h, 2025);
    D.kostenAnlegen(d, h, 2025, { art: "Wasser", schluessel: "verbrauch", zaehler: "Wasser" });
    D.kostenAnlegen(d, h, 2025, { art: "Abwasser", schluessel: "verbrauch", zaehler: "Wasser" });
    D.kostenAnlegen(d, h, 2025, { art: "Grundsteuer", schluessel: "flaeche" });
    assert.deepEqual(klar(D.zaehlerImJahr(d, h, 2025)), ["Wasser"]);
  });
});

describe("Gezahlte Vorauszahlungen", () => {
  test("Mietverhältnisse im Jahr und ihr Soll", () => {
    const { d, h, m1, m2, m3 } = haus();
    assert.deepEqual(klar(D.mietenImJahr(d, h, 2025).map((m) => m.id)), [m1, m2, m3]);
    assert.equal(D.sollImJahr(D.miete(d, m1), 2025), 180000);
    assert.equal(D.sollImJahr(D.miete(d, m2), 2025), 27000);
    assert.equal(D.sollImJahr(D.miete(d, m3), 2025), 76000);
    assert.equal(D.sollImJahr(D.miete(d, m2), 2026), null);
  });

  test("setzen, ändern, entfernen", () => {
    const { d, h, m1 } = haus();
    D.jahrAnlegen(d, h, 2025);
    D.gezahltSetzen(d, h, 2025, m1, 180000);
    D.gezahltSetzen(d, h, 2025, m1, 170000);
    assert.equal(D.gezahltVon(d, h, 2025, m1), 170000);
    assert.equal(D.jahr(d, h, 2025).gezahlt.length, 1);
    D.gezahltSetzen(d, h, 2025, m1, null);
    assert.equal(D.gezahltVon(d, h, 2025, m1), null);
    wirft(() => D.gezahltSetzen(d, h, 2025, m1, -5), "betrag-ungueltig");
    wirft(() => D.gezahltSetzen(d, h, 2025, "gibtsnicht", 5), "miete-fehlt");
  });
});

test("ein vollständig erfasstes Jahr rechnet ohne Fehler", () => {
  const { d, h, w1, w2, m1, m2, m3 } = haus();
  D.jahrAnlegen(d, h, 2025);
  D.kostenAnlegen(d, h, 2025, { art: "Grundsteuer", betrag: 36500, schluessel: "flaeche" });
  D.kostenAnlegen(d, h, 2025, { art: "Müllabfuhr", betrag: 20000, schluessel: "personen" });
  D.kostenAnlegen(d, h, 2025, { art: "Wasser", betrag: 30000, schluessel: "verbrauch", zaehler: "Wasser", gesamtverbrauch: 100000 });
  for (const w of [w1, w2]) {
    for (const g of D.grenzenFuer(d, w, 2025)) {
      D.ablesungSetzen(d, h, 2025, { wohnung: w, zaehler: "Wasser", grenze: g.grenze, stand: 1000 * Number(g.grenze.slice(5, 7)) + (g.grenze.startsWith("2026") ? 13000 : 0) });
    }
  }
  for (const m of [m1, m2, m3]) D.gezahltSetzen(d, h, 2025, m, D.sollImJahr(D.miete(d, m), 2025));
  const e = klar(R.abrechnen(d, h, 2025));
  assert.deepEqual(e.fehler, []);
  assert.equal(e.abrechnungen.length, 3);
  for (const p of e.positionen) assert.equal(p.mieter + p.vermieter, p.betrag);
});
