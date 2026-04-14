# EVGA CLC SignalRGB Plugin

SignalRGB plugin for EVGA CLC liquid coolers (Asetek 690LC platform).

Supports EVGA CLC 120, 240, 280, and 360 models.

## Features

- **Canvas mode** — SignalRGB controls the pump logo LED color
- **Fixed color** — set a static color
- **Fading** — fade between two colors (hardware-driven)
- **Blinking** — blink a single color (hardware-driven)
- **Rainbow** — built-in rainbow cycle at 6 speed levels (hardware-driven)
- **Color calibration** — compensates for warm phosphor bias in the pump LED (default: R 20%, G 20%, B 100%)
- **Status logging** — liquid temp, fan RPM, and pump RPM logged on connect

## Installation

### Prerequisites

The cooler must use the **WinUSB** driver (not the stock Asetek CCVI driver). Install it via [Zadig](https://zadig.akeo.ie/):

1. Open Zadig
2. Select "690LC" from the device list
3. Set the target driver to **WinUSB**
4. Click "Replace Driver"

### Plugin install

1. Copy `EVGA_CLC_280.js` to your SignalRGB plugins folder:
   ```
   %USERPROFILE%\Documents\WhirlwindFX\Plugins\
   ```
2. Restart SignalRGB
3. The EVGA CLC should appear in your device list

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| Lighting Mode | Canvas | Canvas, Forced, Fading, Blinking, Rainbow |
| Primary Color | #009bde | Color for Fixed/Fading/Blinking modes |
| Secondary Color | #de0000 | Second color for Fading mode |
| Effect Speed | 3 | Speed for Fading/Blinking (1-6), Rainbow (1-6) |
| Shutdown Color | #000000 | Color when SignalRGB exits (black = off) |
| Enable Calibration | On | Apply color calibration to compensate LED phosphor |
| R/G/B Calibration | 20/20/100 | Per-channel scale percentage |

## Protocol

USB VID `0x2433` / PID `0xB200` — Asetek 690LC over Silicon Labs USBXpress (bulk endpoints `0x02`/`0x82`).

Full protocol documentation: [OpenRGB EVGA CLC driver](https://github.com/UltronOfSpace/openrgb-evga-clc)

## Conflicts

This plugin conflicts with **OpenRGB** and **liquidctl**. Close those applications before using this plugin.

## License

MIT
