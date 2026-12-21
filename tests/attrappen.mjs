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
  const zustand = { privat, tokens: new Set([token]), stoerung: null, datei: null, shaZaehler: 0 };
  const anfragen = [];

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
    if (url.pathname === basis && methode === "GET") return antwort(200, { full_name: repo, private: zustand.privat });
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
        return antwort(neu ? 201 : 200, { content: { sha: zustand.datei.sha } });
      }
    }
    return antwort(404, { message: "Not Found" });
  }

  return {
    holen,
    anfragen,
    zustand,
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
