export const MODES = ['normal', 'chaos'];
export const NAME_LIMIT = 16;
export const NAME_HELP = 'Use 1–16 letters or numbers. Spaces, _ and - are OK.';

export function displayName(value) {
  if (typeof value !== 'string') return '';
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ');
  return name.length <= NAME_LIMIT && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(name) ? name : '';
}
