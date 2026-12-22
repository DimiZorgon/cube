// src/utils/smartCube/drivers/moyuDriver.js
// Web Bluetooth GATT Driver for MoYu AI Smart Cubes (WCU_MY32 & classic 0x1000).

import { SmartCubeDriver, clampBatteryLevel, normalizeQuaternion } from '../smartCubeDriver.js';
import { GattWriteQueue, extractMacFromManufacturerData } from '../ganBleDriver.js';
import {
  BitReader,
  encryptPacket,
  decryptPacket,
  parseMacAddress,
  toUuid128
} from '../ganProtocol.js';
import { loadCachedMac } from '../macAddressUtils.js';

export const MOYU_WCU_SERVICE_8535 = '0783b03e-8535-b5a0-7140-a304d2495cb7';
export const MOYU_WCU_NOTIFY_8535 = '0783b03e-8535-b5a0-7140-a304d2495cb8';
export const MOYU_WCU_WRITE_8535 = '0783b03e-8535-b5a0-7140-a304d2495cba';

export const MOYU_WCU_SERVICE_7735 = '0783b03e-7735-b5a0-1760-a305d2795cb0';
export const MOYU_WCU_NOTIFY_7735 = '0783b03e-7735-b5a0-1760-a305d2795cb1';
export const MOYU_WCU_WRITE_7735 = '0783b03e-7735-b5a0-1760-a305d2795cb2';
export const MOYU_WCU_WRITE_7735_ALT = '0783b03e-7735-b5a0-1760-a305d2795cb3';

export const MOYU_CLASSIC_SERVICE = '00001000-0000-1000-8000-00805f9b34fb';
export const MOYU_CLASSIC_NOTIFY = '00001001-0000-1000-8000-00805f9b34fb';
export const MOYU_CLASSIC_WRITE = '00001002-0000-1000-8000-00805f9b34fb';

export const MOYU_SERVICES = Object.freeze([
  MOYU_WCU_SERVICE_8535,
  MOYU_WCU_SERVICE_7735,
  MOYU_CLASSIC_SERVICE
]);

export const MOYU_NAME_PREFIXES = Object.freeze(['WCU_MY', 'MHC', 'MoYu', 'WeiLong']);

export const MOYU_FACES = Object.freeze(['F', 'B', 'U', 'D', 'L', 'R']);
// Maps Kociemba [U, R, F, D, L, B] to MoYu block indices [F=0, B=1, U=2, D=3, L=4, R=5]
const KOCIEMBA_TO_MOYU_BLOCK = Object.freeze([2, 5, 0, 3, 4, 1]);

export const MOYU_BASE_KEY = Object.freeze([
  0x15, 0x77, 0x3a, 0x5c, 0x67, 0x0e, 0x2d, 0x1f,
  0x17, 0x67, 0x2a, 0x13, 0x9b, 0x67, 0x52, 0x57
]);

export const MOYU_BASE_IV = Object.freeze([
  0x11, 0x03, 0x32, 0x28, 0x21, 0x01, 0x76, 0x27,
  0x20, 0x95, 0x78, 0x14, 0x32, 0x12, 0x02, 0x43
]);

/**
 * Derives MoYu WCU_MY32 AES-128-CBC key and IV from MAC address (reversed MAC bytes % 255).
 * @param {string} macAddress
 * @returns {{ key: Uint8Array, iv: Uint8Array }}
 */
export function deriveMoyuKeyAndIv(macAddress) {
  const macBytes = parseMacAddress(macAddress);
  const salt = [...macBytes].reverse();
  const key = new Uint8Array(MOYU_BASE_KEY);
  const iv = new Uint8Array(MOYU_BASE_IV);
  for (let i = 0; i < 6; i++) {
    key[i] = (key[i] + salt[i]) % 0xff;
    iv[i] = (iv[i] + salt[i]) % 0xff;
  }
  return { key, iv };
}

export function encryptMoyuPacket(packet, key, iv) {
  return encryptPacket(packet, key, iv);
}

function decodeMoyuWcuFacelets(decrypted) {
  if (decrypted.length < 28) return null;
  const reader = new BitReader(decrypted);
  const rawStickers = new Array(54);
  for (let i = 0; i < 54; i++) {
    const code = reader.getBitWord(8 + i * 4, 4);
    rawStickers[i] = MOYU_FACES[code] || 'U';
  }
  const facelets = [];
  for (let kFace = 0; kFace < 6; kFace++) {
    const blockStart = KOCIEMBA_TO_MOYU_BLOCK[kFace] * 9;
    for (let s = 0; s < 9; s++) {
      facelets.push(rawStickers[blockStart + s]);
    }
  }
  return facelets.join('');
}

function decodeClassicMoyuPacket(bytes) {
  if (bytes.length === 2 && bytes[0] === 0x04) {
    const batteryLevel = clampBatteryLevel(bytes[1]);
    if (batteryLevel !== null) {
      return { type: 'BATTERY', protocol: 'classic', batteryLevel };
    }
  }

  const count = bytes[0];
  if (count >= 1 && count <= 6 && bytes.length >= 1 + count * 2) {
    const moves = [];
    for (let i = 0; i < count; i++) {
      const faceIdx = bytes[1 + i * 2];
      const rawDir = bytes[2 + i * 2];
      if (faceIdx >= MOYU_FACES.length) continue;
      const face = MOYU_FACES[faceIdx];
      const direction = (rawDir === 1 || rawDir === 0) ? 0 : 1;
      const move = face + (direction === 1 ? "'" : '');
      moves.push({ type: 'MOVE', protocol: 'classic', face, direction, move });
    }
    if (moves.length > 0) {
      return { ...moves[0], moves };
    }
  }

  return { type: 'UNKNOWN', protocol: 'classic', eventType: bytes[0] };
}

/**
 * Decodes a MoYu AI BLE packet (WCU_MY32 encrypted or classic 0x1000 unencrypted).
 * @param {Uint8Array|number[]} packet
 * @param {Uint8Array} [key]
 * @param {Uint8Array} [iv]
 * @param {{ protocol?: 'wcu'|'classic', encrypted?: boolean }} [options]
 * @returns {object}
 */
export function decodeMoyuPacket(packet, key = null, iv = null, options = {}) {
  const bytes = packet instanceof Uint8Array ? packet : Uint8Array.from(packet || []);
  if (bytes.length === 0) {
    return { type: 'INVALID', reason: 'empty' };
  }

  if (options.protocol === 'classic') {
    return decodeClassicMoyuPacket(bytes);
  }

  const shouldDecrypt = Boolean(key && iv && options.encrypted !== false && bytes.length >= 16);
  const decrypted = shouldDecrypt ? decryptPacket(bytes, key, iv) : new Uint8Array(bytes);
  const opcode = decrypted[0];

  if (opcode === 0xa3) {
    const facelets = decodeMoyuWcuFacelets(decrypted);
    return facelets
      ? { type: 'FACELETS', protocol: 'wcu', opcode, facelets, decrypted }
      : { type: 'INVALID', protocol: 'wcu', reason: 'facelets_length', decrypted };
  }

  if (opcode === 0xa4) {
    const rawLevel = decrypted[1] > 0 || decrypted.length <= 2 ? decrypted[1] : decrypted[2];
    const batteryLevel = clampBatteryLevel(rawLevel);
    if (batteryLevel === null) {
      return { type: 'INVALID', protocol: 'wcu', reason: 'battery', decrypted };
    }
    return { type: 'BATTERY', protocol: 'wcu', opcode, batteryLevel, decrypted };
  }

  if (opcode === 0xa5) {
    const reader = new BitReader(decrypted);
    const serial = decrypted.length > 11 ? reader.getBitWord(88, 8) : 0;
    const moves = [];
    const maxSlots = Math.min(5, Math.floor(Math.max(0, decrypted.length * 8 - 96) / 5));
    for (let i = 0; i < maxSlots; i++) {
      const code = reader.getBitWord(96 + i * 5, 5);
      const faceIdx = code >> 1;
      if (faceIdx >= MOYU_FACES.length) continue;
      const face = MOYU_FACES[faceIdx];
      const direction = code & 1;
      const move = face + (direction === 1 ? "'" : '');
      const timestamp = reader.getBitWord(8 + i * 16, 16);
      const slotSerial = (serial - i + 256) % 256;
      moves.push({
        type: 'MOVE',
        protocol: 'wcu',
        opcode,
        face,
        direction,
        move,
        serial: slotSerial,
        cubeTimestamp: timestamp
      });
    }
    if (moves.length === 0) {
      return { type: 'UNKNOWN', protocol: 'wcu', opcode, decrypted };
    }
    return {
      ...moves[0],
      moves,
      decrypted
    };
  }

  if (opcode === 0xac) {
    const dv = new DataView(decrypted.buffer, decrypted.byteOffset, decrypted.byteLength);
    if (decrypted.length >= 17) {
      const [qx, qy, qz, qw] = normalizeQuaternion(
        dv.getInt32(1, false),
        dv.getInt32(5, false),
        dv.getInt32(9, false),
        dv.getInt32(13, false)
      );
      return {
        type: 'GYRO',
        protocol: 'wcu',
        opcode,
        quaternion: { qx, qy, qz, qw },
        decrypted
      };
    }
    if (decrypted.length >= 9) {
      const [qx, qy, qz, qw] = normalizeQuaternion(
        dv.getInt16(1, true),
        dv.getInt16(3, true),
        dv.getInt16(5, true),
        dv.getInt16(7, true)
      );
      return {
        type: 'GYRO',
        protocol: 'wcu',
        opcode,
        quaternion: { qx, qy, qz, qw },
        decrypted
      };
    }
  }

  if (!shouldDecrypt) {
    return decodeClassicMoyuPacket(bytes);
  }

  return { type: 'UNKNOWN', protocol: 'wcu', opcode, decrypted };
}

export class MoyuDriver extends SmartCubeDriver {
  constructor(options = {}) {
    super({
      ...options,
      brand: 'moyu',
      requiresMac: true,
      macAddress: options.macAddress || null
    });
    this.protocolVariant = 'wcu';
    this.sessionKey = null;
    this.sessionIv = null;
    this.writeChar = null;
    this.notifyChar = null;
    this._lastMoveSerial = null;
    this.writeQueue = new GattWriteQueue();
    this._onDisconnected = this._handleDisconnected.bind(this);
    this._onNotification = this._handleNotification.bind(this);

    if (this.macAddress) {
      this.setMacAddress(this.macAddress);
    }
  }

  setMacAddress(mac) {
    if (!mac) return;
    this.macAddress = mac;
    try {
      const { key, iv } = deriveMoyuKeyAndIv(mac);
      this.sessionKey = key;
      this.sessionIv = iv;
    } catch (err) {
      console.warn('Failed to derive MoYu key from MAC:', err);
    }
  }

  getBluetoothRequestOptions() {
    return {
      filters: MOYU_NAME_PREFIXES.map((namePrefix) => ({ namePrefix })),
      optionalServices: [...MOYU_SERVICES]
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
      let discoveredServices = Array.isArray(context?.discoveredServices)
        ? [...context.discoveredServices]
        : [];
      if (discoveredServices.length === 0 && typeof this.server.getPrimaryServices === 'function') {
        try {
          discoveredServices = await this.server.getPrimaryServices();
        } catch {
          // Ignore
        }
      }

      const specs = [
        {
          variant: 'wcu',
          serviceUuid: MOYU_WCU_SERVICE_8535,
          notifyUuids: [MOYU_WCU_NOTIFY_8535],
          writeUuids: [MOYU_WCU_WRITE_8535]
        },
        {
          variant: 'wcu',
          serviceUuid: MOYU_WCU_SERVICE_7735,
          notifyUuids: [MOYU_WCU_NOTIFY_7735],
          writeUuids: [MOYU_WCU_WRITE_7735, MOYU_WCU_WRITE_7735_ALT]
        },
        {
          variant: 'classic',
          serviceUuid: MOYU_CLASSIC_SERVICE,
          notifyUuids: [MOYU_CLASSIC_NOTIFY],
          writeUuids: [MOYU_CLASSIC_WRITE]
        }
      ];

      let resolvedService = null;
      let notifyChar = null;
      let writeChar = null;

      for (const spec of specs) {
        let svc = discoveredServices.find(
          (s) => toUuid128(s.uuid) === toUuid128(spec.serviceUuid)
        ) || null;
        if (!svc) {
          svc = await this.server.getPrimaryService(spec.serviceUuid).catch(() => null);
        }
        if (!svc) continue;

        let allChars = [];
        if (typeof svc.getCharacteristics === 'function') {
          try {
            allChars = await svc.getCharacteristics();
          } catch {
            allChars = [];
          }
        }

        for (const nu of spec.notifyUuids) {
          notifyChar = allChars.find((c) => toUuid128(c.uuid) === toUuid128(nu))
            || await svc.getCharacteristic(nu).catch(() => null);
          if (notifyChar) break;
        }
        for (const wu of spec.writeUuids) {
          writeChar = allChars.find((c) => toUuid128(c.uuid) === toUuid128(wu))
            || await svc.getCharacteristic(wu).catch(() => null);
          if (writeChar) break;
        }
        if (!notifyChar && allChars.length > 0) {
          notifyChar = allChars.find((c) => c.properties?.notify || c.properties?.indicate) || null;
        }
        if (!writeChar && allChars.length > 0) {
          writeChar = allChars.find((c) => c.properties?.write || c.properties?.writeWithoutResponse) || null;
        }

        if (notifyChar) {
          resolvedService = svc;
          this.protocolVariant = spec.variant;
          break;
        }
      }

      if (!resolvedService || !notifyChar) {
        throw new Error('NotFoundError: No compatible MoYu GATT service found');
      }

      this.notifyChar = notifyChar;
      this.writeChar = writeChar;
      this._lastMoveSerial = null;

      if (this.notifyChar.removeEventListener) {
        this.notifyChar.removeEventListener('characteristicvaluechanged', this._onNotification);
      }
      this.notifyChar.addEventListener('characteristicvaluechanged', this._onNotification);
      await this.notifyChar.startNotifications();

      this._emitStatus('connected');
      return {
        deviceName: this.device.name || 'MoYu AI Cube',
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

  async sendCommand(rawBytes) {
    return this.writeQueue.enqueue(async () => {
      if (!this.writeChar || !this.device?.gatt?.connected) {
        throw new Error('NetworkError: GATT server is disconnected');
      }
      const raw = rawBytes instanceof Uint8Array ? rawBytes : Uint8Array.from(rawBytes);
      const data = (this.protocolVariant === 'wcu' && this.sessionKey && this.sessionIv && raw.length >= 16)
        ? encryptMoyuPacket(raw, this.sessionKey, this.sessionIv)
        : raw;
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
    if (!this.writeChar || this.protocolVariant !== 'wcu') return;
    const cmd = new Uint8Array(20);
    cmd[0] = 0xa3;
    await this.sendCommand(cmd).catch(() => {});
  }

  async requestBattery() {
    if (this.writeChar && this.protocolVariant === 'wcu') {
      const cmd = new Uint8Array(20);
      cmd[0] = 0xa4;
      await this.sendCommand(cmd).catch(() => {});
    }
    return this.batteryLevel;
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
    this._lastMoveSerial = null;
  }

  _handleNotification(event) {
    try {
      const dv = event?.target?.value;
      if (!dv) return;
      const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      const decoded = decodeMoyuPacket(bytes, this.sessionKey, this.sessionIv, {
        protocol: this.protocolVariant
      });

      if (decoded.type === 'MOVE') {
        const items = Array.isArray(decoded.moves) ? decoded.moves : [decoded];
        if (decoded.protocol === 'wcu') {
          const serial = typeof decoded.serial === 'number' ? decoded.serial : 0;
          const delta = this._lastMoveSerial === null
            ? 1
            : (serial - this._lastMoveSerial + 256) % 256;
          if (delta === 0) {
            return;
          }
          const count = Math.min(delta, items.length);
          for (let idx = count - 1; idx >= 0; idx--) {
            const m = items[idx];
            const slotSerial = (serial - idx + 256) % 256;
            this._emitMove({
              move: m.move,
              face: m.face,
              direction: m.direction,
              timestamp: m.cubeTimestamp || Date.now(),
              serial: slotSerial
            });
          }
          this._lastMoveSerial = serial;
        } else {
          for (const m of items) {
            this._emitMove({
              move: m.move,
              face: m.face,
              direction: m.direction,
              timestamp: m.cubeTimestamp || Date.now(),
              serial: m.serial
            });
          }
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
      console.warn('MoYu packet processing error:', err.message);
    }
  }
}

export const moyuDriver = new MoyuDriver();
export default MoyuDriver;
