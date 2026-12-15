import { describe, it, expect } from 'vitest';
import {
  GAN_BASE_KEY,
  GAN_BASE_IV,
  parseMacAddress,
  deriveKeyAndIv,
  encryptGen4Packet,
  decryptGen4Packet,
} from '../../../src/utils/smartCube/aesBlockCipher.js';

describe('aesBlockCipher', () => {
  it('parse une adresse MAC valide et rejette les formats invalides', () => {
    expect(parseMacAddress('DC:BE:4A:16:14:01')).toEqual([0xdc, 0xbe, 0x4a, 0x16, 0x14, 0x01]);
    expect(parseMacAddress('dc-be-4a-16-14-01')).toEqual([0xdc, 0xbe, 0x4a, 0x16, 0x14, 0x01]);
    expect(parseMacAddress('dcbe4a161401')).toEqual([0xdc, 0xbe, 0x4a, 0x16, 0x14, 0x01]);
    expect(() => parseMacAddress('')).toThrow();
    expect(() => parseMacAddress('ZZ:00:11:22:33:44')).toThrow();
  });

  it('dérive une clé et un IV de 16 octets de manière déterministe', () => {
    expect(GAN_BASE_KEY).toHaveLength(16);
    expect(GAN_BASE_IV).toHaveLength(16);

    const { key, iv } = deriveKeyAndIv('DC:BE:4A:16:14:01');
    expect(key).toBeInstanceOf(Uint8Array);
    expect(iv).toBeInstanceOf(Uint8Array);
    expect(key).toHaveLength(16);
    expect(iv).toHaveLength(16);
    expect(key[0]).toBe((GAN_BASE_KEY[0] + 0x01) % 0xff);
    expect(iv[0]).toBe((GAN_BASE_IV[0] + 0x01) % 0xff);
  });

  it('chiffre puis déchiffre un paquet de 16 ou 20 octets à l identique', () => {
    const { key, iv } = deriveKeyAndIv('DC:BE:4A:16:14:01');
    const packet16 = new Uint8Array(Array.from({ length: 16 }, (_, i) => i + 1));
    const packet20 = new Uint8Array(Array.from({ length: 20 }, (_, i) => i * 3));

    const enc16 = encryptGen4Packet(packet16, key, iv);
    expect(enc16).not.toEqual(packet16);
    expect(decryptGen4Packet(enc16, key, iv)).toEqual(packet16);

    const enc20 = encryptGen4Packet(packet20, key, iv);
    expect(enc20).not.toEqual(packet20);
    expect(decryptGen4Packet(enc20, key, iv)).toEqual(packet20);
  });
});
