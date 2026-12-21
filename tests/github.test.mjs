// Verbindung zum Daten-Repo (SPEC 3.3, 3.7) gegen ein nachgebautes GitHub.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ladeBloecke } from "./hilfen.mjs";
import { github, REPO, TOKEN } from "./attrappen.mjs";

const G = ladeBloecke(["GITHUB"])("GitHub");

async function lehntAb(versprechen, code, status) {
  await assert.rejects(versprechen, (e) => {
    assert.equal(e.code, code);
    if (status !== undefined) assert.equal(e.status, status);
    return true;
  });
}

describe("Eingaben", () => {
  test("Repository als besitzer/name, auch aus einer kopierten Adresse", () => {
    for (const [eingabe, erwartet] of [
      ["beispiel-org/beispiel-daten", "beispiel-org/beispiel-daten"],
      ["  beispiel-org/beispiel-daten  ", "beispiel-org/beispiel-daten"],
      ["https://github.com/beispiel-org/beispiel-daten", "beispiel-org/beispiel-daten"],
      ["https://github.com/beispiel-org/beispiel-daten.git", "beispiel-org/beispiel-daten"],
      ["beispiel-org/beispiel-daten/", "beispiel-org/beispiel-daten"],
      ["a/b.c_d-e", "a/b.c_d-e"],
    ]) {
      assert.equal(G.repoLesen(eingabe), erwartet, eingabe);
    }
    for (const falsch of ["", "beispiel", "beispiel/", "/daten", "a/b/c", "a/da ten", "a/..", "-a/b", "a/b?x=1", undefined]) {
      assert.equal(G.repoLesen(falsch), null, String(falsch));
    }
  });

  test("Token nur aus Zeichen, die GitHub-Tokens haben", () => {
    assert.equal(G.tokenLesen(` ${TOKEN}\n`), TOKEN);
    for (const falsch of ["", "zu_kurz", `${TOKEN}\r\nX-Kopf: 1`, `${TOKEN} ${TOKEN}`, "github_pat_ä0123456789012345", undefined]) {
      assert.equal(G.tokenLesen(falsch), null, String(falsch));
    }
  });

  test("ungültige Eingaben werden vor jeder Anfrage abgelehnt", () => {
    const gh = github();
    assert.throws(() => G.verbindung(gh.holen, "kein repo", TOKEN), (e) => e.code === "repo-format");
    assert.throws(() => G.verbindung(gh.holen, REPO, "x"), (e) => e.code === "token-format");
    assert.equal(gh.anfragen.length, 0);
  });
});

describe("Anfragen", () => {
  test("nur an api.github.com, Token nur im Kopf Authorization, ohne Zwischenspeicher", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    await v.pruefen();
    await v.lesen();
    await v.schreiben({ a: 1 }, null);
    assert.equal(gh.anfragen.length, 3);
    for (const { adresse, optionen } of gh.anfragen) {
      assert.ok(adresse.startsWith(`https://api.github.com/repos/${REPO}`), adresse);
      assert.ok(!adresse.includes(TOKEN));
      assert.equal(optionen.headers.Authorization, `Bearer ${TOKEN}`);
      assert.equal(optionen.headers.Accept, "application/vnd.github+json");
      assert.equal(optionen.headers["X-GitHub-Api-Version"], "2022-11-28");
      assert.equal(optionen.cache, "no-store");
      assert.equal(optionen.credentials, "omit");
      assert.equal(optionen.redirect, "error");
      assert.equal(optionen.referrerPolicy, "no-referrer");
      assert.ok(!(optionen.body ?? "").includes(TOKEN));
    }
    assert.match(gh.anfragen[1].adresse, /\/contents\/tresor\.json\?t=\d+$/);
  });

  test("Sichtbarkeit des Repos", async () => {
    assert.deepEqual({ ...(await G.verbindung(github().holen, REPO, TOKEN).pruefen()) }, { privat: true, zweig: "main" });
    assert.deepEqual({ ...(await G.verbindung(github({ privat: false }).holen, REPO, TOKEN).pruefen()) }, { privat: false, zweig: "main" });
  });

  test("lesen: noch kein Tresor, dann Tresor mit sha", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    assert.equal(await v.lesen(), null);
    const tresor = { format: "nebenkosten-tresor", inhalt: { chiffrat: "x".repeat(300) } };
    gh.setzeTresor(tresor);
    const gelesen = await v.lesen();
    assert.deepEqual(JSON.parse(JSON.stringify(gelesen.tresor)), tresor);
    assert.equal(gelesen.sha, gh.zustand.datei.sha);
  });

  test("schreiben: anlegen, aktualisieren, Konflikte", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    const sha1 = await v.schreiben({ stand: 1 }, null);
    assert.deepEqual(gh.tresor(), { stand: 1 });
    assert.equal(gh.zustand.datei.nachricht, "Aktualisierung");
    const body = JSON.parse(gh.anfragen.at(-1).optionen.body);
    assert.deepEqual(Object.keys(body).sort(), ["content", "message"]);
    const sha2 = await v.schreiben({ stand: 2 }, sha1);
    assert.notEqual(sha1, sha2);
    await lehntAb(v.schreiben({ stand: 3 }, sha1), "konflikt", 409);
    await lehntAb(v.schreiben({ stand: 3 }, null), "konflikt", 422);
    assert.deepEqual(gh.tresor(), { stand: 2 });
  });

  test("zu große Datei wird nicht geschrieben", async () => {
    const gh = github();
    await lehntAb(G.verbindung(gh.holen, REPO, TOKEN).schreiben({ x: "y".repeat(700000) }, null), "zu-gross");
    assert.equal(gh.anfragen.length, 0);
  });
});

describe("Fehler", () => {
  const faelle = [
    ["abgelaufener Token", (gh) => { gh.zustand.tokens.clear(); }, "token", 401],
    ["fehlende Rechte", (gh) => { gh.zustand.stoerung = 403; }, "rechte", 403],
    ["Anfragelimit über 403", (gh) => { gh.zustand.stoerung = 403; gh.zustand.limit = true; }, "limit", 403],
    ["Anfragelimit über 429", (gh) => { gh.zustand.stoerung = 429; }, "limit", 429],
    ["Serverfehler", (gh) => { gh.zustand.stoerung = 500; }, "unerwartet", 500],
    ["kein Netz", (gh) => { gh.zustand.stoerung = "netz"; }, "netz", null],
  ];
  for (const [name, stoeren, code, status] of faelle) {
    test(name, async () => {
      const gh = github();
      const v = G.verbindung(gh.holen, REPO, TOKEN);
      stoeren(gh);
      await lehntAb(v.pruefen(), code, status);
      await lehntAb(v.lesen(), code, status);
      await lehntAb(v.schreiben({}, null), code, status);
    });
  }

  test("fremdes oder unbekanntes Repo", async () => {
    const v = G.verbindung(github().holen, "beispiel-org/anderes", TOKEN);
    await lehntAb(v.pruefen(), "repo", 404);
  });

  test("kaputte oder zu große Datei", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    gh.zustand.datei = { inhalt: Buffer.from("kein json").toString("base64"), sha: "sha-x" };
    await lehntAb(v.lesen(), "beschaedigt");
    const holen = async () => ({ status: 200, headers: { get: () => null }, json: async () => ({ type: "file", sha: "s", encoding: "none", content: "" }) });
    await lehntAb(G.verbindung(holen, REPO, TOKEN).lesen(), "zu-gross");
  });
});

describe("Historie bereinigen", () => {
  test("ein einziger Commit ohne Vorgänger mit demselben Inhalt", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    let sha = await v.schreiben({ stand: 1 }, null);
    sha = await v.schreiben({ stand: 2 }, sha);
    sha = await v.schreiben({ stand: 3 }, sha);
    assert.equal(gh.historie().length, 3);
    await v.historieBereinigen();
    const h = gh.historie();
    assert.equal(h.length, 1);
    assert.deepEqual(h[0].parents, []);
    assert.equal(h[0].message, "Aktualisierung");
    assert.deepEqual(gh.tresor(), { stand: 3 });
    const patch = gh.anfragen.find((a) => a.optionen.method === "PATCH");
    assert.deepEqual(JSON.parse(patch.optionen.body).force, true);
    // Der sha der Datei bleibt gleich, Speichern geht weiter.
    assert.equal((await v.lesen()).sha, sha);
    await v.schreiben({ stand: 4 }, sha);
    assert.equal(gh.historie().length, 2);
  });

  test("Fehler werden gemeldet", async () => {
    const gh = github();
    const v = G.verbindung(gh.holen, REPO, TOKEN);
    await v.schreiben({ stand: 1 }, null);
    gh.zustand.stoerung = 403;
    await lehntAb(v.historieBereinigen(), "rechte", 403);
  });
});
