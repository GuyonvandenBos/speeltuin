import { flagIds, type FlagId } from './flags';

const toFlag = (char: string): FlagId | undefined => {
  const id = /\d/.test(char) ? `N${char}` : char;
  return flagIds.find((f) => f === id);
};

/**
 * The flag of the first letter. If another card already flies it, try the next letters of the
 * name, then any free flag, so two cards rarely look the same.
 */
export function suggestFlag(name: string, inUse: FlagId[] = []): FlagId {
  const wanted = [...name.normalize('NFD').toUpperCase()].map(toFlag).filter((f) => f !== undefined);
  const free = (f: FlagId) => !inUse.includes(f);
  return wanted.find(free) ?? flagIds.find(free) ?? wanted[0] ?? 'A';
}
