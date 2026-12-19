# Nido Apps für Desktop und Browser

Das Dashboard für Windows und Mac, dazu die Web-Apps für den Browser.

![Dashboard](docs/bilder/dashboard.png)

| Ordner | Inhalt |
| --- | --- |
| `Nido/` | Dashboard und Wand-Modus, als App für Windows, Mac und Android-Tablets |
| `Control/` | Steuerung fürs Handy im Browser und als Android-App |
| `Photos/` | Fotos im Browser |
| `Files/` | Dateien im Browser |
| `Media/` | Filme, Serien und Musik im Browser |
| `packages/` | Kopie aus nido-server. Änderungen dort machen, dann `npm run sync:shared` |

Die Android-Versionen von `Nido/` und `Control/` bleiben hier, bis es native Apps in [nido-app-android](https://github.com/nidohome/nido-app-android) gibt.

## Starten

Braucht [Node.js 24](https://nodejs.org) und einen laufenden [Nido Server](https://github.com/nidohome/nido-server).

```
npm ci
npm run dev                      Dashboard als Desktop-App
npm run dev -w @nido/photos      eine Web-App mit Live-Vorschau
npm run build                    alles bauen
npm run typecheck                Typen prüfen
npm run build:exe -w @nido/dashboard     Windows-App
npm run build:mac -w @nido/dashboard     Mac-App
npm run sync:android -w @nido/control    Android-Projekt vorbereiten
```

**Im Browser über den Nido Server:** `npm run web` sammelt die Web-Apps in `web/`. Den Server dann mit `NIDO_WEB="$PWD/../nido-app-desktop/web" npm start` starten.
