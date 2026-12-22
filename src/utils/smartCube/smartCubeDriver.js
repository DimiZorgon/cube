// src/utils/smartCube/smartCubeDriver.js
// Common SmartCubeDriver interface & shared helpers for multi-brand BLE drivers.

export const SMART_CUBE_BRANDS = Object.freeze(['gan', 'gocube', 'qiyi', 'moyu']);

export const SMART_CUBE_BRAND_LABELS = Object.freeze({
  auto: 'Auto',
  gan: 'GAN',
  gocube: 'GoCube / Rubik’s Connected',
  qiyi: 'QiYi Smart Cube',
  moyu: 'MoYu AI'
});

/**
 * Error thrown when a brand requires a MAC address and none could be resolved automatically.
 */
export class MacRequiredError extends Error {
  constructor(brand, deviceName = '') {
    super(`MAC address required for ${brand || 'smart cube'}${deviceName ? ` (${deviceName})` : ''}`);
    this.name = 'MacRequiredError';
    this.code = 'MAC_REQUIRED';
    this.brand = brand;
    this.deviceName = deviceName;
  }
}

/**
 * Clamps a battery reading into integer 0..100 or returns null.
 * @param {number} level
 * @returns {number|null}
 */
export function clampBatteryLevel(level) {
  if (typeof level !== 'number' || Number.isNaN(level) || !Number.isFinite(level)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(level)));
}

/**
 * Normalizes a [qx, qy, qz, qw] quaternion to unit length.
 * @param {number} qx
 * @param {number} qy
 * @param {number} qz
 * @param {number} qw
 * @returns {[number, number, number, number]}
 */
export function normalizeQuaternion(qx, qy, qz, qw) {
  const norm = Math.hypot(qx, qy, qz, qw);
  if (!Number.isFinite(norm) || norm <= 1e-8) {
    return [0, 0, 0, 1];
  }
  return [qx / norm, qy / norm, qz / norm, qw / norm];
}

/**
 * Abstract base class / contract for all Smart-Cube BLE drivers.
 */
export class SmartCubeDriver {
  constructor(options = {}) {
    this.brand = options.brand || 'gan';
    this.requiresMac = options.requiresMac !== undefined ? Boolean(options.requiresMac) : true;
    this.device = null;
    this.server = null;
    this.macAddress = options.macAddress || null;
    this.batteryLevel = null;

    // Event Callbacks
    this.onStatusChange = () => {};
    this.onMove = () => {};
    this.onFacelets = () => {};
    this.onGyro = () => {};
    this.onBattery = () => {};

    this._moveSubscribers = new Set();
    this._exclusiveMoveSubscribers = new Set();
  }

  setMacAddress(mac) {
    if (mac) {
      this.macAddress = mac;
    }
  }

  getBluetoothRequestOptions() {
    throw new Error(`getBluetoothRequestOptions() not implemented for ${this.brand}`);
  }

  async connect(_deviceInstance = null, _context = {}) {
    throw new Error(`connect() not implemented for ${this.brand}`);
  }

  disconnect() {
    this.server = null;
  }

  async requestFacelets() {
    // Optional per brand
  }

  async requestBattery() {
    return this.batteryLevel;
  }

  async requestHardware() {
    // Optional per brand
  }

  async sendHardwareReset() {
    // Optional per brand
  }

  /**
   * Subscribe to BLE move events without overwriting the singleton `onMove` callback.
   * When `exclusive: true`, pauses default `onMove` / `onFacelets` store callbacks while active.
   */
  subscribeMove(callback, { exclusive = false } = {}) {
    if (typeof callback !== 'function') return () => {};
    const target = exclusive ? this._exclusiveMoveSubscribers : this._moveSubscribers;
    target.add(callback);
    return () => {
      target.delete(callback);
    };
  }

  _emitStatus(status, error) {
    this.onStatusChange(status, error);
  }

  _emitMove(payload) {
    if (this._exclusiveMoveSubscribers.size > 0) {
      for (const sub of this._exclusiveMoveSubscribers) {
        sub(payload);
      }
      return;
    }
    this.onMove(payload);
    for (const sub of this._moveSubscribers) {
      sub(payload);
    }
  }

  _emitFacelets(facelets) {
    if (facelets && this._exclusiveMoveSubscribers.size === 0) {
      this.onFacelets(facelets);
    }
  }

  _emitGyro(quaternion) {
    if (Array.isArray(quaternion) && quaternion.length === 4) {
      this.onGyro(quaternion);
    }
  }

  _emitBattery(level) {
    const normalized = clampBatteryLevel(level);
    if (normalized !== null) {
      this.batteryLevel = normalized;
      this.onBattery(normalized);
    }
  }
}

export default SmartCubeDriver;
