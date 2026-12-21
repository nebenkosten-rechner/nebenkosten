// Rechenkern nach SPEC Abschnitt 5. Alle Daten sind erfunden.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ladeBlock } from "./hilfen.mjs";
import { beispiel, haus } from "./beispiel.mjs";

const R = ladeBlock("RECHENKERN", "Rechenkern");

// Ergebnisse stammen aus einem eigenen Kontext; für Vergleiche in reine Daten wandeln.
const klar = (x) => JSON.parse(JSON.stringify(x));
const rechne = (inhalt, hausId = "h", jahr = 2025) => klar(R.abrechnen(inhalt, hausId, jahr));
const codes = (e) => e.fehler.map((f) => f.code);
const von = (e, id) => e.abrechnungen.find((a) => a.mietverhaeltnis === id);
const position = (e, id) => e.positionen.find((p) => p.kosten === id);
const tag = (iso) => R.tagNummer(iso);

describe("Beispiel aus SPEC 5.9", () => {
  const e = rechne(beispiel(), "h1", 2025);

  test("ohne Fehler und Hinweise", () => {
    assert.deepEqual(e.fehler, []);
    assert.deepEqual(e.hinweise, []);
    assert.equal(e.tage, 365);
  });

  test("Clara Test, Cent für Cent", () => {
    const c = von(e, "m3");
    assert.deepEqual(c.posten.map((p) => p.betrag), [5721, 17400, 23200, 3861, 11584, 19307, 4290, 7176, 2145, 3575]);
    assert.equal(c.summe, 98259);
    assert.equal(c.soll, 81067);
    assert.equal(c.gezahlt, 81067);
    assert.equal(c.ergebnis, 17192);
    assert.equal(c.neueVorauszahlung, 11500);
    assert.equal(c.von, "2025-04-15");
    assert.equal(c.bis, "2025-12-31");
    assert.equal(c.tage, 261);
    assert.equal(c.personentage, 261);
  });

  test("Angaben für den Ausdruck", () => {
    const c = von(e, "m3");
    const [grund, verbrauch, , niederschlag, , , , muell] = c.posten;
    assert.deepEqual(grund.gesamt, { wert: 3, einheit: "einheiten" });
    assert.equal(grund.anteil, 1);
    assert.deepEqual(grund.zeit, { tage: 261, von: 365 });
    assert.deepEqual(verbrauch.gesamt, { wert: 350000, einheit: "verbrauch", rechnung: 350000, summeZaehler: 320000 });
    assert.equal(verbrauch.anteil, 58000);
    assert.equal(verbrauch.zeit, null);
    assert.deepEqual(niederschlag.gesamt, { wert: 17500, einheit: "flaeche" });
    assert.equal(niederschlag.anteil, 4500);
    assert.deepEqual(niederschlag.zeit, { tage: 261, von: 365 });
    assert.deepEqual(muell.gesamt, { wert: 1964, einheit: "personentage" });
    assert.equal(muell.anteil, 261);
    assert.equal(muell.zeit, null);
    assert.equal(verbrauch.teil, "Verbrauch");
    assert.equal(muell.teil, null);
  });

  test("die beiden anderen Mietverhältnisse", () => {
    const a = von(e, "m1");
    const b = von(e, "m2");
    assert.equal(a.summe, 190871);
    assert.equal(a.ergebnis, 10871);
    assert.equal(a.neueVorauszahlung, 16000);
    assert.equal(b.summe, 222353);
    assert.equal(b.ergebnis, 6353);
    assert.equal(b.personentage, 973);
    assert.equal(b.neueVorauszahlung, 18600);
  });

  test("Vermieteranteil je Position: Leerstand, Differenz am Hauptzähler, Rundung", () => {
    assert.deepEqual(e.positionen.map((p) => p.vermieter), [2279, 9600, 12800, 1539, 4616, 7693, 1710, 0, 855, 1425]);
    assert.deepEqual(e.positionen.map((p) => p.leerstand), [2279, 600, 800, 1539, 4616, 7693, 1710, 0, 855, 1425]);
  });

  test("Mieteranteile plus Vermieteranteil ergeben je Position den Betrag", () => {
    for (const p of e.positionen) {
      const summe = e.abrechnungen.reduce((s, a) => s + a.posten.find((x) => x.kosten === p.kosten).betrag, 0);
      assert.equal(summe, p.mieter, p.art);
      assert.equal(p.mieter + p.vermieter, p.betrag, p.art);
    }
  });
});

describe("Umlageschlüssel einzeln", () => {
  const eineWohnung = (mietverhaeltnisse, kosten, jahr = 2025, ablesungen = []) =>
    haus({ jahr, wohnungen: [{ id: "w", flaeche: 5000 }], mietverhaeltnisse, kosten, ablesungen });

  test("Schaltjahr: 366 Tage, Fläche und Einheiten taggenau", () => {
    const e = rechne(eineWohnung(
      [{ id: "m", wohnung: "w", beginn: "2024-03-01", ende: null }],
      [{ id: "f", art: "Grundsteuer", betrag: 36600, schluessel: "flaeche" },
        { id: "e", art: "Allgemeinstrom", betrag: 36600, schluessel: "einheiten" }],
      2024,
    ), "h", 2024);
    assert.deepEqual(codes(e), []);
    assert.equal(e.tage, 366);
    const a = von(e, "m");
    assert.equal(a.tage, 306);
    assert.deepEqual(a.posten.map((p) => p.betrag), [30600, 30600]);
    assert.deepEqual(a.posten[0].zeit, { tage: 306, von: 366 });
  });

  test("Fläche über mehrere Wohnungen", () => {
    const e = rechne(haus({
      wohnungen: [{ id: "a", flaeche: 3000 }, { id: "b", flaeche: 7000 }],
      mietverhaeltnisse: [
        { id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null },
        { id: "mb", wohnung: "b", beginn: "2020-01-01", ende: null },
      ],
      kosten: [{ id: "k", art: "Versicherung", betrag: 100000, schluessel: "flaeche" }],
    }));
    assert.equal(von(e, "ma").posten[0].betrag, 30000);
    assert.equal(von(e, "mb").posten[0].betrag, 70000);
    assert.equal(position(e, "k").vermieter, 0);
  });

  test("Mieterwechsel ohne Leerstand, mit Zwischenablesung", () => {
    const e = rechne(eineWohnung(
      [{ id: "alt", wohnung: "w", beginn: "2020-01-01", ende: "2025-06-30" },
        { id: "neu", wohnung: "w", beginn: "2025-07-01", ende: null }],
      [{ id: "f", art: "Grundsteuer", betrag: 36500, schluessel: "flaeche" },
        { id: "v", art: "Wasser", betrag: 7000, schluessel: "verbrauch", zaehler: "kw", gesamtverbrauch: 70000 }],
      2025,
      [{ wohnung: "w", zaehler: "kw", grenze: "2025-01-01", stand: 100000 },
        { wohnung: "w", zaehler: "kw", grenze: "2025-07-01", stand: 130000 },
        { wohnung: "w", zaehler: "kw", grenze: "2026-01-01", stand: 170000 }],
    ));
    assert.deepEqual(codes(e), []);
    const alt = von(e, "alt");
    const neu = von(e, "neu");
    assert.equal(alt.bis, "2025-06-30");
    assert.equal(alt.tage, 181);
    assert.equal(neu.tage, 184);
    assert.deepEqual(alt.posten.map((p) => p.betrag), [18100, 3000]);
    assert.deepEqual(neu.posten.map((p) => p.betrag), [18400, 4000]);
    assert.equal(alt.laufend, false);
    assert.equal(alt.neueVorauszahlung, null);
    assert.equal(neu.laufend, true);
    assert.equal(position(e, "f").vermieter, 0);
  });

  test("Leerstand zwischen zwei Mietern trägt der Vermieter", () => {
    const e = rechne(eineWohnung(
      [{ id: "alt", wohnung: "w", beginn: "2020-01-01", ende: "2025-03-31" },
        { id: "neu", wohnung: "w", beginn: "2025-05-01", ende: null }],
      [{ id: "e", art: "Müll", betrag: 36500, schluessel: "einheiten" }],
    ));
    assert.equal(von(e, "alt").posten[0].betrag, 9000);
    assert.equal(von(e, "neu").posten[0].betrag, 24500);
    assert.equal(position(e, "e").leerstand, 3000);
    assert.equal(position(e, "e").vermieter, 3000);
  });

  test("Mietverhältnisse außerhalb des Jahres zählen nicht", () => {
    const e = rechne(eineWohnung(
      [{ id: "frueher", wohnung: "w", beginn: "2020-01-01", ende: "2024-12-31" },
        { id: "spaeter", wohnung: "w", beginn: "2026-01-01", ende: null }],
      [{ id: "e", art: "Müll", betrag: 1000, schluessel: "einheiten" }],
    ));
    assert.deepEqual(codes(e), []);
    assert.deepEqual(e.abrechnungen, []);
    assert.equal(position(e, "e").vermieter, 1000);
  });
});

describe("Personen", () => {
  const zwei = (personenA, personenB, extraMiete = []) => haus({
    wohnungen: [{ id: "a", flaeche: 5000 }, { id: "b", flaeche: 5000 }],
    mietverhaeltnisse: [
      { id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null, personen: personenA },
      { id: "mb", wohnung: "b", beginn: "2020-01-01", ende: null, personen: personenB },
      ...extraMiete,
    ],
    kosten: [{ id: "p", art: "Müll", betrag: 100000, schluessel: "personen" }],
  });

  test("Änderung der Personenzahl mitten im Jahr", () => {
    // a: 1 Person ganzes Jahr = 365; b: 2 bis 30.06. (181 Tage), dann 1 (184) = 546
    const e = rechne(zwei([{ ab: "2020-01-01", anzahl: 1 }],
      [{ ab: "2020-01-01", anzahl: 2 }, { ab: "2025-07-01", anzahl: 1 }]));
    assert.equal(von(e, "ma").personentage, 365);
    assert.equal(von(e, "mb").personentage, 546);
    assert.equal(von(e, "ma").posten[0].betrag, 40066); // 100000 × 365 / 911 = 40065,86
    assert.equal(von(e, "mb").posten[0].betrag, 59934); // 100000 × 546 / 911 = 59934,14
    assert.equal(position(e, "p").vermieter, 0);
  });

  test("Leerstand zählt mit 0 Personen", () => {
    const e = rechne(haus({
      wohnungen: [{ id: "a", flaeche: 5000 }, { id: "b", flaeche: 5000 }],
      mietverhaeltnisse: [
        { id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null, personen: [{ ab: "2020-01-01", anzahl: 2 }] },
      ],
      kosten: [{ id: "p", art: "Müll", betrag: 100000, schluessel: "personen" }],
    }));
    assert.equal(von(e, "ma").posten[0].betrag, 100000);
    assert.equal(position(e, "p").leerstand, 0);
    assert.equal(position(e, "p").vermieter, 0);
  });

  test("alle Personentage 0: Vermieter trägt die Position", () => {
    const e = rechne(zwei([{ ab: "2020-01-01", anzahl: 0 }], [{ ab: "2020-01-01", anzahl: 0 }]));
    assert.deepEqual(codes(e), []);
    assert.deepEqual(e.hinweise.filter((h) => h.code === "nichts-zu-verteilen").map((h) => h.ref), [{ kosten: "p" }]);
    assert.equal(von(e, "ma").posten[0].betrag, 0);
    assert.equal(position(e, "p").vermieter, 100000);
  });

  test("ohne Umlage nach Personen wird keine Personenzahl gebraucht", () => {
    const e = rechne(haus({
      wohnungen: [{ id: "a", flaeche: 5000 }],
      mietverhaeltnisse: [{ id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null }],
      kosten: [{ id: "k", art: "Grundsteuer", betrag: 1000, schluessel: "flaeche" }],
    }));
    assert.deepEqual(codes(e), []);
    assert.equal(von(e, "ma").personentage, null);
  });

  test("fehlende oder ungültige Personenzahl verhindert nur die Personenposition", () => {
    for (const personen of [undefined, [], [{ ab: "2025-06-01", anzahl: 1 }], [{ ab: "2020-01-01", anzahl: 1.5 }],
      [{ ab: "2020-01-01", anzahl: -1 }]]) {
      const inhalt = zwei(personen, [{ ab: "2020-01-01", anzahl: 1 }]);
      inhalt.jahre[0].kosten.push({ id: "f", art: "Grundsteuer", betrag: 1000, schluessel: "flaeche" });
      const e = rechne(inhalt);
      assert.deepEqual(codes(e), ["personen-fehlen"], JSON.stringify(personen));
      assert.deepEqual(e.fehler[0].ref, { mietverhaeltnis: "ma" });
      assert.equal(von(e, "ma").posten[0].betrag, null);
      assert.equal(von(e, "ma").posten[1].betrag, 500);
      assert.equal(von(e, "ma").summe, null);
      assert.equal(von(e, "ma").ergebnis, null);
    }
  });
});

describe("Verbrauch", () => {
  test("Summe der Wohnungszähler größer als die Rechnung", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].kosten[1].gesamtverbrauch = 300000;
    const e = rechne(inhalt, "h1");
    assert.deepEqual(e.hinweise.map((h) => [h.code, h.ref.kosten]), [["summe-groesser", "k2"]]);
    assert.equal(position(e, "k2").gesamt.wert, 320000);
    assert.equal(von(e, "m3").posten[1].betrag, 19031); // 105000 × 58000 / 320000 = 19031,25
    assert.equal(position(e, "k2").vermieter, 105000 - position(e, "k2").mieter);
  });

  test("Zählerwechsel mitten in der Mietzeit", () => {
    const inhalt = beispiel();
    const ablesungen = inhalt.jahre[0].ablesungen;
    ablesungen.splice(ablesungen.findIndex((a) => a.wohnung === "w3" && a.grenze === "2026-01-01"), 1,
      { wohnung: "w3", zaehler: "kaltwasser", grenze: "2025-09-01", alt: 540000, neu: 0 },
      { wohnung: "w3", zaehler: "kaltwasser", grenze: "2026-01-01", stand: 20000 });
    const e = rechne(inhalt, "h1");
    assert.deepEqual(codes(e), []);
    assert.equal(von(e, "m3").posten[1].anteil, 58000);
    assert.equal(von(e, "m3").summe, 98259);
  });

  test("Zählerstand zum Jahresbeginn darf im Vorjahr stehen", () => {
    const inhalt = beispiel();
    const ablesungen = inhalt.jahre[0].ablesungen;
    const start = ablesungen.filter((a) => a.grenze === "2025-01-01");
    inhalt.jahre[0].ablesungen = ablesungen.filter((a) => a.grenze !== "2025-01-01");
    inhalt.jahre.push({ haus: "h1", jahr: 2024, kosten: [], ablesungen: start, gezahlt: [] });
    const e = rechne(inhalt, "h1");
    assert.deepEqual(codes(e), []);
    assert.equal(von(e, "m3").summe, 98259);
  });

  test("gleicher Stand in zwei Jahren ist kein Widerspruch, verschiedene schon", () => {
    const inhalt = beispiel();
    inhalt.jahre.push({ haus: "h1", jahr: 2024, kosten: [], gezahlt: [],
      ablesungen: [{ wohnung: "w1", zaehler: "kaltwasser", grenze: "2025-01-01", stand: 1000000 }] });
    assert.deepEqual(codes(rechne(inhalt, "h1")), []);
    inhalt.jahre[1].ablesungen[0].stand = 1000001;
    const e = rechne(inhalt, "h1");
    assert.deepEqual(codes(e), ["ablesung-doppelt"]);
    assert.equal(von(e, "m1").posten[1].betrag, null);
  });

  test("fehlender Zählerstand: Position wird nicht gerechnet, Fehler einmal gemeldet", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].ablesungen = inhalt.jahre[0].ablesungen.filter((a) => a.grenze !== "2025-04-15");
    const e = rechne(inhalt, "h1");
    assert.deepEqual(e.fehler.map((f) => [f.code, f.ref]),
      [["ablesung-fehlt", { wohnung: "w3", zaehler: "kaltwasser", grenze: "2025-04-15" }]]);
    for (const id of ["m1", "m2", "m3"]) {
      const a = von(e, id);
      assert.equal(a.posten[1].betrag, null);
      assert.equal(a.posten[2].betrag, null);
      assert.notEqual(a.posten[0].betrag, null);
      assert.equal(a.summe, null);
    }
    assert.equal(position(e, "k2").vermieter, null);
  });

  test("alle fehlenden Zählerstände werden gemeldet, nicht nur der erste", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].ablesungen = inhalt.jahre[0].ablesungen.filter((a) => a.wohnung !== "w1");
    const e = rechne(inhalt, "h1");
    assert.deepEqual(e.fehler.map((f) => [f.code, f.ref.wohnung, f.ref.grenze]),
      [["ablesung-fehlt", "w1", "2025-01-01"], ["ablesung-fehlt", "w1", "2026-01-01"]]);
  });

  test("fallender Zählerstand ist ein Fehler", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].ablesungen.find((a) => a.wohnung === "w1" && a.grenze === "2026-01-01").stand = 900000;
    const e = rechne(inhalt, "h1");
    assert.deepEqual(e.fehler.map((f) => [f.code, f.ref.wohnung, f.ref.grenze]), [["zaehler-faellt", "w1", "2026-01-01"]]);
  });

  test("ganzjährig leere Wohnung braucht keine Ablesung", () => {
    const e = rechne(haus({
      wohnungen: [{ id: "a", flaeche: 5000 }, { id: "b", flaeche: 5000 }],
      mietverhaeltnisse: [{ id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null }],
      kosten: [{ id: "v", art: "Wasser", betrag: 10000, schluessel: "verbrauch", zaehler: "kw", gesamtverbrauch: 50000 }],
      ablesungen: [
        { wohnung: "a", zaehler: "kw", grenze: "2025-01-01", stand: 0 },
        { wohnung: "a", zaehler: "kw", grenze: "2026-01-01", stand: 40000 },
      ],
    }));
    assert.deepEqual(codes(e), []);
    assert.equal(von(e, "ma").posten[0].betrag, 8000);
    assert.equal(position(e, "v").vermieter, 2000);
  });

  test("ungültige Ablesung wird gemeldet", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].ablesungen.push({ wohnung: "w1", zaehler: "kaltwasser", grenze: "2025-13-01", stand: 5 });
    assert.deepEqual(codes(rechne(inhalt, "h1")), ["ablesung-ungueltig"]);
  });
});

describe("Rundung", () => {
  test("kaufmännisch, ab einem halben Cent aufwärts", () => {
    assert.equal(R.anteil(1, 1, 2), 1);
    assert.equal(R.anteil(5, 1, 2), 3);
    assert.equal(R.anteil(1, 1, 3), 0);
    assert.equal(R.anteil(2, 1, 3), 1);
    assert.equal(R.anteil(0, 5, 7), 0);
    assert.equal(R.anteil(9007199254740991, 9007199254740991, 9007199254740991), 9007199254740991);
    assert.throws(() => R.anteil(1, 1, 0));
    assert.throws(() => R.anteil(-1, 1, 2));
  });

  test("zwei halbe Cent: Vermieteranteil wird um einen Cent negativ", () => {
    const e = rechne(haus({
      wohnungen: [{ id: "a", flaeche: 5000 }, { id: "b", flaeche: 5000 }],
      mietverhaeltnisse: [
        { id: "ma", wohnung: "a", beginn: "2020-01-01", ende: null },
        { id: "mb", wohnung: "b", beginn: "2020-01-01", ende: null },
      ],
      kosten: [{ id: "k", art: "Strom", betrag: 101, schluessel: "einheiten" }],
    }));
    assert.equal(von(e, "ma").posten[0].betrag, 51);
    assert.equal(von(e, "mb").posten[0].betrag, 51);
    assert.equal(position(e, "k").vermieter, -1);
  });
});

describe("Vorauszahlungen", () => {
  test("Soll mit angebrochenem Monat", () => {
    assert.equal(R.sollVorauszahlung([{ ab: "2025-04-15", monatlich: 9500 }], tag("2025-04-15"), tag("2026-01-01")), 81067);
  });

  test("Soll mit Betragsänderung zum Monatsanfang und mitten im Monat", () => {
    assert.equal(R.sollVorauszahlung([{ ab: "2025-01-01", monatlich: 10000 }, { ab: "2025-07-01", monatlich: 12000 }],
      tag("2025-01-01"), tag("2026-01-01")), 132000);
    assert.equal(R.sollVorauszahlung([{ ab: "2025-01-01", monatlich: 0 }, { ab: "2025-02-15", monatlich: 2800 }],
      tag("2025-02-01"), tag("2025-03-01")), 1400);
  });

  test("Soll unbekannt, wenn der Betrag nicht ab Mietbeginn eingetragen ist", () => {
    assert.equal(R.sollVorauszahlung([{ ab: "2025-05-01", monatlich: 9500 }], tag("2025-04-15"), tag("2026-01-01")), null);
    assert.equal(R.sollVorauszahlung(undefined, tag("2025-04-15"), tag("2026-01-01")), null);
    const inhalt = beispiel();
    delete inhalt.mietverhaeltnisse[2].vorauszahlung;
    const e = rechne(inhalt, "h1");
    assert.deepEqual(codes(e), []);
    assert.deepEqual(e.hinweise.map((h) => [h.code, h.ref.mietverhaeltnis]), [["soll-unbekannt", "m3"]]);
    assert.equal(von(e, "m3").soll, null);
    assert.equal(von(e, "m3").ergebnis, 17192);
  });

  test("Vorschlag: hochgerechnet, durch 12, auf volle Euro aufgerundet", () => {
    assert.equal(R.vorschlagVorauszahlung(98259, 261, 365), 11500);
    assert.equal(R.vorschlagVorauszahlung(120000, 365, 365), 10000);
    assert.equal(R.vorschlagVorauszahlung(120001, 365, 365), 10100);
    assert.equal(R.vorschlagVorauszahlung(120000, 365, 365, 1200), 10100);
    assert.equal(R.vorschlagVorauszahlung(0, 10, 365), 0);
    assert.throws(() => R.vorschlagVorauszahlung(100, 0, 365));
  });

  test("gezahlte Vorauszahlungen fehlen: kein Ergebnis", () => {
    const inhalt = beispiel();
    inhalt.jahre[0].gezahlt = inhalt.jahre[0].gezahlt.filter((g) => g.mietverhaeltnis !== "m2");
    const e = rechne(inhalt, "h1");
    assert.deepEqual(e.fehler.map((f) => [f.code, f.ref.mietverhaeltnis]), [["gezahlt-fehlt", "m2"]]);
    assert.equal(von(e, "m2").summe, 222353);
    assert.equal(von(e, "m2").ergebnis, null);
    assert.equal(von(e, "m1").ergebnis, 10871);
  });
});

describe("Prüfungen vor dem Rechnen (SPEC 5.8)", () => {
  const pruefe = (aendern, erwartet) => {
    const inhalt = beispiel();
    aendern(inhalt);
    const e = rechne(inhalt, "h1");
    assert.deepEqual(codes(e), erwartet);
    return e;
  };

  test("Wohnfläche muss größer als 0 sein", () => {
    const e = pruefe((d) => { d.haeuser[0].wohnungen[1].flaeche = 0; }, ["flaeche-ungueltig"]);
    assert.deepEqual(e.abrechnungen, []);
  });

  test("Mietverhältnisse dürfen sich nicht überschneiden", () => {
    pruefe((d) => {
      d.mietverhaeltnisse.push({ id: "m4", wohnung: "w3", beginn: "2025-12-01", ende: null });
    }, ["ueberschneidung"]);
  });

  test("ungültiges Datum und Ende vor Beginn", () => {
    pruefe((d) => { d.mietverhaeltnisse[0].beginn = "2025-02-30"; }, ["datum-ungueltig"]);
    pruefe((d) => { d.mietverhaeltnisse[0].ende = "2018-01-01"; }, ["ende-vor-beginn"]);
  });

  test("Beträge dürfen nicht negativ sein", () => {
    const e = pruefe((d) => { d.jahre[0].kosten[4].betrag = -1; }, ["betrag-ungueltig"]);
    assert.equal(von(e, "m3").posten[4].betrag, null);
    assert.equal(von(e, "m3").posten[3].betrag, 3861);
  });

  test("Beträge müssen ganze Cent sein", () => {
    pruefe((d) => { d.jahre[0].kosten[4].betrag = 100.5; }, ["betrag-ungueltig"]);
  });

  test("unbekannter Schlüssel, unvollständiger Verbrauch, doppelte Kennung", () => {
    pruefe((d) => { d.jahre[0].kosten[0].schluessel = "wohnungen"; }, ["schluessel-ungueltig"]);
    pruefe((d) => { delete d.jahre[0].kosten[1].gesamtverbrauch; }, ["verbrauch-ungueltig"]);
    pruefe((d) => { d.jahre[0].kosten[1].id = "k1"; }, ["kosten-ungueltig"]);
  });

  test("Haus oder Jahr fehlt", () => {
    assert.deepEqual(codes(rechne(beispiel(), "gibtsnicht")), ["haus-fehlt"]);
    assert.deepEqual(codes(rechne(beispiel(), "h1", 2024)), ["jahr-fehlt"]);
    assert.deepEqual(codes(rechne(beispiel(), "h1", 2025.5)), ["jahr-ungueltig"]);
  });

  test("Fehlertexte enthalten keine Werte aus den Daten", () => {
    const inhalt = beispiel();
    inhalt.haeuser[0].wohnungen[0].flaeche = 0;
    inhalt.mietverhaeltnisse[1].ende = "2000-01-01";
    for (const f of rechne(inhalt, "h1").fehler) {
      for (const verboten of ["Anna", "Bernd", "Clara", "Musterweg", "w1", "m2", "2000"]) {
        assert.ok(!f.text.includes(verboten), f.text);
      }
    }
  });
});

describe("Datum", () => {
  test("gültige und ungültige Daten", () => {
    assert.equal(R.isoDatum(tag("2024-02-29")), "2024-02-29");
    assert.equal(tag("2025-02-29"), null);
    assert.equal(tag("2025-1-01"), null);
    assert.equal(tag("1899-12-31"), null);
    assert.equal(tag(20250101), null);
    assert.equal(tag("2026-01-01") - tag("2025-01-01"), 365);
  });
});

describe("Zufallsdaten: Summen gehen immer auf", () => {
  // Feste Startzahl, damit jeder Lauf dieselben Daten erzeugt.
  function zufall(start) {
    let s = start >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  test("300 erfundene Häuser", () => {
    const z = zufall(20251221);
    const ganz = (a, b) => a + Math.floor(z() * (b - a + 1));
    const T = 365;
    const start = tag("2025-01-01");

    for (let n = 0; n < 300; n++) {
      const wohnungen = [];
      const mietverhaeltnisse = [];
      const ablesungen = [];
      const gezahlt = [];
      for (let w = 0; w < ganz(1, 5); w++) {
        const id = `w${w}`;
        wohnungen.push({ id, flaeche: ganz(2000, 15000) });
        // Grenzen im Jahr, dazwischen abwechselnd vermietet oder leer
        const grenzen = [...new Set([0, T, ...Array.from({ length: ganz(0, 3) }, () => ganz(1, T - 1))])].sort((a, b) => a - b);
        let stand = ganz(0, 100000);
        for (const g of grenzen) {
          ablesungen.push({ wohnung: id, zaehler: "kw", grenze: R.isoDatum(start + g), stand });
          stand += ganz(0, 80000);
        }
        for (let i = 0; i + 1 < grenzen.length; i++) {
          if (z() < 0.3) continue;
          const mid = `${id}m${i}`;
          const personen = [{ ab: R.isoDatum(start + grenzen[i]), anzahl: ganz(0, 5) }];
          if (z() < 0.3 && grenzen[i + 1] - grenzen[i] > 2) {
            personen.push({ ab: R.isoDatum(start + ganz(grenzen[i] + 1, grenzen[i + 1] - 1)), anzahl: ganz(0, 5) });
          }
          mietverhaeltnisse.push({
            id: mid, wohnung: id, beginn: R.isoDatum(start + grenzen[i]), ende: R.isoDatum(start + grenzen[i + 1] - 1),
            personen, vorauszahlung: [{ ab: R.isoDatum(start + grenzen[i]), monatlich: ganz(0, 30000) }],
          });
          gezahlt.push({ mietverhaeltnis: mid, betrag: ganz(0, 300000) });
        }
      }
      const summeAblesung = ablesungen.length; // nur, damit gesamtverbrauch plausibel bleibt
      const kosten = R.SCHLUESSEL.map((s, i) => ({
        id: `k${i}`, art: s, betrag: ganz(0, 500000), schluessel: s,
        ...(s === "verbrauch" ? { zaehler: "kw", gesamtverbrauch: ganz(0, 200000 * summeAblesung) } : {}),
      }));
      const e = rechne(haus({ wohnungen, mietverhaeltnisse, kosten, ablesungen, gezahlt }));

      assert.deepEqual(codes(e), [], `Haus ${n}`);
      const mieterZahl = e.abrechnungen.length;
      for (const p of e.positionen) {
        const summe = e.abrechnungen.reduce((s, a) => s + a.posten.find((x) => x.kosten === p.kosten).betrag, 0);
        assert.equal(summe, p.mieter, `Haus ${n}, ${p.art}`);
        assert.equal(p.mieter + p.vermieter, p.betrag, `Haus ${n}, ${p.art}`);
        assert.ok(p.vermieter >= -mieterZahl, `Haus ${n}, ${p.art}: Rundung zu groß`);
        assert.ok(p.leerstand >= 0);
      }
      for (const a of e.abrechnungen) {
        assert.ok(a.posten.every((p) => p.betrag >= 0));
        assert.equal(a.ergebnis, a.summe - a.gezahlt);
        assert.ok(a.soll >= 0);
      }
    }
  });
});
