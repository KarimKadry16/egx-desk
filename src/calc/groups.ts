import type { Company } from '../data/types';
import type { GroupLines } from '../settings';

export type Group = { k: 'Growth' | 'Income' | 'Both'; lean?: number };

/** Growth and income: which line a company reaches, otherwise the side it is closer to */
export function kind(c: Pick<Company, 'g' | 'y'> | undefined, lines: GroupLines): Group | null {
  if (!c) return null;
  const g = c.g != null && c.g >= lines.g;
  const y = c.y != null && c.y >= lines.y;
  if (g && y) return { k: 'Both' };
  if (g) return { k: 'Growth' };
  if (y) return { k: 'Income' };
  const a = Math.max(c.g ?? 0, 0) / lines.g;
  const b = (c.y ?? 0) / lines.y;
  if (a === 0 && b === 0) return null;
  return { k: a >= b ? 'Growth' : 'Income', lean: 1 };
}
