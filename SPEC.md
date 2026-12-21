# Nebenkostenrechner

Diese Datei beschreibt, was die App können soll, wie sie rechnet und wie sie
die Daten schützt. Sie ist maßgeblich: Was hier nicht steht, wird nicht
gebaut, und was gebaut wird, muss hiermit übereinstimmen.

Dieses Repository ist öffentlich. Deshalb steht hier nichts über die Menschen,
für die die App gedacht ist, und alle Beispiele sind erfunden.

## 1. Zweck

Die App erstellt die jährliche Betriebskostenabrechnung für Mietshäuser mit
wenigen Wohnungen. Sie ersetzt eine Tabelle, die jedes Jahr von Hand
fortgeschrieben wurde.

Sie kann:

- Häuser, Wohnungen und Mietverhältnisse verwalten
- je Haus und Jahr die umzulegenden Kosten mit ihrem Umlageschlüssel erfassen
- Zählerstände und tatsächlich gezahlte Vorauszahlungen erfassen
- daraus je Mietverhältnis die Abrechnung berechnen: Anteil je Kostenart,
  Summe, Vorauszahlungen, Nachzahlung oder Guthaben
- eine neue monatliche Vorauszahlung vorschlagen
- die Abrechnung als druckbare Seite ausgeben, die sich als PDF sichern lässt

Bewusst nicht enthalten:

| Was | Warum |
| --- | --- |
| Heizkosten | Jede Wohnung hat eine eigene Gastherme, die Mieter haben eigene Gasverträge. |
| Ausweis nach § 35a EStG | entschieden: nein |
| Kaltmiete, Bankdaten, Kontaktdaten der Mieter | für die Abrechnung nicht nötig (Datensparsamkeit) |
| Erstattung von CO2-Kosten nach § 6 CO2KostAufG | vorgemerkt für später, siehe Abschnitt 9 |
| Belege, Scans, Buchhaltung, Mahnwesen | nicht Aufgabe dieser App |

Vorrang hat immer die Sicherheit der Daten, dann die richtige Rechnung, dann
der Komfort.

## 2. Aufbau

Eine einzelne statische HTML-Datei auf GitHub Pages, ohne Server, ohne Build,
ohne Abhängigkeiten. Die Daten liegen verschlüsselt als eine Datei in einem
privaten Repository und werden über die GitHub-Schnittstelle gelesen und
geschrieben.

```
GitHub-Organisation <org>        (eigene, neutral benannte Organisation)
├── <org>/nebenkosten            öffentlich: nur App-Code, keine Daten
│   ├── docs/index.html          die App, alles inline
│   ├── docs/symbol.png          Symbol für den Home-Bildschirm
│   ├── tests/                   Tests für Rechenkern, Krypto, Sicherheitsregeln
│   ├── SPEC.md, CLAUDE.md, README.md
│   └── .github/workflows/tests.yml
└── <org>/<daten-repo>           privat: nur tresor.json
```

- GitHub Pages zeigt auf `docs/` im Branch `main`. Die App liegt damit unter
  `https://<org>.github.io/nebenkosten/`.
- Der Name des Daten-Repos steht nirgends im Code. Er wird beim Einrichten
  eines Geräts eingegeben und dort verschlüsselt gespeichert.
- Die Tests laufen mit Node.js und dessen eingebautem Testrunner
  (`node --test`), ohne npm-Pakete. Node braucht nur, wer entwickelt; die App
  selbst läuft allein im Browser.

### Warum eine eigene Organisation

Für den Browser sind alle Pages-Seiten unter derselben Adresse
`<name>.github.io` eine einzige Herkunft (Origin), auch wenn sie in
verschiedenen Pfaden liegen. Jede andere Seite unter derselben Adresse könnte
die App im selben Browser öffnen, ihren lokalen Speicher lesen und das
Passwort beim Eintippen mitlesen. Eine eigene Organisation gibt der App eine
eigene Herkunft. In dieser Organisation gibt es deshalb keine weiteren
Pages-Seiten.

## 3. Sicherheitskonzept

### 3.1 Wovor die App schützt und wovor nicht

Geschützt:

- **GitHub und jeder mit Lesezugriff auf das Daten-Repo**, etwa über einen
  verlorenen Token: sieht nur Chiffretext, auch in der Commit-Historie.
- **Besucher der öffentlichen Seite**: sehen den Code, aber keine Daten.
- **Verlorenes oder gestohlenes Gerät**: Ohne Passwort ist die App gesperrt,
  der Token liegt nur verschlüsselt auf dem Gerät.
- **Fremde Webseiten**: können die App weder einbetten noch Skripte in sie
  laden (eigene Herkunft, Content-Security-Policy, Frame-Sperre).

Nicht geschützt, und deshalb mit organisatorischen Maßnahmen abgesichert:

- **Wer Schreibzugriff auf das Code-Repo bekommt**, kann eine veränderte App
  ausliefern, die das Passwort mitliest. Verschlüsselung hilft dagegen nicht.
  Maßnahmen: Passkey oder Zwei-Faktor-Anmeldung auf dem GitHub-Konto,
  Branch-Schutz auf `main`, keine weiteren Mitglieder in der Organisation,
  keine Actions mit Schreibrechten.
- **Ein Gerät mit Schadsoftware** oder eine Browser-Erweiterung mit Zugriff
  auf alle Seiten kann mitlesen, solange die App entsperrt ist.
- **Ein schwaches Passwort** lässt sich mit einer Kopie von `tresor.json`
  offline durchprobieren. Maßnahmen: Mindestlänge, hohe Iterationszahl.
- **Metadaten**: GitHub sieht Größe und Zeitpunkt jeder Speicherung und die
  IP-Adressen der Geräte.

### 3.2 Repositories und Konto

- Code-Repo öffentlich, Branch-Schutz auf `main`: Änderungen nur über Pull
  Requests, kein Force-Push.
- Daten-Repo privat, enthält ausschließlich `tresor.json`. Keine README,
  keine weiteren Dateien.
- Jeder Commit im Daten-Repo hat denselben Text: `Aktualisierung`.
- Die Organisation verlangt Zwei-Faktor-Anmeldung für alle Mitglieder.
- Workflows im Code-Repo haben nur Leserechte (`permissions: contents: read`)
  und benutzen keine Secrets. Fremde Actions werden über ihren Commit-SHA
  eingebunden, nicht über einen Tag.

### 3.3 Zugangsschlüssel (Token)

Ein Fine-grained Personal Access Token vom GitHub-Konto des Betreuers:

| Einstellung | Wert |
| --- | --- |
| Resource owner | `<org>` |
| Repository access | Only select repositories: nur das Daten-Repo |
| Permissions | Contents: Read and write (Metadata: Read kommt automatisch dazu) |
| Expiration | etwa ein Jahr |

- **Ein Token je Gerät**, benannt nach dem Gerät. Geht ein Gerät verloren,
  wird nur dessen Token gelöscht.
- **Jährlich erneuern**, wenn die Abrechnung ansteht.
- **Direkt auf dem Gerät erzeugen**: dort bei GitHub anmelden, Token
  erstellen, in die App kopieren, wieder abmelden. So wandert er nicht über
  Nachrichten oder Notizen.
- Die App schickt den Token ausschließlich im Kopf `Authorization` an
  `https://api.github.com`.
- Antwortet GitHub mit 401, erklärt die App, dass der Token abgelaufen oder
  ungültig ist, und nimmt auf dem Sperrbildschirm einen neuen an. Bei 403
  sagt sie, dass dem Token Rechte fehlen, oder dass GitHub zu viele Anfragen
  gezählt hat.
- Beim Einrichten prüft die App, dass das Daten-Repo privat ist. Ein
  öffentliches lehnt sie ab, denn dort könnte jeder den Tresor herunterladen
  und das Passwort durchprobieren.

### 3.4 Verschlüsselung

Alles über WebCrypto (`crypto.subtle`), keine eigene Kryptographie, keine
Bibliotheken.

**Schlüssel:**

| Schlüssel | Entsteht aus | Zweck |
| --- | --- | --- |
| Datenschlüssel | Zufall, AES-GCM 256 Bit | verschlüsselt den Inhalt |
| Passwortschlüssel | Passwort, PBKDF2-HMAC-SHA-256, 1 000 000 Iterationen, 16 Byte Salz | verpackt den Datenschlüssel |
| Notfallschlüssel | 16 Zufallsbytes vom Notfallblatt, HKDF-SHA-256, 16 Byte Salz | verpackt den Datenschlüssel ein zweites Mal |

Der Datenschlüssel liegt also zweimal verpackt im Tresor: einmal mit dem
Passwort, einmal mit dem Notfallschlüssel. Mit jedem der beiden lässt sich der
Tresor öffnen.

**Verschlüsselung:** AES-GCM mit 256 Bit, bei jedem Verschlüsseln ein neuer
zufälliger IV von 12 Byte. Jedes Chiffrat ist über Additional Data an seinen
Zweck gebunden (`nebenkosten-tresor/1/inhalt`, `…/1/passwort`,
`…/1/notfall`), damit sich Teile nicht vertauschen lassen.

**Tresorformat** (`tresor.json`, alle Binärwerte Base64url):

```json
{
  "format": "nebenkosten-tresor",
  "version": 1,
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterationen": 1000000, "salz": "…" },
  "datenschluessel": {
    "passwort": { "iv": "…", "chiffrat": "…" },
    "notfall":  { "salz": "…", "iv": "…", "chiffrat": "…" }
  },
  "inhalt": { "iv": "…", "chiffrat": "…" }
}
```

- Der Klartext des Inhalts ist JSON (Abschnitt 4). Er wird vor dem
  Verschlüsseln mit Leerzeichen auf ein Vielfaches von 4 KiB aufgefüllt, damit
  die Dateigröße weniger über die Datenmenge verrät.
- Die Iterationszahl steht in der Datei, damit sie später steigen kann. Unter
  600 000 öffnet die App keinen Tresor, über 10 000 000 auch nicht, damit eine
  veränderte Datei die App nicht minutenlang blockiert.
- Nach dem Entpacken ist der Datenschlüssel nicht exportierbar. Wo er neu
  verpackt werden muss (Passwort ändern, Wiederherstellung), wird er dafür
  einmal exportierbar entpackt und danach verworfen.

**Passwort:** mindestens 12 Zeichen, empfohlen ist ein Satz oder vier bis
fünf Wörter. Weitere Regeln gibt es nicht. Vor der Ableitung wird das Passwort
in die Unicode-Normalform NFC gebracht, damit Umlaute auf Mac und iPhone
dieselben Bytes ergeben. Beim Einrichten steht deutlich in
der App: Ohne Passwort und ohne Notfallblatt sind die Daten verloren, niemand
kann sie wiederherstellen.

**Notfallblatt:** 16 Zufallsbytes, geschrieben als 26 Zeichen Crockford-Base32
plus 2 Prüfzeichen, in Vierergruppen (`K7Q2-9XMB-…`). Die Eingabe ignoriert
Groß- und Kleinschreibung, Leerzeichen und Bindestriche und liest `O` als `0`
sowie `I` und `L` als `1`. Die Prüfzeichen fangen fast jeden Tippfehler ab,
bevor überhaupt entschlüsselt wird; ein vertipptes Zeichen bleibt nur mit
einer Wahrscheinlichkeit von etwa 1 zu 1000 unbemerkt und führt dann zur
Meldung, dass der Schlüssel nicht passt. Das Blatt wird einmal beim Anlegen des Tresors
gedruckt und enthält außerdem die Adresse der App und eine kurze Anleitung.
Zur Bestätigung tippt man zwei Gruppen vom Ausdruck wieder ein.
Einen QR-Code gibt es nicht: Zum Einlesen bräuchte die App Kamerazugriff, oder
der Schlüssel landete als Adresse im Browserverlauf.

### 3.5 Was auf dem Gerät liegt

Im lokalen Speicher des Browsers, und sonst nirgends:

| Eintrag | Inhalt | Schutz |
| --- | --- | --- |
| `nk:geraet` | Name des Daten-Repos und Token | verschlüsselt mit einem Schlüssel aus dem Passwort (PBKDF2, eigenes Salz) |
| `nk:entwurf` | ungespeicherte Änderungen beim automatischen Sperren | verschlüsselt mit dem Datenschlüssel |
| `nk:revision` | zuletzt gesehene Revisionsnummer des Tresors | keiner nötig, enthält keine Daten |
| `nk:sicherung` | Datum der letzten Sicherung | keiner nötig, enthält keine Daten |

- Klartext wird nie gespeichert: nicht im lokalen Speicher, nicht in
  IndexedDB, nicht in einem Service Worker, nicht in Cookies.
- Abfragen an GitHub laufen mit `cache: "no-store"`.
- Wird das Passwort auf einem anderen Gerät geändert, lässt sich `nk:geraet`
  mit dem neuen Passwort nicht öffnen. Die App sagt das und bietet an, das
  Gerät neu einzurichten (Token neu eingeben).
- Safari löscht den lokalen Speicher einer Seite, die an sieben Tagen mit
  Safari-Nutzung nicht besucht wurde. Auf iPhone und iPad wird die App deshalb
  auf den Home-Bildschirm gelegt, dort gilt diese Grenze nicht. Ist der
  Speicher trotzdem leer, beginnt die App mit dem Einrichten.

### 3.6 Entsperren und Sperren

- Beim Öffnen fragt die App nach dem Passwort. Daraus entsteht der Schlüssel
  für `nk:geraet`, damit der Token, damit wird `tresor.json` geladen und mit
  dem Passwortschlüssel geöffnet.
- Datenschlüssel und Token bleiben nur im Arbeitsspeicher.
- Nach einer Stunde ohne Bedienung sperrt sich die App. Das wird auch beim
  Zurückkehren in den Tab geprüft, weil iOS Zeitgeber im Hintergrund anhält.
  Ein Knopf „Sperren“ sperrt sofort.
- Beim Sperren werden alle Verweise auf Daten und Schlüssel verworfen und die
  Ansicht geleert. JavaScript kann Speicher nicht gezielt überschreiben; das
  Verwerfen ist das Mögliche.
- Gibt es beim Sperren ungespeicherte Änderungen, werden sie mit dem
  Datenschlüssel verschlüsselt als `nk:entwurf` abgelegt und nach dem
  Entsperren angeboten. Beruht der Entwurf auf einem älteren Stand als dem
  auf GitHub, sagt die App vor dem Übernehmen, dass er Änderungen von einem
  anderen Gerät ersetzen würde.
- Auf dem Sperrbildschirm führt „Passwort vergessen?“ zur Wiederherstellung
  mit dem Notfallblatt (Abschnitt 3.8).

### 3.7 Speichern und Konflikte

- Gespeichert wird nur auf Knopfdruck. Ungespeicherte Änderungen sind
  sichtbar markiert; beim Verlassen der Seite kommt eine Rückfrage.
- Geschrieben wird über die Contents-Schnittstelle mit dem `sha` des zuletzt
  geladenen Stands. Hat ein anderes Gerät inzwischen gespeichert, lehnt GitHub
  ab, und die App fragt: neu laden (eigene Änderungen verwerfen) oder
  überschreiben.
- Der Inhalt trägt eine Revisionsnummer, die bei jedem Speichern um eins
  steigt. Liegt auf GitHub ein älterer Stand als der, den dieses Gerät zuletzt
  gesehen hat, warnt die App, bevor sie ihn anzeigt.

### 3.8 Sicherung, Wiederherstellung, Schlüsselwechsel

- **Sicherung exportieren:** lädt den aktuellen Tresor als Datei
  `nebenkosten-sicherung-JJJJ-MM-TT.json` herunter. Das Format ist dasselbe wie
  `tresor.json`, die Datei ist also verschlüsselt und lässt sich mit Passwort
  oder Notfallblatt öffnen. Die App zeigt, wann zuletzt gesichert wurde, und
  schlägt nach jeder abgeschlossenen Abrechnung eine Sicherung vor.
- **Sicherung öffnen:** Datei wählen, Passwort oder Notfallschlüssel eingeben.
  Die App zeigt eine Zusammenfassung (Stand, Häuser, Jahre, verschickte
  Abrechnungen) und ändert nichts. „Diesen Stand übernehmen“ ersetzt nach
  Rückfrage den aktuellen Inhalt; gespeichert wird er mit den aktuellen
  Schlüsseln, die Revision läuft weiter.
- **Aus Sicherung einrichten:** Ist das Daten-Repo leer, lässt sich beim
  Einrichten statt eines neuen Tresors eine Sicherungsdatei hochladen. Danach
  gilt das Passwort der Sicherung.
- **Wiederherstellung mit Notfallblatt („Passwort vergessen?“):**
  Notfallschlüssel und neues Passwort eingeben. Auf dem Sperrbildschirm
  braucht es zusätzlich Daten-Repo und Token, weil das Gerät beides mit dem
  vergessenen Passwort verschlüsselt hat; beim Einrichten eines weiteren
  Geräts sind sie schon bekannt. Der Tresor auf GitHub bekommt das neue
  Passwort, das Notfallblatt bleibt gültig, andere Geräte ziehen beim
  nächsten Entsperren nach.
- **Notfallblatt neu drucken:** Nur nach Eingabe des Notfallschlüssels, den
  die App gegen den Tresor prüft. Angezeigt wird er nie wieder.
- **Passwort ändern:** verlangt das bisherige Passwort. Der Datenschlüssel
  wird mit dem neuen Passwort und neuem Salz verpackt. Wichtig und in der App
  erklärt: Alte Stände in der Commit-Historie und alte Sicherungen lassen sich
  weiter mit dem alten Passwort öffnen, weil der Datenschlüssel gleich bleibt.
- **Tresor neu verschlüsseln:** nur bei Verdacht, dass Passwort oder
  Notfallblatt in falsche Hände geraten sind. Erzeugt einen neuen
  Datenschlüssel, verlangt ein neues Passwort und druckt ein neues
  Notfallblatt. Danach wird empfohlen, die Historie zu bereinigen und alte
  Sicherungen zu löschen.
- **Historie bereinigen:** ersetzt die Historie des Daten-Repos durch einen
  einzigen Commit mit dem aktuellen Tresor (neuer Commit ohne Vorgänger, dann
  `main` per Force-Update darauf setzen). Vorher Rückfrage und Hinweis auf
  eine Sicherung. GitHub entfernt nicht mehr erreichbare Commits nicht sofort;
  da sie verschlüsselt sind, ist das hinnehmbar.

### 3.9 Seite und Code

- Content-Security-Policy als `<meta>`-Tag ganz oben im `<head>`:

  ```
  default-src 'none';
  script-src 'sha256-…';
  style-src 'sha256-…';
  img-src 'self' data:;
  connect-src https://api.github.com;
  base-uri 'none';
  form-action 'none';
  require-trusted-types-for 'script'
  ```

  Skript und Stile stehen je in genau einem Inline-Block und sind über ihren
  Hash freigegeben, nicht über `'unsafe-inline'`. Ein Test prüft, dass die
  Hashes stimmen.
- GitHub Pages erlaubt keine eigenen HTTP-Header. `frame-ancestors` wirkt im
  `<meta>`-Tag nicht. Deshalb prüft die App beim Start, ob sie in einem Frame
  läuft, und zeigt sich dann nicht an.
- `<meta name="referrer" content="no-referrer">` und
  `<meta name="robots" content="noindex, nofollow">`.
- Kein `innerHTML`, kein `eval`, kein `new Function`, keine Inline-Handler
  (`onclick=`). Text kommt nur über `textContent` in die Seite, Symbole über
  `<template>`-Elemente oder `createElementNS`.
- Keine fremden Skripte, Schriften, Bilder oder Dienste. Kein Tracking, keine
  Fehlerberichte nach außen. Keine Konsolenausgaben mit Daten.
- Fehlermeldungen nennen, was nicht geklappt hat und was zu tun ist. Die
  Meldungen der Logik (Rechenkern, Tresor, GitHub, Ablauf, Daten) enthalten
  nie Werte aus den Daten, nur einen Code und Verweise; erst die Oberfläche
  zeigt an der passenden Stelle, worauf sich eine Meldung bezieht.

### 3.10 Datensparsamkeit und Löschen

Gespeichert wird nur, was auf der Abrechnung steht oder für die Rechnung
nötig ist:

- Name des Mieters, so wie er auf der Abrechnung steht
- neue Anschrift, nur nach dem Auszug, weil die Abrechnung dorthin geht
- Mietbeginn und Mietende
- Personenzahl mit Änderungsdatum, nur wenn für das Haus „Personenzahl
  erfassen“ eingeschaltet ist; das ist nötig, sobald dort eine Kostenart nach
  Personen verteilt wird
- monatliche Vorauszahlung mit Änderungsdatum, gezahlte Vorauszahlungen als
  Summe je Jahr
- Zählerstände

Nicht gespeichert: Geburtsdaten, Telefon, E-Mail, Bankdaten, Kaltmiete,
Kaution, Namen weiterer Haushaltsmitglieder.

Aufbewahrung: Die Daten bleiben unbegrenzt erhalten (Abschnitt 10). Die App
schlägt nichts zum Löschen vor. Von Hand lässt sich in den Einstellungen
unter „Daten löschen“ beziehungsweise beim Mietverhältnis:

- **ein Abrechnungsjahr eines Hauses löschen**, mit allen Kosten,
  Ablesungen, Zahlungen und verschickten Abrechnungen dieses Jahres
- **die Personendaten eines beendeten Mietverhältnisses entfernen**: Name und
  Anschrift nach dem Auszug werden im Mietverhältnis und in allen seinen
  verschickten Abrechnungen durch „Ehemaliger Mieter“ ersetzt, die Zahlen
  bleiben; das Mietverhältnis trägt danach `personendatenEntfernt: true`

Nach jedem Löschen empfiehlt die App, die Historie zu bereinigen und alte
Sicherungen zu löschen, weil die Daten sonst dort weiter stecken.

## 4. Datenmodell

Der Inhalt des Tresors ist ein JSON-Dokument. Geldbeträge stehen in Cent,
Flächen in Hundertstel Quadratmetern, Zählerstände in Litern, jeweils als
ganze Zahlen. Datumsangaben im Format `JJJJ-MM-TT`. Kennungen sind zufällige
kurze Zeichenketten und tragen keine Bedeutung.

```json
{
  "schema": 1,
  "revision": 17,
  "vermieter": {
    "name": "Erika und Max Mustermann",
    "anschrift": ["Musterweg 1", "12345 Musterstadt"],
    "zahlungshinweis": "Bitte überweisen Sie den Betrag auf das bekannte Konto."
  },
  "haeuser": [
    {
      "id": "h7k2",
      "bezeichnung": "Musterweg 3",
      "anschrift": ["Musterweg 3", "12345 Musterstadt"],
      "personenErfassen": true,
      "wohnungen": [
        { "id": "w1", "bezeichnung": "Erdgeschoss", "flaeche": 6000 },
        { "id": "w2", "bezeichnung": "1. Obergeschoss", "flaeche": 7000 },
        { "id": "w3", "bezeichnung": "Dachgeschoss", "flaeche": 4500 }
      ]
    }
  ],
  "mietverhaeltnisse": [
    {
      "id": "m3",
      "wohnung": "w3",
      "name": "Clara Test",
      "beginn": "2025-04-15",
      "ende": null,
      "anschriftNachAuszug": null,
      "personen": [{ "ab": "2025-04-15", "anzahl": 1 }],
      "vorauszahlung": [{ "ab": "2025-04-15", "monatlich": 9500 }]
    }
  ],
  "jahre": [
    {
      "haus": "h7k2",
      "jahr": 2025,
      "kosten": [
        { "id": "k1", "art": "Wasser", "teil": "Grundgebühr", "betrag": 24000, "schluessel": "einheiten" },
        { "id": "k2", "art": "Wasser", "teil": "Verbrauch", "betrag": 105000, "schluessel": "verbrauch",
          "zaehler": "kaltwasser", "gesamtverbrauch": 350000 },
        { "id": "k3", "art": "Abwasser", "betrag": 140000, "schluessel": "verbrauch",
          "zaehler": "kaltwasser", "gesamtverbrauch": 350000 },
        { "id": "k4", "art": "Grundsteuer", "betrag": 63000, "schluessel": "flaeche" },
        { "id": "k5", "art": "Müllabfuhr", "betrag": 54000, "schluessel": "personen" }
      ],
      "ablesungen": [
        { "wohnung": "w3", "zaehler": "kaltwasser", "grenze": "2025-01-01", "stand": 500000 },
        { "wohnung": "w3", "zaehler": "kaltwasser", "grenze": "2025-04-15", "stand": 502000 },
        { "wohnung": "w3", "zaehler": "kaltwasser", "grenze": "2026-01-01", "stand": 560000 }
      ],
      "gezahlt": [{ "mietverhaeltnis": "m3", "betrag": 81067 }],
      "angaben": [],
      "abrechnungen": []
    }
  ]
}
```

### Häuser und Wohnungen

- Die Gesamtfläche eines Hauses ist die Summe der Wohnungsflächen. Sie wird
  nie getrennt eingegeben, damit Schlüssel und Rechnung nicht auseinanderlaufen.
- Die Zahl der Einheiten ist die Zahl der Wohnungen.
- `personenErfassen` schaltet die Personenzahl bei den Mietverhältnissen des
  Hauses ein. Ausgeschaltet speichert die App keine Personenzahl.
- Eine Wohnung lässt sich nur löschen, wenn sie weder Mietverhältnisse noch
  Zählerstände hat; ein Haus nur ohne Wohnungen und ohne Abrechnungsjahre.

### Mietverhältnisse

- `beginn` und `ende` sind die ersten und letzten Tage der Mietzeit, beide
  eingeschlossen. `ende` ist `null`, solange das Mietverhältnis läuft.
- Zwei Mietverhältnisse derselben Wohnung dürfen sich nicht überschneiden.
- Jeder Tag einer Wohnung ohne Mietverhältnis ist Leerstand.
- `personen` und `vorauszahlung` sind Listen von Änderungen mit Datum. Der
  erste Eintrag gilt ab Mietbeginn und lässt sich nur ändern, nicht entfernen.
- Ein früheres Mietverhältnis lässt sich mit Einzug und Auszug zugleich
  nachtragen. Ohne Auszug ist ein neues Mietverhältnis offen und darf vor
  keinem anderen liegen.

### Jahre

Je Haus und Kalenderjahr ein Eintrag. Ein neues Jahr übernimmt die
Kostenpositionen des Vorjahrs mit leeren Beträgen, damit Umlageschlüssel nur
einmal eingestellt werden müssen.

**Kostenpositionen:**

| Feld | Bedeutung |
| --- | --- |
| `art` | Kostenart, aus einer Liste nach § 2 BetrKV oder frei benannt |
| `teil` | optional: Teil einer Rechnung, der anders verteilt wird, z. B. Grundgebühr und Verbrauch beim Wasser |
| `betrag` | umlagefähige Gesamtkosten des Jahres für das ganze Haus; `null`, solange er fehlt |
| `schluessel` | `flaeche`, `einheiten`, `personen` oder `verbrauch` |
| `zaehler`, `gesamtverbrauch` | nur bei `verbrauch`: welche Wohnungszähler gelten und welche Menge die Rechnung für das ganze Haus nennt (Hauptzähler) |

Für eine Kostenart gilt in einem Haus für alle Mieter derselbe Schlüssel.
Nicht umlagefähige Anteile einer Rechnung werden vor der Eingabe abgezogen;
eingetragen wird der umlagefähige Betrag.

**Ablesungen:** Ein Zählerstand gehört zu einer Grenze, nicht zu einem Tag.
Die Grenze `2025-04-15` liegt zwischen dem 14. und dem 15. April: Der Stand ist
Endstand des Abschnitts davor und Anfangsstand des Abschnitts danach. Die
Grenzen eines Jahres sind sein Beginn (`JJJJ-01-01`), jeder Ein- und Auszug
(Einzug: der Einzugstag, Auszug: der Tag nach dem letzten Miettag) und sein
Ende (`JJJJ+1-01-01`, in der Oberfläche „31.12. abends“). Der Stand zum
Jahresbeginn wird aus dem Vorjahr übernommen: Gesucht wird in den Ablesungen
aller Jahre des Hauses; zwei verschiedene Stände für dieselbe Grenze sind ein
Fehler. Ein Zählerwechsel ist ein Eintrag mit Endstand des alten und
Anfangsstand des neuen Zählers (`alt`, `neu` statt `stand`).

**Gezahlt:** Summe der tatsächlich gezahlten Vorauszahlungen je
Mietverhältnis und Jahr. Vorbelegt mit dem Soll (Abschnitt 5.6) und
änderbar.

**Angaben:** Was vor dem Verschicken je Mietverhältnis festgelegt wird:

```json
{ "mietverhaeltnis": "m3", "datum": "2026-12-02",
  "vorauszahlung": { "betrag": null, "ab": null, "zuschlag": 0, "begruendung": "" } }
```

`datum` ist das Datum der Abrechnung. `betrag` und `ab` überschreiben den
Vorschlag (5.7); `null` heißt: Vorschlag verwenden. `zuschlag` ist eine konkret
absehbare Erhöhung im Jahr, in Cent.

**Abrechnungen:** Wird eine Abrechnung als verschickt markiert, speichert die
App eine unveränderliche Kopie des ganzen Blatts, also aller Angaben und
Ergebnisse, die gedruckt werden:

```json
{ "mietverhaeltnis": "m3", "fassung": 1, "datum": "2026-12-02",
  "verschickt": "2026-12-02", "blatt": { "…": "alles aus Abschnitt 6" } }
```

Spätere Änderungen an Stammdaten ändern eine verschickte Abrechnung nicht;
gedruckt wird sie immer so, wie sie verschickt wurde. Eine Korrektur ist eine
neue Fassung. Ein Mietverhältnis mit verschickten Abrechnungen und ein Jahr
mit verschickten Abrechnungen lassen sich nicht löschen.

## 5. Rechenregeln

### 5.1 Zeitraum und Abschnitte

- Abrechnungszeitraum ist das Kalenderjahr. `T` ist die Zahl seiner Tage, 365
  oder 366.
- Das Jahr jeder Wohnung zerfällt lückenlos in Abschnitte: Mietverhältnisse
  und Leerstand. `t` ist die Zahl der Tage eines Abschnitts, Anfangs- und
  Endtag eingeschlossen.
- Gerechnet wird taggenau, nicht in Monaten.

### 5.2 Umlageschlüssel

Für einen Abschnitt `a` in Wohnung `w` und eine Kostenposition mit Betrag `K`:

| Schlüssel | Anteil von `a` |
| --- | --- |
| Fläche | `K × (Fläche(w) × t(a)) / (Gesamtfläche × T)` |
| Einheiten | `K × t(a) / (Einheiten × T)` |
| Personen | `K × PT(a) / Summe aller PT im Haus` |
| Verbrauch | `K × V(a) / Gesamtverbrauch` |

- **Personentage** `PT(a)`: Summe über die Tage von `a` der an diesem Tag
  geltenden Personenzahl. Leerstand zählt mit 0 Personen. Ist die Summe aller
  Personentage 0, trägt der Vermieter die Position.
- **Verbrauch** `V(a)`: Endstand minus Anfangsstand des Abschnitts, über
  Zählerwechsel hinweg. Keine zusätzliche zeitliche Kürzung, weil die Ablesung
  schon nur den Abschnitt umfasst. `Gesamtverbrauch` ist die Menge laut
  Rechnung (Hauptzähler). Die Differenz zur Summe der Wohnungszähler trägt der
  Vermieter. Ist die Summe der Wohnungszähler größer als der Gesamtverbrauch,
  rechnet die App mit der Summe, damit die Anteile nicht über 100 % steigen,
  und zeigt einen Hinweis.
- Nötig sind die Stände an allen Grenzen einer Wohnung, die im Jahr
  mindestens einen Miettag hat, auch an den Grenzen ihres Leerstands. Für
  eine Wohnung, die das ganze Jahr leer stand, sind keine Stände nötig;
  fehlen sie, zählt ihr Verbrauch in der Summe der Wohnungszähler als 0.
- Fehlt ein nötiger Zählerstand oder ist ein Verbrauch negativ, rechnet die
  App diese Position nicht und sagt, welche Stände fehlen, alle auf einmal.

### 5.3 Leerstand und Vermieteranteil

Anteile von Leerstand-Abschnitten werden niemandem in Rechnung gestellt. Was
von einer Position nach Abzug aller Mieteranteile übrig bleibt, ist der
Vermieteranteil: Leerstand, Differenz am Hauptzähler und Rundung. Die App zeigt
ihn je Haus und Jahr, er erscheint auf keiner Mieterabrechnung.

### 5.4 Genauigkeit und Rundung

- Alle Anteile werden als exakte Brüche aus ganzen Zahlen gerechnet
  (`BigInt`), nicht mit Gleitkommazahlen.
- Gerundet wird einmal je Position und Mietverhältnis auf ganze Cent,
  kaufmännisch (ab 0,5 Cent aufwärts).
- Die Summe einer Abrechnung ist die Summe ihrer gerundeten Positionen.
- Mieteranteile plus Vermieteranteil ergeben je Position genau den Betrag.
  Treffen mehrere Anteile genau auf einen halben Cent, kann der
  Vermieteranteil dadurch um wenige Cent negativ werden. Jeder Mieter kann
  seinen Betrag so selbst nachrechnen; das ist wichtiger als ein
  Vermieteranteil, der nie unter 0 fällt.

### 5.5 Ergebnis

```
Ergebnis = Summe der Anteile − gezahlte Vorauszahlungen
```

Positiv: Nachzahlung. Negativ: Guthaben. Fehlen die gezahlten
Vorauszahlungen, gibt es kein Ergebnis; das ist ein Fehler, kein Hinweis, weil
sonst eine Abrechnung ohne Abzug entstehen könnte.

### 5.6 Soll-Vorauszahlung

Nur als Vorbelegung für „gezahlt“: für jeden Monat des Abschnitts im Jahr der
dann geltende Monatsbetrag; ein angebrochener Monat anteilig nach Tagen, auf
Cent gerundet.

### 5.7 Neue Vorauszahlung (§ 560 Abs. 4 BGB)

Nur für laufende Mietverhältnisse.

```
Jahreswert  = Summe der Anteile × T / t
Vorschlag   = Jahreswert / 12, aufgerundet auf volle Euro
```

`t` sind hier die Miettage im Abrechnungsjahr. Ein pauschaler
Sicherheitsaufschlag wird nicht addiert. Konkret absehbare Änderungen, etwa
eine angekündigte Gebührenerhöhung, lassen sich als Betrag mit Begründung
hinzufügen. Der Vorschlag ist änderbar. Gilt ab: standardmäßig der
übernächste Monat nach dem Datum der Abrechnung, änderbar. Endet das
Mietverhältnis vor diesem Monat, gibt es keinen Vorschlag.

Beim Verschicken trägt die App die neue Vorauszahlung ab ihrem Monat beim
Mietverhältnis ein, damit das Soll im nächsten Jahr stimmt. Ändert sich der
Betrag nicht, steht auf dem Blatt nichts dazu.

### 5.8 Prüfungen vor dem Rechnen

- Jede Wohnung hat eine Fläche über 0.
- Mietverhältnisse einer Wohnung überschneiden sich nicht.
- Personenzahlen sind ganze Zahlen ab 0.
- Beträge sind nicht negativ.
- Zählerstände steigen innerhalb eines Zählers nicht ab.

Jede verletzte Regel wird an der Stelle angezeigt, an der sie sich beheben
lässt.

### 5.9 Beispiel (erfunden)

Ein Haus mit drei Wohnungen, Gesamtfläche 175,00 m², Jahr 2025 mit 365
Tagen. Leerstand zählt bei Personen mit 0.

| Wohnung | Fläche | Abschnitte 2025 | Personen | Kaltwasser |
| --- | --- | --- | --- | --- |
| Erdgeschoss | 60,00 m² | Anna Beispiel, ganzes Jahr | 2 | 120,000 m³ |
| 1. Obergeschoss | 70,00 m² | Bernd Probe, ganzes Jahr | 3 bis 31.08., dann 2 | 140,000 m³ |
| Dachgeschoss | 45,00 m² | Leerstand 01.01.–14.04. (104 Tage) | 0 | 2,000 m³ |
| | | Clara Test ab 15.04. (261 Tage) | 1 | 58,000 m³ |

Personentage: 730 + 973 + 0 + 261 = 1 964. Hauptzähler laut Rechnung:
350,000 m³, Wohnungszähler zusammen 320,000 m³.

Abrechnung für Clara Test:

| Kostenart | Gesamtkosten | Schlüssel | Gesamt | Ihr Anteil | Zeit | Betrag |
| --- | ---: | --- | ---: | ---: | --- | ---: |
| Wasser, Grundgebühr | 240,00 € | Einheiten | 3 | 1 | 261 / 365 Tage | 57,21 € |
| Wasser, Verbrauch | 1.050,00 € | Verbrauch | 350,000 m³ | 58,000 m³ | | 174,00 € |
| Abwasser | 1.400,00 € | Verbrauch | 350,000 m³ | 58,000 m³ | | 232,00 € |
| Niederschlagswasser | 210,00 € | Wohnfläche | 175,00 m² | 45,00 m² | 261 / 365 Tage | 38,61 € |
| Grundsteuer | 630,00 € | Wohnfläche | 175,00 m² | 45,00 m² | 261 / 365 Tage | 115,84 € |
| Gebäudeversicherung | 1.050,00 € | Wohnfläche | 175,00 m² | 45,00 m² | 261 / 365 Tage | 193,07 € |
| Allgemeinstrom | 180,00 € | Einheiten | 3 | 1 | 261 / 365 Tage | 42,90 € |
| Müllabfuhr | 540,00 € | Personen | 1 964 Personentage | 261 Personentage | | 71,76 € |
| Straßenreinigung | 90,00 € | Einheiten | 3 | 1 | 261 / 365 Tage | 21,45 € |
| Schornsteinfeger | 150,00 € | Einheiten | 3 | 1 | 261 / 365 Tage | 35,75 € |
| **Summe** | | | | | | **982,59 €** |
| gezahlte Vorauszahlungen | | | | | | 810,67 € |
| **Nachzahlung** | | | | | | **171,92 €** |

Vorauszahlung 95,00 € monatlich ab 15.04.: April anteilig 16/30 = 50,67 €,
dazu 8 × 95,00 €, zusammen 810,67 €, vollständig gezahlt.

Neue Vorauszahlung: 982,59 € × 365 / 261 = 1.374,12 € im Jahr, durch 12 =
114,51 €, Vorschlag **115,00 €** monatlich.

Vermieteranteil im selben Haus, unter anderem: Leerstand Dachgeschoss bei
allen Positionen außer Müll, 30,000 m³ Differenz am Hauptzähler bei Wasser
und Abwasser.

Dieses Beispiel ist zugleich ein Test (Abschnitt 8).

## 6. Die Abrechnung als Ausdruck

Eine eigene Druckansicht (`@media print`), A4 hoch, schwarz auf weiß, ohne
Bedienelemente. Je Mietverhältnis eine Abrechnung, die bei Bedarf auf eine
zweite Seite umbricht. Aus der Ansicht eines Hauses lassen sich alle
Abrechnungen eines Jahres auf einmal drucken, jede auf neuer Seite.

Aufbau:

1. **Absender und Empfänger** wie in einem Brief, Ort und Datum, Betreff
   „Betriebskostenabrechnung 2025“. Empfängeranschrift ist die Wohnung, nach
   dem Auszug die neue Anschrift.
2. **Angaben zur Abrechnung:** Abrechnungszeitraum 01.01.–31.12., Ihr
   Nutzungszeitraum mit Zahl der Tage, Wohnung mit Fläche, bei
   Personenumlage die Personenzahl(en) mit Zeitraum.
3. **Tabelle** wie im Beispiel oben: Kostenart, Gesamtkosten, Schlüssel,
   Gesamtwert, Ihr Anteil, Zeitanteil, Betrag. Teile einer Kostenart stehen
   untereinander.
4. **Ergebnis:** Summe, gezahlte Vorauszahlungen, Nachzahlung oder Guthaben,
   deutlich hervorgehoben, bei einer Nachzahlung darunter der
   Zahlungshinweis.
5. **Zählerstände** der Wohnung: Zähler, Anfangs- und Endstand, Verbrauch.
6. **Anpassung der Vorauszahlung:** „Gemäß § 560 Abs. 4 BGB beträgt Ihre
   monatliche Vorauszahlung ab [Monat] [Betrag].“ Entfällt, wenn sich nichts
   ändert oder das Mietverhältnis beendet ist.
7. **Hinweis:** „Die Belege können Sie nach Absprache bei uns einsehen.“

Nicht auf dem Ausdruck: Vermieteranteil, Angaben zu anderen Mietern außer den
Gesamtwerten der Schlüssel.

Ein PDF entsteht über „Drucken“ und „Als PDF sichern“. Es enthält Klartext;
ein Hinweis neben dem Druckknopf sagt das. Auf dem Bildschirm zeigt die App
das Blatt als Vorschau in Papierbreite, auf dem iPhone seitlich verschiebbar.

## 7. Die Oberfläche

Vorbild ist Software von Apple: auf dem iPhone wie eine iOS-App, am Mac wie
eine macOS-App. Systemschrift, Systemfarben, gruppierte Listen mit
abgerundeten Ecken, Formulare aus beschrifteten Zeilen. Hell- und
Dunkelmodus nach Systemeinstellung. Bedienelemente schwarz bzw. weiß, Rot nur
für Fehler, Löschen und Nachzahlungen. Keine Dekoration, Bewegung nur als
Antwort auf eine Handlung, `prefers-reduced-motion` wird respektiert.

**iPhone:** Reiterleiste unten, großer Titel oben. **Mac (ab 768 Punkt
Breite):** Seitenleiste links, Werkzeugleiste oben.

### Bereiche

1. **Übersicht** (Start): Jahr wählen. Je Haus eine Karte mit dem Stand der
   Arbeit als abhakbare Schritte, abgeleitet aus den Prüfungen des
   Rechenkerns (Wohnungen und Mietverhältnisse, Kosten, Zählerstände,
   gezahlte Vorauszahlungen, Abrechnungen verschickt) und der Frist: „Muss bis
   31.12.2026 bei den Mietern sein“. Ab 1. Oktober des Folgejahres ist die
   Frist hervorgehoben, wenn noch nicht alle Abrechnungen verschickt sind,
   nach Ablauf rot. Ohne Häuser oder Jahre erklärt sie die Schritte bis zur
   ersten Abrechnung. Wurden seit der letzten Sicherung Abrechnungen
   verschickt, erinnert sie an eine Sicherung.
2. **Häuser:** Haus, darin Wohnungen mit Fläche, darin Mietverhältnisse mit
   Name, Zeitraum, Personen und Vorauszahlung. Einzug und Auszug als eigene
   Aktionen.
3. **Kosten:** je Haus und Jahr:
   - die Kostenpositionen mit Betrag und Schlüssel; die Kostenart wird aus
     der Liste nach § 2 BetrKV gewählt, die einen üblichen Schlüssel
     vorschlägt, oder frei benannt
   - die Zählerstände je Wohnung, genau an den nötigen Grenzen:
     Jahresbeginn, jeder Einzug und Auszug im Jahr, Jahresende. So fragt die
     App bei jedem Mieterwechsel nach dem Stand. Zählerwechsel lassen sich
     eintragen.
   - die gezahlten Vorauszahlungen je Mietverhältnis, mit dem Soll daneben
     und einem Knopf, der es übernimmt
   - oben eine Liste „Noch offen“ aus den Prüfungen des Rechenkerns, mit
     Bezug („Zählerstand fehlt: Dachgeschoss, Wasser, 01.04.2025“)
4. **Abrechnung:** je Mietverhältnis das Ergebnis, ein Tipp öffnet die
   Abrechnung wie gedruckt. Knöpfe „Drucken“ und „Als verschickt markieren“.
   Darunter der Vermieteranteil des Hauses.
5. **Einstellungen:** Sperren, Sicherung exportieren und öffnen, Notfallblatt
   neu drucken (nur nach Eingabe des Notfallschlüssels), Passwort ändern,
   Tresor neu verschlüsseln, Historie bereinigen, Gerät neu einrichten,
   Gerät entfernen, Vermieterangaben, Daten löschen (Abschnitt 3.10).

### Eingaben

- Beträge, Flächen und Zählerstände im deutschen Format mit Komma,
  `inputmode="decimal"`. Datumsfelder als `<input type="date">`.
- Jede Eingabe wird sofort geprüft; Fehler stehen an der Zeile, nicht in
  einem Dialog.

### Einrichten und Sperrbildschirm

- **Erstes Gerät:** Daten-Repo und Token eingeben, Passwort zweimal,
  Hinweis zum Aufbewahren, Notfallblatt drucken und zwei Gruppen
  bestätigen. Erst dann wird der Tresor angelegt.
- **Weiteres Gerät:** Daten-Repo, Token, Passwort.
- **Sperrbildschirm:** Passwortfeld, „Entsperren“, „Passwort vergessen?“.

### Qualitätsanforderungen

- Schaltflächen mindestens 44 Punkt, auf dem iPhone kein Text unter 15 Punkt
- `viewport-fit=cover` und `env(safe-area-inset-*)`, nichts unter den
  Systemleisten abgeschnitten
- die Seite wird nie breiter als der Bildschirm
- Tastaturbedienung mit sichtbarem Fokus
- leere Listen erklären in ganzen Sätzen, was zu tun ist
- Fehler sagen, was nicht geklappt hat und was zu tun ist

## 8. Tests

`node --test`, ohne npm-Pakete. Die Tests lesen `docs/index.html` und holen
sich daraus zwei klar markierte Blöcke ohne Zugriff auf die Seite:

```
// ==== RECHENKERN ANFANG ====   …   // ==== RECHENKERN ENDE ====
// ==== TRESOR ANFANG ====       …   // ==== TRESOR ENDE ====
```

Node bringt WebCrypto mit, deshalb lässt sich auch die Verschlüsselung
außerhalb des Browsers prüfen.

**Rechenkern:**

- das Beispiel aus Abschnitt 5.9 Cent für Cent
- jeder Schlüssel einzeln, auch im Schaltjahr
- Mieterwechsel mitten im Jahr, mit und ohne Leerstand dazwischen
- Personenänderung mitten im Jahr; Leerstand zählt mit 0 Personen
- alle Personentage 0: Vermieter trägt die Position
- Verbrauch mit Differenz zum Hauptzähler; Summe der Wohnungszähler größer
  als der Hauptzähler; Zählerwechsel; fehlender Zählerstand
- je Position: Mieteranteile plus Vermieteranteil gleich Betrag
- Rundung genau bei einem halben Cent
- Soll-Vorauszahlung mit angebrochenem Monat und Betragsänderung
- Vorschlag neue Vorauszahlung, Aufrundung auf volle Euro
- jede Prüfung aus Abschnitt 5.8

**Tresor:**

- verschlüsseln und mit Passwort wieder öffnen
- mit Notfallschlüssel öffnen, auch mit Kleinbuchstaben, Leerzeichen und
  verwechselbaren Zeichen
- falsches Passwort, falscher Notfallschlüssel, Tippfehler im Notfallschlüssel
  (Prüfzeichen) ergeben je eine eigene Meldung
- jede Veränderung an Chiffrat, IV, Salz oder vertauschten Teilen wird
  erkannt
- zwei Verschlüsselungen desselben Inhalts ergeben verschiedene IVs und
  Chiffrate
- Iterationszahl unter 600 000 wird abgelehnt
- Passwort ändern: neues Passwort öffnet, altes nicht mehr (im neuen Stand)
- Auffüllen auf 4 KiB

**Stammdaten:**

- Zahlen im deutschen Format lesen und schreiben, ohne Runden und Raten
- Häuser, Wohnungen, Mietverhältnisse anlegen, ändern, löschen mit allen
  Pflichtangaben und Sperren
- keine Überschneidung bei Einzug, Auszug und geändertem Beginn
- Personen und Vorauszahlung ab einem Tag; ohne „Personenzahl erfassen“
  keine Personenzahl
- was die Stammdaten anlegen, rechnet der Rechenkern ohne Fehler

**Jahre:**

- neues Jahr übernimmt Positionen des Vorjahrs ohne Beträge
- Kostenpositionen mit allen Prüfungen; die Kostenarten enthalten kein
  Kabelfernsehen
- Grenzen für Zählerstände bei Mieterwechsel, mit und ohne Leerstand;
  Stand zum Jahresbeginn wird im Vorjahr geändert statt verdoppelt
- Zählerwechsel, gezahlte Vorauszahlungen, Soll im Jahr
- ein vollständig erfasstes Jahr rechnet ohne Fehler

**Sicherung und Schlüssel:**

- Sicherung herunterladen (verschlüsselt), mit Passwort und Notfallschlüssel
  öffnen, Stand übernehmen, leeres Repo aus Sicherung einrichten
- Passwort vergessen vom Sperrbildschirm und beim Einrichten
- Passwort ändern: anderes Gerät zieht nach, alte Sicherung öffnet weiter
  mit dem alten Passwort
- neu verschlüsseln: altes Notfallblatt und altes Passwort öffnen nicht mehr
- Historie bereinigen: ein Commit ohne Vorgänger, Inhalt und sha unverändert
- Personendaten entfernen, Jahr mit verschickten Abrechnungen nur ausdrücklich

**Abrechnung:**

- das Blatt für das Beispiel aus 5.9 vollständig: Kopf, Nutzungszeitraum,
  Personen, Beträge, Zählerstände, neue Vorauszahlung
- Zählerwechsel, neue Anschrift nach Auszug, Auszug vor der neuen
  Vorauszahlung, eigene Angaben zu Datum, Betrag, Monat und Zuschlag
- unvollständige Abrechnung lässt sich nicht verschicken
- verschickte Fassung bleibt unverändert; zweite Fassung; neue Vorauszahlung
  beim Mietverhältnis eingetragen und nicht verdoppelt
- Warnungen bei Fristablauf und höherer Nachforderung
- Stand für die Übersicht, Frist naht und Frist vorbei

**Verbindung und Ablauf** (gegen ein nachgebautes GitHub, ohne Netz):

- Anfragen nur an `api.github.com`, Token nur im Kopf `Authorization`,
  ohne Zwischenspeicher; jede Fehlerantwort ergibt einen eigenen Code
- erstes Gerät, weiteres Gerät, öffentliches Daten-Repo wird abgelehnt
- sperren nach einer Stunde, Entwurf verschlüsselt, veralteter Entwurf
- Konflikt zwischen zwei Geräten, neu laden, überschreiben
- abgelaufener Token, Passwort auf anderem Gerät geändert, Tresor gelöscht
- Gerät entfernen löscht alles, was die App abgelegt hat
- in keinem gespeicherten Wert steht Klartext

**Sicherheitsregeln an der Datei:**

- CSP-Hashes passen zu Skript- und Stilblock
- genau ein `<script>`- und ein `<style>`-Block, kein `src=` auf fremde
  Adressen
- keine Adresse mit `http://` oder `https://` außer `https://api.github.com`
  und Verweisen auf GitHub in Hilfetexten
- kein `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`,
  `eval`, `new Function`, keine `on…=`-Attribute
- kein `console.log` im Code

Ein Workflow führt die Tests bei jedem Pull Request aus, nur mit
Leserechten.

## 9. Rechtliche Grundlagen, die die App umsetzt

Keine Rechtsberatung, sondern die Regeln, nach denen gerechnet wird:

- **Frist:** Die Abrechnung muss dem Mieter spätestens zwölf Monate nach Ende
  des Abrechnungszeitraums zugehen (§ 556 Abs. 3 BGB). Danach sind
  Nachforderungen in der Regel ausgeschlossen. Eine Korrektur, die die
  Nachzahlung erhöht, warnt nach Fristablauf.
- **Inhalt:** Gesamtkosten, Umlageschlüssel, Anteil des Mieters, Abzug der
  Vorauszahlungen. Der Schlüssel auf der Abrechnung ist immer der, mit dem
  gerechnet wurde.
- **Schlüssel:** wie im Mietvertrag vereinbart, je Kostenart für alle Mieter
  eines Hauses gleich. Ohne Vereinbarung gilt die Wohnfläche
  (§ 556a Abs. 1 BGB).
- **Leerstand** trägt der Vermieter. Bei der Umlage nach Personen zählt eine
  leere Wohnung nach Entscheidung der Vermieter mit 0 Personen. Das ist
  rechtlich angreifbar, weil dann die übrigen Mieter den Leerstand mittragen;
  verbreitet ist, eine leere Wohnung mit einer Person anzusetzen. Lässt sich
  später als Einstellung umschalten.
- **Vorauszahlungen:** abgezogen werden die tatsächlich gezahlten.
- **Anpassung der Vorauszahlung** nach § 560 Abs. 4 BGB auf Grundlage der
  letzten Abrechnung, in Textform, ohne pauschalen Sicherheitsaufschlag.
- **Kabelfernsehen** ist seit 1.7.2024 nicht mehr umlagefähig. Die Liste der
  Kostenarten enthält es nicht.
- **CO2-Kosten:** Mieter mit eigenem Gasvertrag können einen Teil ihrer
  CO2-Kosten vom Vermieter zurückverlangen (§ 6 CO2KostAufG), innerhalb von
  zwölf Monaten nach der Rechnung ihres Versorgers und in Textform. Das ist
  kein Teil der Betriebskostenabrechnung. Ein Rechner dafür ist vorgemerkt;
  vor dem Bau ist die 2026 geänderte Fassung zu prüfen.

## 10. Entscheidungen

Festgelegt vom Betreuer, nachdem die rechtlichen Hinweise besprochen waren:

1. **Aufbewahrung:** unbegrenzt. Die DSGVO verlangt, personenbezogene Daten
   nur so lange zu speichern, wie sie gebraucht werden (Art. 5 Abs. 1 lit. e).
   Unbegrenzt ist deshalb angreifbar; das Löschen von Hand bleibt möglich
   (Abschnitt 3.10).
2. **Namen:** Organisation und Daten-Repo sind neutral benannt. Der Name des
   Daten-Repos steht bewusst nicht in diesem Repository.
3. **Sperrzeit:** eine Stunde ohne Bedienung.
4. **Leerstand bei Personenumlage:** zählt mit 0 Personen (Abschnitt 9).
5. **Nicht enthalten:** Ausweis nach § 35a EStG und Kaltmiete (Abschnitt 1).

## 11. Bauschritte

Jeder Schritt ist ein eigener Pull Request mit Tests. Alle acht Schritte sind
umgesetzt.

1. **Gerüst:** README mit Einrichtung, CLAUDE.md, leere App mit CSP,
   Frame-Sperre und Sperrbildschirm-Attrappe, Testrunner, CSP- und
   Sicherheitsregel-Tests, Workflow.
2. **Rechenkern:** Abschnitt 5 vollständig mit Tests, ohne Oberfläche.
3. **Tresor:** Abschnitt 3.4 mit Tests, ohne Oberfläche.
4. **Einrichten, Entsperren, Laden, Speichern:** Abschnitte 3.5 bis 3.7,
   Verbindung zu GitHub.
5. **Häuser, Wohnungen, Mietverhältnisse.**
6. **Kosten, Zählerstände, Zahlungen.**
7. **Abrechnung und Druck,** Vorschlag neue Vorauszahlung.
8. **Sicherung, Wiederherstellung, Passwort, Schlüsselwechsel, Historie,
   Löschen.**

## 12. Einrichtung

Einmalig durch den Betreuer:

1. GitHub-Organisation mit neutralem Namen anlegen. Unter Settings →
   Authentication security Zwei-Faktor-Anmeldung für alle verlangen.
2. Unter Settings → Personal access tokens Fine-grained Tokens erlauben.
3. Code-Repo `nebenkosten` öffentlich anlegen, Branch-Schutz auf `main`,
   GitHub Pages auf `main` und `docs/`.
4. Daten-Repo privat und leer anlegen, ohne README.

Je Gerät:

1. Auf dem Gerät bei GitHub anmelden und einen Token nach Abschnitt 3.3
   erstellen. Danach bei GitHub abmelden.
2. Die App öffnen, auf iPhone und iPad zuerst auf den Home-Bildschirm legen
   und von dort öffnen.
3. Daten-Repo als `<org>/<daten-repo>`, Token und Passwort eingeben. Auf dem
   ersten Gerät dabei das Notfallblatt drucken.
