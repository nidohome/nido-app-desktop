# Changelog

Hier steht jede Änderung, die nicht aus der ursprünglichen Codebasis stammt: was geändert wurde, warum und in welcher Datei.
Neueste Einträge stehen oben.

---

## 2026-12-17 · Farbsteuerung neu, Regler fehlerfrei

### Regler (`src/components/ui/LiquidControls.tsx` → `LiquidSlider`)
Behobene Fehler:
- **Ziehen blieb hängen.** Wurde der Pointer abgebrochen (`pointercancel`, `lostpointercapture`), blieb der Regler im Zieh-Zustand.
  Danach änderte schon das bloße Überfahren mit der Maus den Wert. Jetzt beendet jedes dieser Ereignisse das Ziehen, und Bewegungen
  zählen nur bei gehaltenem Pointer.
- **Befehlsflut.** Jede Pixelbewegung war ein Befehl ans Gerät. Jetzt wird höchstens alle 120 ms gesendet, der Endwert beim Loslassen
  immer, und gleiche Werte nie doppelt. Ein Klick genau auf den Knopf sendet nichts.
- **Knopf lag nicht unter dem Finger.** Der Wert wurde über die volle Breite inklusive Rand berechnet, der Knopf aber anders platziert.
  Jetzt nutzen Berechnung und Darstellung dieselbe Formel, und die Füllung endet genau an der Knopfmitte. Vorher war sie mindestens 6 % breit.
- **Knopf sprang während des Ziehens zurück,** wenn zwischendurch ein älterer Gerätestand ankam (Live-Status, Fehler-Rücksetzung).
  Während des Ziehens zeigt der Regler jetzt seinen eigenen Wert.
- **Nachziehen:** Eine CSS-Animation ließ Füllung und Knopf hinter der Maus herlaufen. Sie ist entfernt.
- **Neu:** Tastatur-Bedienung (Pfeile, Bild↑/↓, Pos1/Ende) und Screenreader-Angaben (`role="slider"`). Fokus ohne Scroll-Sprung.
- **Neue Optionen:** `step`, `trackBackground` (z. B. Regenbogen), `valueLabel` (Text statt Zahl), `thumbColor`.

### Farbsteuerung (neue Datei `src/components/ui/LightColorControl.tsx`)
Vorher gab es acht namenlose Farbpunkte und ein winziges System-Farbfeld, und keinen Weißton.
Jetzt ist die Steuerung aufgeteilt wie bei Hue und Apple Home:
- **Weiß:** Schnellwahl *Kerze* (2200 K), *Warm* (2700 K), *Neutral* (4000 K) und *Tag* (6500 K). Dazu ein Regler mit
  Warm→Kalt-Verlauf und Klartext („Warmweiß · 2700 K“).
- **Farbe:** acht benannte Farben (Rot … Pink) mit Häkchen an der aktiven, dazu je ein Regler für **Farbton** (Regenbogen, zeigt den
  Farbnamen) und **Intensität** (weiß → kräftig).
- Der Knopf jedes Reglers zeigt die gewählte Farbe.
- **Wo:** Geräte-Seite (ersetzt die alten Punkte) und Startseite. Auf der Startseite hat jede Lampe neben „Helligkeit“ einen
  **Farbe**-Knopf, der die Steuerung aufklappt.

### Weißton bis zum Gerät
- **`src/types/os.ts`:** `SmartDevice.colorMode` (`'color'` oder `'temp'`) merkt, was aktiv ist.
- **`src/store/useOSStore.tsx`:** neue Funktion `setDeviceColorTemp(id, kelvin)`. Sie sendet nur die Farbtemperatur.
  `color` wird dabei nur für die Anzeige auf den passenden Weißton gesetzt.
- **Neue Datei `src/services/colorUtils.ts`:** Umrechnung zwischen Farbton/Sättigung und Hex, Kelvin → Anzeigefarbe,
  Namen für Weißtöne und Farben.
- **Unterstützung je Gerät:**
  - Hue-Bridge, Matter und Hue-Bluetooth konnten Farbtemperatur schon.
  - Neu: WiZ (`temp`) und Govee (`colorTemInKelvin`) bekommen Weißtöne jetzt direkt statt als RGB.
- **`src/services/matterLive.ts`:** Der Live-Status setzt `colorMode` passend zum ColorMode der Lampe.

### Geprüft
Vorschau mit simulierter Hue-Bluetooth-Lampe:
- Regler mit echter Maus gezogen: drei Bewegungen führen zu zwei Befehlen, der Endwert stimmt. Ein Klick auf den Knopf sendet nichts.
- *Warm* sendet `0004 = 72 01 01` (370 Mired = 2700 K).
- *Rot* sendet die passende Hue-Farbe.
- Der Farbe-Knopf auf der Startseite klappt auf.
- `tsc` und `npm run build` laufen ohne Fehler.

---

## 2026-12-17 · Hinzufügen-Dialog war abgeschnitten und nicht scrollbar

### Problem
Auf kleineren Fenstern war der untere Teil des Dialogs „Geräte, Marken & Matter verbinden“ abgeschnitten, sodass man
„Gerät hinzufügen“ nicht erreichte. Scrollen ging nicht. Aufgefallen ist das beim ersten echten Test mit einer Hue-Lampe per Bluetooth.

### Zwei Ursachen, zwei Fixes
1. **`src/index.css`:** `.liquid-specular` (Glanz-Effekt) setzt `overflow: hidden`. Eigenes CSS hat in Tailwind 4 Vorrang vor
   Utility-Klassen, deshalb wirkte `overflow-y-auto` am Dialog nicht. Neue Regel `.liquid-specular.overflow-y-auto` stellt das Scrollen
   wieder her. Das betrifft auch den Mood-Dialog (`MoodsModal`).
2. **`src/components/modals/AddDeviceModal.tsx`:** Der Dialog wird jetzt per `createPortal` direkt in `<body>` gerendert.
   - Wird er von einer Seite aus geöffnet (Funk, Geräte, Türen, Home), lag er vorher im animierten Seiten-Container.
   - Dort ist `position: fixed` nur relativ zur Seite: Der Dialog konnte hinter der unteren Leiste verschwinden.
   - Dasselbe für das WLAN-Passwort-Fenster in **`src/components/pages/ConnectivityPage.tsx`**.

### Geprüft
In der Vorschau mit 768 px Fensterhöhe, mit der Marke „Philips Hue (Bluetooth)“ (längste Variante des Dialogs):
- Der Dialog liegt in `<body>` und scrollt.
- „Gerät hinzufügen“ ist sichtbar.

---

## 2026-12-17 · Bluetooth: Hue-Lampen ohne Bridge, auch am Mac

### Worum es geht
Philips-Hue-Lampen lassen sich ohne Bridge direkt per Bluetooth schalten. Das ging in der App bisher nirgends:
- Auf Mac/PC (Desktop-App und Browser) gab es gar keinen Weg, Bluetooth-Befehle zu senden.
- Auf Android war der Weg kaputt. Die App meldete „ok“, bevor überhaupt verbunden war, schickte Text (`"1"` = Byte `0x31`) statt
  Bytes (`0x01`) und trennte die Verbindung sofort wieder.

Jetzt läuft Bluetooth am Mac/PC über **Web Bluetooth**, das in Chrome/Edge und in Electron eingebaut ist. Auf Android läuft es über das reparierte Plugin.

### Neue Marke „Philips Hue (Bluetooth)“
- **`src/data/brandCatalog.ts`:** Neuer Eintrag `hue-ble` (Kategorie Licht, Protokoll `bluetooth`).
- **`src/components/modals/AddDeviceModal.tsx`:** Bei dieser Marke gibt es statt des MAC-Felds einen Kopplungs-Block.
  - Er enthält eine kurze Anleitung und die Knöpfe **„Lampe suchen“** (zeigt nur Geräte, die wie Hue-Lampen werben) und
    **„Alle Bluetooth-Geräte zeigen“** (falls die Lampe anders wirbt).
  - Nach der Auswahl verbindet die App und liest An/Aus und Helligkeit. Das neue Gerät startet mit dem echten Zustand der Lampe.
  - Hinzufügen geht erst, wenn eine Lampe gewählt ist.
  - Auf Android (dort hat die WebView kein Web Bluetooth) trägt man stattdessen die MAC-Adresse ein.
- **`src/types/os.ts`:** `BluetoothDeviceConfig.profile` (`'hue'` oder `'custom'`). Neue Felder in `ElectronBridge` für die Geräteauswahl.

### Neue Datei `src/services/bleService.ts`

**Hue-Profil.** Die UUIDs stammen aus Community-Projekten, die das Hue-Bluetooth-Protokoll nachgebaut haben, nicht aus einer offiziellen
Philips-Doku. An/Aus und Helligkeit sind gut belegt, Farbe ist weniger sicher.

| Funktion | Characteristic | Bytes |
|---|---|---|
| An/Aus | `932c32bd-0002-…` | `01` / `00` |
| Helligkeit | `932c32bd-0003-…` | 1 Byte, 1–254 (App-Prozent umgerechnet) |
| Farbtemperatur | `932c32bd-0004-…` | Mired als uint16 LE + `01` |
| Farbe | `932c32bd-0005-…` | CIE-xy, je uint16 LE (0–0xFFFF), umgerechnet aus RGB (`hexToXy`) |

Alle liegen im Service `932c32bd-0000-47a2-835a-a8d455b859dd`.

**Weitere Funktionen:**
- **`planBleWrites()`** legt fest, was geschrieben wird:
  - Aus: nur `00`.
  - An: erst `01`, dann die geänderte Helligkeit, Farbe oder Farbtemperatur.
- **Eigene Bluetooth-Geräte (`custom`):** Payloads können jetzt als Bytes angegeben werden (`hex:01ff` oder `0x01`), sonst werden sie als Text gesendet.
  Ohne Service- oder Characteristic-UUID gibt es eine ehrliche Fehlermeldung.
- **Verbinden und Schreiben:**
  - Geschrieben wird mit Bestätigung (`writeValueWithResponse`), „ok“ kommt erst, wenn die Lampe es bestätigt hat.
  - Trennt die Lampe zwischendurch, wird einmal neu verbunden.
  - Verbinden hat ein Zeitlimit von 12 s.
  - Fehler werden auf Deutsch übersetzt, z. B. „Verbindung zur Lampe fehlgeschlagen – in Reichweite? Hue-App am Handy geschlossen?“.
- **Gerät wiederfinden nach Neuladen:** zuerst über `navigator.bluetooth.getDevices()`. Sonst öffnet sich die Auswahl erneut; in der
  Desktop-App wählt Electron das gemerkte Gerät dabei automatisch.
- **Warteschlange pro Gerät:** Bluetooth kann nur einen Befehl gleichzeitig. Beim Ziehen am Helligkeitsregler wird deshalb immer nur der
  neueste wartende Befehl gesendet, ältere gelten als überholt. Ohne das kam in Chrome „GATT operation already in progress“.

### Gerätesteuerung
- **`src/services/deviceController.ts`:** `protocol: 'bluetooth'` geht jetzt über `sendBleDeviceState()`. Ohne gekoppeltes Gerät
  gibt es eine Fehlermeldung.
- **Bluetooth-Türschlösser** melden jetzt ehrlich „noch nicht unterstützt“. Früher wurden Texte wie `UNLOCK` an eine unbekannte Stelle
  geschickt. Echte Schlösser (Nuki, tedee …) brauchen verschlüsselte Herstellerprotokolle.
- **`src/services/nativeBridge.ts`:** `writeBlePayload()` ersetzt durch `androidBleWriter()`. Das Android-Plugin bekommt jetzt
  `payloadHex` statt Text.
- **`src/components/pages/HomePage.tsx`:** Die Favoriten-Karten zeigen jetzt auch „Befehl fehlgeschlagen: …“. Vorher stand das nur auf der Geräte-Seite.

### Desktop-App (Electron)
- **`electron/main.cjs`:** Electron hat keine eigene Bluetooth-Auswahl. Bisher wurde einfach das **erste** gefundene Gerät genommen,
  also oft das falsche (Kopfhörer, Maus …). Jetzt gilt:
  - Ein gemerktes Gerät (`ble:prefer`) wird automatisch gewählt.
  - Sonst geht die Liste der gefundenen Geräte an die Oberfläche (`ble:device-list`). Die Auswahl kommt per `ble:choose` zurück.
  - Nach 60 s ohne Auswahl wird abgebrochen.
- **`electron/preload.cjs`:** `onBleDeviceList`, `chooseBleDevice`, `preferBleDevice`.
- **Neue Datei `src/components/modals/BlePickerOverlay.tsx`** (eingebunden in `src/App.tsx`): Auswahlfenster mit wachsender Geräteliste,
  Hue-Lampen stehen oben. Erscheint nur in der Desktop-App; Chrome hat ein eigenes Fenster.
- **`electron-builder.json`:** macOS-Texte für die Bluetooth-Berechtigung (`NSBluetoothAlwaysUsageDescription`). Ohne sie darf
  eine gepackte Mac-App kein Bluetooth nutzen.

### Android
- **`SmartHomeOSPlugin.java` → `writeBleCharacteristic`** neu geschrieben:
  1. Prüft Bluetooth an, Berechtigung „Geräte in der Nähe“ (ab Android 12), gültige Bytes und UUIDs.
  2. Verbindet per LE, sucht die Services und schreibt mit Bestätigung (`WRITE_TYPE_DEFAULT`).
  3. Antwortet erst in `onCharacteristicWrite`, mit echtem Erfolg oder dem GATT-Status. Erst danach wird getrennt und geschlossen.
  4. Zeitlimit 15 s, jede Anfrage wird genau einmal beantwortet.
  - Läuft weiter ab Android 6 (eigenes kleines Interface statt `BiConsumer`).

### So testen (Mac, ohne Bridge)
1. Lampe einschalten. **Hue-App auf dem Handy schließen**, denn die Lampe nimmt nur eine Bluetooth-Verbindung gleichzeitig an.
2. Falls die Lampe bei der Suche nicht auftaucht: in der Hue-App die Lampe „sichtbar machen“ (Einstellungen → Sprachassistenten → Alexa/Google).
3. Starten:
   - Variante A: `npm run dev` und die Seite in **Chrome** öffnen (Safari kann kein Web Bluetooth).
   - Variante B: `npm run dev:desktop` (Desktop-App).
4. Demo-Modus in den Einstellungen **aus**.
5. „Gerät hinzufügen“ → „IP Auto-Erkennung & Marken“ → Marke **Philips Hue (Bluetooth)** → **Lampe suchen** → Lampe wählen.
   - macOS fragt beim ersten Mal nach Bluetooth-Zugriff bzw. Koppeln: erlauben.
   - Danach sollte „Verbunden mit … · Lampe ist an/aus“ erscheinen.
6. Hinzufügen, dann schalten, Helligkeit ändern, Farbe ändern.
   - Klappt etwas nicht, steht der Grund rot an der Karte.

### Geprüft
- Bytes (Node-Test): Aus `00`, An `01`, 50 % → `7f`, Rot → x 0.70 / y 0.30, 2700 K → 370 Mired.
- Warteschlange (Node-Test): Sechs schnelle Regler-Befehle führen zu nur zwei Schreibvorgängen (erster und letzter), ohne Überschneidung.
- Im Browser mit simulierter Lampe:
  - Die Suche nutzt den Hue-Filter, der Zustand wird gelesen, und das Gerät startet mit „an, 50 %“.
  - Schalten sendet `00` bzw. `01`.
  - Ist die Lampe nicht erreichbar, springt der Schalter zurück und die Fehlermeldung erscheint.
- `tsc`, `npm run build` und der Start der Desktop-App laufen ohne Fehler.
- **Nicht geprüft:**
  - Mit einer echten Hue-Lampe. Dein Test zeigt, ob die Community-UUIDs bei deinem Modell passen; vor allem Farbe ist unsicher.
  - Ob macOS das Koppeln sauber anstößt.
  - Den Android-Teil: Hier gibt es kein Android-SDK, also wurde er nicht kompiliert. Die GitHub-Action baut ihn beim nächsten Push.

---

## 2026-12-17 · Matter: Live-Status

### Worum es geht
Bisher kannte die App den Zustand eines Matter-Geräts nur vom Koppeln und von ihren eigenen Befehlen. Schaltete jemand die Lampe
am Wandschalter oder in einer anderen App, oder schloss die Tür per Hand auf, zeigte SmartHomeOS weiter den alten Zustand.
Jetzt meldet der python-matter-server jede Änderung sofort, und die App übernimmt sie.

### Wie es funktioniert
- **Neue Datei `src/services/matterLive.ts`**
  - `subscribeMatterLive()` schickt `start_listening` an den Server. Der antwortet mit allen Geräten und schickt danach jede Änderung als
    Ereignis (`attribute_updated`, `node_updated`, `node_added`, `node_removed`, `server_shutdown`).
  - **Automatisches Wiederverbinden:** Bricht die Verbindung ab (Server-Neustart, WLAN weg), versucht die App es erneut nach 2 s, 4 s, 8 s …
    bis höchstens alle 60 s. Beim Wiederverbinden werden alle Geräte einmal komplett abgeglichen.
  - `deviceStateFromNode()` und `doorStateFromNode()` übersetzen Matter-Attribute in App-Felder:

| App-Feld | Matter-Attribut |
|---|---|
| `online` | `available` des Nodes (Gerät erreichbar ja/nein) |
| `isOn` | OnOff (6) · OnOff |
| `brightness` | LevelControl (8) · CurrentLevel (0–254 → %) |
| `color` | ColorControl (768) · CurrentHue/CurrentSaturation, nur wenn ColorMode = Hue/Sat |
| `colorTemp` | ColorControl (768) · ColorTemperatureMireds, nur wenn ColorMode = Farbtemperatur |
| `positionPct` | WindowCovering (258) · CurrentPositionLiftPercent100ths (umgerechnet: App 100 = offen) |
| `measuredTemp` / `targetTemp` | Thermostat (513) · LocalTemperature / OccupiedHeatingSetpoint |
| Tür `locked` / `latchOpen` | DoorLock (257) · LockState (1 = zu, 2 = auf, 3 = Falle gezogen) |
| Tür `doorSensor` | DoorLock (257) · DoorState (0 = offen, 1 = zu) |
| Tür `batteryPct` | PowerSource (47) · BatPercentRemaining |

- **`src/services/matterServerClient.ts`:** Der Client nimmt jetzt auch Ereignisse an (`onEvent`), meldet Verbindungsabbrüche (`onClose`)
  und hält bei jedem Ereignis seinen Zwischenspeicher der Geräte-Attribute aktuell. So arbeiten Befehle immer mit dem neuesten Stand.
- **`src/store/useOSStore.tsx`:** Das Abo läuft automatisch, sobald eine `ws://`-Controller-Adresse eingestellt ist, der Demo-Modus aus ist
  und es mindestens ein gekoppeltes Matter-Gerät gibt. Änderungen werden nur übernommen, wenn sich wirklich etwas ändert (`mergeIfChanged`),
  damit nicht bei jedem Ereignis neu gezeichnet und gespeichert wird. Beim (Wieder-)Verbinden werden alte Fehlermeldungen an Matter-Geräten
  gelöscht, z. B. „Server nicht erreichbar“ von vorhin. Neuer Wert im Store: `matterLiveStatus`.

### Anzeige
- **Offline-Badge:** Geräte und Türen mit `online: false` bekommen ein rotes „Offline“-Badge (`DevicesPage.tsx`, `DoorsPage.tsx`).
  Das Feld gab es schon, es wurde bisher aber nirgends angezeigt.
- **Einstellungen → Matter, Hue & PIN:** Unter der Controller-Adresse steht der Live-Status, grün „Live-Status aktiv“ oder gelb
  „Live-Status getrennt: … – neuer Versuch läuft“.

### Wie ich getestet habe
Wieder mit dem nachgebauten Server (nicht im Repo), jetzt erweitert um `start_listening` und um Änderungen „von außen“:
- Seite geladen: Lampe aus und Schloss verriegelt wurden vom Server übernommen, in den Einstellungen stand „Live-Status aktiv“.
- Lampe „am Wandschalter“ eingeschaltet und auf 79 % gestellt: Die App zeigte sofort „an“ und 79 %. Schloss „per Hand“ aufgeschlossen: sofort „Entriegelt“.
- Lampe als nicht erreichbar gemeldet: „Offline“-Badge erscheint.
- Server gestoppt: Status „getrennt“, Schalten ergibt „nicht erreichbar“. Server neu gestartet: Die App verbindet sich innerhalb weniger Sekunden
  von selbst, übernimmt den frischen Zustand, und die alte Fehlermeldung verschwindet.
- `npm run build` ohne Fehler.

Wie beim letzten Eintrag: **noch nicht mit echter Hardware getestet.**

---

## 2026-12-17 · Matter: direkte Anbindung an den python-matter-server

### Worum es geht
Bisher erwartete die App für Matter eine eigene HTTP-Brücke (`/api/commission`, `/api/command`, `/api/lock`), die es nicht gab.
Der übliche Matter-Controller, der [python-matter-server](https://github.com/home-assistant-libs/python-matter-server)
aus dem Home-Assistant-Umfeld, spricht aber **JSON über WebSocket**. Jetzt spricht die App ihn direkt an.
WebSocket gibt es im Browser, in Electron und im Android-WebView von Haus aus, es kommt keine neue Abhängigkeit dazu.

**Welche Adresse wohin geht** (Einstellungen → *Matter, Hue & PIN* → „Matter Controller / Bridge URL“):
- `ws://…` oder `wss://…` → python-matter-server (Standard: `ws://<IP>:5580/ws`), **neu**
- `http://…` oder `https://…` → eigene HTTP-Brücke wie bisher, falls ihr später doch eine baut

### Neue Datei `src/services/matterServerClient.ts`
- WebSocket-Verbindung pro Server-Adresse: wird beim ersten Befehl geöffnet, bei Abbruch beim nächsten Befehl automatisch neu aufgebaut.
- Protokoll: Die App schickt `{ message_id, command, args }`, der Server antwortet mit `{ message_id, result }` oder `{ message_id, error_code, details }`. Beim Verbinden schickt der Server zuerst einmal seine Infos (SDK-Version, Bluetooth an/aus, WLAN-/Thread-Daten gesetzt).
- Zeitlimits: 6 s zum Verbinden, 15–20 s für Befehle, 180 s fürs Koppeln.
- Hilfsfunktionen für die Geräte-Attribute (Pfad `endpoint/cluster/attribut`, z. B. `1/6/0` = an/aus): `findEndpoint()` findet den richtigen Endpoint eines Clusters, `readAttribute()` liest einen Wert.
- Geräte-Infos (`get_node`) werden zwischengespeichert, damit nicht vor jedem Befehl neu gefragt wird.

### Koppeln (`commissionMatterDevice` in `src/services/matterService.ts`)
- Bei einer `ws://`-Adresse: Befehl `commission_with_code` an den Server. Mit eingetragener IP im Dialog stattdessen `commission_on_network`.
- Hat der Server **kein Bluetooth oder keine WLAN-/Thread-Zugangsdaten**, wird automatisch `network_only` gesetzt.
  Dann kann er nur Geräte koppeln, die schon im Netzwerk sind, z. B. ein Gerät aus Apple Home oder Google Home über
  „Mit weiterem Controller verbinden/teilen“. Schlägt das Koppeln fehl, steht dieser Hinweis mit in der Fehlermeldung.
- Zahlencodes werden nur als Ziffern geschickt (ohne Bindestriche), QR-Inhalte unverändert.
- **Was vom Gerät übernommen wird:** Produktname (falls im Dialog kein Name eingetragen ist), Hersteller (falls im Dialog „Universal Matter“ steht),
  aktueller An/Aus-Zustand und aktuelle Helligkeit. Dazu wurde in `src/components/modals/AddDeviceModal.tsx` der automatische Name
  „Universal Matter Matter“ entfernt, sonst hätte der Produktname nie gegriffen. Übernommen wird er in `commissionMatter()` in `src/store/useOSStore.tsx`.

### Befehle (`sendMatterDeviceCommand` / `sendMatterDoorCommand` in `src/services/matterService.ts`)
Aufgerufen aus `src/services/deviceController.ts`, sobald die Controller-Adresse mit `ws` beginnt. Alle Befehle laufen als `device_command`
an den Endpoint, der den passenden Cluster hat:

| Aktion in der App | Matter-Cluster | Befehl |
|---|---|---|
| Ein / Aus | OnOff (6) | `On` / `Off` |
| Helligkeit | LevelControl (8) | `MoveToLevelWithOnOff` (0–254, schaltet mit ein) |
| Farbe | ColorControl (768) | `MoveToHueAndSaturation` (Ein-Befehl kommt vorher) |
| Farbtemperatur | ColorControl (768) | `MoveToColorTemperature` (Mired) |
| Rollo-Position | WindowCovering (258) | `GoToLiftPercentage`. Achtung: In Matter ist 0 % = offen, in der App 100 = offen, wird umgerechnet. Ein/Aus bei Rollos = ganz auf/zu |
| Heizung Zieltemperatur | Thermostat (513) | `write_attribute` auf OccupiedHeatingSetpoint (in 1/100 °C) |
| Tür verriegeln | DoorLock (257) | `LockDoor` |
| Tür entriegeln | DoorLock (257) | `UnboltDoor`, wenn das Schloss „Unbolting“ kann (FeatureMap Bit 12), sonst `UnlockDoor` |
| Tür öffnen (Falle ziehen) | DoorLock (257) | `UnlockDoor` |

- Schloss-Befehle laufen mit `timed_request_timeout_ms: 10000`, weil Matter das für Schlösser vorschreibt.
- Fehlermeldungen kommen verständlich zurück, z. B. „Gerät unterstützt kein Thermostat“, „Gerät ist laut Matter-Server offline“,
  „Matter-Server unter … nicht erreichbar“ oder der Fehlertext des Servers. Sie erscheinen wie alle anderen Fehler an der Karte.
- Geräte aus dem Demo-Modus (Node-ID `demo-…`) liefern außerhalb des Demo-Modus „Keine gültige Matter-Node-ID (Gerät neu koppeln)“.

### Einstellungen
`src/components/pages/SettingsPage.tsx`: Unter der Controller-Adresse gibt es jetzt **„Verbindung testen“**. Angezeigt werden
SDK-Version und Schema, ob Bluetooth an ist und ob WLAN-/Thread-Daten gesetzt sind. Fehlt Bluetooth, steht dort,
dass nur Geräte gekoppelt werden können, die schon im Netzwerk sind.

### Wie ich getestet habe
Ohne echte Matter-Hardware, mit einem kleinen nachgebauten Server, der das WebSocket-Protokoll des python-matter-servers nachspielt
(eine simulierte Lampe und ein simuliertes Nuki-Schloss). Der Nachbau ist nicht Teil des Repos.
- „Verbindung testen“ zeigt die Server-Infos an.
- Lampe per QR-Code gekoppelt: Name „Eve Light Strip“, Hersteller und Aus-Zustand wurden vom Gerät übernommen. Ein, Farbe und Helligkeit kamen als `On`, `MoveToHueAndSaturation` und `MoveToLevelWithOnOff` an Endpoint 1 an.
- Schloss per Zahlencode gekoppelt: Entriegeln kam als `UnboltDoor`, Verriegeln als `LockDoor`, beide mit Zeitlimit.
- Seite neu geladen: Die App verbindet sich neu, holt die Geräte-Infos per `get_node` und schaltet dann.
- Server gestoppt: Schalter springt zurück, Karte zeigt „Matter-Server unter ws://localhost:5580/ws nicht erreichbar“.
- `npm run build` ohne Fehler.

**Noch nicht mit echter Hardware getestet.** Feldnamen und Befehle folgen der Doku bzw. dem Code des python-matter-servers.
Beim ersten echten Gerät lohnt sich ein Blick in dessen Log.

### Noch offen
- **Live-Status:** Die App fragt den Zustand der Geräte nur beim Koppeln ab. Schaltet jemand die Lampe per Wandschalter oder anderer App,
  merkt SmartHomeOS das noch nicht. Der Server kann dafür Ereignisse schicken (`start_listening`), das ist der nächste sinnvolle Schritt. → **Erledigt**, siehe Eintrag „Matter: Live-Status“ oben.
- **WLAN-/Thread-Zugangsdaten** an den Server übergeben (`set_wifi_credentials` / `set_thread_dataset`), damit er neue Geräte per Bluetooth koppeln kann.
  Bis dahin entweder einmalig über die Server-Oberfläche oder Home Assistant setzen, oder Geräte „teilen“ statt neu koppeln.

---

## 2026-12-17 · Demo-Modus, ehrliche Rückmeldungen, echte Matter-Codes, abgeschotteter Browser

### Worum es geht
Bisher meldete die App an vielen Stellen „hat geklappt“, obwohl gar nichts gesendet wurde. Beispiele: ein Türschloss ohne IP,
ein Matter-Gerät ohne Controller oder WiZ/Govee auf Android. Die Oberfläche zeigte dann „entriegelt“ oder „an“,
die echte Tür bzw. Lampe hat sich aber nicht bewegt. Bei Türschlössern ist das gefährlich.

Jetzt gilt:
- **Normalbetrieb:** Die Oberfläche zeigt nur, was wirklich passiert ist. Schlägt ein Befehl fehl, erscheint eine Fehlermeldung am Gerät bzw. an der Tür.
- **Demo-Modus (neu):** Alles wird nur in der Oberfläche simuliert, es geht nichts an echte Geräte raus. Gedacht zum Vorführen und zum Testen ohne Hardware.

### Demo-Modus
| Was | Wo |
|---|---|
| Neue Einstellung `demoMode` (Standard: aus) | `src/types/os.ts` (`OSSettings`), `src/store/useOSStore.tsx` (`DEFAULT_SETTINGS`) |
| Schalter „Demo-Modus“ unter Einstellungen → *Matter, Hue & PIN* | `src/components/pages/SettingsPage.tsx` |
| Gelbes **DEMO**-Badge in der Statusleiste, solange der Modus an ist (Klick öffnet die Einstellungen) | `src/components/shell/StatusBar.tsx` |

Im Demo-Modus werden Gerätebefehle, Türaktionen und die Matter-Kopplung nicht gesendet. Gekoppelte Demo-Geräte bekommen eine Node-ID `demo-…`.

### Ehrliche Rückmeldungen bei Geräten und Türen
**`src/services/deviceController.ts`**
- Am Ende von `dispatchDeviceCommand` und `dispatchDoorCommand` stand `return { ok: true }`. Jetzt kommt dort `ok: false` mit der Meldung „Keine Steuerung eingerichtet (IP, Token oder URL fehlt)“.
- Hue ohne verbundene Bridge: Fehler „Hue Bridge nicht verbunden“ statt still nichts zu tun.
- Matter ohne Controller-URL: Fehler „Kein Matter-Controller eingestellt“ (bei Geräten und Türen).
- HTTP-Geräte/-Türen ohne passende URL: Fehler statt Erfolg.
- Govee: Die drei UDP-Befehle (an/aus, Helligkeit, Farbe) werden jetzt ausgewertet, vorher wurde das Ergebnis ignoriert.
- Bluetooth-Ergebnisse werden in dasselbe Format `{ ok, error }` übersetzt.
- Hilfsfunktion `matterBase()` ersetzt die zwei Kopien der URL-Umwandlung `ws://… → http://…` (Geräte und Türen).

**`src/services/nativeBridge.ts`**
- `sendUdpCommand` meldete außerhalb der Desktop-App (Browser, Android) immer Erfolg. Jetzt: „UDP-Steuerung (WiZ, Govee) geht nur in der Desktop-App“.
- `writeBlePayload` meldete außerhalb von Android immer Erfolg. Jetzt: „Bluetooth-Befehle gehen bisher nur auf Android“.
- `httpRequest` liefert verständliche Fehler: „Nicht erreichbar“, „Zeitüberschreitung – Gerät antwortet nicht“ oder „Gerät meldet HTTP 401“ usw. Vorher kamen englische Browser-Meldungen wie „Failed to fetch“ oder bei HTTP-Fehlern gar kein Text.

**`electron/main.cjs`** (`http:request`): dieselben verständlichen Fehlermeldungen wie oben.

**`src/store/useOSStore.tsx`**
- Neue Funktion `sendDeviceCommand()`: Alle Gerätebefehle (Schalten, Helligkeit, Farbe, Temperatur, Rollo, Moods) laufen darüber.
  - Demo-Modus: nichts senden.
  - Erfolg: alten Fehler am Gerät entfernen.
  - Fehler: `lastError` am Gerät setzen. Beim **An/Aus-Schalter springt der Schalter zurück**, damit die Oberfläche nicht „an“ zeigt, wenn die Lampe aus ist. Bei Schiebereglern bleibt der Wert stehen und nur der Fehler wird angezeigt, sonst würde der Regler beim Ziehen hin- und herspringen.
- `triggerDoorAction()`: Der Türzustand ändert sich nur noch, wenn der Befehl wirklich angekommen ist (oder im Demo-Modus). Bei einem Fehler bleibt der Zustand, und `lastError` wird an der Tür gesetzt. Die Funktion gibt jetzt `{ ok, error }` zurück statt nichts.
- `activateMood()`: Die Gerätebefehle wurden vorher *innerhalb* von `setDevices(...)` als Nebeneffekt gesendet. In React kann das doppelt passieren (Strict Mode). Jetzt werden sie danach gesendet.

**Anzeige der Fehler**
- `src/types/os.ts`: `SmartDoor` hat jetzt ein Feld `lastError` (Geräte hatten das schon).
- `src/components/pages/DoorsPage.tsx` und `src/components/pages/HomePage.tsx` (Haustür-Karte): rote Box „Befehl fehlgeschlagen: …“.
- Geräte zeigen ihren Fehler wie bisher unten auf der Karte in `DevicesPage.tsx`.

### Matter: Codes werden jetzt wirklich ausgelesen
**`src/services/matterService.ts`**
- `parseMatterCode()` ist neu geschrieben nach der Matter-Spezifikation (Kap. 5.1 „Onboarding Payload“):
  - **QR-Inhalt `MT:…`**: Base38-Dekodierung, daraus Version, Vendor-ID, Product-ID, Discriminator (12 Bit) und Passcode. Vorher wurden Discriminator und PIN aus einem Hash des Textes **geraten**.
  - **Zahlencode (11 oder 21 Stellen)**: richtige Bit-Aufteilung, Prüfung der **Verhoeff-Prüfziffer** (letzte Stelle), bei 21 Stellen auch Vendor- und Product-ID. Vorher wurde jede 11-stellige Zahl als gültig angenommen, und die „PIN“ waren einfach die Ziffern 4–11.
  - Ungültige Passcodes laut Spezifikation (00000000, 11111111, 12345678 …) werden abgelehnt.
  - Neues Feld `error` mit einer verständlichen Begründung, z. B. „Prüfziffer stimmt nicht“.
  - Getestet mit den offiziellen Beispielcodes `MT:-24J0AFN00KA0648G00` und `3497-011-2332` (Passcode 20202021, Discriminator 3840 bzw. 15, Vendor 0xFFF1).
- `commissionMatterDevice()`:
  - Ungültiger Code → Abbruch mit Begründung.
  - Kein Controller eingestellt oder nicht erreichbar → **Fehler**. Vorher wurde das Gerät trotzdem als „verknüpft“ angelegt.
  - Die **Node-ID kommt jetzt vom Controller** (`nodeId` oder `node_id` in der Antwort). Vorher wurde sie lokal erfunden (`matter-<zeit>`), also konnte man das Gerät danach gar nicht ansprechen.
  - Timeout von 2,5 s auf 120 s erhöht, weil echtes Koppeln (Thread, Zertifikatsprüfung) oft 30–90 s dauert.

**`src/components/modals/AddDeviceModal.tsx`**
- Unter dem Code-Feld steht bei ungültigem Code jetzt der Grund statt „Code erkannt (Bridge-Pairing)“.
- Die Statusmeldung nach dem Koppeln ist rot bei Fehler, grün bei Erfolg (vorher immer grün).

> ⚠️ **Wichtig zum Matter-Controller:** Die App erwartet unter der eingestellten URL eine **HTTP-API** mit
> `POST /api/commission`, `POST /api/command` und `POST /api/lock`. Der übliche `python-matter-server`
> (Standard `ws://localhost:5580/ws`) spricht aber **WebSocket**, nicht diese HTTP-Endpunkte. Für echtes Matter
> braucht ihr also noch eine kleine Brücke (HTTP → WebSocket), oder die App müsste direkt WebSocket sprechen.
> Das ist noch offen. → **Erledigt**, siehe Eintrag „Matter: direkte Anbindung an den python-matter-server“ oben.

### Desktop-App (Electron): eingebauter Browser abgeschottet
**`electron/main.cjs`**

Vorher liefen fremde Webseiten im Browser-Tab mit `sandbox: false` und Popups in derselben App, die auch WLAN-Zugang,
Shell-Befehle (PowerShell/netsh) und einen HTTP-Proxy ins Heimnetz anbietet. Jetzt:
- **Hauptfenster** mit `sandbox: true`. Das Preload-Skript nutzt nur `contextBridge`/`ipcRenderer` und funktioniert damit weiter.
- **Jede `<webview>`** wird beim Anhängen erzwungen abgeschottet: kein Preload, Sandbox an, kein Node, eigene Session
  `persist:smarthomeos-browser` (Cookies und Cache getrennt von der App). Nur `http(s)`-Adressen sind erlaubt.
- **Popups** aus Webseiten öffnen sich im selben Browser-Tab statt als neues Electron-Fenster.
- **Berechtigungen** (Kamera, Mikrofon, Standort, Benachrichtigungen …) werden für Webseiten im Browser-Tab abgelehnt, nur Vollbild ist erlaubt.
- **IPC-Absicherung:** Alle System-Funktionen (`wifi:*`, `http:request`, `udp:send`, `storage:*` …) laufen über einen
  Wrapper `handle()`. Der nimmt nur Aufrufe vom Hauptfenster (oberster Frame) an.
- Das Hauptfenster kann nicht mehr auf fremde Seiten wegnavigieren. Externe Links (`window.open`) gehen in den normalen Standardbrowser.

Getestet: Die App startet mit Sandbox ohne Fehler. Electron warnt beim Start über eine fehlende Content-Security-Policy. Die Warnung gab es schon vorher, sie ist noch offen.

### Wie ich getestet habe
- `npm run build` (Typecheck und Vite-Build): ohne Fehler.
- Im Browser (Vite-Dev-Server):
  - Demo-Modus an: Matter-Lampe per QR-Code und Haustür per Zahlencode angelegt, Tür entriegelt. Alles klappt, DEMO-Badge sichtbar.
  - Demo-Modus aus, ohne laufenden Controller: Tür verriegeln → bleibt „Entriegelt“ mit „Befehl fehlgeschlagen: Nicht erreichbar“. Lampe ausschalten → Schalter springt zurück, Karte zeigt „Nicht erreichbar“. Matter koppeln → rote Meldung „Matter-Controller … nicht erreichbar“, es wird kein Gerät angelegt.
  - Code mit falscher Prüfziffer → „Prüfziffer stimmt nicht“.
- Electron: App kurz gestartet, keine Fehler im Hauptprozess.

---

## 2026-12-17 · Hintergrund: echte Wolken, Mond und Sonne ohne Überlappung
Commit `b931ce7`, Datei `src/components/background/AtmosphericBackground.tsx`

- **Wolken:** Vorher war jede Wolke ein einziger verschwommener Oval-Fleck. Jetzt baut `makeCloudSprite()` jede Wolke einmal aus
  vielen weichen „Puffs“ zusammen (Mitte höher, Ränder flacher, ausfransende Enden) und speichert sie als Bild. Die Wolke hat eine
  weich abgeschnittene, flache Unterseite und ist oben hell, unten dunkler schattiert.
  - Farbe je nach Tageszeit (`CLOUD_TINTS`): nachts bläulich, tags weiß, Sonnenauf- und -untergang rosa/orange.
  - Zwei Tiefenebenen: hinten klein, blass und langsam, vorne größer und deutlicher.
  - Anzahl (3–9) und Deckkraft richten sich nach der echten Bewölkung (`weather.cloudCover`).
- **Mond:** Die Mondscheibe lag in der Oberfläche fest oben rechts und damit über Überschriften, Filtern und Karten.
  Auf Home gab es dadurch zwei Monde neben der Mondphasen-Karte. Jetzt gibt es in der Oberfläche nur noch das Mondlicht
  aus der Ecke oben rechts, die Scheibe nur noch im Always-On-Display (dort ist der Inhalt mittig).
- **Sonne:** Gleiche Lösung wie beim Mond. Scheibe nur im AOD, in der Oberfläche nur das Licht aus der Ecke
  (tags oben rechts, Sonnenaufgang unten rechts, Sonnenuntergang unten links).
