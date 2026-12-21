# Projektregeln

## Keine echten Daten, nirgends

Echte Namen, Anschriften, Beträge, Flächen, Personenzahlen, Zählerstände,
Daten von Ein- und Auszügen und alles andere aus echten Abrechnungen dürfen
niemals auftauchen in:

- Code, Kommentaren, Tests, Testdaten, Beispielen, Dokumentation
- Commit-Texten, Branch-Namen, Pull-Request-Beschreibungen, Issues
- Log- oder Konsolenausgaben

Testdaten und Beispiele sind immer erfunden (Musterweg, Erika Mustermann,
Anna Beispiel, glatte Beträge). Ist unklar, ob ein Wert echt ist, wird er
nicht verwendet, sondern nachgefragt. Fotos, Screenshots oder Dateien mit
echten Daten werden nie ins Repository kopiert, auch nicht geschwärzt.

Dieses Repository ist öffentlich. Auch Angaben über die Menschen, für die die
App gedacht ist, gehören nicht hinein.

## Sicherheit

- Maßgeblich ist SPEC.md, besonders Abschnitt 3. Abweichungen nur nach
  Rückfrage.
- Keine fremden Skripte, Schriften, CDNs, Analyse- oder Fehlerdienste. Keine
  npm-Pakete, auch nicht für Tests: nur Node.js mit eingebauten Modulen.
- Kein `innerHTML`, `eval`, `new Function`, keine Inline-Handler, kein
  `console.log`.
- Nach jeder Änderung an Skript oder Stilen die CSP-Hashes in
  `docs/index.html` aktualisieren: `node scripts/csp-hashes.mjs`. Der Test
  prüft das.
- Klartext-Daten werden nie im Browser gespeichert.

## Arbeitsweise

- Jede Änderung als Pull Request; gemergt wird vom Betreuer selbst.
- Änderungen am Rechenkern oder am Tresor nur mit Tests.
- Tests: `node --test tests/*.test.mjs` (Node.js 22, keine Pakete). Vor jedem
  Push ausführen.
- Oberfläche, Texte und Dokumentation auf Deutsch.
