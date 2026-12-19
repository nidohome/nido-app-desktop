$ErrorActionPreference = "Stop"

function Resolve-AdbPath {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @()
    if ($env:ANDROID_HOME) { $candidates += (Join-Path $env:ANDROID_HOME "platform-tools\adb.exe") }
    if ($env:ANDROID_SDK_ROOT) { $candidates += (Join-Path $env:ANDROID_SDK_ROOT "platform-tools\adb.exe") }
    if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe") }
    $candidates += "C:\Android\platform-tools\adb.exe"
    $candidates += "C:\platform-tools\adb.exe"
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

$adb = Resolve-AdbPath
if (-not $adb) {
    Write-Host "ADB nicht gefunden. Bitte Android Platform Tools installieren." -ForegroundColor Red
    exit 1
}

$rootDir = Split-Path -Parent $PSScriptRoot
$apkPath = Join-Path $rootDir "android\app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path $apkPath)) {
    $apkRelease = Join-Path $rootDir "android\app\build\outputs\apk\release\app-release.apk"
    if (Test-Path $apkRelease) {
        $apkPath = $apkRelease
    }
}

Write-Host "=== Nido Tablet Installer ===" -ForegroundColor Cyan
Write-Host "ADB: $adb"
& $adb devices

Write-Host ""
Write-Host "[1] Nido auf Tablet installieren & als Standard-OS priorisieren"
Write-Host "[2] Nido deaktivieren (Installer bleibt erhalten)"
Write-Host "[3] Nido komplett vom Tablet entfernen"
Write-Host "[4] Tablet fest sperren (Wand-Modus ohne Ausweg, nur ohne Google-Konto auf dem Tablet)"
Write-Host "[0] Beenden"
$choice = Read-Host "Auswahl"

switch ($choice) {
    "1" {
        if (-not (Test-Path $apkPath)) {
            Write-Host "Keine APK gefunden unter: $apkPath" -ForegroundColor Yellow
            exit 1
        }
        & $adb install -r -d $apkPath
        $perms = @(
            "android.permission.ACCESS_FINE_LOCATION",
            "android.permission.ACCESS_COARSE_LOCATION",
            "android.permission.BLUETOOTH_SCAN",
            "android.permission.BLUETOOTH_CONNECT"
        )
        foreach ($p in $perms) {
            & $adb shell pm grant io.nidohome.app $p 2>$null
        }
        & $adb shell pm enable io.nidohome.app/.MainActivity
        & $adb shell cmd package set-home-activity io.nidohome.app/.MainActivity 2>$null
        & $adb shell am start -n io.nidohome.app/.MainActivity
        Write-Host "Nido wurde installiert und gestartet." -ForegroundColor Green
    }
    "2" {
        & $adb shell pm disable-user --user 0 io.nidohome.app/.MainActivity
        & $adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME
        Write-Host "Nido OS deaktiviert. Der Installer bleibt auf dem Tablet." -ForegroundColor Yellow
    }
    "3" {
        & $adb uninstall io.nidohome.app
        Write-Host "Nido wurde vollstaendig entfernt." -ForegroundColor Green
    }
    "4" {
        & $adb shell dpm set-device-owner io.nidohome.app/.NidoAdminReceiver
        if ($LASTEXITCODE -eq 0) {
            Write-Host "Fertig. Aufheben kannst du das in der App Nido Installer." -ForegroundColor Green
        } else {
            Write-Host "Nicht moeglich. Entferne alle Konten vom Tablet (Einstellungen, Konten) und versuche es noch einmal." -ForegroundColor Yellow
        }
    }
    default {
        exit 0
    }
}
