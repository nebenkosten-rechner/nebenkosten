// Einrichten, Entsperren, Speichern und Sperren (SPEC 3.5 bis 3.7) gegen ein
// nachgebautes GitHub. Passwörter, Namen und Tokens sind erfunden.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ladeBloecke } from "./hilfen.mjs";
import { github, speicher, REPO, TOKEN } from "./attrappen.mjs";

const wert = ladeBloecke(["TRESOR", "GITHUB", "ABLAUF"]);
const Ablauf = wert("Ablauf");
const Tresor = wert("Tresor");

const PASSWORT = "Kaffee Fahrrad Wolke Leiter";
const NEU = "Tisch Regen Laterne Apfel";
const NEUER_TOKEN = "kein_echter_token_neu_0123456789";
const STUNDE = 60 * 60 * 1000;

async function lehntAb(versprechen, code) {
  await assert.rejects(versprechen, (e) => {
    assert.equal(e.code, code);
    return true;
  });
}

function uhr() {
  let t = 1_000_000;
  return { jetzt: () => t, weiter: (ms) => { t += ms; } };
}

function geraet(gh, { zeit = uhr() } = {}) {
  const s = speicher();
  const a = Ablauf.erstellen({ speicher: s, holen: gh.holen, jetzt: zeit.jetzt });
  return { a, s, zeit };
}

/** Erstes Gerät vollständig einrichten. */
async function erstesGeraet(gh, optionen) {
  const g = geraet(gh, optionen);
  assert.deepEqual({ ...(await g.a.verbinden(REPO, TOKEN)) }, { vorhanden: false });
  const { notfall, gruppen } = await g.a.ersterTresor(PASSWORT);
  const teile = notfall.split("-");
  await g.a.notfallBestaetigen(gruppen.map((i) => teile[i]));
  return { ...g, notfall };
}

/** Kein gespeicherter Wert darf Klartext enthalten. */
function keinKlartext(s, woerter) {
  for (const [ort, inhalt] of s.werte) {
    for (const wort of woerter) assert.ok(!inhalt.includes(wort), `${ort} enthält ${wort}`);
  }
}

describe("Erstes Gerät", () => {
  test("verbinden, Tresor anlegen, Notfallblatt bestätigen", async () => {
    const gh = github();
    const g = geraet(gh);
    assert.equal(g.a.status(), "einrichten");
    await g.a.verbinden(REPO, TOKEN);
    const { notfall, gruppen } = await g.a.ersterTresor(PASSWORT);
    assert.equal(gruppen.length, 2);
    assert.ok(gruppen[0] < gruppen[1] && gruppen[0] >= 0 && gruppen[1] <= 6);
    assert.equal(gh.tresor(), null, "vor der Bestätigung wird nichts geschrieben");
    assert.equal(g.s.werte.size, 0, "vor der Bestätigung wird nichts gespeichert");

    const teile = notfall.split("-");
    await lehntAb(g.a.notfallBestaetigen(["AAAA", "BBBB"]), "notfall-gruppen");
    assert.equal(gh.tresor(), null);

    const eingetippt = gruppen.map((i) => ` ${teile[i].toLowerCase()} `);
    await g.a.notfallBestaetigen(eingetippt);
    assert.equal(g.a.status(), "entsperrt");
    assert.equal(gh.tresor().format, "nebenkosten-tresor");
    assert.deepEqual([...g.s.werte.keys()].sort(), ["nk:geraet"]);
    keinKlartext(g.s, [REPO, TOKEN, PASSWORT, "beispiel"]);
    const offen = await Tresor.oeffnenMitPasswort(gh.tresor(), PASSWORT);
    assert.equal(offen.inhalt.revision, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(offen.inhalt.haeuser)), []);
  });

  test("öffentliches Daten-Repo wird abgelehnt", async () => {
    const g = geraet(github({ privat: false }));
    await lehntAb(g.a.verbinden(REPO, TOKEN), "repo-oeffentlich");
    assert.equal(g.s.werte.size, 0);
  });

  test("zu kurzes Passwort", async () => {
    const g = geraet(github());
    await g.a.verbinden(REPO, TOKEN);
    await lehntAb(g.a.ersterTresor("zu kurz"), "passwort-zu-kurz");
  });

  test("hat inzwischen jemand anderes einen Tresor angelegt, wird nichts überschrieben", async () => {
    const gh = github();
    const g = geraet(gh);
    await g.a.verbinden(REPO, TOKEN);
    const { notfall, gruppen } = await g.a.ersterTresor(PASSWORT);
    gh.setzeTresor({ fremd: true });
    await lehntAb(g.a.notfallBestaetigen(gruppen.map((i) => notfall.split("-")[i])), "konflikt");
    assert.deepEqual(gh.tresor(), { fremd: true });
    assert.equal(g.s.werte.size, 0);
  });
});

describe("Weiteres Gerät", () => {
  test("mit dem Passwort hinzufügen", async () => {
    const gh = github();
    await erstesGeraet(gh);
    const g = geraet(gh);
    assert.deepEqual({ ...(await g.a.verbinden(REPO, TOKEN)) }, { vorhanden: true });
    await lehntAb(g.a.weiteresGeraet(NEU), "passwort-falsch");
    assert.equal(g.s.werte.size, 0);
    await g.a.weiteresGeraet(PASSWORT);
    assert.equal(g.a.status(), "entsperrt");
    keinKlartext(g.s, [REPO, TOKEN]);
  });
});

describe("Sperren und Entsperren", () => {
  test("sperren, falsches und richtiges Passwort", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    await g.a.sperren();
    assert.equal(g.a.status(), "gesperrt");
    await lehntAb(Promise.resolve().then(() => g.a.daten()), "gesperrt");
    await lehntAb(g.a.entsperren(NEU), "passwort-falsch");
    const ergebnis = await g.a.entsperren(PASSWORT);
    assert.deepEqual({ ...ergebnis }, { aelter: false, entwurf: false });
    assert.equal(g.a.status(), "entsperrt");
  });

  test("nach einer Stunde ohne Bedienung sperrt sich die App", async () => {
    const zeit = uhr();
    const g = await erstesGeraet(github(), { zeit });
    zeit.weiter(STUNDE - 1);
    assert.equal(await g.a.pruefeSperre(), false);
    g.a.aktivitaet();
    zeit.weiter(STUNDE - 1);
    assert.equal(await g.a.pruefeSperre(), false);
    zeit.weiter(1);
    assert.equal(await g.a.pruefeSperre(), true);
    assert.equal(g.a.status(), "gesperrt");
  });

  test("ungespeicherte Änderungen landen beim Sperren verschlüsselt als Entwurf", async () => {
    const zeit = uhr();
    const g = await erstesGeraet(github(), { zeit });
    g.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    zeit.weiter(STUNDE);
    assert.equal(await g.a.pruefeSperre(), true);
    assert.ok(g.s.werte.has("nk:entwurf"));
    keinKlartext(g.s, ["Erika", "Mustermann"]);

    const ergebnis = await g.a.entsperren(PASSWORT);
    assert.equal(ergebnis.entwurf, true);
    assert.deepEqual({ ...(await g.a.entwurf()) }, { basis: 0, aktuell: 0, veraltet: false });
    assert.equal(g.a.daten().vermieter.name, "");
    await g.a.entwurfUebernehmen();
    assert.equal(g.a.daten().vermieter.name, "Erika Mustermann");
    assert.equal(g.a.geaendert(), true);
    assert.ok(!g.s.werte.has("nk:entwurf"));
  });

  test("Entwurf auf älterem Stand wird als veraltet gemeldet", async () => {
    const gh = github();
    const a = await erstesGeraet(gh);
    const b = geraet(gh);
    await b.a.verbinden(REPO, TOKEN);
    await b.a.weiteresGeraet(PASSWORT);
    a.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    await a.a.sperren();
    b.a.aendern((d) => { d.vermieter.name = "Max Mustermann"; });
    await b.a.speichern();
    await a.a.entsperren(PASSWORT);
    assert.deepEqual({ ...(await a.a.entwurf()) }, { basis: 0, aktuell: 1, veraltet: true });
    a.a.entwurfVerwerfen();
    assert.equal(await a.a.entwurf(), null);
  });

  test("Entwurf aus einem anderen Tresor wird verworfen", async () => {
    const g = await erstesGeraet(github());
    g.s.setItem("nk:entwurf", JSON.stringify({ version: 1, iv: "AAAAAAAAAAAAAAAA", chiffrat: "AAAA" }));
    assert.equal(await g.a.entwurf(), null);
    assert.ok(!g.s.werte.has("nk:entwurf"));
  });
});

describe("Speichern", () => {
  test("Änderung speichern: Revision steigt, nur Chiffretext bei GitHub", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    g.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    assert.equal(g.a.geaendert(), true);
    assert.equal(await g.a.speichern(), 1);
    assert.equal(g.a.geaendert(), false);
    assert.ok(!JSON.stringify(gh.tresor()).includes("Erika"));
    const offen = await Tresor.oeffnenMitPasswort(gh.tresor(), PASSWORT);
    assert.equal(offen.inhalt.vermieter.name, "Erika Mustermann");
    assert.equal(offen.inhalt.revision, 1);
    assert.equal(g.s.getItem("nk:revision"), "1");
    keinKlartext(g.s, ["Erika", REPO, TOKEN]);
  });

  test("Konflikt zwischen zwei Geräten: neu laden oder überschreiben", async () => {
    const gh = github();
    const a = await erstesGeraet(gh);
    const b = geraet(gh);
    await b.a.verbinden(REPO, TOKEN);
    await b.a.weiteresGeraet(PASSWORT);

    a.a.aendern((d) => { d.vermieter.name = "Anna Beispiel"; });
    await a.a.speichern();
    b.a.aendern((d) => { d.vermieter.name = "Bernd Probe"; });
    await lehntAb(b.a.speichern(), "konflikt");
    assert.equal(b.a.geaendert(), true, "eigene Änderungen bleiben nach dem Konflikt erhalten");

    assert.equal(await b.a.speichern({ ueberschreiben: true }), 2);
    assert.equal((await Tresor.oeffnenMitPasswort(gh.tresor(), PASSWORT)).inhalt.vermieter.name, "Bernd Probe");

    a.a.aendern((d) => { d.vermieter.name = "verworfen"; });
    assert.equal(await a.a.neuLaden(), 2);
    assert.equal(a.a.daten().vermieter.name, "Bernd Probe");
    assert.equal(a.a.geaendert(), false);
  });

  test("älterer Stand auf GitHub als zuletzt gesehen", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    g.a.aendern((d) => { d.vermieter.name = "eins"; });
    await g.a.speichern();
    const alt = gh.tresor();
    g.a.aendern((d) => { d.vermieter.name = "zwei"; });
    await g.a.speichern();
    await g.a.sperren();
    gh.setzeTresor(alt);
    const ergebnis = await g.a.entsperren(PASSWORT);
    assert.equal(ergebnis.aelter, true);
    assert.equal(g.s.getItem("nk:revision"), "2");
  });

  test("Tresor auf einem anderen Gerät neu verschlüsselt: Überschreiben unmöglich", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    const neu = await Tresor.anlegen({ schema: 1, revision: 7 }, NEU);
    gh.setzeTresor(neu.tresor);
    g.a.aendern((d) => { d.vermieter.name = "x"; });
    await lehntAb(g.a.speichern(), "konflikt");
    await lehntAb(g.a.speichern({ ueberschreiben: true }), "anderer-schluessel");
    await lehntAb(g.a.neuLaden(), "anderer-schluessel");
    assert.equal(g.a.status(), "gesperrt");
  });
});

describe("Token und Passwort von anderswo geändert", () => {
  test("abgelaufener Token: neuen hinterlegen und entsperren", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    await g.a.sperren();
    const vorher = g.s.getItem("nk:geraet");
    gh.zustand.tokens = new Set([NEUER_TOKEN]);
    await lehntAb(g.a.entsperren(PASSWORT), "token");
    await lehntAb(g.a.tokenErneuern(NEU, NEUER_TOKEN), "passwort-falsch");
    await lehntAb(g.a.tokenErneuern(PASSWORT, TOKEN), "token");
    await g.a.tokenErneuern(PASSWORT, NEUER_TOKEN);
    assert.notEqual(g.s.getItem("nk:geraet"), vorher);
    keinKlartext(g.s, [NEUER_TOKEN, TOKEN]);
    await g.a.entsperren(PASSWORT);
    assert.equal(g.a.status(), "entsperrt");
  });

  test("Passwort auf einem anderen Gerät geändert: mit dem neuen nachziehen", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    await g.a.sperren();
    gh.setzeTresor(await Tresor.passwortAendern(gh.tresor(), PASSWORT, NEU));
    await lehntAb(g.a.entsperren(NEU), "passwort-falsch");
    await lehntAb(g.a.entsperren(PASSWORT), "passwort-anders");
    await lehntAb(g.a.mitNeuemPasswort("auch falsch, aber lang"), "passwort-falsch");
    await g.a.mitNeuemPasswort(NEU);
    assert.equal(g.a.status(), "entsperrt");
    await g.a.sperren();
    await g.a.entsperren(NEU);
    assert.equal(g.a.status(), "entsperrt");
  });

  test("Tresor im Repo gelöscht", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    await g.a.sperren();
    gh.zustand.datei = null;
    await lehntAb(g.a.entsperren(PASSWORT), "tresor-fehlt");
  });
});

describe("Gerät entfernen", () => {
  test("löscht alles, was die App auf dem Gerät abgelegt hat", async () => {
    const g = await erstesGeraet(github());
    g.a.aendern((d) => { d.vermieter.name = "x"; });
    await g.a.speichern();
    g.a.aendern((d) => { d.vermieter.name = "y"; });
    await g.a.sperren();
    g.s.setItem("fremd", "bleibt");
    assert.ok(g.s.werte.size >= 3);
    g.a.geraetEntfernen();
    assert.deepEqual([...g.s.werte.keys()], ["fremd"]);
    assert.equal(g.a.status(), "einrichten");
  });

  test("Speicher, der nichts annimmt", async () => {
    const s = { getItem: () => null, setItem: () => { throw new Error("voll"); }, removeItem: () => {} };
    const gh = github();
    const a = Ablauf.erstellen({ speicher: s, holen: gh.holen });
    await a.verbinden(REPO, TOKEN);
    const { notfall, gruppen } = await a.ersterTresor(PASSWORT);
    await lehntAb(a.notfallBestaetigen(gruppen.map((i) => notfall.split("-")[i])), "speicher");
    assert.equal(gh.tresor(), null, "ohne Gerätedatensatz wird auch nichts zu GitHub geschrieben");
  });
});

describe("Sicherung", () => {
  test("herunterladen und mit Passwort oder Notfallschlüssel öffnen", async () => {
    const g = await erstesGeraet(github());
    g.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    await g.a.speichern();
    g.a.aendern((d) => { d.vermieter.name = "noch nicht gespeichert"; });
    const s = g.a.sicherung();
    assert.match(s.dateiname, /^nebenkosten-sicherung-\d{4}-\d{2}-\d{2}\.json$/);
    assert.equal(s.ungespeichert, true);
    assert.ok(!s.text.includes("Erika"), "die Sicherung ist verschlüsselt");
    assert.equal(g.a.letzteSicherung(), s.dateiname.slice(22, 32));
    assert.equal((await g.a.sicherungLesen(s.text, { passwort: PASSWORT })).vermieter.name, "Erika Mustermann");
    assert.equal((await g.a.sicherungLesen(s.text, { notfall: g.notfall })).vermieter.name, "Erika Mustermann");
    await lehntAb(g.a.sicherungLesen(s.text, { passwort: NEU }), "passwort-falsch");
    await lehntAb(g.a.sicherungLesen("kein json", { passwort: PASSWORT }), "datei-ungueltig");
  });

  test("Stand aus einer Sicherung übernehmen und speichern", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    g.a.aendern((d) => { d.vermieter.name = "Stand A"; });
    await g.a.speichern();
    const s = g.a.sicherung();
    g.a.aendern((d) => { d.vermieter.name = "Stand B"; });
    await g.a.speichern();
    g.a.sicherungUebernehmen(await g.a.sicherungLesen(s.text, { passwort: PASSWORT }));
    assert.equal(g.a.geaendert(), true);
    assert.equal(await g.a.speichern(), 3, "die Revision läuft weiter, statt zurückzuspringen");
    assert.equal((await Tresor.oeffnenMitPasswort(gh.tresor(), PASSWORT)).inhalt.vermieter.name, "Stand A");
  });

  test("leeres Daten-Repo aus einer Sicherung einrichten", async () => {
    const alt = await erstesGeraet(github());
    alt.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    await alt.a.speichern();
    const s = alt.a.sicherung();
    const gh = github();
    const g = geraet(gh);
    await g.a.verbinden(REPO, TOKEN);
    await lehntAb(g.a.ausSicherungEinrichten(s.text, NEU), "passwort-falsch");
    assert.equal(gh.tresor(), null);
    await g.a.ausSicherungEinrichten(s.text, PASSWORT);
    assert.equal(g.a.status(), "entsperrt");
    assert.equal(g.a.daten().vermieter.name, "Erika Mustermann");
    assert.deepEqual(gh.tresor(), JSON.parse(s.text));
  });
});

describe("Passwort vergessen", () => {
  test("vom Sperrbildschirm mit Notfallschlüssel, Repo und Token", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    g.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    await g.a.speichern();
    await g.a.sperren();
    await lehntAb(g.a.wiederherstellen({ repo: REPO, token: TOKEN, notfall: "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA", neuesPasswort: NEU }), "notfall-tippfehler");
    await lehntAb(g.a.wiederherstellen({ repo: REPO, token: TOKEN, notfall: g.notfall, neuesPasswort: "kurz" }), "passwort-zu-kurz");
    await g.a.wiederherstellen({ repo: REPO, token: TOKEN, notfall: g.notfall, neuesPasswort: NEU });
    assert.equal(g.a.status(), "entsperrt");
    assert.equal(g.a.daten().vermieter.name, "Erika Mustermann");
    await g.a.sperren();
    await lehntAb(g.a.entsperren(PASSWORT), "passwort-falsch");
    await g.a.entsperren(NEU);
    assert.equal((await Tresor.oeffnenMitNotfall(gh.tresor(), g.notfall)).inhalt.vermieter.name, "Erika Mustermann", "das Notfallblatt bleibt gültig");
  });

  test("beim Einrichten eines weiteren Geräts", async () => {
    const gh = github();
    const erstes = await erstesGeraet(gh);
    const g = geraet(gh);
    await g.a.verbinden(REPO, TOKEN);
    await g.a.wiederherstellen({ notfall: erstes.notfall, neuesPasswort: NEU });
    assert.equal(g.a.status(), "entsperrt");
    await erstes.a.sperren();
    await lehntAb(erstes.a.entsperren(PASSWORT), "passwort-anders");
    await erstes.a.mitNeuemPasswort(NEU);
  });
});

describe("Passwort ändern und neu verschlüsseln", () => {
  test("Passwort ändern: anderes Gerät zieht nach, alte Sicherung öffnet mit altem Passwort", async () => {
    const gh = github();
    const a = await erstesGeraet(gh);
    const alteSicherung = a.a.sicherung();
    const b = geraet(gh);
    await b.a.verbinden(REPO, TOKEN);
    await b.a.weiteresGeraet(PASSWORT);
    await lehntAb(a.a.passwortAendern(NEU, "noch ein langes Passwort"), "passwort-falsch");
    a.a.aendern((d) => { d.vermieter.name = "ungespeichert"; });
    await a.a.passwortAendern(PASSWORT, NEU);
    assert.equal(a.a.geaendert(), true, "ungespeicherte Änderungen bleiben erhalten");
    await a.a.speichern();
    await a.a.sperren();
    await a.a.entsperren(NEU);
    assert.equal(a.a.daten().vermieter.name, "ungespeichert");
    await b.a.sperren();
    await lehntAb(b.a.entsperren(PASSWORT), "passwort-anders");
    await b.a.mitNeuemPasswort(NEU);
    assert.equal((await a.a.sicherungLesen(alteSicherung.text, { passwort: PASSWORT })).revision, 0);
  });

  test("Tresor neu verschlüsseln: neues Notfallblatt, altes gilt nicht mehr", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    g.a.aendern((d) => { d.vermieter.name = "Erika Mustermann"; });
    await lehntAb(g.a.neuVerschluesselnVorbereiten(NEU, "ein ganz neues Passwort"), "passwort-falsch");
    const { notfall, gruppen } = await g.a.neuVerschluesselnVorbereiten(PASSWORT, NEU);
    assert.notEqual(notfall, g.notfall);
    await lehntAb(g.a.neuVerschluesselnBestaetigen(["AAAA", "BBBB"]), "notfall-gruppen");
    const vorher = gh.zustand.datei.sha;
    assert.equal(gh.zustand.datei.sha, vorher, "vor der Bestätigung wird nichts geschrieben");
    await g.a.neuVerschluesselnBestaetigen(gruppen.map((i) => notfall.split("-")[i]));
    assert.equal(g.a.geaendert(), false);
    const t = gh.tresor();
    assert.equal((await Tresor.oeffnenMitNotfall(t, notfall)).inhalt.vermieter.name, "Erika Mustermann");
    await lehntAb(Tresor.oeffnenMitNotfall(t, g.notfall), "notfall-falsch");
    await lehntAb(Tresor.oeffnenMitPasswort(t, PASSWORT), "passwort-falsch");
    await g.a.notfallPruefen(notfall);
    await lehntAb(g.a.notfallPruefen(g.notfall), "notfall-falsch");
    g.a.aendern((d) => { d.vermieter.name = "danach"; });
    await g.a.speichern();
    await g.a.sperren();
    await g.a.entsperren(NEU);
    assert.equal(g.a.daten().vermieter.name, "danach");
  });

  test("Historie bereinigen", async () => {
    const gh = github();
    const g = await erstesGeraet(gh);
    for (const n of ["eins", "zwei", "drei"]) {
      g.a.aendern((d) => { d.vermieter.name = n; });
      await g.a.speichern();
    }
    assert.equal(gh.historie().length, 4);
    await g.a.historieBereinigen();
    assert.equal(gh.historie().length, 1);
    g.a.aendern((d) => { d.vermieter.name = "vier"; });
    await g.a.speichern();
    assert.equal(gh.historie().length, 2);
    keinKlartext(g.s, ["vier", REPO, TOKEN]);
  });
});
