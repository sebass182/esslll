// Each song has its own page at /song/<name>/. The name comes from the title.
export const slugify = (t) => t.replace(/ø/gi, 'o').replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/ß/g, 'ss')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song';

// SONGS is oldest first: a second song with the same title gets "-2", so a link already shared never changes.
export function slugs(songs) {
  const used = new Set(), out = new Map();
  for (const s of songs) {
    let k = slugify(s.t), n = 2;
    while (used.has(k)) k = `${slugify(s.t)}-${n++}`;
    used.add(k); out.set(s.id, k);
  }
  return out;
}
