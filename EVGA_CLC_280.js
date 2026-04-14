export function Name() { return "EVGA CLC 280"; }
export function VendorId() { return 0x2433; }
export function ProductId() { return 0xB200; }
export function Publisher() { return "UltronOfSpace"; }
export function Documentation() { return "troubleshooting/evga"; }
export function Type() { return "rawusb"; }
export function Size() { return [1, 1]; }
export function DefaultPosition() { return [120, 120]; }
export function DefaultScale() { return 8.0; }

export function ControllableParameters() {
    return [
        {
            "property": "LightingMode",
            "label": "Lighting Mode",
            "type": "combobox",
            "values": ["Canvas", "Forced", "Fading", "Blinking", "Rainbow"],
            "default": "Canvas"
        },
        {
            "property": "forcedColor",
            "label": "Primary Color",
            "min": "0",
            "max": "360",
            "type": "color",
            "default": "009bde"
        },
        {
            "property": "secondaryColor",
            "label": "Secondary Color (Fading)",
            "min": "0",
            "max": "360",
            "type": "color",
            "default": "de0000"
        },
        {
            "property": "effectSpeed",
            "label": "Effect Speed",
            "type": "number",
            "min": "1",
            "max": "6",
            "step": "1",
            "default": "3"
        },
        {
            "property": "shutdownColor",
            "label": "Shutdown Color",
            "min": "0",
            "max": "360",
            "type": "color",
            "default": "000000"
        },
        {
            "property": "enableCalibration",
            "label": "Enable Color Calibration",
            "type": "boolean",
            "default": "1"
        },
        {
            "property": "calR",
            "label": "Red Calibration %",
            "type": "number",
            "min": "0",
            "max": "100",
            "step": "5",
            "default": "20"
        },
        {
            "property": "calG",
            "label": "Green Calibration %",
            "type": "number",
            "min": "0",
            "max": "100",
            "step": "5",
            "default": "20"
        },
        {
            "property": "calB",
            "label": "Blue Calibration %",
            "type": "number",
            "min": "0",
            "max": "100",
            "step": "5",
            "default": "100"
        }
    ];
}

export function LedNames() { return ["Pump Logo"]; }
export function LedPositions() { return [[0, 0]]; }

export function ConflictingProcesses() {
    return ["OpenRGB.exe", "liquidctl.exe"];
}

export function ImageUrl() {
    return "https://images.evga.com/products/gallery/png/400-HY-CL28-V1_LG_1.png";
}

/* ── USB constants ── */
const EP_OUT = 0x02;
const EP_IN  = 0x82;
const TIMEOUT = 1000;

/* ── USBXpress control transfer helpers ── */

function usbxpressInit() {
    // Open device
    device.control_transfer(0x40, 0x00, 0xFFFF, 0x0000, [], 0, TIMEOUT);
    // Enable clear-to-send
    device.control_transfer(0x40, 0x02, 0x0002, 0x0000, [], 0, TIMEOUT);
}

function flushBuffers() {
    device.control_transfer(0x40, 0x02, 0x0001, 0x0000, [], 0, TIMEOUT);
}

/* ── Bulk transfer helpers ── */

function bulkWrite(data) {
    device.bulk_transfer(EP_OUT, data, data.length, TIMEOUT);
}

function bulkRead() {
    return device.bulk_transfer(EP_IN, [], 32, TIMEOUT);
}

function sendCommand(data) {
    flushBuffers();
    bulkWrite(data);
    return bulkRead();
}

/* ── Color calibration ── */

function calibrate(value, scale) {
    if (scale >= 100) {
        return value;
    }
    return Math.min(Math.round((value * scale) / 100), 255);
}

function applyCalibration(r, g, b) {
    if (!enableCalibration) {
        return [r, g, b];
    }
    return [
        calibrate(r, calR),
        calibrate(g, calG),
        calibrate(b, calB)
    ];
}

/* ── Protocol commands ── */

function sendConfigPacket(r1, g1, b1, r2, g2, b2, interval1, interval2, notBlackout, fading, blinking) {
    var packet = [
        0x10,                       // Command: runtime config
        r1, g1, b1,                 // Primary color
        r2, g2, b2,                 // Secondary color (fading)
        0xFF, 0x00, 0x00,           // Alert color (red)
        0x2D,                       // Alert temp threshold (45C)
        interval1,                  // Interval 1 (fading/blinking speed)
        interval2,                  // Interval 2
        notBlackout ? 0x01 : 0x00,  // LED on
        fading      ? 0x01 : 0x00,  // Fading mode
        blinking    ? 0x01 : 0x00,  // Blinking mode
        0x00,                       // Alert disabled
        0x00,                       // Unknown
        0x01                        // Unknown
    ];
    sendCommand(packet);
}

function sendRainbowSpeed(speed) {
    sendCommand([0x23, speed]);
}

function setFixed(r, g, b) {
    var cal = applyCalibration(r, g, b);
    sendConfigPacket(cal[0], cal[1], cal[2], 0, 0, 0, 0, 0, true, false, false);
    sendRainbowSpeed(0);
}

function setFading(r1, g1, b1, r2, g2, b2, speed) {
    var cal1 = applyCalibration(r1, g1, b1);
    var cal2 = applyCalibration(r2, g2, b2);
    sendConfigPacket(cal1[0], cal1[1], cal1[2], cal2[0], cal2[1], cal2[2], speed, 0, true, true, false);
    sendRainbowSpeed(0);
}

function setBlinking(r, g, b, speed) {
    var cal = applyCalibration(r, g, b);
    sendConfigPacket(cal[0], cal[1], cal[2], 0, 0, 0, speed, speed, true, false, true);
    sendRainbowSpeed(0);
}

function setRainbow(speed) {
    sendConfigPacket(0, 0, 0, 0, 0, 0, 0, 0, true, false, false);
    sendRainbowSpeed(Math.min(Math.max(speed, 1), 6));
}

function setOff() {
    sendConfigPacket(0, 0, 0, 0, 0, 0, 0, 0, false, false, false);
    sendRainbowSpeed(0);
}

function readStatus() {
    var response = sendCommand([0x14, 0x00, 0x00, 0x00]);
    if (response.length >= 27) {
        var fanRPM  = (response[0] << 8) | response[1];
        var pumpRPM = (response[8] << 8) | response[9];
        var tempInt = response[10];
        var tempFrac = response[14];
        var temp = tempInt + (tempFrac / 10);
        device.log("EVGA CLC Status - Liquid: " + temp + "C | Fan: " + fanRPM + " RPM | Pump: " + pumpRPM + " RPM");
    }
}

/* ── Hex color string to RGB ── */

function hexToRgb(hex) {
    var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) {
        return [0, 0, 0];
    }
    return [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16)
    ];
}

/* ── SignalRGB lifecycle ── */

export function Initialize() {
    usbxpressInit();
    readStatus();
}

export function Render() {
    switch (LightingMode) {
        case "Canvas": {
            var color = device.color(0, 0);
            setFixed(color[0], color[1], color[2]);
            break;
        }
        case "Forced": {
            var rgb = hexToRgb(forcedColor);
            setFixed(rgb[0], rgb[1], rgb[2]);
            break;
        }
        case "Fading": {
            var c1 = hexToRgb(forcedColor);
            var c2 = hexToRgb(secondaryColor);
            setFading(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], effectSpeed);
            break;
        }
        case "Blinking": {
            var cb = hexToRgb(forcedColor);
            setBlinking(cb[0], cb[1], cb[2], effectSpeed);
            break;
        }
        case "Rainbow": {
            setRainbow(effectSpeed);
            break;
        }
    }

    device.pause(50);
}

export function Shutdown(SystemSuspending) {
    if (SystemSuspending) {
        setOff();
    } else {
        var rgb = hexToRgb(shutdownColor);
        if (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) {
            setOff();
        } else {
            setFixed(rgb[0], rgb[1], rgb[2]);
        }
    }
}

export function Validate(endpoint) {
    return endpoint.interface === -1 || endpoint.interface === 0;
}
