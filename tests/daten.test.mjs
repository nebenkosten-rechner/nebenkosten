// Stammdaten und Zahlenformate (SPEC 4). Alle Namen und Zahlen sind erfunden.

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

const leer = () => ({ schema: 1, revision: 0, vermieter: {}, haeuser: [], mietverhaeltnisse: [], jahre: [] });

/** Ein Haus mit einer Wohnung, optional mit Personenerfassung. */
function mitWohnung({ personenErfassen = false } = {}) {
  const d = leer();
  const h = D.hausAnlegen(d, { bezeichnung: "Musterweg 3", anschrift: ["Musterweg 3", "12345 Musterstadt"], personenErfassen });
  const w = D.wohnungAnlegen(d, h, { bezeichnung: "Erdgeschoss", flaeche: 6000 });
  return { d, h, w };
}

describe("Zahlen lesen", () => {
  test("deutsches Format mit Komma und Tausenderpunkten", () => {
    for (const [eingabe, stellen, erwartet] of [
      ["65,12", 2, 6512], ["65", 2, 6500], ["65,1", 2, 6510], [" 65,12 m² ", 2, 6512],
      ["1.234,56", 2, 123456], ["1.234,56 €", 2, 123456], ["1234,56", 2, 123456], ["0,05", 2, 5],
      ["1.234", 2, 123400], ["12.345.678", 2, 1234567800], ["65.12", 2, 6512], ["65.5", 2, 6550],
      ["1.234,567", 3, 1234567], ["502", 3, 502000], ["0", 2, 0],
    ]) {
      assert.equal(D.dezimalLesen(eingabe, stellen), erwartet, eingabe);
    }
  });

  test("nichts wird gerundet oder geraten", () => {
    for (const [eingabe, stellen] of [
      ["65,123", 2], ["", 2], ["abc", 2], ["1,2,3", 2], ["12.34,5", 2], ["-5", 2], ["1e3", 2], [",5", 2], ["1.2345", 2], [undefined, 2],
    ]) {
      assert.equal(D.dezimalLesen(eingabe, stellen), null, String(eingabe));
    }
  });

  test("Zahlen schreiben", () => {
    assert.equal(D.euroText(123456), "1.234,56 €");
    assert.equal(D.euroText(5), "0,05 €");
    assert.equal(D.euroText(-17192), "−171,92 €");
    assert.equal(D.flaecheText(6512), "65,12 m²");
    assert.equal(D.flaecheText(6500), "65 m²");
    assert.equal(D.flaecheText(6510), "65,1 m²");
    assert.equal(D.verbrauchText(58000), "58,000 m³");
    assert.equal(D.datumText("2025-04-15"), "15.04.2025");
    assert.equal(D.datumText("kaputt"), "");
  });

  test("lesen und schreiben passen zusammen", () => {
    for (const n of [0, 1, 99, 100, 123456, 1234567890]) {
      assert.equal(D.dezimalLesen(D.zahlText(n, 2), 2), n);
      assert.equal(D.dezimalLesen(D.zahlText(n, 3), 3), n);
    }
  });
});

describe("Häuser und Wohnungen", () => {
  test("anlegen und ändern", () => {
    const { d, h, w } = mitWohnung();
    assert.equal(d.haeuser.length, 1);
    assert.deepEqual(klar(d.haeuser[0].anschrift), ["Musterweg 3", "12345 Musterstadt"]);
    assert.equal(d.haeuser[0].wohnungen[0].id, w);
    assert.match(h, /^[0-9a-f]{12}$/);
    D.hausAendern(d, h, { bezeichnung: "  Haus am Musterweg ", anschrift: [" Musterweg 3 ", "", "12345 Musterstadt"] });
    assert.equal(d.haeuser[0].bezeichnung, "Haus am Musterweg");
    assert.deepEqual(klar(d.haeuser[0].anschrift), ["Musterweg 3", "12345 Musterstadt"]);
    D.wohnungAendern(d, w, { flaeche: 6512, bezeichnung: "EG" });
    assert.deepEqual(klar(d.haeuser[0].wohnungen[0]), { id: w, bezeichnung: "EG", flaeche: 6512 });
  });

  test("Pflichtangaben", () => {
    const { d, h, w } = mitWohnung();
    wirft(() => D.hausAnlegen(d, { bezeichnung: " " }), "bezeichnung-fehlt");
    wirft(() => D.wohnungAnlegen(d, h, { bezeichnung: "OG", flaeche: 0 }), "flaeche-ungueltig");
    wirft(() => D.wohnungAnlegen(d, h, { bezeichnung: "OG", flaeche: 65.5 }), "flaeche-ungueltig");
    wirft(() => D.wohnungAnlegen(d, h, { bezeichnung: "", flaeche: 100 }), "bezeichnung-fehlt");
    wirft(() => D.wohnungAendern(d, w, { flaeche: -1 }), "flaeche-ungueltig");
    wirft(() => D.wohnungAnlegen(d, "gibtsnicht", { bezeichnung: "OG", flaeche: 100 }), "haus-fehlt");
    assert.equal(d.haeuser[0].wohnungen.length, 1, "nichts wurde angelegt");
  });

  test("löschen nur, wenn nichts mehr daran hängt", () => {
    const { d, h, w } = mitWohnung();
    wirft(() => D.hausLoeschen(d, h), "haus-hat-wohnungen");
    const m = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2025-01-01", monatlich: 10000 });
    wirft(() => D.wohnungLoeschen(d, w), "wohnung-hat-mieter");
    D.mieteLoeschen(d, m);
    d.jahre.push({ haus: h, jahr: 2025, kosten: [], ablesungen: [{ wohnung: w, zaehler: "kw", grenze: "2025-01-01", stand: 0 }] });
    wirft(() => D.wohnungLoeschen(d, w), "wohnung-hat-ablesungen");
    d.jahre[0].ablesungen = [];
    D.wohnungLoeschen(d, w);
    wirft(() => D.hausLoeschen(d, h), "haus-hat-jahre");
    d.jahre = [];
    D.hausLoeschen(d, h);
    assert.deepEqual(klar(d.haeuser), []);
  });
});

describe("Mietverhältnisse", () => {
  test("Einzug ohne Personenerfassung speichert keine Personenzahl", () => {
    const { d, w } = mitWohnung();
    const m = D.einzug(d, w, { name: " Anna Beispiel ", beginn: "2025-04-15", personen: 2, monatlich: 9500 });
    assert.deepEqual(klar(D.miete(d, m)), {
      id: m, wohnung: w, name: "Anna Beispiel", beginn: "2025-04-15", ende: null, anschriftNachAuszug: null,
      personen: [], vorauszahlung: [{ ab: "2025-04-15", monatlich: 9500 }],
    });
  });

  test("Einzug mit Personenerfassung", () => {
    const { d, w } = mitWohnung({ personenErfassen: true });
    wirft(() => D.einzug(d, w, { name: "Anna Beispiel", beginn: "2025-04-15", monatlich: 9500 }), "personen-ungueltig");
    const m = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2025-04-15", personen: 2, monatlich: 9500 });
    assert.deepEqual(klar(D.miete(d, m).personen), [{ ab: "2025-04-15", anzahl: 2 }]);
  });

  test("Einzug prüft Name, Datum, Betrag", () => {
    const { d, w } = mitWohnung();
    wirft(() => D.einzug(d, w, { name: "", beginn: "2025-01-01", monatlich: 1 }), "name-fehlt");
    wirft(() => D.einzug(d, w, { name: "A", beginn: "2025-02-30", monatlich: 1 }), "datum-ungueltig");
    wirft(() => D.einzug(d, w, { name: "A", beginn: "2025-01-01", monatlich: -1 }), "betrag-ungueltig");
    wirft(() => D.einzug(d, "gibtsnicht", { name: "A", beginn: "2025-01-01", monatlich: 1 }), "wohnung-fehlt");
    assert.deepEqual(klar(d.mietverhaeltnisse), []);
  });

  test("keine Überschneidungen: Einzug, Auszug, Beginn ändern", () => {
    const { d, w } = mitWohnung();
    const alt = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2020-01-01", monatlich: 10000 });
    wirft(() => D.einzug(d, w, { name: "Bernd Probe", beginn: "2025-07-01", monatlich: 10000 }), "ueberschneidung");
    D.auszug(d, alt, "2025-06-30");
    const neu = D.einzug(d, w, { name: "Bernd Probe", beginn: "2025-07-01", monatlich: 10000 });
    wirft(() => D.auszugZuruecknehmen(d, alt), "ueberschneidung");
    wirft(() => D.mieteAendern(d, neu, { beginn: "2025-06-30" }), "ueberschneidung");
    wirft(() => D.einzug(d, w, { name: "Clara Test", beginn: "2019-01-01", monatlich: 1 }), "ueberschneidung");
    wirft(() => D.auszug(d, alt, "2019-12-31"), "ende-vor-beginn");
    wirft(() => D.auszug(d, alt, "2025-07-01"), "ueberschneidung");
    assert.equal(D.miete(d, alt).ende, "2025-06-30");
    // Ein früheres Mietverhältnis lässt sich mit Ende nachtragen, ohne Ende nicht.
    wirft(() => D.einzug(d, w, { name: "Clara Test", beginn: "2018-01-01", monatlich: 1 }), "ueberschneidung");
    D.einzug(d, w, { name: "Clara Test", beginn: "2018-01-01", ende: "2019-11-30", monatlich: 1 });
    wirft(() => D.mieteAendern(d, alt, { beginn: "2017-12-31" }), "ueberschneidung");
    assert.equal(D.mieteAm(d, w, "2025-06-30").id, alt);
    assert.equal(D.mieteAm(d, w, "2025-07-01").id, neu);
    assert.equal(D.mieteAm(d, w, "2030-01-01").id, neu);
    assert.deepEqual(klar(D.mietenVon(d, w).map((m) => m.name)), ["Clara Test", "Anna Beispiel", "Bernd Probe"]);
  });

  test("Auszug zurücknehmen löscht auch die neue Anschrift", () => {
    const { d, w } = mitWohnung();
    const m = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2020-01-01", monatlich: 1 });
    D.auszug(d, m, "2025-03-31");
    D.mieteAendern(d, m, { anschriftNachAuszug: ["Neuer Weg 5", "54321 Beispielstadt"] });
    assert.deepEqual(klar(D.miete(d, m).anschriftNachAuszug), ["Neuer Weg 5", "54321 Beispielstadt"]);
    D.auszugZuruecknehmen(d, m);
    assert.equal(D.miete(d, m).ende, null);
    assert.equal(D.miete(d, m).anschriftNachAuszug, null);
  });

  test("Personen und Vorauszahlung ändern sich ab einem Tag", () => {
    const { d, w } = mitWohnung({ personenErfassen: true });
    const m = D.einzug(d, w, { name: "Bernd Probe", beginn: "2021-08-01", personen: 3, monatlich: 18000 });
    D.personenSetzen(d, m, "2025-09-01", 2);
    D.vorauszahlungSetzen(d, m, "2026-02-01", 11500);
    D.vorauszahlungSetzen(d, m, "2026-02-01", 12000);
    const x = D.miete(d, m);
    assert.deepEqual(klar(x.personen), [{ ab: "2021-08-01", anzahl: 3 }, { ab: "2025-09-01", anzahl: 2 }]);
    assert.deepEqual(klar(x.vorauszahlung), [{ ab: "2021-08-01", monatlich: 18000 }, { ab: "2026-02-01", monatlich: 12000 }]);
    assert.equal(D.stufeAm(x.personen, "anzahl", "2025-08-31"), 3);
    assert.equal(D.stufeAm(x.personen, "anzahl", "2025-09-01"), 2);
    assert.equal(D.stufeAm(x.vorauszahlung, "monatlich", "2021-07-31"), null);
    wirft(() => D.personenSetzen(d, m, "2021-07-31", 1), "ausserhalb-mietzeit");
    wirft(() => D.personenSetzen(d, m, "2025-10-01", 1.5), "personen-ungueltig");
    wirft(() => D.personenEntfernen(d, m, "2021-08-01"), "erste-stufe");
    D.personenEntfernen(d, m, "2025-09-01");
    assert.equal(x.personen.length, 1);
    D.auszug(d, m, "2025-12-31");
    wirft(() => D.vorauszahlungSetzen(d, m, "2026-01-01", 1), "ausserhalb-mietzeit");
  });

  test("Beginn ändern verschiebt die ersten Einträge mit", () => {
    const { d, w } = mitWohnung({ personenErfassen: true });
    const m = D.einzug(d, w, { name: "Clara Test", beginn: "2025-04-15", personen: 1, monatlich: 9500 });
    D.vorauszahlungSetzen(d, m, "2025-06-01", 10000);
    D.mieteAendern(d, m, { beginn: "2025-04-01" });
    assert.equal(D.miete(d, m).personen[0].ab, "2025-04-01");
    assert.equal(D.miete(d, m).vorauszahlung[0].ab, "2025-04-01");
    wirft(() => D.mieteAendern(d, m, { beginn: "2025-06-01" }), "aenderung-vor-beginn");
    assert.equal(D.miete(d, m).beginn, "2025-04-01");
  });

  test("Löschen entfernt auch die gezahlten Vorauszahlungen", () => {
    const { d, h, w } = mitWohnung();
    const m = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2025-01-01", monatlich: 1 });
    d.jahre.push({ haus: h, jahr: 2025, kosten: [], gezahlt: [{ mietverhaeltnis: m, betrag: 12 }] });
    D.mieteLoeschen(d, m);
    assert.deepEqual(klar(d.jahre[0].gezahlt), []);
    wirft(() => D.mieteLoeschen(d, m), "miete-fehlt");
  });

  test("was die Stammdaten anlegen, rechnet der Rechenkern", () => {
    const { d, h, w } = mitWohnung({ personenErfassen: true });
    const w2 = D.wohnungAnlegen(d, h, { bezeichnung: "OG", flaeche: 4000 });
    const m1 = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2020-01-01", personen: 2, monatlich: 10000 });
    const m2 = D.einzug(d, w2, { name: "Bernd Probe", beginn: "2025-07-01", personen: 1, monatlich: 5000 });
    d.jahre.push({ haus: h, jahr: 2025, kosten: [
      { id: "k1", art: "Grundsteuer", betrag: 36500, schluessel: "flaeche" },
      { id: "k2", art: "Müll", betrag: 10000, schluessel: "personen" },
    ], ablesungen: [], gezahlt: [{ mietverhaeltnis: m1, betrag: 120000 }, { mietverhaeltnis: m2, betrag: 30000 }] });
    const e = klar(R.abrechnen(d, h, 2025));
    assert.deepEqual(e.fehler, []);
    assert.equal(e.abrechnungen.length, 2);
    assert.equal(e.abrechnungen[0].posten[0].betrag, 21900); // 36500 × 6000 × 365 / (10000 × 365)
  });
});

describe("Löschen nach SPEC 3.10", () => {
  test("Personendaten eines beendeten Mietverhältnisses entfernen, auch in verschickten Abrechnungen", () => {
    const { d, h, w } = mitWohnung();
    const m = D.einzug(d, w, { name: "Anna Beispiel", beginn: "2020-01-01", monatlich: 1 });
    wirft(() => D.personendatenEntfernen(d, m), "miete-laeuft");
    D.auszug(d, m, "2025-03-31");
    D.mieteAendern(d, m, { anschriftNachAuszug: ["Neuer Weg 5", "54321 Beispielstadt"] });
    d.jahre.push({ haus: h, jahr: 2025, kosten: [], abrechnungen: [
      { mietverhaeltnis: m, fassung: 1, blatt: { empfaenger: { name: "Anna Beispiel", anschrift: ["Neuer Weg 5"] }, summe: 123 } }] });
    D.personendatenEntfernen(d, m);
    const x = klar(D.miete(d, m));
    assert.equal(x.name, "Ehemaliger Mieter");
    assert.equal(x.anschriftNachAuszug, null);
    assert.equal(x.personendatenEntfernt, true);
    assert.deepEqual(klar(d.jahre[0].abrechnungen[0].blatt), { empfaenger: { name: "Ehemaliger Mieter", anschrift: [] }, summe: 123 });
    assert.ok(!JSON.stringify(d).includes("Anna"));
    assert.ok(!JSON.stringify(d).includes("Neuer Weg"));
  });

  test("Jahr mit verschickten Abrechnungen nur ausdrücklich löschen", () => {
    const { d, h } = mitWohnung();
    d.jahre.push({ haus: h, jahr: 2025, kosten: [], abrechnungen: [{ mietverhaeltnis: "x", fassung: 1 }] });
    wirft(() => D.jahrLoeschen(d, h, 2025), "jahr-verschickt");
    D.jahrLoeschen(d, h, 2025, { auchVerschickte: true });
    assert.deepEqual(klar(d.jahre), []);
  });
});
