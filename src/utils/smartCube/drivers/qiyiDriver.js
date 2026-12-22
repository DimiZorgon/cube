// src/utils/smartCube/drivers/qiyiDriver.js
// Web Bluetooth GATT Driver for QiYi Smart Cubes (QY-SC / QiYi).

import aesjs from 'aes-js';
import { SmartCubeDriver, clampBatteryLevel } from '../smartCubeDriver.js';
import { GattWriteQueue, extractMacFromManufacturerData } from '../ganBleDriver.js';
import { parseMacAddress, toUuid128 } from '../ganProtocol.js';
import { loadCachedMac } from '../macAddressUtils.js';

export const QIYI_SERVICE = '0000fff0-0000-1000-8000-00805f9b34fb';
export const QIYI_CHARACTERISTIC = '0000fff6-0000-1000-8000-00805f9b34fb';

export const QIYI_NAME_PREFIXES = Object.freeze(['QY-SC', 'QiYi']);

export const QIYI_AES_KEY = Object.freeze([
  0x57, 0xb1, 0xf9, 0xab, 0xcd, 0x5a, 0xe8, 0xa7,
  0x9c, 0xb9, 0x8c, 0xe7, 0x57, 0x8c, 0x51, 0x08
]);

export const QIYI_MOVES = Object.freeze([
  "L'", 'L', "R'", 'R', "D'", 'D', "U'", 'U', "F'", 'F', "B'", 'B'
]);

const QIYI_FACES = Object.freeze(['L', 'R', 'D', 'U', 'F', 'B']);
// Maps Kociemba [U, R, F, D, L, B] to QiYi block index [L=0, R=1, D=2, U=3, F=4, B=5]
const KOCIEMBA_TO_QIYI_BLOCK = Object.freeze([3, 1, 4, 2, 0, 5]);

const EcbMode = aesjs.ModeOfOperation?.ecb || aesjs.default?.ModeOfOperation?.ecb;

/**
 * Computes Modbus CRC-16 (poly 0xA001, init 0xFFFF).
 * @param {Uint8Array|number[]} data
 * @returns {number}
 */
export function qiyiCrc16(data) {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i] & 0xff;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 1) {
        crc = ((crc >> 1) ^ 0xa001) & 0xffff;
      } else {
        crc = (crc >> 1) & 0xffff;
      }
    }
  }
  return crc & 0xffff;
}

/**
 * Builds an unencrypted QiYi frame `[0xFE, len, opcode, ts(4), ...payload, crcLo, crcHi]`.
 * @param {number} opcode
 * @param {Uint8Array|number[]} [payload]
 * @param {Uint8Array|number[]} [tsBytes]
 * @returns {Uint8Array}
 */
export function buildQiyiFrame(opcode, payload = [], tsBytes = [0, 0, 0, 0]) {
  const body = payload instanceof Uint8Array ? payload : Uint8Array.from(payload || []);
  const ts = tsBytes instanceof Uint8Array ? tsBytes : Uint8Array.from(tsBytes || [0, 0, 0, 0]);
  const frameLen = 7 + body.length + 2;
  const frame = new Uint8Array(frameLen);
  frame[0] = 0xfe;
  frame[1] = frameLen;
  frame[2] = opcode & 0xff;
  for (let i = 0; i < 4; i++) {
    frame[3 + i] = ts[i] ?? 0;
  }
  frame.set(body, 7);
  const crc = qiyiCrc16(frame.subarray(0, frameLen - 2));
  frame[frameLen - 2] = crc & 0xff;
  frame[frameLen - 1] = (crc >> 8) & 0xff;
  return frame;
}

/**
 * Encrypts a QiYi frame (or builds from opcode + payload + ts) using AES-128-ECB.
 * Pads with 0x00 to a 16-byte boundary.
 * @param {Uint8Array|number[]|number} frameOrOpcode
 * @param {Uint8Array|number[]} [payload]
 * @param {Uint8Array|number[]} [tsBytes]
 * @returns {Uint8Array}
 */
export function encodeQiyiPacket(frameOrOpcode, payload = [], tsBytes = [0, 0, 0, 0]) {
  const rawFrame = typeof frameOrOpcode === 'number'
    ? buildQiyiFrame(frameOrOpcode, payload, tsBytes)
    : (frameOrOpcode instanceof Uint8Array ? frameOrOpcode : Uint8Array.from(frameOrOpcode));

  const paddedLen = Math.max(16, Math.ceil(rawFrame.length / 16) * 16);
  const padded = new Uint8Array(paddedLen);
  padded.set(rawFrame, 0);

  const key = Uint8Array.from(QIYI_AES_KEY);
  const cipher = new EcbMode(key);
  const out = new Uint8Array(paddedLen);
  for (let off = 0; off < paddedLen; off += 16) {
    out.set(cipher.encrypt(padded.subarray(off, off + 16)), off);
  }
  return out;
}

function decodeQiyiFacelets(data) {
  if (data.length < 34) return null;
  const rawStickers = new Array(54);
  for (let i = 0; i < 27; i++) {
    const byte = data[7 + i];
    const lo = byte & 0x0f;
    const hi = (byte >> 4) & 0x0f;
    rawStickers[i * 2] = QIYI_FACES[lo] || 'U';
    rawStickers[i * 2 + 1] = QIYI_FACES[hi] || 'U';
  }
  const facelets = [];
  for (let kFace = 0; kFace < 6; kFace++) {
    const blockStart = KOCIEMBA_TO_QIYI_BLOCK[kFace] * 9;
    for (let s = 0; s < 9; s++) {
      facelets.push(rawStickers[blockStart + s]);
    }
  }
  return facelets.join('');
}

/**
 * Decrypts and decodes a QiYi BLE packet.
 * @param {Uint8Array|number[]} packet
 * @param {{ encrypted?: boolean }} [options]
 * @returns {object}
 */
export function decodeQiyiPacket(packet, options = {}) {
  const bytes = packet instanceof Uint8Array ? packet : Uint8Array.from(packet || []);
  if (bytes.length < 16) {
    return { type: 'INVALID', reason: 'length' };
  }

  let decrypted;
  if (options.encrypted === false) {
    decrypted = new Uint8Array(bytes);
  } else {
    if (bytes.length % 16 !== 0) {
      return { type: 'INVALID', reason: 'block_size' };
    }
    const key = Uint8Array.from(QIYI_AES_KEY);
    const cipher = new EcbMode(key);
    decrypted = new Uint8Array(bytes.length);
    for (let off = 0; off < bytes.length; off += 16) {
      decrypted.set(cipher.decrypt(bytes.subarray(off, off + 16)), off);
    }
  }

  if (decrypted[0] !== 0xfe) {
    return { type: 'INVALID', reason: 'header', decrypted };
  }

  const len = decrypted[1];
  if (len < 9 || len > decrypted.length) {
    return { type: 'INVALID', reason: 'frame_length', decrypted };
  }

  const expectedCrc = qiyiCrc16(decrypted.subarray(0, len - 2));
  const actualCrc = decrypted[len - 2] | (decrypted[len - 1] << 8);
  if (expectedCrc !== actualCrc) {
    return { type: 'INVALID', reason: 'checksum', decrypted };
  }

  const opcode = decrypted[2];
  const tsBytes = decrypted.slice(3, 7);
  const cubeTimestamp = (
    ((tsBytes[0] << 24) | (tsBytes[1] << 16) | (tsBytes[2] << 8) | tsBytes[3]) >>> 0
  );

  if (opcode === 0x02 || opcode === 0x03) {
    const facelets = decodeQiyiFacelets(decrypted);
    const moveByte = decrypted.length > 34 ? decrypted[34] : 0;
    const batteryLevel = decrypted.length > 35 ? clampBatteryLevel(decrypted[35]) : null;

    if (opcode === 0x03 && moveByte >= 1 && moveByte <= 12) {
      const move = QIYI_MOVES[moveByte - 1];
      const face = move[0];
      const direction = move.endsWith("'") ? 1 : 0;
      return {
        type: 'MOVE',
        opcode,
        move,
        face,
        direction,
        moveByte,
        batteryLevel,
        facelets,
        tsBytes,
        cubeTimestamp,
        decrypted
      };
    }

    return {
      type: 'FACELETS',
      opcode,
      facelets,
      batteryLevel,
      tsBytes,
      cubeTimestamp,
      decrypted
    };
  }

  return {
    type: 'UNKNOWN',
    opcode,
    tsBytes,
    cubeTimestamp,
    decrypted
  };
}

/**
 * Builds the encrypted AppHello handshake packet (`opcode 0x01`) embedding reversed MAC bytes.
 * @param {string} [macAddress]
 * @returns {Uint8Array}
 */
export function buildQiyiHelloPacket(macAddress = '00:00:00:00:00:00') {
  let macBytes;
  try {
    macBytes = parseMacAddress(macAddress);
  } catch {
    macBytes = [0, 0, 0, 0, 0, 0];
  }
  const payload = new Uint8Array(17);
  const reversed = [...macBytes].reverse();
  payload.set(reversed, 11);
  return encodeQiyiPacket(0x01, payload, [0, 0, 0, 0]);
}

/**
 * Builds an encrypted ACK packet for CubeHello (`0x02`) or StateChange (`0x03`).
 * @param {number|object} opcodeOrDecoded
 * @param {Uint8Array|number[]} [tsBytes]
 * @returns {Uint8Array}
 */
export function buildQiyiAckPacket(opcodeOrDecoded, tsBytes = [0, 0, 0, 0]) {
  if (opcodeOrDecoded && typeof opcodeOrDecoded === 'object') {
    const op = opcodeOrDecoded.opcode ?? 0x02;
    const ts = opcodeOrDecoded.tsBytes || [0, 0, 0, 0];
    return encodeQiyiPacket(op, [], ts);
  }
  return encodeQiyiPacket(Number(opcodeOrDecoded) || 0x02, [], tsBytes);
}

export class QiYiDriver extends SmartCubeDriver {
  constructor(options = {}) {
    super({
      ...options,
      brand: 'qiyi',
      requiresMac: true,
      macAddress: options.macAddress || null
    });
    this.characteristic = null;
    this.writeQueue = new GattWriteQueue();
    this._onDisconnected = this._handleDisconnected.bind(this);
    this._onNotification = this._handleNotification.bind(this);
  }

  getBluetoothRequestOptions() {
    return {
      filters: QIYI_NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
      optionalServices: [QIYI_SERVICE]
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

      if (!this.macAddress && this.device.manufacturerData) {
        const autoMac = extractMacFromManufacturerData(this.device.manufacturerData);
        if (autoMac) this.setMacAddress(autoMac);
      }
      if (!this.macAddress) {
        const cached = loadCachedMac();
        if (cached) this.setMacAddress(cached);
      }

      this.server = context?.server || await this.device.gatt.connect();

      let service = null;
      if (Array.isArray(context?.discoveredServices)) {
        service = context.discoveredServices.find(
          (s) => toUuid128(s.uuid) === toUuid128(QIYI_SERVICE)
        ) || null;
      }
      if (!service) {
        service = await this.server.getPrimaryService(QIYI_SERVICE);
      }

      let char = null;
      if (typeof service.getCharacteristics === 'function') {
        try {
          const chars = await service.getCharacteristics();
          char = chars.find((c) => toUuid128(c.uuid) === toUuid128(QIYI_CHARACTERISTIC)) || null;
        } catch {
          // Fallback
        }
      }
      if (!char) {
        char = await service.getCharacteristic(QIYI_CHARACTERISTIC);
      }

      this.characteristic = char;
      if (this.characteristic.removeEventListener) {
        this.characteristic.removeEventListener('characteristicvaluechanged', this._onNotification);
      }
      this.characteristic.addEventListener('characteristicvaluechanged', this._onNotification);
      await this.characteristic.startNotifications();

      // Send AppHello handshake
      if (this.macAddress) {
        await this.sendPacket(buildQiyiHelloPacket(this.macAddress)).catch(() => {});
      }

      this._emitStatus('connected');
      return {
        deviceName: this.device.name || 'QiYi Smart Cube',
        macAddress: this.macAddress,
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
        // Ignore
      }
    }
    this._cleanupGatt();
    this._emitStatus('disconnected');
  }

  async sendPacket(bytes) {
    return this.writeQueue.enqueue(async () => {
      if (!this.characteristic || !this.device?.gatt?.connected) {
        throw new Error('NetworkError: GATT server is disconnected');
      }
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      if (typeof this.characteristic.writeValueWithoutResponse === 'function' && !this.characteristic.properties?.write) {
        await this.characteristic.writeValueWithoutResponse(data);
      } else if (typeof this.characteristic.writeValueWithResponse === 'function') {
        await this.characteristic.writeValueWithResponse(data);
      } else if (typeof this.characteristic.writeValue === 'function') {
        await this.characteristic.writeValue(data);
      } else {
        await this.characteristic.writeValueWithoutResponse(data);
      }
    });
  }

  async requestFacelets() {
    if (this.macAddress) {
      await this.sendPacket(buildQiyiHelloPacket(this.macAddress)).catch(() => {});
    }
  }

  _handleDisconnected() {
    this._cleanupGatt();
    this._emitStatus('disconnected');
  }

  _cleanupGatt() {
    if (this.characteristic?.removeEventListener) {
      try {
        this.characteristic.removeEventListener('characteristicvaluechanged', this._onNotification);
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
    this.characteristic = null;
  }

  _handleNotification(event) {
    try {
      const dv = event?.target?.value;
      if (!dv) return;
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      const decoded = decodeQiyiPacket(bytes);

      if (decoded.type === 'MOVE' || decoded.type === 'FACELETS') {
        if (decoded.opcode === 0x02 || decoded.opcode === 0x03) {
          this.sendPacket(buildQiyiAckPacket(decoded.opcode, decoded.tsBytes)).catch(() => {});
        }
        if (typeof decoded.batteryLevel === 'number') {
          this._emitBattery(decoded.batteryLevel);
        }
        if (decoded.type === 'MOVE') {
          this._emitMove({
            move: decoded.move,
            face: decoded.face,
            direction: decoded.direction,
            timestamp: decoded.cubeTimestamp || Date.now()
          });
        } else if (decoded.facelets) {
          this._emitFacelets(decoded.facelets);
        }
      }
    } catch (err) {
      console.warn('QiYi packet processing error:', err.message);
    }
  }
}

export const qiyiDriver = new QiYiDriver();
export default QiYiDriver;
