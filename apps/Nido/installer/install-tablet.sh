#!/usr/bin/env bash
set -e

resolve_adb() {
  if command -v adb >/dev/null 2>&1; then
    command -v adb
    return
  fi
  for p in \
    "${ANDROID_HOME:-}/platform-tools/adb" \
    "${ANDROID_SDK_ROOT:-}/platform-tools/adb" \
    "$HOME/Library/Android/sdk/platform-tools/adb" \
    "$HOME/Android/Sdk/platform-tools/adb" \
    "/opt/homebrew/bin/adb" \
    "/usr/local/bin/adb"
  do
    if [ -x "$p" ]; then
      echo "$p"
      return
    fi
  done
}

ADB_BIN="$(resolve_adb || true)"
if [ -z "$ADB_BIN" ]; then
  echo "ADB nicht gefunden. Bitte Android Platform Tools installieren."
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APK_PATH="$ROOT_DIR/android/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -f "$APK_PATH" ] && [ -f "$ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk" ]; then
  APK_PATH="$ROOT_DIR/android/app/build/outputs/apk/release/app-release.apk"
fi

echo "=== Nido Tablet Installer ==="
echo "ADB: $ADB_BIN"
"$ADB_BIN" devices
echo ""
echo "[1] Nido auf Tablet installieren & als Standard-OS priorisieren"
echo "[2] Nido deaktivieren (Installer bleibt erhalten)"
echo "[3] Nido komplett vom Tablet entfernen"
echo "[4] Tablet fest sperren (Wand-Modus ohne Ausweg, nur ohne Google-Konto auf dem Tablet)"
echo "[0] Beenden"
read -r -p "Auswahl: " CHOICE

case "$CHOICE" in
  1)
    if [ ! -f "$APK_PATH" ]; then
      echo "Keine APK gefunden unter: $APK_PATH"
      exit 1
    fi
    "$ADB_BIN" install -r -d "$APK_PATH"
    for PERM in \
      android.permission.ACCESS_FINE_LOCATION \
      android.permission.ACCESS_COARSE_LOCATION \
      android.permission.BLUETOOTH_SCAN \
      android.permission.BLUETOOTH_CONNECT
    do
      "$ADB_BIN" shell pm grant io.nidohome.app "$PERM" >/dev/null 2>&1 || true
    done
    "$ADB_BIN" shell pm enable io.nidohome.app/.MainActivity
    "$ADB_BIN" shell cmd package set-home-activity io.nidohome.app/.MainActivity >/dev/null 2>&1 || true
    "$ADB_BIN" shell am start -n io.nidohome.app/.MainActivity
    echo "Nido wurde installiert und gestartet."
    ;;
  2)
    "$ADB_BIN" shell pm disable-user --user 0 io.nidohome.app/.MainActivity
    "$ADB_BIN" shell am start -a android.intent.action.MAIN -c android.intent.category.HOME
    echo "Nido OS deaktiviert. Der Installer bleibt auf dem Tablet."
    ;;
  3)
    "$ADB_BIN" uninstall io.nidohome.app
    echo "Nido wurde vollstaendig entfernt."
    ;;
  4)
    if "$ADB_BIN" shell dpm set-device-owner io.nidohome.app/.NidoAdminReceiver; then
      echo "Fertig. Aufheben kannst du das in der App Nido Installer."
    else
      echo "Nicht moeglich. Entferne alle Konten vom Tablet (Einstellungen, Konten) und versuche es noch einmal."
    fi
    ;;
  *)
    exit 0
    ;;
esac
