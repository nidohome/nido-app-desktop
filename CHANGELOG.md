# Changelog

Was geändert wurde, warum und in welcher Datei. Neueste Einträge stehen oben.

---

## 2026-12-19 · Android ausgezogen

- Die Android-Projekte von `Nido` und `Control` und der Tablet-Installer liegen jetzt in `nido-app-android`. Hier bleiben Desktop und Browser.
- `apps/Nido/package.json`, `apps/Control/package.json`: Android-Pakete und `sync:android` entfernt.
- `.github/workflows/build.yml`: baut keine APKs mehr.

## 2026-12-19 · Ordner sortiert

- `Nido`, `Control`, `Photos`, `Files` und `Media` liegen jetzt in `apps/`, getrennt von `packages/`, `scripts/` und `docs/`.
- `package-lock.json`: Einträge entfernt, die zum Server gehören.
- Pfade angepasst: `package.json`, `scripts/web.mjs`, `.gitignore`, `.github/workflows/build.yml`, `tsconfig.json` der Apps, `electron-builder.json`, `capacitor.settings.gradle`.

Änderungen am Dashboard stehen in `apps/Nido/CHANGELOG.md`.
