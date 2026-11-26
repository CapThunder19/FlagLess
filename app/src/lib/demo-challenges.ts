import { formatFlag, toHex } from '@flagless/contract/flags';

/** Playable starter puzzles. Each hides a fresh random flag in its prompt. */
export const DEMO_CHALLENGES: {
  title: string;
  points: bigint;
  hard: boolean;
  prompt: (flag: Uint8Array) => string;
}[] = [
  {
    title: 'Warm-up: Base64',
    points: 100n,
    hard: false,
    prompt: (f) => `Decode this Base64 string to get the flag:\n\n${btoa(formatFlag(f))}`,
  },
  {
    title: 'Mirror, mirror',
    points: 300n,
    hard: true,
    prompt: (f) =>
      `The 64 hex characters inside flag{…} were written backwards:\n\n${toHex(f).split('').reverse().join('')}`,
  },
  {
    title: 'Single-byte XOR',
    points: 300n,
    hard: true,
    prompt: (f) =>
      `Every byte of the flag was XORed with 0x5a. Ciphertext (hex):\n\n${toHex(f.map((b) => b ^ 0x5a))}`,
  },
  {
    title: 'Big number',
    points: 500n,
    hard: true,
    prompt: (f) =>
      `The flag's 32 bytes, read as one big-endian integer, equal:\n\n${BigInt('0x' + toHex(f)).toString(10)}\n\nConvert back to 64 hex characters (zero-padded).`,
  },
];
