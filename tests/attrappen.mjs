// Nachgebautes GitHub und ein Speicher wie localStorage, für Tests ohne Netz.
// Repository-Namen und Tokens sind erfunden.

export const REPO = "beispiel-org/beispiel-daten";
export const TOKEN = "kein_echter_token_0123456789abcdef";

function antwort(status, koerper = {}, kopf = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => kopf[name.toLowerCase()] ?? null },
    json: async () => koerper,
  };
}

/** Ein Daten-Repo mit höchstens einer Datei tresor.json. */
export function github({ repo = REPO, token = TOKEN, privat = true } = {}) {
  const zustand = { privat, tokens: new Set([token]), stoerung: null, datei: null, shaZaehler: 0, commits: new Map(), kopf: null };
  const anfragen = [];
  // Jede Änderung an tresor.json ist ein Commit; der Baum ist hier einfach der Dateiinhalt.
  function commit(parents, baum, message) {
    const sha = `commit-${++zustand.shaZaehler}`;
    zustand.commits.set(sha, { sha, parents, tree: baum, message });
    zustand.kopf = sha;
  }

  async function holen(adresse, optionen = {}) {
    anfragen.push({ adresse, optionen });
    if (zustand.stoerung === "netz") throw new TypeError("Failed to fetch");
    const url = new URL(adresse);
    if (url.origin !== "https://api.github.com") return antwort(400);
    const auth = optionen.headers?.Authorization ?? "";
    if (!auth.startsWith("Bearer ") || !zustand.tokens.has(auth.slice(7))) return antwort(401, { message: "Bad credentials" });
    if (typeof zustand.stoerung === "number") {
      return antwort(zustand.stoerung, {}, zustand.stoerung === 403 && zustand.limit ? { "x-ratelimit-remaining": "0" } : {});
    }
    const basis = `/repos/${repo}`;
    const methode = optionen.method ?? "GET";
    if (url.pathname === basis && methode === "GET") return antwort(200, { full_name: repo, private: zustand.privat, default_branch: "main" });
    if (url.pathname === `${basis}/git/ref/heads/main` && methode === "GET") {
      return zustand.kopf ? antwort(200, { object: { sha: zustand.kopf } }) : antwort(404);
    }
    const commitPfad = url.pathname.match(new RegExp(`^${basis}/git/commits/([^/]+)$`));
    if (commitPfad && methode === "GET") {
      const c = zustand.commits.get(decodeURIComponent(commitPfad[1]));
      return c ? antwort(200, { sha: c.sha, tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }) : antwort(404);
    }
    if (url.pathname === `${basis}/git/commits` && methode === "POST") {
      const k = JSON.parse(optionen.body);
      commit(k.parents, k.tree, k.message);
      const sha = zustand.kopf;
      zustand.kopf = [...zustand.commits.values()].at(-2)?.sha ?? null; // Ref ändert sich erst mit PATCH
      zustand.neuerCommit = sha;
      return antwort(201, { sha });
    }
    if (url.pathname === `${basis}/git/refs/heads/main` && methode === "PATCH") {
      const k = JSON.parse(optionen.body);
      if (!zustand.commits.has(k.sha) || k.force !== true) return antwort(422);
      zustand.kopf = k.sha;
      return antwort(200, { object: { sha: k.sha } });
    }
    if (url.pathname === `${basis}/contents/tresor.json`) {
      if (methode === "GET") {
        if (!zustand.datei) return antwort(404, { message: "Not Found" });
        // GitHub bricht Base64 in Zeilen um.
        return antwort(200, { type: "file", encoding: "base64", sha: zustand.datei.sha, content: zustand.datei.inhalt.replace(/(.{60})/g, "$1\n") });
      }
      if (methode === "PUT") {
        const k = JSON.parse(optionen.body);
        if (zustand.datei && !k.sha) return antwort(422, { message: "sha wasn't supplied" });
        if (zustand.datei && k.sha !== zustand.datei.sha) return antwort(409, { message: "does not match" });
        if (!zustand.datei && k.sha) return antwort(409, { message: "does not match" });
        const neu = !zustand.datei;
        zustand.datei = { inhalt: k.content, sha: `sha-${++zustand.shaZaehler}`, nachricht: k.message };
        commit(zustand.kopf ? [zustand.kopf] : [], zustand.datei.sha, k.message);
        return antwort(neu ? 201 : 200, { content: { sha: zustand.datei.sha } });
      }
    }
    return antwort(404, { message: "Not Found" });
  }

  /** Commits, die vom Zweig aus erreichbar sind, neuester zuerst. */
  function historie() {
    const liste = [];
    for (let sha = zustand.kopf; sha;) {
      const c = zustand.commits.get(sha);
      liste.push(c);
      sha = c.parents[0];
    }
    return liste;
  }

  return {
    holen,
    anfragen,
    zustand,
    historie,
    tresor: () => (zustand.datei ? JSON.parse(Buffer.from(zustand.datei.inhalt, "base64").toString("utf8")) : null),
    setzeTresor: (tresor) => {
      zustand.datei = { inhalt: Buffer.from(JSON.stringify(tresor)).toString("base64"), sha: `sha-${++zustand.shaZaehler}` };
    },
  };
}

/** Speicher mit der Schnittstelle von localStorage. */
export function speicher() {
  const werte = new Map();
  return {
    getItem: (k) => (werte.has(k) ? werte.get(k) : null),
    setItem: (k, v) => { werte.set(k, String(v)); },
    removeItem: (k) => { werte.delete(k); },
    werte,
  };
}
