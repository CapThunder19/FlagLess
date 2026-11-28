import { formatFlag, fromHex } from '@flagless/contract/flags';

/**
 * Solves the built-in demo puzzles from their public prompts, exactly as a
 * player would. Lets a live demo move quickly; returns null for any other puzzle.
 */
export const autoSolve = (title: string, prompt: string): string | null => {
  const body = prompt.split('\n\n')[1]?.trim();
  if (!body) return null;
  try {
    switch (title) {
      case 'Warm-up: Base64':
        return atob(body);
      case 'Mirror, mirror':
        return `flag{${body.split('').reverse().join('')}}`;
      case 'Single-byte XOR':
        return formatFlag(fromHex(body).map((b) => b ^ 0x5a));
      case 'Big number':
        return `flag{${BigInt(body).toString(16).padStart(64, '0')}}`;
      default:
        return null;
    }
  } catch {
    return null;
  }
};
