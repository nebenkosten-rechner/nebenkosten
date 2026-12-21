# Nebenkosten

Rechner für die jährliche Betriebskostenabrechnung von Mietshäusern. Eine
einzelne HTML-Datei, die im Browser läuft. Die Daten werden im Browser
verschlüsselt und liegen nur als Chiffretext in einem getrennten, privaten
Repository.

- Was die App kann, wie sie rechnet und wie sie die Daten schützt:
  [SPEC.md](SPEC.md)
- Regeln für die Arbeit an diesem Repository: [CLAUDE.md](CLAUDE.md)
- Einrichtung: [SPEC.md, Abschnitt 12](SPEC.md#12-einrichtung)

## Entwickeln

Die App selbst braucht nichts außer einem Browser. Für Tests und Werkzeuge
genügt Node.js 22, ohne Pakete:

```
node --test tests/*.test.mjs     # alle Tests
node scripts/csp-hashes.mjs      # CSP-Hashes nach Änderungen an Skript oder Stilen
```

Dieses Repository enthält keine Daten. Alle Beispiele und Testdaten sind
erfunden.
