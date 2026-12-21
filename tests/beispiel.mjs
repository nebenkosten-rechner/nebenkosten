// Das erfundene Beispiel aus SPEC 5.9. Alle Namen und Zahlen sind ausgedacht.
// Jeder Aufruf liefert ein frisches Objekt, das ein Test verändern darf.

export function beispiel() {
  return {
    schema: 1,
    revision: 1,
    vermieter: { name: "Erika und Max Mustermann", anschrift: ["Musterweg 1", "12345 Musterstadt"] },
    haeuser: [
      {
        id: "h1",
        bezeichnung: "Musterweg 3",
        anschrift: ["Musterweg 3", "12345 Musterstadt"],
        wohnungen: [
          { id: "w1", bezeichnung: "Erdgeschoss", flaeche: 6000 },
          { id: "w2", bezeichnung: "1. Obergeschoss", flaeche: 7000 },
          { id: "w3", bezeichnung: "Dachgeschoss", flaeche: 4500 },
        ],
      },
    ],
    mietverhaeltnisse: [
      {
        id: "m1", wohnung: "w1", name: "Anna Beispiel", beginn: "2019-05-01", ende: null,
        personen: [{ ab: "2019-05-01", anzahl: 2 }],
        vorauszahlung: [{ ab: "2019-05-01", monatlich: 15000 }],
      },
      {
        id: "m2", wohnung: "w2", name: "Bernd Probe", beginn: "2021-08-01", ende: null,
        personen: [{ ab: "2021-08-01", anzahl: 3 }, { ab: "2025-09-01", anzahl: 2 }],
        vorauszahlung: [{ ab: "2021-08-01", monatlich: 18000 }],
      },
      {
        id: "m3", wohnung: "w3", name: "Clara Test", beginn: "2025-04-15", ende: null,
        personen: [{ ab: "2025-04-15", anzahl: 1 }],
        vorauszahlung: [{ ab: "2025-04-15", monatlich: 9500 }],
      },
    ],
    jahre: [
      {
        haus: "h1",
        jahr: 2025,
        kosten: [
          { id: "k1", art: "Wasser", teil: "Grundgebühr", betrag: 24000, schluessel: "einheiten" },
          { id: "k2", art: "Wasser", teil: "Verbrauch", betrag: 105000, schluessel: "verbrauch", zaehler: "kaltwasser", gesamtverbrauch: 350000 },
          { id: "k3", art: "Abwasser", betrag: 140000, schluessel: "verbrauch", zaehler: "kaltwasser", gesamtverbrauch: 350000 },
          { id: "k4", art: "Niederschlagswasser", betrag: 21000, schluessel: "flaeche" },
          { id: "k5", art: "Grundsteuer", betrag: 63000, schluessel: "flaeche" },
          { id: "k6", art: "Gebäudeversicherung", betrag: 105000, schluessel: "flaeche" },
          { id: "k7", art: "Allgemeinstrom", betrag: 18000, schluessel: "einheiten" },
          { id: "k8", art: "Müllabfuhr", betrag: 54000, schluessel: "personen" },
          { id: "k9", art: "Straßenreinigung", betrag: 9000, schluessel: "einheiten" },
          { id: "k10", art: "Schornsteinfeger", betrag: 15000, schluessel: "einheiten" },
        ],
        ablesungen: [
          { wohnung: "w1", zaehler: "kaltwasser", grenze: "2025-01-01", stand: 1000000 },
          { wohnung: "w1", zaehler: "kaltwasser", grenze: "2026-01-01", stand: 1120000 },
          { wohnung: "w2", zaehler: "kaltwasser", grenze: "2025-01-01", stand: 2000000 },
          { wohnung: "w2", zaehler: "kaltwasser", grenze: "2026-01-01", stand: 2140000 },
          { wohnung: "w3", zaehler: "kaltwasser", grenze: "2025-01-01", stand: 500000 },
          { wohnung: "w3", zaehler: "kaltwasser", grenze: "2025-04-15", stand: 502000 },
          { wohnung: "w3", zaehler: "kaltwasser", grenze: "2026-01-01", stand: 560000 },
        ],
        gezahlt: [
          { mietverhaeltnis: "m1", betrag: 180000 },
          { mietverhaeltnis: "m2", betrag: 216000 },
          { mietverhaeltnis: "m3", betrag: 81067 },
        ],
        abrechnungen: [],
      },
    ],
  };
}

/** Ein Haus mit beliebigen Wohnungen, Mietverhältnissen und Kosten für Einzeltests. */
export function haus({ jahr = 2025, wohnungen, mietverhaeltnisse = [], kosten, ablesungen = [], gezahlt } = {}) {
  return {
    haeuser: [{ id: "h", wohnungen }],
    mietverhaeltnisse,
    jahre: [{
      haus: "h",
      jahr,
      kosten,
      ablesungen,
      gezahlt: gezahlt ?? mietverhaeltnisse.map((m) => ({ mietverhaeltnis: m.id, betrag: 0 })),
    }],
  };
}
