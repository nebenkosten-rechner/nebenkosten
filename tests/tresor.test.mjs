// Tresor nach SPEC 3.4 und 3.5. Passwörter, Tokens und Inhalte sind erfunden.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { ladeBlock } from "./hilfen.mjs";
import { beispiel } from "./beispiel.mjs";

const T = ladeBlock("TRESOR", "Tresor");
const PASSWORT = "Kaffee Fahrrad Wolke Leiter";
const ANDERES = "Tisch Regen Laterne Apfel";
const klar = (x) => JSON.parse(JSON.stringify(x));
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function lehntAb(versprechen, code) {
  await assert.rejects(versprechen, (e) => {
    assert.equal(e.code, code);
    return true;
  });
}

/** Ändert ein Zeichen in der Mitte eines Base64url-Werts. */
function verfaelsche(wert) {
  const i = Math.floor(wert.length / 2);
  return wert.slice(0, i) + (wert[i] === "A" ? "B" : "A") + wert.slice(i + 1);
}

function bytes(wert) {
  let b64 = wert.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  return Buffer.from(b64, "base64");
}

// Ein Tresor für die meisten Tests; Tests, die ihn verändern, arbeiten auf Kopien.
const angelegt = await T.anlegen(beispiel(), PASSWORT);

describe("Anlegen und Öffnen", () => {
  test("mit Passwort wieder öffnen", async () => {
    const { inhalt } = await T.oeffnenMitPasswort(angelegt.tresor, PASSWORT);
    assert.deepEqual(klar(inhalt), beispiel());
  });

  test("Format wie in SPEC 3.4", () => {
    const t = angelegt.tresor;
    assert.equal(t.format, "nebenkosten-tresor");
    assert.equal(t.version, 1);
    assert.deepEqual({ ...t.kdf, salz: undefined }, { name: "PBKDF2", hash: "SHA-256", iterationen: 1000000, salz: undefined });
    assert.equal(bytes(t.kdf.salz).length, 16);
    assert.equal(bytes(t.datenschluessel.notfall.salz).length, 16);
    for (const teil of [t.datenschluessel.passwort, t.datenschluessel.notfall, t.inhalt]) {
      assert.equal(bytes(teil.iv).length, 12);
      assert.match(teil.chiffrat, /^[A-Za-z0-9_-]+$/);
    }
  });

  test("der Tresor enthält keinen Klartext", () => {
    const json = JSON.stringify(angelegt.tresor);
    for (const wort of ["Clara", "Musterweg", "Grundsteuer", "kaltwasser"]) assert.ok(!json.includes(wort), wort);
  });

  test("Inhalt ist auf 4 KiB aufgefüllt", async () => {
    assert.equal(bytes(angelegt.tresor.inhalt.chiffrat).length, 4096 + 16);
    const gross = beispiel();
    gross.vermieter.zahlungshinweis = "x".repeat(5000);
    const { tresor } = await T.anlegen(gross, PASSWORT);
    assert.equal(bytes(tresor.inhalt.chiffrat).length, 2 * 4096 + 16);
  });

  test("Sitzungsschlüssel ist nicht exportierbar", async () => {
    const { sitzung } = await T.oeffnenMitPasswort(angelegt.tresor, PASSWORT);
    assert.equal(sitzung.schluessel.extractable, false);
    assert.equal(angelegt.sitzung.schluessel.extractable, false);
    await assert.rejects(webcrypto.subtle.exportKey("raw", sitzung.schluessel));
  });

  test("falsches Passwort", async () => {
    await lehntAb(T.oeffnenMitPasswort(angelegt.tresor, ANDERES), "passwort-falsch");
    await lehntAb(T.oeffnenMitPasswort(angelegt.tresor, ""), "passwort-falsch");
  });

  test("zu kurzes Passwort beim Anlegen, zu wenige Iterationen", async () => {
    await lehntAb(T.anlegen({}, "elf Zeichen"), "passwort-zu-kurz");
    await lehntAb(T.anlegen({}, PASSWORT, { iterationen: 599999 }), "iterationen");
  });
});

describe("Notfallschlüssel", () => {
  test("Form: sieben Vierergruppen aus Crockford-Base32", () => {
    assert.match(angelegt.notfall, /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){6}$/);
  });

  test("öffnet den Tresor", async () => {
    const { inhalt, sitzung } = await T.oeffnenMitNotfall(angelegt.tresor, angelegt.notfall);
    assert.deepEqual(klar(inhalt), beispiel());
    assert.equal(sitzung.schluessel.extractable, false);
  });

  test("Eingabe verzeiht Kleinschreibung, Leerzeichen und verwechselbare Zeichen", async () => {
    const getippt = angelegt.notfall.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    const { inhalt } = await T.oeffnenMitNotfall(angelegt.tresor, `  ${getippt}  `);
    assert.deepEqual(klar(inhalt), beispiel());
  });

  test("feste Bytes ergeben einen festen Text, der sich zurücklesen lässt", async () => {
    const roh = Uint8Array.from({ length: 16 }, (_, i) => i * 17);
    const textForm = await T.notfallText(roh);
    assert.equal(textForm, "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWN3");
    assert.deepEqual([...await T.notfallLesen(textForm)], [...roh]);
    assert.deepEqual([...await T.notfallLesen("oo8j 4ct4 ank7 f24s naxw sqfe zwn3")], [...roh]);
  });

  test("Tippfehler werden vor dem Entschlüsseln erkannt", async () => {
    const textForm = "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWN3";
    for (const falsch of [
      "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWN",   // ein Zeichen fehlt
      "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWN33", // eines zu viel
      "008J-4CT5-ANK7-F24S-NAXW-SQFE-ZWN3",  // vertippt
      "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWN4",  // Prüfzeichen vertippt
      "008J-4CT4-ANK7-F24S-NAXW-SQFE-ZWU3",  // U gibt es nicht im Alphabet
      "",
    ]) {
      await lehntAb(T.notfallLesen(falsch), "notfall-tippfehler");
    }
    await lehntAb(T.oeffnenMitNotfall(angelegt.tresor, "008J-4CT5-ANK7-F24S-NAXW-SQFE-ZWN3"), "notfall-tippfehler");
  });

  test("bei diesem Schlüssel fällt jede einzelne vertippte Stelle auf", async () => {
    const flach = "008J4CT4ANK7F24SNAXWSQFEZWN3";
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    for (let i = 0; i < flach.length; i++) {
      for (const z of alphabet) {
        if (z === flach[i]) continue;
        await lehntAb(T.notfallLesen(flach.slice(0, i) + z + flach.slice(i + 1)), "notfall-tippfehler");
      }
    }
  });

  test("gültiger, aber fremder Notfallschlüssel", async () => {
    const fremd = await T.notfallText(Uint8Array.from({ length: 16 }, (_, i) => i * 17));
    await lehntAb(T.oeffnenMitNotfall(angelegt.tresor, fremd), "notfall-falsch");
  });
});

describe("Veränderungen werden erkannt", () => {
  const faelle = [
    ["Chiffrat des Inhalts", (t) => { t.inhalt.chiffrat = verfaelsche(t.inhalt.chiffrat); }, "beschaedigt"],
    ["IV des Inhalts", (t) => { t.inhalt.iv = verfaelsche(t.inhalt.iv); }, "beschaedigt"],
    ["verpackter Datenschlüssel", (t) => {
      t.datenschluessel.passwort.chiffrat = verfaelsche(t.datenschluessel.passwort.chiffrat);
    }, "passwort-falsch"],
    ["Salz", (t) => { t.kdf.salz = verfaelsche(t.kdf.salz); }, "passwort-falsch"],
    ["höhere Iterationszahl", (t) => { t.kdf.iterationen += 1; }, "passwort-falsch"],
    ["Iterationszahl unter 600 000", (t) => { t.kdf.iterationen = 599999; }, "iterationen"],
    ["Iterationszahl absurd hoch", (t) => { t.kdf.iterationen = 10000001; }, "format"],
    ["vertauschte Schlüsselteile", (t) => {
      const { passwort, notfall } = t.datenschluessel;
      t.datenschluessel.passwort = { iv: notfall.iv, chiffrat: notfall.chiffrat };
      t.datenschluessel.notfall = { salz: notfall.salz, iv: passwort.iv, chiffrat: passwort.chiffrat };
    }, "passwort-falsch"],
    ["Inhalt durch Schlüsselteil ersetzt", (t) => { t.inhalt = { ...t.datenschluessel.passwort }; }, "beschaedigt"],
    ["anderes Format", (t) => { t.format = "etwas-anderes"; }, "format"],
    ["andere Version", (t) => { t.version = 2; }, "format"],
    ["kaputtes Base64", (t) => { t.inhalt.iv = "!!!!"; }, "format"],
    ["zu kurzer IV", (t) => { t.inhalt.iv = "AAAA"; }, "format"],
  ];
  for (const [name, aendern, code] of faelle) {
    test(name, async () => {
      const t = kopie(angelegt.tresor);
      aendern(t);
      await lehntAb(T.oeffnenMitPasswort(t, PASSWORT), code);
    });
  }

  test("vertauschte Teile auch beim Notfallschlüssel", async () => {
    const t = kopie(angelegt.tresor);
    const { passwort, notfall } = t.datenschluessel;
    t.datenschluessel.notfall = { salz: notfall.salz, iv: passwort.iv, chiffrat: passwort.chiffrat };
    await lehntAb(T.oeffnenMitNotfall(t, angelegt.notfall), "notfall-falsch");
  });
});

describe("Speichern, Passwort ändern, Wiederherstellen", () => {
  test("jedes Speichern hat einen neuen IV und ein neues Chiffrat", async () => {
    const a = await T.speichern(angelegt.tresor, beispiel(), angelegt.sitzung);
    const b = await T.speichern(angelegt.tresor, beispiel(), angelegt.sitzung);
    assert.notEqual(a.inhalt.iv, b.inhalt.iv);
    assert.notEqual(a.inhalt.chiffrat, b.inhalt.chiffrat);
    assert.deepEqual(a.datenschluessel, angelegt.tresor.datenschluessel);
  });

  test("gespeicherter Stand lässt sich mit Passwort und Notfallschlüssel öffnen", async () => {
    const neu = beispiel();
    neu.revision = 2;
    const t = await T.speichern(angelegt.tresor, neu, angelegt.sitzung);
    assert.equal((await T.oeffnenMitPasswort(t, PASSWORT)).inhalt.revision, 2);
    assert.equal((await T.oeffnenMitNotfall(t, angelegt.notfall)).inhalt.revision, 2);
  });

  test("Passwort ändern", async () => {
    const t = await T.passwortAendern(angelegt.tresor, PASSWORT, ANDERES);
    assert.notEqual(t.kdf.salz, angelegt.tresor.kdf.salz);
    assert.deepEqual(klar((await T.oeffnenMitPasswort(t, ANDERES)).inhalt), beispiel());
    await lehntAb(T.oeffnenMitPasswort(t, PASSWORT), "passwort-falsch");
    // Das Notfallblatt bleibt gültig.
    assert.deepEqual(klar((await T.oeffnenMitNotfall(t, angelegt.notfall)).inhalt), beispiel());
    // Der alte Stand bleibt mit dem alten Passwort lesbar (SPEC 3.8).
    assert.deepEqual(klar((await T.oeffnenMitPasswort(angelegt.tresor, PASSWORT)).inhalt), beispiel());
  });

  test("Passwort ändern verlangt das bisherige Passwort und ein ausreichend langes neues", async () => {
    await lehntAb(T.passwortAendern(angelegt.tresor, ANDERES, "noch ein Passwort"), "passwort-falsch");
    await lehntAb(T.passwortAendern(angelegt.tresor, PASSWORT, "zu kurz"), "passwort-zu-kurz");
  });

  test("Wiederherstellen mit Notfallschlüssel setzt ein neues Passwort", async () => {
    const { tresor, inhalt, sitzung } = await T.wiederherstellen(angelegt.tresor, angelegt.notfall, ANDERES);
    assert.deepEqual(klar(inhalt), beispiel());
    assert.equal(sitzung.schluessel.extractable, false);
    assert.deepEqual(klar((await T.oeffnenMitPasswort(tresor, ANDERES)).inhalt), beispiel());
    await lehntAb(T.oeffnenMitPasswort(tresor, PASSWORT), "passwort-falsch");
    assert.deepEqual(klar((await T.oeffnenMitNotfall(tresor, angelegt.notfall)).inhalt), beispiel());
    const gespeichert = await T.speichern(tresor, { revision: 5 }, sitzung);
    assert.equal((await T.oeffnenMitPasswort(gespeichert, ANDERES)).inhalt.revision, 5);
  });

  test("neu verschlüsseln: neuer Datenschlüssel, altes Notfallblatt gilt nicht mehr", async () => {
    const neu = await T.anlegen(beispiel(), ANDERES);
    assert.notEqual(neu.notfall, angelegt.notfall);
    await lehntAb(T.oeffnenMitNotfall(neu.tresor, angelegt.notfall), "notfall-falsch");
  });
});

describe("Passwortregeln", () => {
  test("mindestens 12 Zeichen", () => {
    assert.equal(T.MIN_PASSWORT, 12);
    assert.equal(T.pruefePasswort("elf Zeichen"), "zu-kurz");
    assert.equal(T.pruefePasswort("zwölfZeichen"), null);
    assert.equal(T.pruefePasswort(undefined), "zu-kurz");
  });

  test("gleiches Passwort in anderer Unicode-Schreibweise öffnet den Tresor", async () => {
    const zusammengesetzt = "Bäcker Möwe Übung Straße";
    const zerlegt = zusammengesetzt.normalize("NFD");
    assert.notEqual(zusammengesetzt, zerlegt);
    const { tresor } = await T.anlegen({ a: 1 }, zusammengesetzt);
    assert.deepEqual(klar((await T.oeffnenMitPasswort(tresor, zerlegt)).inhalt), { a: 1 });
    assert.equal(T.pruefePasswort("é".normalize("NFD").repeat(12)), null);
  });
});

describe("Gerätedatensatz", () => {
  const daten = { repo: "beispiel-org/beispiel-daten", token: "kein-echter-token-0123456789" };

  test("verschlüsseln und mit dem Passwort wieder lesen", async () => {
    const eintrag = await T.geraetVerschluesseln(daten, PASSWORT);
    const json = JSON.stringify(eintrag);
    assert.ok(!json.includes("kein-echter-token"));
    assert.ok(!json.includes("beispiel-daten"));
    assert.deepEqual(klar(await T.geraetEntschluesseln(eintrag, PASSWORT)), daten);
  });

  test("falsches Passwort, veränderter Eintrag, zu wenige Iterationen", async () => {
    const eintrag = await T.geraetVerschluesseln(daten, PASSWORT);
    await lehntAb(T.geraetEntschluesseln(eintrag, ANDERES), "passwort-falsch");
    await lehntAb(T.geraetEntschluesseln({ ...eintrag, chiffrat: verfaelsche(eintrag.chiffrat) }, PASSWORT), "passwort-falsch");
    await lehntAb(T.geraetEntschluesseln({ ...eintrag, kdf: { ...eintrag.kdf, iterationen: 1000 } }, PASSWORT), "iterationen");
    await lehntAb(T.geraetEntschluesseln({ ...eintrag, version: 2 }, PASSWORT), "format");
  });
});
