// Pure helpers used by the 3D diagrams (kept separate so they can be tested without a browser).
export function relPath(cwd, abs) {
  const a = cwd.split('/').filter(Boolean), b = abs.split('/').filter(Boolean); let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const parts = [...Array(a.length - i).fill('..'), ...b.slice(i)];
  return parts.length ? parts.join('/') : '.';
}
export const permString = bits => bits.map((on, i) => on ? 'rwx'[i % 3] : '-').join('');
export const octal = bits => [0, 1, 2].map(r => (bits[r * 3] ? 4 : 0) + (bits[r * 3 + 1] ? 2 : 0) + (bits[r * 3 + 2] ? 1 : 0)).join('');
export const bitsFromOctal = s => [...s].flatMap(d => [(+d & 4) > 0, (+d & 2) > 0, (+d & 1) > 0]);
