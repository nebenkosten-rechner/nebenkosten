// Abrechnungsblatt, Verschicken und Übersicht (SPEC 4, 5.7, 6, 7, 9).
// Grundlage ist das erfundene Beispiel aus SPEC 5.9.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ladeBloecke } from "./hilfen.mjs";
import { beispiel } from "./beispiel.mjs";

const wert = ladeBloecke(["RECHENKERN", "DATEN", "ABRECHNUNG"]);
const A = wert("Abrechnung");
const D = wert("Daten");
const klar = (x) => JSON.parse(JSON.stringify(x));
const HEUTE = "2026-12-02";

function wirft(fn, code) {
  assert.throws(fn, (e) => {
    assert.equal(e.code, code);
    return true;
  });
}

const blatt = (d, id, heute = HEUTE) => klar(A.blatt(d, "h1", 2025, id, { heute }));

describe("Blatt", () => {
  test("Clara Test wie in SPEC 5.9", () => {
    const b = blatt(beispiel(), "m3");
    assert.equal(b.jahr, 2025);
    assert.equal(b.datum, HEUTE);
    assert.equal(b.ort, "Musterstadt");
    assert.deepEqual(b.vermieter, { name: "Erika und Max Mustermann", anschrift: ["Musterweg 1", "12345 Musterstadt"] });
    assert.deepEqual(b.empfaenger, { name: "Clara Test", anschrift: ["Musterweg 3", "12345 Musterstadt"] });
    assert.deepEqual(b.wohnung, { bezeichnung: "Dachgeschoss", flaeche: 4500 });
    assert.deepEqual(b.zeitraum, { von: "2025-01-01", bis: "2025-12-31" });
    assert.deepEqual(b.nutzung, { von: "2025-04-15", bis: "2025-12-31", tage: 261, jahrTage: 365 });
    assert.deepEqual(b.personen, [{ von: "2025-04-15", bis: "2025-12-31", anzahl: 1 }]);
    assert.deepEqual(b.posten.map((p) => p.betrag), [5721, 17400, 23200, 3861, 11584, 19307, 4290, 7176, 2145, 3575]);
    assert.equal(b.summe, 98259);
    assert.equal(b.gezahlt, 81067);
    assert.equal(b.ergebnis, 17192);
    assert.deepEqual(b.zaehler, [{ zaehler: "kaltwasser", anfang: 502000, ende: 560000, wechsel: [], verbrauch: 58000 }]);
    assert.deepEqual(b.vorauszahlung, { vorschlag: 11500, betrag: 11500, ab: "2027-02-01", bisher: 9500, zuschlag: 0, begruendung: "", aendert: true });
    assert.equal(b.vollstaendig, true);
    assert.deepEqual(b.fehler, []);
  });

  test("Personen mit Änderung im Jahr", () => {
    assert.deepEqual(blatt(beispiel(), "m2").personen, [
      { von: "2025-01-01", bis: "2025-08-31", anzahl: 3 },
      { von: "2025-09-01", bis: "2025-12-31", anzahl: 2 },
    ]);
  });

  test("Zählerwechsel steht auf dem Blatt", () => {
    const d = beispiel();
    const ablesungen = d.jahre[0].ablesungen;
    ablesungen.splice(ablesungen.findIndex((a) => a.wohnung === "w3" && a.grenze === "2026-01-01"), 1,
      { wohnung: "w3", zaehler: "kaltwasser", grenze: "2025-09-01", alt: 540000, neu: 0 },
      { wohnung: "w3", zaehler: "kaltwasser", grenze: "2026-01-01", stand: 20000 });
    const b = blatt(d, "m3");
    assert.deepEqual(b.zaehler, [{ zaehler: "kaltwasser", anfang: 502000, ende: 20000, wechsel: [{ grenze: "2025-09-01", alt: 540000, neu: 0 }], verbrauch: 58000 }]);
  });

  test("nach dem Auszug: neue Anschrift, keine neue Vorauszahlung", () => {
    const d = beispiel();
    D.auszug(d, "m1", "2025-12-31");
    D.mieteAendern(d, "m1", { anschriftNachAuszug: ["Neuer Weg 5", "54321 Beispielstadt"] });
    const b = blatt(d, "m1");
    assert.deepEqual(b.empfaenger.anschrift, ["Neuer Weg 5", "54321 Beispielstadt"]);
    assert.equal(b.vorauszahlung, null);
  });

  test("Auszug nach dem Abrechnungsjahr, aber vor der neuen Vorauszahlung", () => {
    const d = beispiel();
    D.auszug(d, "m3", "2027-01-31");
    assert.equal(blatt(d, "m3").vorauszahlung, null);
    D.auszugZuruecknehmen(d, "m3");
    D.auszug(d, "m3", "2027-02-28");
    assert.equal(blatt(d, "m3").vorauszahlung.ab, "2027-02-01");
  });

  test("Datum und Angaben zur Vorauszahlung", () => {
    const d = beispiel();
    A.angabenSetzen(d, "h1", 2025, "m3", { datum: "2026-11-20", betrag: 12000, ab: "2027-01-01", zuschlag: 1200, begruendung: "Höhere Müllgebühr angekündigt" });
    const b = blatt(d, "m3");
    assert.equal(b.datum, "2026-11-20");
    assert.deepEqual(b.vorauszahlung, {
      vorschlag: 11600, betrag: 12000, ab: "2027-01-01", bisher: 9500, zuschlag: 1200,
      begruendung: "Höhere Müllgebühr angekündigt", aendert: true,
    });
    A.angabenSetzen(d, "h1", 2025, "m3", { betrag: null, ab: null });
    assert.equal(blatt(d, "m3").vorauszahlung.betrag, 11600);
    assert.equal(blatt(d, "m3").vorauszahlung.ab, "2027-01-01", "ohne eigenes Datum: übernächster Monat nach dem Briefdatum");
    wirft(() => A.angabenSetzen(d, "h1", 2025, "m3", { ab: "2027-01-15" }), "datum-ungueltig");
    wirft(() => A.angabenSetzen(d, "h1", 2025, "m3", { betrag: -1 }), "betrag-ungueltig");
    wirft(() => A.angabenSetzen(d, "h1", 2025, "m3", { zuschlag: 1.5 }), "betrag-ungueltig");
    wirft(() => A.angabenSetzen(d, "h1", 2025, "m3", { datum: "2026-02-30" }), "datum-ungueltig");
  });

  test("übernächster Monat", () => {
    assert.equal(A.uebernaechsterMonat("2026-12-02"), "2027-02-01");
    assert.equal(A.uebernaechsterMonat("2026-11-30"), "2027-01-01");
    assert.equal(A.uebernaechsterMonat("2026-01-31"), "2026-03-01");
  });

  test("unvollständig, solange etwas fehlt", () => {
    const d = beispiel();
    d.jahre[0].gezahlt = d.jahre[0].gezahlt.filter((g) => g.mietverhaeltnis !== "m3");
    const b = blatt(d, "m3");
    assert.equal(b.vollstaendig, false);
    assert.deepEqual(b.fehler, ["gezahlt-fehlt"]);
    assert.equal(blatt(d, "m1").vollstaendig, true, "andere Mietverhältnisse sind nicht betroffen");
    wirft(() => A.verschicken(d, "h1", 2025, "m3", { heute: HEUTE }), "unvollstaendig");
    wirft(() => A.blatt(d, "h1", 2025, "gibtsnicht", { heute: HEUTE }), "keine-abrechnung");
  });
});

describe("Verschicken", () => {
  test("unveränderliche Kopie und neue Vorauszahlung beim Mietverhältnis", () => {
    const d = beispiel();
    assert.equal(A.verschicken(d, "h1", 2025, "m3", { heute: HEUTE }), 1);
    const [f1] = klar(A.fassungen(d, "h1", 2025, "m3"));
    assert.equal(f1.fassung, 1);
    assert.equal(f1.verschickt, HEUTE);
    assert.equal(f1.blatt.summe, 98259);
    assert.deepEqual(klar(D.miete(d, "m3").vorauszahlung), [{ ab: "2025-04-15", monatlich: 9500 }, { ab: "2027-02-01", monatlich: 11500 }]);
    // Spätere Änderungen ändern die verschickte Fassung nicht.
    D.wohnungAendern(d, "w3", { flaeche: 5000, bezeichnung: "DG" });
    assert.equal(A.fassungen(d, "h1", 2025, "m3")[0].blatt.wohnung.bezeichnung, "Dachgeschoss");
    assert.notEqual(blatt(d, "m3").summe, 98259);
  });

  test("zweite Fassung nach einer Korrektur", () => {
    const d = beispiel();
    A.verschicken(d, "h1", 2025, "m3", { heute: HEUTE });
    d.jahre[0].kosten[4].betrag = 60000;
    assert.equal(A.verschicken(d, "h1", 2025, "m3", { heute: "2026-12-10" }), 2);
    const f = klar(A.fassungen(d, "h1", 2025, "m3"));
    assert.deepEqual(f.map((x) => x.fassung), [1, 2]);
    assert.ok(f[1].blatt.summe < f[0].blatt.summe);
    assert.equal(D.miete(d, "m3").vorauszahlung.length, 2, "die Vorauszahlung wurde ersetzt, nicht verdoppelt");
  });

  test("keine neue Stufe, wenn sich die Vorauszahlung nicht ändert", () => {
    const d = beispiel();
    A.angabenSetzen(d, "h1", 2025, "m3", { betrag: 9500 });
    assert.equal(blatt(d, "m3").vorauszahlung.aendert, false);
    A.verschicken(d, "h1", 2025, "m3", { heute: HEUTE });
    assert.equal(D.miete(d, "m3").vorauszahlung.length, 1);
  });

  test("nach dem Verschicken lassen sich Jahr und Mietverhältnis nicht mehr löschen", () => {
    const d = beispiel();
    A.verschicken(d, "h1", 2025, "m3", { heute: HEUTE });
    wirft(() => D.jahrLoeschen(d, "h1", 2025), "jahr-verschickt");
    wirft(() => D.mieteLoeschen(d, "m3"), "miete-hat-abrechnungen");
    D.mieteLoeschen(d, "m1");
  });

  test("Warnungen zur Frist (§ 556 Abs. 3 BGB)", () => {
    const d = beispiel();
    assert.deepEqual({ ...A.warnungen(d, "h1", 2025, "m3", { heute: "2026-12-31" }) }, { nachFrist: false, hoeherNachFrist: false, ersteNachFrist: false });
    assert.deepEqual({ ...A.warnungen(d, "h1", 2025, "m3", { heute: "2027-01-02" }) }, { nachFrist: true, hoeherNachFrist: false, ersteNachFrist: true });
    A.verschicken(d, "h1", 2025, "m3", { heute: "2026-12-20" });
    d.jahre[0].kosten[4].betrag = 70000;
    assert.deepEqual({ ...A.warnungen(d, "h1", 2025, "m3", { heute: "2027-01-02" }) }, { nachFrist: true, hoeherNachFrist: true, ersteNachFrist: false });
    d.jahre[0].kosten[4].betrag = 50000;
    assert.equal(A.warnungen(d, "h1", 2025, "m3", { heute: "2027-01-02" }).hoeherNachFrist, false, "Korrektur zugunsten des Mieters geht immer");
  });
});

describe("Übersicht", () => {
  test("vollständig erfasstes Jahr, Frist naht", () => {
    const s = klar(A.stand(beispiel(), "h1", 2025, { heute: "2026-12-21" }));
    assert.deepEqual(s, {
      angelegt: true, stammdaten: true, kosten: true, zaehler: true, zahlungen: true,
      mieten: 3, verschickt: 0, frist: "2026-12-31", fristNah: true, fristVorbei: false,
    });
  });

  test("Frist vorbei, dann alles verschickt", () => {
    const d = beispiel();
    assert.equal(A.stand(d, "h1", 2025, { heute: "2027-01-02" }).fristVorbei, true);
    assert.equal(A.stand(d, "h1", 2025, { heute: "2026-09-30" }).fristNah, false);
    for (const m of ["m1", "m2", "m3"]) A.verschicken(d, "h1", 2025, m, { heute: "2026-12-20" });
    const s = A.stand(d, "h1", 2025, { heute: "2027-01-02" });
    assert.equal(s.verschickt, 3);
    assert.equal(s.fristVorbei, false);
    assert.equal(s.fristNah, false);
  });

  test("was fehlt, zeigt die Übersicht je Bereich", () => {
    const d = beispiel();
    d.jahre[0].ablesungen.pop();
    d.jahre[0].gezahlt.pop();
    d.jahre[0].kosten[0].betrag = null;
    const s = A.stand(d, "h1", 2025, { heute: HEUTE });
    assert.equal(s.kosten, false);
    assert.equal(s.zaehler, false);
    assert.equal(s.zahlungen, false);
    assert.equal(s.stammdaten, true);
    assert.deepEqual(klar(A.stand(d, "h1", 2024, { heute: HEUTE })), { angelegt: false, frist: "2025-12-31" });
  });
});
