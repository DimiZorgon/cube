// src/utils/smartCube/drivers/goCubeDriver.js
// Web Bluetooth GATT Driver for GoCube & Rubik's Connected Smart Cubes.

import { SmartCubeDriver, clampBatteryLevel, normalizeQuaternion } from '../smartCubeDriver.js';
import { GattWriteQueue } from '../ganBleDriver.js';
import { toUuid128 } from '../ganProtocol.js';

export const GOCUBE_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dc4179';
export const GOCUBE_WRITE_CHARACTERISTIC = '6e400002-b5a3-f393-e0a9-e50e24dc4179';
export const GOCUBE_NOTIFY_CHARACTERISTIC = '6e400003-b5a3-f393-e0a9-e50e24dc4179';

export const GOCUBE_NAME_PREFIXES = Object.freeze(['GoCube', 'Rubiks']);
export const GOCUBE_FACES = Object.freeze(['B', 'F', 'U', 'D', 'R', 'L']);

// Maps Kociemba face order [U, R, F, D, L, B] to GoCube block indices [B=0, F=1, U=2, D=3, R=4, L=5]
const KOCIEMBA_TO_GOCUBE_BLOCK = Object.freeze([2, 4, 1, 3, 5, 0]);

export const GOCUBE_CMD_BATTERY = 0x32;
export const GOCUBE_CMD_STATE = 0x33;
export const GOCUBE_CMD_HARDWARE = 0x38;

/**
 * Computes 8-bit modular sum checksum for GoCube frames.
 * @param {Uint8Array|number[]} bytes
 * @returns {number}
 */
export function computeGoCubeChecksum(bytes) {
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    sum = (sum + bytes[i]) & 0xff;
  }
  return sum;
}

/**
 * Decodes a GoCube binary frame `[0x2A, len, msgType, ...payload, checksum, 0x0D, 0x0A]`.
 * @param {Uint8Array|number[]} packet
 * @returns {object}
 */
export function decodeGoCubePacket(packet) {
  const bytes = packet instanceof Uint8Array ? packet : new Uint8Array(packet || []);
  const n = bytes.length;

  if (n < 6 || bytes[0] !== 0x2a || bytes[n - 2] !== 0x0d || bytes[n - 1] !== 0x0a) {
    return { type: 'INVALID', reason: 'frame' };
  }

  const declaredLen = bytes[1];
  const hasChecksum = !(declaredLen === n - 5 && n >= 5);
  let payload;

  if (hasChecksum) {
    if (n < 7) {
      return { type: 'INVALID', reason: 'length' };
    }
    const expectedChecksum = computeGoCubeChecksum(bytes.subarray(0, n - 3));
    if (bytes[n - 3] !== expectedChecksum) {
      return { type: 'INVALID', reason: 'checksum' };
    }
    payload = bytes.subarray(3, n - 3);
  } else {
    payload = bytes.subarray(3, n - 2);
  }

  const msgType = bytes[2];

  if (msgType === 0x01) {
    const moves = [];
    for (let i = 0; i + 1 < payload.length; i += 2) {
      const axisDirByte = payload[i];
      const orientationByte = payload[i + 1];
      const faceIdx = axisDirByte >> 1;
      if (faceIdx < 0 || faceIdx >= GOCUBE_FACES.length) continue;
      const face = GOCUBE_FACES[faceIdx];
      const direction = (axisDirByte & 1) ? 1 : 0;
      const move = face + (direction === 1 ? "'" : '');
      moves.push({
        type: 'MOVE',
        face,
        direction,
        move,
        orientation: orientationByte
      });
    }
    if (moves.length === 0) {
      return { type: 'UNKNOWN', msgType, payload };
    }
    return {
      ...moves[0],
      moves
    };
  }

  if (msgType === 0x02) {
    if (payload.length < 54) {
      return { type: 'INVALID', reason: 'facelets_length' };
    }
    const facelets = [];
    for (let kFace = 0; kFace < 6; kFace++) {
      const gcBlock = KOCIEMBA_TO_GOCUBE_BLOCK[kFace];
      const blockOffset = gcBlock * 9;
      for (let s = 0; s < 9; s++) {
        const val = payload[blockOffset + s];
        if (val < GOCUBE_FACES.length) {
          facelets.push(GOCUBE_FACES[val]);
        } else {
          const ch = String.fromCharCode(val);
          facelets.push('URFDLB'.includes(ch) ? ch : 'U');
        }
      }
    }
    return {
      type: 'FACELETS',
      facelets: facelets.join('')
    };
  }

  if (msgType === 0x03) {
    // ASCII "qx#qy#qz#qw" or 4x int16 binary
    if (payload.includes(0x23)) {
      const text = new TextDecoder().decode(payload).trim();
      const parts = text.split('#').map(Number);
      if (parts.length >= 4 && parts.slice(0, 4).every(Number.isFinite)) {
        const [qx, qy, qz, qw] = normalizeQuaternion(parts[0], parts[1], parts[2], parts[3]);
        return {
          type: 'GYRO',
          quaternion: { qx, qy, qz, qw }
        };
      }
    } else if (payload.length >= 8) {
      const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      const [qx, qy, qz, qw] = normalizeQuaternion(
        dv.getInt16(0, true),
        dv.getInt16(2, true),
        dv.getInt16(4, true),
        dv.getInt16(6, true)
      );
      return {
        type: 'GYRO',
        quaternion: { qx, qy, qz, qw }
      };
    }
    return { type: 'INVALID', reason: 'gyro' };
  }

  if (msgType === 0x05) {
    const batteryLevel = clampBatteryLevel(payload[0]);
    if (batteryLevel === null) {
      return { type: 'INVALID', reason: 'battery' };
    }
    return {
      type: 'BATTERY',
      batteryLevel
    };
  }

  return { type: 'UNKNOWN', msgType, payload };
}

export class GoCubeDriver extends SmartCubeDriver {
  constructor(options = {}) {
    super({
      ...options,
      brand: 'gocube',
      requiresMac: false,
      macAddress: null
    });
    this.writeChar = null;
    this.notifyChar = null;
    this.writeQueue = new GattWriteQueue();
    this._onDisconnected = this._handleDisconnected.bind(this);
    this._onNotification = this._handleNotification.bind(this);
  }

  setMacAddress(_mac) {
    // GoCube does not use MAC encryption
  }

  getBluetoothRequestOptions() {
    return {
      filters: GOCUBE_NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
      optionalServices: [GOCUBE_SERVICE]
    };
  }

  async connect(deviceInstance = null, context = {}) {
    try {
      this._emitStatus('connecting');

      if (deviceInstance) {
        this.device = deviceInstance;
      } else if (typeof navigator !== 'undefined' && navigator.bluetooth) {
        this.device = await navigator.bluetooth.requestDevice(this.getBluetoothRequestOptions());
      } else {
        throw new Error('NotFoundError: Web Bluetooth not available in this environment');
      }

      if (this.device.removeEventListener) {
        this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      }
      this.device.addEventListener('gattserverdisconnected', this._onDisconnected);

      this.server = context?.server || await this.device.gatt.connect();

      let service = null;
      if (Array.isArray(context?.discoveredServices)) {
        service = context.discoveredServices.find(
          (s) => toUuid128(s.uuid) === toUuid128(GOCUBE_SERVICE)
        ) || null;
      }
      if (!service) {
        service = await this.server.getPrimaryService(GOCUBE_SERVICE);
      }

      let writeChar = null;
      let notifyChar = null;
      if (typeof service.getCharacteristics === 'function') {
        try {
          const chars = await service.getCharacteristics();
          writeChar = chars.find((c) => toUuid128(c.uuid) === toUuid128(GOCUBE_WRITE_CHARACTERISTIC)) || null;
          notifyChar = chars.find((c) => toUuid128(c.uuid) === toUuid128(GOCUBE_NOTIFY_CHARACTERISTIC)) || null;
        } catch {
          // Fallback to individual queries
        }
      }
      if (!writeChar) {
        writeChar = await service.getCharacteristic(GOCUBE_WRITE_CHARACTERISTIC).catch(() => null);
      }
      if (!notifyChar) {
        notifyChar = await service.getCharacteristic(GOCUBE_NOTIFY_CHARACTERISTIC).catch(() => null);
      }

      if (!notifyChar) {
        throw new Error('NotFoundError: GoCube notify characteristic not found');
      }

      this.writeChar = writeChar;
      this.notifyChar = notifyChar;

      if (this.notifyChar.removeEventListener) {
        this.notifyChar.removeEventListener('characteristicvaluechanged', this._onNotification);
      }
      this.notifyChar.addEventListener('characteristicvaluechanged', this._onNotification);
      await this.notifyChar.startNotifications();

      this._emitStatus('connected');
      return {
        deviceName: this.device.name || 'GoCube',
        macAddress: null,
        brand: this.brand
      };
    } catch (err) {
      this._emitStatus('error', err.message);
      this._cleanupGatt();
      throw err;
    }
  }

  disconnect() {
    if (this.device?.gatt?.connected) {
      try {
        this.device.gatt.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    this._cleanupGatt();
    this._emitStatus('disconnected');
  }

  async sendCommand(opcode) {
    return this.writeQueue.enqueue(async () => {
      if (!this.writeChar || !this.device?.gatt?.connected) {
        throw new Error('NetworkError: GATT server is disconnected');
      }
      const data = opcode instanceof Uint8Array ? opcode : new Uint8Array([opcode]);
      if (typeof this.writeChar.writeValueWithoutResponse === 'function' && !this.writeChar.properties?.write) {
        await this.writeChar.writeValueWithoutResponse(data);
      } else if (typeof this.writeChar.writeValueWithResponse === 'function') {
        await this.writeChar.writeValueWithResponse(data);
      } else if (typeof this.writeChar.writeValue === 'function') {
        await this.writeChar.writeValue(data);
      } else {
        await this.writeChar.writeValueWithoutResponse(data);
      }
    });
  }

  async requestFacelets() {
    await this.sendCommand(GOCUBE_CMD_STATE);
  }

  async requestBattery() {
    await this.sendCommand(GOCUBE_CMD_BATTERY);
    return this.batteryLevel;
  }

  async requestHardware() {
    await this.sendCommand(GOCUBE_CMD_HARDWARE);
  }

  _handleDisconnected() {
    this._cleanupGatt();
    this._emitStatus('disconnected');
  }

  _cleanupGatt() {
    if (this.notifyChar?.removeEventListener) {
      try {
        this.notifyChar.removeEventListener('characteristicvaluechanged', this._onNotification);
      } catch {
        // Ignore
      }
    }
    if (this.device?.removeEventListener) {
      try {
        this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      } catch {
        // Ignore
      }
    }
    this.server = null;
    this.writeChar = null;
    this.notifyChar = null;
  }

  _handleNotification(event) {
    try {
      const dv = event?.target?.value;
      if (!dv) return;
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      const decoded = decodeGoCubePacket(bytes);

      if (decoded.type === 'MOVE') {
        const items = Array.isArray(decoded.moves) ? decoded.moves : [decoded];
        for (const m of items) {
          this._emitMove({
            move: m.move,
            face: m.face,
            direction: m.direction,
            timestamp: Date.now()
          });
        }
      } else if (decoded.type === 'FACELETS') {
        this._emitFacelets(decoded.facelets);
      } else if (decoded.type === 'GYRO') {
        const q = decoded.quaternion;
        this._emitGyro([q.qx, q.qy, q.qz, q.qw]);
      } else if (decoded.type === 'BATTERY') {
        this._emitBattery(decoded.batteryLevel);
      }
    } catch (err) {
      console.warn('GoCube packet processing error:', err.message);
    }
  }
}

export const goCubeDriver = new GoCubeDriver();
export default GoCubeDriver;
