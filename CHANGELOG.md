# Changelog

What changed, why and in which file. Newest entries first. Entries before 2026-12-25 are in German.

## 2026-12-25 · Repository in English

- README and package description are in English now, with an English screenshot (`docs/images/dashboard.jpg`).
- Renamed `docs/bilder` → `docs/images`.
- The README links to the contributing guide.

## 2026-12-22 · Lizenz AGPL-3.0

- Nido steht jetzt unter der AGPL-3.0 (`LICENSE`).

## 2026-12-22 · Auftritt mit Klang beim Start

- Startet das Dashboard, erscheint kurz das Logo mit einem passenden Klang (`components/shell/Startup.tsx`). Das Dashboard lädt darunter
  schon. Antippen überspringt beides, beim bloßen Neuladen der Seite kommt es nicht.
- Im Nachtmodus bleibt es still. Ist am Gerät weniger Bewegung eingestellt, entfällt der Auftritt.
- Einstellungen › Zuhause & Ansicht › „Beim Start“: Auftritt und Klang getrennt ausschalten oder probehören, je Gerät.

## 2026-12-22 · Fehlende englische Wörter

- „% belegt“, „An“, „Zu“ und die Himmelsrichtungen standen auch auf Englisch auf Deutsch (`DeviceTile.tsx`, `DevicesPage.tsx`, `astro.ts`,
  Control `devices.tsx`).
- `packages/` ist auf dem Stand von nido-server: Seiten nennen ihre Sprache am `<html>`-Element.

## 2026-12-22 · Format für Uhrzeit und Datum wählbar

- Einstellungen › Zuhause & Ansicht: neue Karte „Uhrzeit und Datum“ für dieses Gerät (`apps/Nido/src/server/FormatPanel.tsx`). Ohne eigene
  Wahl gilt die des Zuhauses.
- Das Format gilt für Kopfzeile, Ruhebildschirm, Wetter, Sonnenzeiten, Türprotokoll, Photos und Files.
- Das Wetter merkt sich Uhrzeiten immer mit 24 Stunden und formatiert erst beim Anzeigen, damit Tag- und Nachtsymbole stimmen
  (`apps/Nido/src/services/weatherService.ts`).

## 2026-12-22 · Neue Kennung org.nidohome.app

- Nido ist jetzt unter nidohome.org zu Hause, die Kennung der App folgt der Domain (`apps/Nido/electron-builder.json`, `apps/Nido/electron/main.cjs`).
  Windows und Mac behandeln sie als neue App, eine ältere Fassung vorher entfernen.

## 2026-12-22 · Update-Art „Mac“

- Neuer Wert `mac` für die Art der Installation, passend zum Installationsskript im nido-server (`packages/shared/src/index.ts`).

## 2026-12-21 · Frag Nido

- Unter der Begrüßung im Dashboard steht „Frag Nido“, sobald Nido AI eingerichtet ist. Ein Satz genügt, Nido schaltet und schlägt auf Wunsch einen Ablauf vor, den man mit einem Tipp speichert (`apps/Nido/src/server/AskBar.tsx`, `OverviewPage.tsx`).
- `packages/` ist auf dem Stand von nido-server.

## 2026-12-21 · Deutsch und Englisch

- Dashboard, Photos, Files, Media und Control gibt es jetzt auch auf Englisch. Jede App hat ihre Sprachdatei `apps/<App>/lang/en.json`, die `src/i18n.ts` vor allem anderen lädt.
- Texte stehen weiter auf Deutsch im Code, eingepackt in `t('…')`. Zusammengesetzte Zeilen wie „1 Licht an · 20,9° innen“ sind ganze Sätze mit Platzhaltern geworden, damit sie sich übersetzen lassen (`OverviewPage.tsx`, `SimpleHome.tsx`, `EnergyCore.tsx` und andere).
- Im Dashboard unter Einstellungen, „Zuhause & Ansicht“, wählt man die Sprache für dieses Gerät (`apps/Nido/src/server/LanguagePanel.tsx`). Ohne Wahl gilt die des Zuhauses, ohne Server die des Systems.
- Datum und Zahlen folgen der Sprache statt fest `de-DE`, auch Kommazahlen wie die Temperatur (`OverviewPage.tsx`, `SimpleHome.tsx`, `TopBar.tsx`, `energyService.ts`). Meldungen und Ordnernamen vom Server werden mit übersetzt.
- `packages/` ist auf dem Stand von nido-server (Sprachkern, Sprachauswahl, Fehler in der Sprache des Geräts).

## 2026-12-21 · Push-Mitteilungen im Dashboard

- Unter Einstellungen, Nido Server lassen sich Mitteilungen für dieses Gerät einschalten, Stufen wählen und eine Probe senden
  (`apps/Nido/src/server/PushPanel.tsx`). `packages/` aus nido-server übernommen.

## 2026-12-21 · Themes

- `packages/` aus nido-server übernommen. Alle Apps laden jetzt das gewählte Theme und tragen ihr Kennzeichen am `<html>`-Element
  (`data-app="photos"` usw.), damit Themes jede App einzeln gestalten können (`packages/ui/src/theme.ts`).
- Das Dashboard folgt jetzt ganz dem Theme. Vorher lud es das Theme zwar, nutzte aber eigene Tailwind-Farben und rund 400 feste
  Farbwerte, darum sah es gleich aus. Jetzt hängen „white“, Akzent, Glas und Zustandsfarben an den Theme-Variablen. Ohne Theme gilt
  genau das bisherige Aussehen, weil jede Variable den alten Wert als Ersatz trägt (`apps/Nido/src/index.css`, Bausteine unter
  `apps/Nido/src/components/`).
- Feste Namen für alle Hauptteile (`.nido-device-tile`, `.nido-bottom-dock`, `.nido-sky` …) und `data-page` für die offene Seite,
  damit Themes gezielt umbauen können (`apps/Nido/src/App.tsx`).
- Die Blöcke der Übersicht haben eigene Namen (`.nido-block-weather`, `.nido-block-rooms`, `.nido-row-top` …). Themes können die Seite
  damit komplett neu anordnen, nicht nur umfärben (`apps/Nido/src/components/pages/OverviewPage.tsx`).

## 2026-12-20 · Gemeinsame Pakete

- `packages/` mit nido-server abgeglichen, neu sind die Angaben zum verschlüsselten Foto-Backup (`packages/shared/src/index.ts`).

## 2026-12-20 · Photos: Live-Album

- „Auf Fernseher zeigen“ bei jedem geteilten Link, mit Code für den Fernseher und QR-Code für Gäste (`apps/Photos/src/links.tsx`).

## 2026-12-20 · Photos: Upload-Links

- Bei Links auf Alben lässt sich wählen, ob Gäste ansehen, hochladen oder beides dürfen, samt Platzlimit. „Geteilte Links“ zeigt,
  wie viel schon hochgeladen wurde (`apps/Photos/src/links.tsx`).

## 2026-12-20 · Photos: Hinweis zu Links von überall

- Geht ein Foto-Link nur im WLAN, steht jetzt dabei, wo sich das ändern lässt (`apps/Photos/src/links.tsx`).

## 2026-12-20 · Photos: Links für Leute ohne Konto

- Aus der Auswahl und aus einem eigenen Album lässt sich ein Link erstellen, mit Passwort, Ablauf und Download-Schalter.
  Unter Alben → Geteilte Links stehen alle, dort lassen sie sich kopieren und löschen (`apps/Photos/src/links.tsx`).

## 2026-12-20 · Photos: Umzug aus Google Fotos

- Unter *Alben* → *Aus Google Fotos* ZIP-Dateien aus dem Google-Export hochladen oder, als Admin, einen Ordner auf dem Server wählen. ZIP-Dateien lassen sich auch ins Fenster ziehen (`apps/Photos/src/import.tsx`).
- Fotos zeigen ihre Beschreibung unter *Angaben* (`apps/Photos/src/main.tsx`).

## 2026-12-19 · Android ausgezogen

- Die Android-Projekte von `Nido` und `Control` und der Tablet-Installer liegen jetzt in `nido-app-android`. Hier bleiben Desktop und Browser.
- `apps/Nido/package.json`, `apps/Control/package.json`: Android-Pakete und `sync:android` entfernt.
- `.github/workflows/build.yml`: baut keine APKs mehr.

## 2026-12-19 · Ordner sortiert

- `Nido`, `Control`, `Photos`, `Files` und `Media` liegen jetzt in `apps/`, getrennt von `packages/`, `scripts/` und `docs/`.
- `package-lock.json`: Einträge entfernt, die zum Server gehören.
- Pfade angepasst: `package.json`, `scripts/web.mjs`, `.gitignore`, `.github/workflows/build.yml`, `tsconfig.json` der Apps, `electron-builder.json`, `capacitor.settings.gradle`.

Änderungen am Dashboard stehen in `apps/Nido/CHANGELOG.md`.
