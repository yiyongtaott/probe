# UltraLightProbe for Windows

A native Win32 activity reporter implemented in [UltraLightProbe.c](UltraLightProbe.c). It captures foreground-window sessions and device status, then posts them to the API in [blog-wrangler](../blog-wrangler/README.md). This is the reference reporter for session behavior shared with the [Flutter client](../flutter/README.md).

## Build and run

Requires Windows and Visual Studio C++ build tools with the Windows SDK. [build.bat](build.bat) locates `vcvars64.bat` using the configured local installation, sibling installations, or `vswhere`. Run from this directory:

```powershell
.\build.bat
.\build.bat desktop
.\build.bat debug
```

Outputs are `bin/probe.exe`, `bin/probe-desktop.exe`, and `bin/probe-console.exe`, respectively. Set `$env:NOPAUSE = '1'` for unattended builds. The script uses MSVC optimization, a static runtime, and WinHTTP/IP Helper/WLAN/Win32 libraries. `build.bat phone` changes the output name to `probe-phone.exe`; it remains a Windows executable.

```powershell
.\bin\probe-console.exe --device notebook
```

The device ID comes from `--device <id>`, otherwise the last hyphen suffix of the executable name, otherwise `notebook`. For example, `probe-desktop.exe` reports as `desktop`. A per-device named mutex prevents duplicate instances. A debug build's `probe-console.exe` filename implies `console`, so pass an explicit device ID when testing.

## Reporting behavior

| Mechanism | Source configuration |
| --- | --- |
| Foreground changes | `SetWinEventHook` events |
| Housekeeping | 120 seconds |
| Same-window checkpoint | 30 minutes |
| Active-user keepalive | 240 seconds |
| LAN/Wi-Fi/battery cache | 5 minutes |
| Offline ring buffer | 128 entries, up to 2,048 bytes per entry |
| Retry batch | Up to 20 sessions per request |

The source includes idle and lock handling. Keepalive refreshes the live device without adding a history session. Failed sessions enter a bounded in-memory ring buffer; the oldest entry is dropped when full. This queue does not survive process exit.

The configured destination is HTTPS on `flandretiamat.dpdns.org:443`, at `POST /api/report/{device_id}`. There is no automatic alternate-host selection. See the [Worker report contract](../blog-wrangler/docs/DEVELOPMENT.md#report-contract) before changing payloads.

## Change and verify

Keep event handling, session boundaries, title handling, idle/lock transitions, checkpoints, and retry behavior consistent. Avoid reporting a keepalive as activity history or counting offline retries twice.

Build the affected mode and use the console reporter to check window switches, same-window title changes, lock/unlock, and network recovery. Run against a deliberate test device ID: a running probe writes to the configured server. Inspect dashboard history for session order, durations, and duplicates. Build success alone does not verify network ingestion.

Root-level `probe.exe` and `probe-desktop.exe` are existing binary artifacts. Builds write to `c/bin/`; do not assume root copies match the source or replace them automatically.
