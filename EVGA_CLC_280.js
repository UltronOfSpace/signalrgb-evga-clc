export function Name() { return "EVGA CLC 280"; }
export function VendorId() { return 0x2433; }
export function ProductId() { return 0xB200; }
export function Publisher() { return "UltronOfSpace"; }
export function Documentation() { return "troubleshooting/evga"; }
export function Type() { return "rawusb"; }
export function Size() { return [1, 1]; }
export function DefaultPosition() { return [120, 120]; }
export function DefaultScale() { return 8.0; }
/* global
shutdownColor:readonly
LightingMode:readonly
forcedColor:readonly
secondaryColor:readonly
effectSpeed:readonly
enableCalibration:readonly
calR:readonly
calG:readonly
calB:readonly
*/
export function ControllableParameters(){
	return [
		{"property":"LightingMode", "group":"lighting", "label":"Lighting Mode", "type":"combobox", "values":["Canvas", "Forced", "Fading", "Blinking", "Rainbow"], "default":"Canvas"},
		{"property":"shutdownColor", "group":"lighting", "label":"Shutdown Color", "min":"0", "max":"360", "type":"color", "default":"#000000"},
		{"property":"forcedColor", "group":"lighting", "label":"Primary Color", "min":"0", "max":"360", "type":"color", "default":"#009bde"},
		{"property":"secondaryColor", "group":"lighting", "label":"Secondary Color (Fading)", "min":"0", "max":"360", "type":"color", "default":"#de0000"},
		{"property":"effectSpeed", "group":"lighting", "label":"Effect Speed", "type":"number", "min":"1", "max":"6", "step":"1", "default":"3"},
		{"property":"enableCalibration", "group":"lighting", "label":"Enable Color Calibration", "type":"boolean", "default":"1"},
		{"property":"calR", "group":"lighting", "label":"Red Calibration %", "type":"number", "min":"0", "max":"100", "step":"5", "default":"20"},
		{"property":"calG", "group":"lighting", "label":"Green Calibration %", "type":"number", "min":"0", "max":"100", "step":"5", "default":"20"},
		{"property":"calB", "group":"lighting", "label":"Blue Calibration %", "type":"number", "min":"0", "max":"100", "step":"5", "default":"100"},
	];
}

const vLedNames = ["Pump Logo"];
const vLedPositions = [[0, 0]];

export function LedNames(){
	return vLedNames;
}

export function LedPositions(){
	return vLedPositions;
}

export function ConflictingProcesses(){
	return ["OpenRGB.exe", "liquidctl.exe"];
}

export function ImageUrl(){
	return "";
}

// ═══════════════════════════════════════
// USB helpers
// ═══════════════════════════════════════

function usbxpressInit(){
	// Set USB configuration 1 (standard USB SET_CONFIGURATION)
	try {
		device.control_transfer(0x00, 0x09, 0x0001, 0x0000, [], 0, 1000);
		device.log("EVGA CLC: SET_CONFIGURATION OK");
	} catch (e) {
		device.log(`EVGA CLC: SET_CONFIGURATION: ${e}`);
	}

	// USBXpress Open — ignore LIBUSB_ERROR_PIPE (expected)
	try {
		device.control_transfer(0x40, 0x00, 0xFFFF, 0x0000, [], 0, 1000);
	} catch (e) {}

	// Clear halt on both endpoints
	try {
		device.control_transfer(0x02, 0x01, 0x0000, 0x0002, [], 0, 1000);
		device.log("EVGA CLC: Clear halt OUT OK");
	} catch (e) {
		device.log(`EVGA CLC: Clear halt OUT: ${e}`);
	}
	try {
		device.control_transfer(0x02, 0x01, 0x0000, 0x0082, [], 0, 1000);
		device.log("EVGA CLC: Clear halt IN OK");
	} catch (e) {
		device.log(`EVGA CLC: Clear halt IN: ${e}`);
	}

	// USBXpress Clear-to-Send
	try {
		device.control_transfer(0x40, 0x02, 0x0002, 0x0000, [], 0, 1000);
		device.log("EVGA CLC: CTS OK");
	} catch (e) {
		device.log(`EVGA CLC: CTS failed: ${e}`);
	}

	// Test: read GET_CONFIGURATION to verify
	try {
		const cfg = device.control_transfer(0x80, 0x08, 0x0000, 0x0000, [], 1, 1000);
		device.log(`EVGA CLC: GET_CONFIG: ${JSON.stringify(cfg)}`);
	} catch (e) {
		device.log(`EVGA CLC: GET_CONFIG: ${e}`);
	}

	device.log("EVGA CLC: Init complete");
}

function flushBuffers(){
	try {
		device.control_transfer(0x40, 0x02, 0x0001, 0x0000, [], 0, 1000);
	} catch (e) {}
}

let cmdCount = 0;

function sendCommand(data){
	if (!Array.isArray(data)) { return []; }
	if (data.length <= 0) { return []; }

	flushBuffers();

	try {
		device.bulk_transfer(0x02, data, data.length);
	} catch (e) {
		if (cmdCount < 5) { device.log(`EVGA CLC: write err: ${e}`); }
		return [];
	}

	let response = [];
	try {
		response = device.bulk_transfer(0x82, [], 32);
	} catch (e) {
		if (cmdCount < 5) { device.log(`EVGA CLC: read err: ${e}`); }
	}

	if (cmdCount < 5) {
		device.log(`EVGA CLC: cmd [0x${data[0].toString(16)}] resp=${JSON.stringify(response)}`);
	}
	cmdCount++;
	return response;
}

// ═══════════════════════════════════════
// Color calibration
// ═══════════════════════════════════════

function calibrate(value, scale){
	if (typeof value !== "number" || !isFinite(value)) { return 0; }
	if (scale >= 100) {
		return value;
	}

	return Math.min(Math.round((value * scale) / 100), 255);
}

function applyCalibration(r, g, b){
	if (typeof r !== "number" || typeof g !== "number" || typeof b !== "number") { return [0, 0, 0]; }
	r = Math.max(0, Math.min(255, r));
	g = Math.max(0, Math.min(255, g));
	b = Math.max(0, Math.min(255, b));

	if (!enableCalibration) {
		return [r, g, b];
	}

	return [
		calibrate(r, calR),
		calibrate(g, calG),
		calibrate(b, calB),
	];
}

// ═══════════════════════════════════════
// Protocol commands
// ═══════════════════════════════════════

function sendConfigPacket(r1, g1, b1, r2, g2, b2, interval1, interval2, notBlackout, fading, blinking){
	const clamp = (v) => Math.max(0, Math.min(255, v || 0));
	r1 = clamp(r1); g1 = clamp(g1); b1 = clamp(b1);
	r2 = clamp(r2); g2 = clamp(g2); b2 = clamp(b2);
	interval1 = clamp(interval1); interval2 = clamp(interval2);

	const packet = [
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
		0x01,                       // Unknown
	];

	try {
		sendCommand(packet);
	} catch (e) {
		device.log(`sendConfigPacket failed: ${e}`);
	}
}

function sendRainbowSpeed(speed){
	if (typeof speed !== "number") { return; }
	speed = Math.max(0, Math.min(6, speed));

	try {
		sendCommand([0x23, speed]);
	} catch (e) {
		device.log(`sendRainbowSpeed failed: ${e}`);
	}
}

function setFixed(r, g, b){
	if (typeof r !== "number" || typeof g !== "number" || typeof b !== "number") { return; }
	const cal = applyCalibration(r, g, b);
	sendConfigPacket(cal[0], cal[1], cal[2], 0, 0, 0, 0, 0, true, false, false);
	sendRainbowSpeed(0);
}

function setFading(r1, g1, b1, r2, g2, b2, speed){
	if (typeof r1 !== "number" || typeof g1 !== "number" || typeof b1 !== "number") { return; }
	if (typeof r2 !== "number" || typeof g2 !== "number" || typeof b2 !== "number") { return; }
	const cal1 = applyCalibration(r1, g1, b1);
	const cal2 = applyCalibration(r2, g2, b2);
	sendConfigPacket(cal1[0], cal1[1], cal1[2], cal2[0], cal2[1], cal2[2], speed, 0, true, true, false);
	sendRainbowSpeed(0);
}

function setBlinking(r, g, b, speed){
	if (typeof r !== "number" || typeof g !== "number" || typeof b !== "number") { return; }
	if (typeof speed !== "number") { return; }
	const cal = applyCalibration(r, g, b);
	sendConfigPacket(cal[0], cal[1], cal[2], 0, 0, 0, speed, speed, true, false, true);
	sendRainbowSpeed(0);
}

function setRainbow(speed){
	if (typeof speed !== "number") { return; }
	if (speed < 1 || speed > 6) { speed = 3; }
	sendConfigPacket(0, 0, 0, 0, 0, 0, 0, 0, true, false, false);
	sendRainbowSpeed(Math.min(Math.max(speed, 1), 6));
}

function setOff(){
	sendConfigPacket(0, 0, 0, 0, 0, 0, 0, 0, false, false, false);
	sendRainbowSpeed(0);
}

function readStatus(){
	const response = sendCommand([0x14, 0x00, 0x00, 0x00]);

	if (!Array.isArray(response)) { return; }
	if (response.length < 27) { return; }

	const fanRPM  = (response[0] << 8) | response[1];
	const pumpRPM = (response[8] << 8) | response[9];
	const tempInt = response[10];
	const tempFrac = response[14];
	const temp = tempInt + (tempFrac / 10);
	device.log(`EVGA CLC Status - Liquid: ${temp}C | Fan: ${fanRPM} RPM | Pump: ${pumpRPM} RPM`);
}

// ═══════════════════════════════════════
// Hex color string to RGB
// ═══════════════════════════════════════

function hexToRgb(hex){
	if (typeof hex !== "string") { return [0, 0, 0]; }
	const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);

	if (!result) {
		return [0, 0, 0];
	}

	return [
		parseInt(result[1], 16),
		parseInt(result[2], 16),
		parseInt(result[3], 16),
	];
}

// ═══════════════════════════════════════
// SignalRGB lifecycle
// ═══════════════════════════════════════

export function Initialize(){
	usbxpressInit();
	readStatus();
}

export function Render(){
	switch (LightingMode) {
	case "Canvas": {
		const color = device.color(0, 0);
		setFixed(color[0], color[1], color[2]);
		break;
	}
	case "Forced": {
		const rgb = hexToRgb(forcedColor);
		setFixed(rgb[0], rgb[1], rgb[2]);
		break;
	}
	case "Fading": {
		const c1 = hexToRgb(forcedColor);
		const c2 = hexToRgb(secondaryColor);
		setFading(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], effectSpeed);
		break;
	}
	case "Blinking": {
		const cb = hexToRgb(forcedColor);
		setBlinking(cb[0], cb[1], cb[2], effectSpeed);
		break;
	}
	case "Rainbow": {
		setRainbow(effectSpeed);
		break;
	}
	default: {
		device.log(`Unknown LightingMode: ${LightingMode}`);
		break;
	}
	}

	device.pause(50);
}

export function Shutdown(SystemSuspending){
	if (typeof SystemSuspending !== "boolean") { SystemSuspending = false; }

	if (SystemSuspending) {
		setOff();
	} else {
		const rgb = hexToRgb(shutdownColor);

		if (rgb[0] === 0 && rgb[1] === 0 && rgb[2] === 0) {
			setOff();
		} else {
			setFixed(rgb[0], rgb[1], rgb[2]);
		}
	}
}
