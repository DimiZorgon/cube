import { describe, it, expect } from 'vitest';
import {
  deriveKeyAndIv,
  encryptPacket,
  toUuid128,
  toKociembaFacelets,
  FACE_CODES,
  FACE_NAMES,
  SOLVED_FACELETS,
  isValidFaceCode,
  faceCodeToMove,
  BitReader,
  decodeGen4Packet,
} from '../../../src/utils/smartCube/ganProtocol.js';

describe('ganProtocol', () => {
  it('normalise les UUIDs en 128-bit et convertit les facelets Kociemba', () => {
    expect(toUuid128(0xfff0)).toBe('0000fff0-0000-1000-8000-00805f9b34fb');
    expect(toUuid128('0x180F')).toBe('0000180f-0000-1000-8000-00805f9b34fb');
    expect(toUuid128('8653000a')).toBe('8653000a-0000-1000-8000-00805f9b34fb');

    const solved = toKociembaFacelets(
      [0, 1, 2, 3, 4, 5, 6, 7],
      Array(8).fill(0),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      Array(12).fill(0)
    );
    expect(solved).toBe(SOLVED_FACELETS);
  });

  it('valide les codes de faces et lit les bits avec BitReader', () => {
    expect(FACE_CODES).toHaveLength(6);
    expect(FACE_NAMES).toEqual(['U', 'R', 'F', 'D', 'L', 'B']);
    expect(isValidFaceCode(2)).toBe(true);
    expect(isValidFaceCode(99)).toBe(false);
    expect(faceCodeToMove(2, 0)).toBe('U');
    expect(faceCodeToMove(32, 1)).toBe("R'");
    expect(faceCodeToMove(99, 0)).toBeNull();

    const reader = new BitReader(new Uint8Array([0b10100101, 0x0f]));
    expect(reader.getBitWord(0, 4)).toBe(0b1010);
    expect(reader.getBitWord(8, 8, true)).toBe(0x0f);
  });

  it('décode un paquet MOVE Gen4 chiffré', () => {
    const { key, iv } = deriveKeyAndIv('DC:BE:4A:16:14:01');
    const raw = new Uint8Array(20);
    raw[0] = 0x01; // event MOVE
    raw[2] = 0x10; // cubeTimestamp LE = 16
    raw[6] = 0x05; // serial LE = 5
    // byte 8 (bits 64..71): direction (2 bits = 1) + rawFace (6 bits = 32 = 'R') -> (1 << 6) | 32 = 96
    raw[8] = (1 << 6) | 32;

    const encrypted = encryptPacket(raw, key, iv);
    const decoded = decodeGen4Packet(encrypted, key, iv);
    expect(decoded.type).toBe('MOVE');
    expect(decoded.move).toBe("R'");
    expect(decoded.serial).toBe(5);
    expect(decoded.cubeTimestamp).toBe(16);
  });
});
