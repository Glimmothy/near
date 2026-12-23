# NEAR

Macro and input tool for Windows, built with Electron.

- **Bindings**: assign key and mouse sequences to keyboard, mouse or controller buttons
- **Fortnite**: configurable build and edit presets
- **Near speed / Mouse**: live report rates, sampling and repeat-filter settings
- **Optimizer**: Fortnite graphics profiles and Windows gaming settings, backed up before each change
- **Ping**: latency, jitter and loss to the AWS regions Fortnite uses
- **Launch**: finds installed Steam, Epic Games, GOG, Ubisoft Connect and Xbox games, starts them, and can boost any game that is already open. Add EA and other games by choosing their `.exe` file

`F9` pauses all macros (you can change the key). `F10` stops everything.

> Epic Games' rules restrict macros and automated input. Using the presets online can get an account banned.

## Download

1. Download **[NEAR-1.9.1.exe](https://github.com/Glimmothy/near/releases/download/v1.9.1/NEAR-1.9.1.exe)** (107 MB, Windows 10 or 11, x64).
2. Open the file. It is portable, so there is nothing to install.
3. The app is not code-signed, so Windows SmartScreen may show a warning. If you trust this download, choose **More info**, then **Run anyway**.

To check the file first, run this in PowerShell from your Downloads folder:

```powershell
Get-FileHash .\NEAR-1.9.1.exe
```

The SHA256 should be `9be7d37946bbff4ba5fd3ac737519f74ae7732bfdff028a637f4e261539a24a9`.

All versions are on the [Releases page](https://github.com/Glimmothy/near/releases).

## Run from source

Requires Windows 10 or 11 (x64) and Node.js 22 or newer.

```bash
npm install
npm start
```

## Test

```bash
npm test
```

## Build

```bash
npm run build
```

The portable app is written to `dist/`. It is not code-signed, so Windows SmartScreen may warn on first start.

## Preview the interface without Windows

`renderer/mock.js` supplies sample data when the page is opened in a normal browser. Run `npx http-server .` and open `/renderer/index.html`.

## Privacy

NEAR has no accounts, telemetry or API keys. Settings stay in `near-config.json` in the app's user data folder. The Ping page connects to public AWS endpoints and pings `1.1.1.1` and your router.

Controllers are read through XInput. PlayStation controllers need Steam Input, DS4Windows or DSX.
