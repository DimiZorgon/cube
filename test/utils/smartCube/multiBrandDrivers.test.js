import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  SmartCubeDriver,
  MacRequiredError,
  clampBatteryLevel,
  normalizeQuaternion
} from '../../../src/utils/smartCube/smartCubeDriver.js';
import {
  GanBleDriver
} from '../../../src/utils/smartCube/ganBleDriver.js';
import {
  deriveKeyAndIv,
  encryptPacket,
  decodeGen2Packet,
  decodeGen3Packet,
  decodeGen4Packet,
  SOLVED_FACELETS
} from '../../../src/utils/smartCube/ganProtocol.js';
import {
  GoCubeDriver,
  GOCUBE_SERVICE,
  GOCUBE_WRITE_CHARACTERISTIC,
  GOCUBE_NOTIFY_CHARACTERISTIC,
  GOCUBE_FACES,
  computeGoCubeChecksum,
  decodeGoCubePacket
} from '../../../src/utils/smartCube/drivers/goCubeDriver.js';
import {
  QiYiDriver,
  QIYI_SERVICE,
  QIYI_CHARACTERISTIC,
  QIYI_MOVES,
  qiyiCrc16,
  buildQiyiFrame,
  encodeQiyiPacket,
  decodeQiyiPacket,
  buildQiyiHelloPacket,
  buildQiyiAckPacket
} from '../../../src/utils/smartCube/drivers/qiyiDriver.js';
import {
  MoyuDriver,
  MOYU_WCU_SERVICE_8535,
  MOYU_WCU_NOTIFY_8535,
  MOYU_WCU_WRITE_8535,
  MOYU_WCU_SERVICE_7735,
  MOYU_WCU_NOTIFY_7735,
  MOYU_WCU_WRITE_7735,
  MOYU_CLASSIC_SERVICE,
  MOYU_CLASSIC_NOTIFY,
  MOYU_CLASSIC_WRITE,
  MOYU_FACES,
  deriveMoyuKeyAndIv,
  encryptMoyuPacket,
  decodeMoyuPacket
} from '../../../src/utils/smartCube/drivers/moyuDriver.js';
import {
  MultiBrandSmartCubeDriver,
  detectDriverBrand,
  getMultiBrandRequestDeviceOptions,
  BRAND_REQUIRES_MAC
} from '../../../src/utils/smartCube/smartCubeDriverManager.js';

function createMockCharacteristic(uuid, properties = { notify: true, write: true }) {
  const listeners = new Map();
  return {
    uuid,
    properties,
    writeValueWithResponse: vi.fn().mockResolvedValue(undefined),
    writeValueWithoutResponse: vi.fn().mockResolvedValue(undefined),
    startNotifications: vi.fn().mockResolvedValue(undefined),
    addEventListener: vi.fn((type, cb) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(cb);
    }),
    removeEventListener: vi.fn((type, cb) => {
      listeners.get(type)?.delete(cb);
    }),
    emitNotification(bytes) {
      const arr = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
      const dv = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
      for (const cb of listeners.get('characteristicvaluechanged') || []) {
        cb({ target: { value: dv } });
      }
    }
  };
}

function createMockDevice({ name, services, manufacturerData = null }) {
  const serviceList = services.map((s) => ({
    uuid: s.uuid,
    getCharacteristics: vi.fn().mockResolvedValue(s.chars),
    getCharacteristic: vi.fn(async (cuuid) => {
      const found = s.chars.find((c) => c.uuid.toLowerCase() === String(cuuid).toLowerCase());
      if (!found) throw new Error(`Characteristic ${cuuid} not found`);
      return found;
    })
  }));

  const server = {
    connected: true,
    getPrimaryServices: vi.fn().mockResolvedValue(serviceList),
    getPrimaryService: vi.fn(async (suuid) => {
      const found = serviceList.find((s) => s.uuid.toLowerCase() === String(suuid).toLowerCase());
      if (!found) throw new Error(`Service ${suuid} not found`);
      return found;
    })
  };

  return {
    name,
    manufacturerData,
    gatt: {
      connected: true,
      connect: vi.fn().mockResolvedValue(server),
      disconnect: vi.fn(() => {
        server.connected = false;
      })
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    _server: server
  };
}

function buildMoyuMoveHistoryPacket(serial, movesList, key, iv) {
  // MOYU_FACES = ['F', 'B', 'U', 'D', 'L', 'R']
  const buf = new Uint8Array(20);
  buf[0] = 0xa5;
  buf[11] = serial & 0xff;
  const setBits = (bitOff, len, val) => {
    for (let i = 0; i < len; i++) {
      const bit = (val >> (len - 1 - i)) & 1;
      const pos = bitOff + i;
      const byteIdx = Math.floor(pos / 8);
      const shift = 7 - (pos % 8);
      if (bit) buf[byteIdx] |= 1 << shift;
    }
  };
  for (let idx = 0; idx < Math.min(5, movesList.length); idx++) {
    const notation = movesList[idx];
    const face = notation[0];
    const dir = notation.endsWith("'") ? 1 : 0;
    const faceIdx = MOYU_FACES.indexOf(face);
    const code = (faceIdx << 1) | dir;
    setBits(96 + idx * 5, 5, code);
  }
  return encryptMoyuPacket(buf, key, iv);
}

function buildGoCubeFrame(msgType, payload = []) {
  const body = payload instanceof Uint8Array ? Array.from(payload) : payload;
  const len = 1 + body.length + 1 + 2; // msgType + payload + checksum + \r\n
  const headerAndBody = [0x2a, len, msgType, ...body];
  const checksum = computeGoCubeChecksum(headerAndBody);
  return new Uint8Array([...headerAndBody, checksum, 0x0d, 0x0a]);
}

describe('SmartCubeDriver base contract & helpers', () => {
  it('enforces common interface properties, subscribeMove, and helpers', () => {
    const drv = new SmartCubeDriver({ brand: 'qiyi', requiresMac: true });
    expect(drv.brand).toBe('qiyi');
    expect(drv.requiresMac).toBe(true);
    expect(clampBatteryLevel(142)).toBe(100);
    expect(clampBatteryLevel(-5)).toBe(0);
    expect(clampBatteryLevel(NaN)).toBeNull();
    expect(normalizeQuaternion(0, 0, 0, 0)).toEqual([0, 0, 0, 1]);
    const q = normalizeQuaternion(0, 3, 0, 4);
    expect(q[1]).toBeCloseTo(0.6, 5);
    expect(q[3]).toBeCloseTo(0.8, 5);

    const onMove = vi.fn();
    const sharedSub = vi.fn();
    const exclSub = vi.fn();
    drv.onMove = onMove;

    const unsubShared = drv.subscribeMove(sharedSub);
    drv._emitMove({ move: 'R' });
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(sharedSub).toHaveBeenCalledTimes(1);

    const unsubExcl = drv.subscribeMove(exclSub, { exclusive: true });
    drv._emitMove({ move: "U'" });
    expect(exclSub).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledTimes(1);

    unsubExcl();
    unsubShared();
    drv._emitMove({ move: 'F' });
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(sharedSub).toHaveBeenCalledTimes(1);

    const err = new MacRequiredError('moyu', 'WCU_MY32_1234');
    expect(err.code).toBe('MAC_REQUIRED');
    expect(err.brand).toBe('moyu');
  });
});

describe('GAN BLE Driver (Gen2 / Gen3 / Gen4)', () => {
  it('exposes brand="gan" and requiresMac=true', () => {
    const driver = new GanBleDriver();
    expect(driver.brand).toBe('gan');
    expect(driver.requiresMac).toBe(true);
    const opts = driver.getBluetoothRequestOptions();
    expect(opts.filters.some((f) => f.namePrefix === 'GAN')).toBe(true);
  });

  it('decodes Gen2 simulated move, battery, gyro, and facelets frames', () => {
    const { key, iv } = deriveKeyAndIv('DC:BE:4A:16:14:01');

    // Gen2 Move: mode=0x2 (4b), serial=7 (8b), face=2 ('F', 4b), dir=1 (1b)
    const rawMove = new Uint8Array(20);
    rawMove[0] = (0x02 << 4) | 0x00;
    rawMove[1] = (0x07 << 4) | 0x02; // face=2 ('F')
    rawMove[2] = 0x80; // dir=1
    const decMove = decodeGen2Packet(encryptPacket(rawMove, key, iv), key, iv);
    expect(decMove.type).toBe('MOVE');
    expect(decMove.move).toBe("F'");
    expect(decMove.serial).toBe(7);

    // Gen2 Battery: mode=0x9 (4b), level at bits 8..15 -> byte 1 = 82
    const rawBatt = new Uint8Array(20);
    rawBatt[0] = 0x90;
    rawBatt[1] = 82;
    const decBatt = decodeGen2Packet(encryptPacket(rawBatt, key, iv), key, iv);
    expect(decBatt.type).toBe('BATTERY');
    expect(decBatt.batteryLevel).toBe(82);

    // Gen2 Solved Facelets: mode=0x4, cp=0..7, co=0, ep=0..11, eo=0
    const rawFace = new Uint8Array(20);
    rawFace[0] = 0x40;
    // Set cp[0..6] = [0,1,2,3,4,5,6] at bit 12 (3 bits each)
    const setBits = (buf, bitOff, len, val) => {
      for (let i = 0; i < len; i++) {
        const bit = (val >> (len - 1 - i)) & 1;
        const pos = bitOff + i;
        const byteIdx = Math.floor(pos / 8);
        const shift = 7 - (pos % 8);
        if (bit) buf[byteIdx] |= 1 << shift;
      }
    };
    for (let i = 0; i < 7; i++) setBits(rawFace, 12 + i * 3, 3, i);
    for (let i = 0; i < 11; i++) setBits(rawFace, 47 + i * 4, 4, i);
    const decFace = decodeGen2Packet(encryptPacket(rawFace, key, iv), key, iv);
    expect(decFace.type).toBe('FACELETS');
    expect(decFace.facelets).toBe(SOLVED_FACELETS);
  });

  it('decodes Gen3 simulated move and battery frames', () => {
    const { key, iv } = deriveKeyAndIv('AA:BB:CC:DD:EE:FF');

    // Gen3 Move: magic=0x55, mode=0x01, len=7, ts=10, serial=3, dir=0, rawFace=2 ('U')
    const rawMove = new Uint8Array(16);
    rawMove[0] = 0x55;
    rawMove[1] = 0x01;
    rawMove[2] = 7;
    rawMove[3] = 10;
    rawMove[7] = 3;
    rawMove[9] = 2; // dir=0, face=2 ('U')
    const decMove = decodeGen3Packet(encryptPacket(rawMove, key, iv), key, iv);
    expect(decMove.type).toBe('MOVE');
    expect(decMove.move).toBe('U');
    expect(decMove.serial).toBe(3);

    // Gen3 Battery: magic=0x55, mode=0x03, len=1, level=67
    const rawBatt = new Uint8Array(16);
    rawBatt[0] = 0x55;
    rawBatt[1] = 0x03;
    rawBatt[2] = 1;
    rawBatt[3] = 67;
    const decBatt = decodeGen3Packet(encryptPacket(rawBatt, key, iv), key, iv);
    expect(decBatt.type).toBe('BATTERY');
    expect(decBatt.batteryLevel).toBe(67);
  });

  it('decodes Gen4 simulated frames and dispatches GATT notifications', async () => {
    const cmdChar = createMockCharacteristic('0000fff5-0000-1000-8000-00805f9b34fb', { write: true });
    const stateChar = createMockCharacteristic('0000fff6-0000-1000-8000-00805f9b34fb', { notify: true });
    const device = createMockDevice({
      name: 'GAN16ui_TEST',
      services: [{ uuid: '0000fff0-0000-1000-8000-00805f9b34fb', chars: [cmdChar, stateChar] }]
    });

    const driver = new GanBleDriver({ macAddress: 'DC:BE:4A:16:14:01' });
    const moves = [];
    const batteries = [];
    driver.onMove = (m) => moves.push(m);
    driver.onBattery = (b) => batteries.push(b);

    await driver.connect(device);

    const { key, iv } = deriveKeyAndIv('DC:BE:4A:16:14:01');

    const moveFrame = new Uint8Array(20);
    moveFrame[0] = 0x01;
    moveFrame[6] = 0x02;
    moveFrame[8] = 32; // 'R' CW
    stateChar.emitNotification(encryptPacket(moveFrame, key, iv));

    const battFrame = new Uint8Array(20);
    battFrame[0] = 0xef;
    battFrame[1] = 0x01;
    battFrame[2] = 94;
    stateChar.emitNotification(encryptPacket(battFrame, key, iv));

    expect(moves).toHaveLength(1);
    expect(moves[0].move).toBe('R');
    expect(batteries).toEqual([94]);
    expect(decodeGen4Packet(moveFrame).move).toBe('R');
  });
});

describe('GoCube Driver', () => {
  it('exposes brand="gocube" and requiresMac=false', () => {
    const driver = new GoCubeDriver();
    expect(driver.brand).toBe('gocube');
    expect(driver.requiresMac).toBe(false);
  });

  it('decodes move (0x01), facelets (0x02), gyro ASCII & binary (0x03), battery (0x05), and rejects bad frames', () => {
    // 0x01 Move: 'R' (4*2=8) CW and "U'" (2*2+1=5) CCW
    const moveFrame = buildGoCubeFrame(0x01, [4 << 1, 0x00, (2 << 1) | 1, 0x01]);
    const decMove = decodeGoCubePacket(moveFrame);
    expect(decMove.type).toBe('MOVE');
    expect(decMove.moves.map((m) => m.move)).toEqual(['R', "U'"]);

    // 0x02 Solved facelets in GoCube order [B, F, U, D, R, L]
    const statePayload = [];
    for (let f = 0; f < 6; f++) {
      for (let s = 0; s < 9; s++) statePayload.push(f);
    }
    const faceFrame = buildGoCubeFrame(0x02, statePayload);
    const decFace = decodeGoCubePacket(faceFrame);
    expect(decFace.type).toBe('FACELETS');
    expect(decFace.facelets).toBe(SOLVED_FACELETS);
    expect(GOCUBE_FACES).toEqual(['B', 'F', 'U', 'D', 'R', 'L']);

    // 0x03 Gyro ASCII "0#3000#0#4000"
    const asciiBytes = Array.from(new TextEncoder().encode('0#3000#0#4000'));
    const decGyroAscii = decodeGoCubePacket(buildGoCubeFrame(0x03, asciiBytes));
    expect(decGyroAscii.type).toBe('GYRO');
    expect(decGyroAscii.quaternion.qy).toBeCloseTo(0.6, 5);
    expect(decGyroAscii.quaternion.qw).toBeCloseTo(0.8, 5);

    // 0x03 Gyro Binary 4x int16 LE
    const binBuf = new ArrayBuffer(8);
    const dv = new DataView(binBuf);
    dv.setInt16(0, 0, true);
    dv.setInt16(2, 0, true);
    dv.setInt16(4, 3000, true);
    dv.setInt16(6, 4000, true);
    const decGyroBin = decodeGoCubePacket(buildGoCubeFrame(0x03, new Uint8Array(binBuf)));
    expect(decGyroBin.type).toBe('GYRO');
    expect(decGyroBin.quaternion.qz).toBeCloseTo(0.6, 5);

    // 0x05 Battery
    const decBatt = decodeGoCubePacket(buildGoCubeFrame(0x05, [88]));
    expect(decBatt.type).toBe('BATTERY');
    expect(decBatt.batteryLevel).toBe(88);

    // Invalid checksum & invalid header
    const badChecksum = Uint8Array.from(decBatt ? buildGoCubeFrame(0x05, [88]) : []);
    badChecksum[badChecksum.length - 3] ^= 0xff;
    expect(decodeGoCubePacket(badChecksum).type).toBe('INVALID');
    expect(decodeGoCubePacket([0x00, 0x05, 0x05, 50, 0x00, 0x0d, 0x0a]).type).toBe('INVALID');
  });

  it('connects without MAC and emits GATT notifications', async () => {
    const writeChar = createMockCharacteristic(GOCUBE_WRITE_CHARACTERISTIC, { write: true });
    const notifyChar = createMockCharacteristic(GOCUBE_NOTIFY_CHARACTERISTIC, { notify: true });
    const device = createMockDevice({
      name: 'GoCube_1234',
      services: [{ uuid: GOCUBE_SERVICE, chars: [writeChar, notifyChar] }]
    });

    const driver = new GoCubeDriver();
    const moves = [];
    driver.onMove = (m) => moves.push(m);

    const res = await driver.connect(device);
    expect(res.brand).toBe('gocube');
    expect(res.macAddress).toBeNull();

    notifyChar.emitNotification(buildGoCubeFrame(0x01, [2 << 1, 0x00])); // 'U'
    expect(moves.map((m) => m.move)).toEqual(['U']);

    await driver.requestBattery();
    await driver.requestFacelets();
    expect(writeChar.writeValueWithResponse).toHaveBeenCalledTimes(2);
  });
});

describe('QiYi Smart Cube Driver', () => {
  it('computes Modbus CRC-16, encrypts/decrypts ECB frames, and decodes CubeHello (0x02) & StateChange (0x03)', () => {
    const driver = new QiYiDriver();
    expect(driver.brand).toBe('qiyi');
    expect(driver.requiresMac).toBe(true);

    // Solved facelets in QiYi nibbles: blocks [L=0, R=1, D=2, U=3, F=4, B=5]
    const buildSolvedFaceletPayload = (moveByte, battery) => {
      const stickers = [];
      for (let b = 0; b < 6; b++) {
        for (let s = 0; s < 9; s++) stickers.push(b);
      }
      const packed = new Uint8Array(27);
      for (let i = 0; i < 27; i++) {
        packed[i] = (stickers[i * 2] & 0x0f) | ((stickers[i * 2 + 1] & 0x0f) << 4);
      }
      const payload = new Uint8Array(29);
      payload.set(packed, 0);
      payload[27] = moveByte;
      payload[28] = battery;
      return payload;
    };

    const ts = [0x01, 0x02, 0x03, 0x04];
    const encHello = encodeQiyiPacket(0x02, buildSolvedFaceletPayload(0, 76), ts);
    const decHello = decodeQiyiPacket(encHello);
    expect(decHello.type).toBe('FACELETS');
    expect(decHello.facelets).toBe(SOLVED_FACELETS);
    expect(decHello.batteryLevel).toBe(76);

    // Verify all 12 move codes (1..12)
    for (let code = 1; code <= 12; code++) {
      const encMove = encodeQiyiPacket(0x03, buildSolvedFaceletPayload(code, 91), ts);
      const decMove = decodeQiyiPacket(encMove);
      expect(decMove.type).toBe('MOVE');
      expect(decMove.move).toBe(QIYI_MOVES[code - 1]);
      expect(decMove.batteryLevel).toBe(91);
    }

    // Verify AppHello & ACK packets round-trip through decodeQiyiPacket
    const appHello = buildQiyiHelloPacket('AA:BB:CC:DD:EE:FF');
    const decAppHello = decodeQiyiPacket(appHello);
    expect(decAppHello.opcode).toBe(0x01);

    const ack = buildQiyiAckPacket(decHello);
    const decAck = decodeQiyiPacket(ack);
    expect(decAck.opcode).toBe(0x02);
    expect(Array.from(decAck.tsBytes)).toEqual(ts);

    // CRC check rejects corruption
    const rawFrame = buildQiyiFrame(0x02, [], ts);
    expect(qiyiCrc16(rawFrame.subarray(0, rawFrame.length - 2))).toBe(
      rawFrame[rawFrame.length - 2] | (rawFrame[rawFrame.length - 1] << 8)
    );
    rawFrame[rawFrame.length - 1] ^= 0x01;
    expect(decodeQiyiPacket(rawFrame, { encrypted: false }).type).toBe('INVALID');
  });

  it('sends AppHello on connect and sends ACK upon StateChange notification', async () => {
    const qiyiChar = createMockCharacteristic(QIYI_CHARACTERISTIC, { notify: true, write: true });
    const device = createMockDevice({
      name: 'QY-SC-8899',
      services: [{ uuid: QIYI_SERVICE, chars: [qiyiChar] }]
    });

    const driver = new QiYiDriver({ macAddress: '11:22:33:44:55:66' });
    const moves = [];
    const batteries = [];
    driver.onMove = (m) => moves.push(m);
    driver.onBattery = (b) => batteries.push(b);

    await driver.connect(device);
    expect(qiyiChar.writeValueWithResponse).toHaveBeenCalledTimes(1); // AppHello

    const payload = new Uint8Array(29);
    payload[27] = 8; // "U"
    payload[28] = 85;
    qiyiChar.emitNotification(encodeQiyiPacket(0x03, payload, [0, 0, 0, 1]));

    await new Promise((r) => setTimeout(r, 10));
    expect(moves.map((m) => m.move)).toEqual(['U']);
    expect(batteries).toEqual([85]);
    expect(qiyiChar.writeValueWithResponse).toHaveBeenCalledTimes(2); // AppHello + ACK
  });
});

describe('MoYu AI Driver (WCU_MY32 8535 & 7735 + Classic 0x1000)', () => {
  it('derives key/iv and decodes WCU_MY32 encrypted frames (0xA3, 0xA4, 0xA5, 0xAC) and classic 0x1000 frames', () => {
    const mac = 'AA:BB:CC:DD:EE:01';
    const { key, iv } = deriveMoyuKeyAndIv(mac);
    expect(key).toHaveLength(16);
    expect(iv).toHaveLength(16);

    // 0xA3 Facelets (32 bytes = 2 AES blocks): 54 nibbles in FBUDLR order
    const rawFace = new Uint8Array(32);
    rawFace[0] = 0xa3;
    const stickers = [];
    for (let f = 0; f < 6; f++) {
      for (let s = 0; s < 9; s++) stickers.push(f);
    }
    for (let i = 0; i < 27; i++) {
      rawFace[1 + i] = ((stickers[i * 2] & 0x0f) << 4) | (stickers[i * 2 + 1] & 0x0f);
    }
    const decFace = decodeMoyuPacket(encryptMoyuPacket(rawFace, key, iv), key, iv);
    expect(decFace.type).toBe('FACELETS');
    expect(decFace.facelets).toBe(SOLVED_FACELETS);
    expect(MOYU_FACES).toEqual(['F', 'B', 'U', 'D', 'L', 'R']);

    // 0xA4 Battery
    const rawBatt = new Uint8Array(20);
    rawBatt[0] = 0xa4;
    rawBatt[1] = 73;
    const decBatt = decodeMoyuPacket(encryptMoyuPacket(rawBatt, key, iv), key, iv);
    expect(decBatt.type).toBe('BATTERY');
    expect(decBatt.batteryLevel).toBe(73);

    // 0xA5 Move: bit 88..95 serial=4, bit 96..100 code = (faceIdx=5 ('R') << 1) | 1 ("'") = 11 -> top 5 bits of byte 12
    const rawMove = new Uint8Array(20);
    rawMove[0] = 0xa5;
    rawMove[11] = 4;
    rawMove[12] = 11 << 3;
    const decMove = decodeMoyuPacket(encryptMoyuPacket(rawMove, key, iv), key, iv);
    expect(decMove.type).toBe('MOVE');
    expect(decMove.move).toBe("R'");
    expect(decMove.serial).toBe(4);
    expect(decMove.moves[0].serial).toBe(4);
    expect(decMove.moves[1].serial).toBe(3);

    // 0xAC Gyro (4x int32 BE)
    const rawGyro = new Uint8Array(20);
    rawGyro[0] = 0xac;
    const dv = new DataView(rawGyro.buffer);
    dv.setInt32(1, 0, false);
    dv.setInt32(5, 30000, false);
    dv.setInt32(9, 0, false);
    dv.setInt32(13, 40000, false);
    const decGyro = decodeMoyuPacket(encryptMoyuPacket(rawGyro, key, iv), key, iv);
    expect(decGyro.type).toBe('GYRO');
    expect(decGyro.quaternion.qy).toBeCloseTo(0.6, 5);
    expect(decGyro.quaternion.qw).toBeCloseTo(0.8, 5);

    // Classic 0x1000 unencrypted move: 1 move, face=2 ('U'), dir=1 (CW)
    const classicMove = decodeMoyuPacket([0x01, 2, 1], null, null, { protocol: 'classic' });
    expect(classicMove.type).toBe('MOVE');
    expect(classicMove.move).toBe('U');

    const classicBatt = decodeMoyuPacket([0x04, 62], null, null, { protocol: 'classic' });
    expect(classicBatt.type).toBe('BATTERY');
    expect(classicBatt.batteryLevel).toBe(62);
  });

  it('connects to both WCU_MY32 UUIDs (7735 & 8535) and classic 0x1000', async () => {
    const cases = [
      {
        name: 'WCU_MY32_7735',
        svc: MOYU_WCU_SERVICE_7735,
        notify: MOYU_WCU_NOTIFY_7735,
        write: MOYU_WCU_WRITE_7735,
        variant: 'wcu'
      },
      {
        name: 'WCU_MY32_8535',
        svc: MOYU_WCU_SERVICE_8535,
        notify: MOYU_WCU_NOTIFY_8535,
        write: MOYU_WCU_WRITE_8535,
        variant: 'wcu'
      },
      {
        name: 'MHC_CLASSIC',
        svc: MOYU_CLASSIC_SERVICE,
        notify: MOYU_CLASSIC_NOTIFY,
        write: MOYU_CLASSIC_WRITE,
        variant: 'classic'
      }
    ];

    for (const c of cases) {
      const notifyChar = createMockCharacteristic(c.notify, { notify: true });
      const writeChar = createMockCharacteristic(c.write, { write: true });
      const device = createMockDevice({
        name: c.name,
        services: [{ uuid: c.svc, chars: [notifyChar, writeChar] }]
      });
      const driver = new MoyuDriver({ macAddress: 'AA:BB:CC:DD:EE:01' });
      const res = await driver.connect(device);
      expect(res.brand).toBe('moyu');
      expect(driver.protocolVariant).toBe(c.variant);
      expect(driver.requiresMac).toBe(true);
    }
  });

  it('emits only new 0xA5 moves in chronological order with per-slot serials and deduplicates', async () => {
    const mac = 'AA:BB:CC:DD:EE:01';
    const { key, iv } = deriveMoyuKeyAndIv(mac);
    const notifyChar = createMockCharacteristic(MOYU_WCU_NOTIFY_7735, { notify: true });
    const writeChar = createMockCharacteristic(MOYU_WCU_WRITE_7735, { write: true });
    const device = createMockDevice({
      name: 'WCU_MY32_HIST',
      services: [{ uuid: MOYU_WCU_SERVICE_7735, chars: [notifyChar, writeChar] }]
    });

    const driver = new MoyuDriver({ macAddress: mac });
    const emitted = [];
    driver.onMove = (m) => emitted.push({ move: m.move, serial: m.serial });
    await driver.connect(device);

    // Packet 1 (serial=10, slot0='R', slot1='U' prior history) -> emits ONLY 'R' (serial 10)
    notifyChar.emitNotification(buildMoyuMoveHistoryPacket(10, ['R', 'U'], key, iv));
    expect(emitted).toEqual([{ move: 'R', serial: 10 }]);

    // Packet 2 (serial=11, slot0='F', slot1='R') -> emits ONLY 'F' (serial 11), NOT 'R' again
    notifyChar.emitNotification(buildMoyuMoveHistoryPacket(11, ['F', 'R'], key, iv));
    expect(emitted).toEqual([
      { move: 'R', serial: 10 },
      { move: 'F', serial: 11 }
    ]);

    // Packet 3 (serial=11 duplicate) -> emits nothing
    notifyChar.emitNotification(buildMoyuMoveHistoryPacket(11, ['F', 'R'], key, iv));
    expect(emitted).toHaveLength(2);

    // Packet 4 (serial=13 skipped 12, slot0='L', slot1='D', slot2='F') -> emits 'D' (12) then 'L' (13)
    notifyChar.emitNotification(buildMoyuMoveHistoryPacket(13, ['L', 'D', 'F'], key, iv));
    expect(emitted).toEqual([
      { move: 'R', serial: 10 },
      { move: 'F', serial: 11 },
      { move: 'D', serial: 12 },
      { move: 'L', serial: 13 }
    ]);

    // Packet 5 (wraparound 255 -> 1: skipped 0, slot0='B', slot1='F') -> tests code===0 ('F') + wraparound
    driver._lastMoveSerial = 255;
    notifyChar.emitNotification(buildMoyuMoveHistoryPacket(1, ['B', 'F'], key, iv));
    expect(emitted.slice(4)).toEqual([
      { move: 'F', serial: 0 },
      { move: 'B', serial: 1 }
    ]);

    // Disconnect resets _lastMoveSerial so next connect starts fresh
    driver.disconnect();
    expect(driver._lastMoveSerial).toBeNull();
  });
});

describe('MultiBrandSmartCubeDriver & detectDriverBrand', () => {
  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear()
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects all 4 brands accurately including shared UUID disambiguation', () => {
    expect(detectDriverBrand({ name: 'WCU_MY32_1' })).toBe('moyu');
    expect(detectDriverBrand({ name: 'Cube' }, [MOYU_WCU_SERVICE_7735])).toBe('moyu');
    expect(detectDriverBrand({ name: 'Cube' }, [MOYU_WCU_SERVICE_8535])).toBe('moyu');
    expect(detectDriverBrand({ name: 'Cube' }, [MOYU_CLASSIC_SERVICE])).toBe('moyu');

    expect(detectDriverBrand({ name: 'GoCube_A1' })).toBe('gocube');
    expect(detectDriverBrand({ name: 'Rubiks_Connected' })).toBe('gocube');
    expect(
      detectDriverBrand(
        { name: 'Unknown' },
        [GOCUBE_SERVICE],
        { [GOCUBE_SERVICE]: [GOCUBE_NOTIFY_CHARACTERISTIC, GOCUBE_WRITE_CHARACTERISTIC] }
      )
    ).toBe('gocube');
    expect(
      detectDriverBrand(
        { name: 'GAN356i' },
        [GOCUBE_SERVICE],
        { [GOCUBE_SERVICE]: ['28be4cb6-cd67-11e9-a32f-2a2ae2dbcce4'] }
      )
    ).toBe('gan');

    expect(detectDriverBrand({ name: 'QY-SC-01' })).toBe('qiyi');
    expect(
      detectDriverBrand(
        { name: 'Unknown' },
        [QIYI_SERVICE],
        { [QIYI_SERVICE]: [QIYI_CHARACTERISTIC] }
      )
    ).toBe('qiyi');
    expect(
      detectDriverBrand(
        { name: 'Unknown' },
        [QIYI_SERVICE],
        { [QIYI_SERVICE]: ['0000fff5-0000-1000-8000-00805f9b34fb', QIYI_CHARACTERISTIC] }
      )
    ).toBe('gan');

    expect(BRAND_REQUIRES_MAC).toEqual({
      gan: true,
      gocube: false,
      qiyi: true,
      moyu: true
    });
  });

  it('includes all 4 brands in multi-brand Web Bluetooth request options', () => {
    const opts = getMultiBrandRequestDeviceOptions('auto');
    const prefixes = opts.filters.map((f) => f.namePrefix).filter(Boolean);
    expect(prefixes).toEqual(expect.arrayContaining(['GAN', 'GoCube', 'Rubiks', 'QY-SC', 'QiYi', 'WCU_MY', 'MoYu']));
    expect(opts.optionalServices).toEqual(
      expect.arrayContaining([
        GOCUBE_SERVICE,
        QIYI_SERVICE,
        MOYU_WCU_SERVICE_8535,
        MOYU_WCU_SERVICE_7735,
        MOYU_CLASSIC_SERVICE
      ])
    );
  });

  it('connects GoCube without MAC and prompts MAC conditionally for GAN/QiYi/MoYu using pendingDevice', async () => {
    // 1. GoCube connects immediately without MAC
    const gcWrite = createMockCharacteristic(GOCUBE_WRITE_CHARACTERISTIC, { write: true });
    const gcNotify = createMockCharacteristic(GOCUBE_NOTIFY_CHARACTERISTIC, { notify: true });
    const gcDevice = createMockDevice({
      name: 'GoCube_99',
      services: [{ uuid: GOCUBE_SERVICE, chars: [gcWrite, gcNotify] }]
    });

    const manager = new MultiBrandSmartCubeDriver();
    const gcRes = await manager.connect(gcDevice);
    expect(gcRes.brand).toBe('gocube');
    expect(manager.brandRequiresMac).toBe(false);
    manager.disconnect();

    // 2. QiYi without MAC throws MacRequiredError and resumes pendingDevice without re-picking
    const qiyiChar = createMockCharacteristic(QIYI_CHARACTERISTIC, { notify: true, write: true });
    const qiyiDevice = createMockDevice({
      name: 'QY-SC-12',
      services: [{ uuid: QIYI_SERVICE, chars: [qiyiChar] }]
    });

    await expect(manager.connect(qiyiDevice)).rejects.toMatchObject({
      code: 'MAC_REQUIRED',
      brand: 'qiyi'
    });
    expect(manager.brandRequiresMac).toBe(true);

    const requestDeviceSpy = vi.fn();
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: requestDeviceSpy } });

    const resumed = await manager.connect(null, 'AA:BB:CC:DD:EE:11');
    expect(resumed.brand).toBe('qiyi');
    expect(resumed.macAddress).toBe('AA:BB:CC:DD:EE:11');
    expect(requestDeviceSpy).not.toHaveBeenCalled();
    manager.disconnect();

    // 3. MoYu without MAC throws MacRequiredError and resumes with explicit MAC
    const moyuManager = new MultiBrandSmartCubeDriver();
    const moyuNotify = createMockCharacteristic(MOYU_WCU_NOTIFY_7735, { notify: true });
    const moyuWrite = createMockCharacteristic(MOYU_WCU_WRITE_7735, { write: true });
    const moyuDevice = createMockDevice({
      name: 'WCU_MY32_55',
      services: [{ uuid: MOYU_WCU_SERVICE_7735, chars: [moyuNotify, moyuWrite] }]
    });
    await expect(moyuManager.connect(moyuDevice)).rejects.toMatchObject({
      code: 'MAC_REQUIRED',
      brand: 'moyu'
    });
    const moyuResumed = await moyuManager.connect(null, '11:22:33:44:55:66');
    expect(moyuResumed.brand).toBe('moyu');
    expect(moyuResumed.macAddress).toBe('11:22:33:44:55:66');
    moyuManager.disconnect();

    // 4. GAN without MAC throws MacRequiredError (even though GanBleDriver has internal fallback)
    const ganManager = new MultiBrandSmartCubeDriver();
    const ganCmd = createMockCharacteristic('0000fff5-0000-1000-8000-00805f9b34fb', { write: true });
    const ganState = createMockCharacteristic('0000fff6-0000-1000-8000-00805f9b34fb', { notify: true });
    const ganDevice = createMockDevice({
      name: 'GAN16ui_AA',
      services: [{ uuid: '0000fff0-0000-1000-8000-00805f9b34fb', chars: [ganCmd, ganState] }]
    });
    await expect(ganManager.connect(ganDevice)).rejects.toMatchObject({
      code: 'MAC_REQUIRED',
      brand: 'gan'
    });
    const ganResumed = await ganManager.connect(null, 'DC:BE:4A:16:14:01');
    expect(ganResumed.brand).toBe('gan');
    expect(ganResumed.macAddress).toBe('DC:BE:4A:16:14:01');
  });
});
