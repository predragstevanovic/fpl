const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'fel-key';
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v: string | null) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* private window */ } } };

/** Team names come from other people, so everything is added as text. */
export function el(tag: string, content: string | (Node | string)[] = '', cls = ''): HTMLElement {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...(typeof content === 'string' ? [content] : content));
  return node;
}
export const fixed = (n: number) => n.toLocaleString('sr-Latn-RS', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

class WrongKey extends Error {}
export async function read(path: string, key: string) {
  const r = await fetch(`/api/${path}`, { headers: { authorization: `Bearer ${key}` } });
  if (r.status === 401) throw new WrongKey();
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}


/** Asks for the key once, then shows what `load` returns. */
export function gate(load: (key: string) => Promise<Node[]>) {
  const enter = async (key: string) => {
    $('wrong').textContent = '';
    try {
      const parts = await load(key);
      store.set(key);
      const again = el('button', 'Zaboravi ključ', 'forget');
      again.addEventListener('click', () => { store.set(null); location.reload(); });
      $('data').replaceChildren(...parts, again);
      $('data').hidden = false;
      $('gate').hidden = true;
    } catch (e) {
      if (e instanceof WrongKey) store.set(null);
      $('wrong').textContent = e instanceof WrongKey ? 'Ključ nije ispravan. Proveri ga i pokušaj ponovo.' : 'Podaci se trenutno ne učitavaju. Pokušaj ponovo za minut.';
    }
  };
  $('gate').addEventListener('submit', (e) => { e.preventDefault(); enter($<HTMLInputElement>('key').value.trim()); });
  const saved = store.get();
  if (saved) enter(saved);
}
