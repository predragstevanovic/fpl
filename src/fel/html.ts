const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const plain = (html: string) => html.replace(/<[^>]+>/g, '')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    name ? NAMED[name] ?? all : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)))
  .replace(/\s+/g, ' ').trim();
