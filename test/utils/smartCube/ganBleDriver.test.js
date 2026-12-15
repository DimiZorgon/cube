import { describe, it, expect, vi, beforeEach } from 'vitest';
import GanBleDriver, {
  GAN_CIC_LIST,
  extractMacFromManufacturerData,
  GattWriteQueue,
  ganBleDriver,
} from '../../../src/utils/smartCube/ganBleDriver.js';

describe('ganBleDriver', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('extrait la MAC depuis manufacturerData (DataView ou Map)', () => {
    expect(GAN_CIC_LIST).toHaveLength(256);
    expect(extractMacFromManufacturerData(null)).toBeNull();

    const dv = new DataView(new Uint8Array([0x01, 0x14, 0x16, 0x4a, 0xbe, 0xdc]).buffer);
    expect(extractMacFromManufacturerData(dv)).toBe('DC:BE:4A:16:14:01');

    const map = new Map([[GAN_CIC_LIST[0], dv]]);
    expect(extractMacFromManufacturerData(map)).toBe('DC:BE:4A:16:14:01');
  });

  it('exécute la GattWriteQueue séquentiellement dans l ordre FIFO', async () => {
    const queue = new GattWriteQueue();
    const order = [];

    const p1 = queue.enqueue(async () => {
      await new Promise((r) => setTimeout(r, 10));
      order.push(1);
      return 'a';
    });
    const p2 = queue.enqueue(async () => {
      order.push(2);
      return 'b';
    });

    const results = await Promise.all([p1, p2]);
    expect(results).toEqual(['a', 'b']);
    expect(order).toEqual([1, 2]);
  });

  it('instancie GanBleDriver et gère l absence de Web Bluetooth', async () => {
    expect(ganBleDriver).toBeInstanceOf(GanBleDriver);
    const driver = new GanBleDriver({ macAddress: 'AA:BB:CC:DD:EE:FF' });
    expect(driver.macAddress).toBe('AA:BB:CC:DD:EE:FF');

    vi.stubGlobal('navigator', {});
    await expect(driver.connect()).rejects.toThrow();
  });
});
