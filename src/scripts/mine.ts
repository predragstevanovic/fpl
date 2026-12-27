import type { AppPlan } from '../fel/plan.ts';
import type { League, RivalPlayer } from '../fel/types.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'fel-key';
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v: string | null) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* private window */ } } };

/** Team names come from other people, so everything is added as text. */
function el(tag: string, content: string | (Node | string)[] = '', cls = ''): HTMLElement {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...(typeof content === 'string' ? [content] : content));
  return node;
}
const fixed = (n: number) => n.toLocaleString('sr-Latn-RS', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

class WrongKey extends Error {}
async function read(view: string, key: string) {
  const r = await fetch(`/api/fel?view=${view}`, { headers: { authorization: `Bearer ${key}` } });
  if (r.status === 401) throw new WrongKey();
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

function roster(team: RivalPlayer[]) {
  return el('ul', team.map((p) => el('li', [
    el('span', [el('b', p.name), ` ${p.club}${p.captain ? ' · kapiten' : ''}${p.bench ? ' · klupa' : ''}${p.pos === 'HC' ? ' · trener' : ''}`]),
    el('strong', fixed(p.points)),
  ], p.bench ? 'off' : '')), 'roster');
}

function show(plan: AppPlan | null, lineup: any, league: League | null) {
  const out: Node[] = [];
  if (plan) {
    const when = new Intl.DateTimeFormat('sr-Latn-RS', { weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Belgrade' }).format(new Date(plan.deadline));
    out.push(el('p', `Kolo ${plan.round}, izmene do: ${when}. Slobodno: ${fixed(plan.creditsLeft)} kredita.`, 'lead'));
    if (lineup.alerts.length) out.push(el('p', `Povrede u tvom timu: ${lineup.alerts.map((a: any) => `${a.name} (${a.chance === 0 ? 'ne igra' : 'upitan'})`).join(', ')}`, 'warn'));
    out.push(el('h2', 'Predlog izmena', 'title'));
    out.push(plan.moves.length
      ? el('ol', plan.moves.map((m) => el('li', [el('p', [el('s', m.out), ' → ', el('b', m.in)]), el('p', m.reason, 'note')])), 'trades')
      : el('p', 'Nema izmene koja bi donela poene.'));
    out.push(el('h2', 'Tim posle izmena', 'title'));
    out.push(el('p', `Kapiten: ${lineup.captain}. Očekivano ${fixed(lineup.total)} poena, a bez izmena ${fixed(lineup.before)}.`));
    const five = [...lineup.starters, lineup.sixth, ...lineup.bench, lineup.coach];
    out.push(roster(five.map((p: any) => ({ ...p, credits: 0, bench: lineup.bench.some((b: any) => b.name === p.name), captain: p.name === lineup.captain }))));
  }
  if (league) {
    const lead = league.teams[0]?.total ?? 0;
    out.push(el('h2', 'Liga', 'title'), el('p', `Klikni na ime da vidiš tim iz kola ${league.round}.`));
    out.push(el('div', league.teams.map((t) => el('details', [
      el('summary', [el('span', `${t.position}.`), el('b', t.name), el('span', `${fixed(t.total)}${t.total < lead ? ` (−${fixed(lead - t.total)})` : ''}`)]),
      t.team ? roster(t.team) : el('p', 'Tim nije vidljiv.'),
    ], t.me ? 'me' : '')), 'league'));
  }
  const again = el('button', 'Zaboravi ključ', 'forget');
  again.addEventListener('click', () => { store.set(null); location.reload(); });
  $('data').replaceChildren(...out, again);
  $('data').hidden = false;
  $('gate').hidden = true;
}

async function enter(key: string) {
  $('wrong').textContent = '';
  try {
    const [plan, lineup, league] = await Promise.all([read('plan', key), read('lineup', key), read('league', key)]);
    store.set(key);
    show(plan, lineup, league);
  } catch (e) {
    if (e instanceof WrongKey) store.set(null);
    $('wrong').textContent = e instanceof WrongKey ? 'Ključ nije ispravan. Proveri ga i pokušaj ponovo.' : 'Podaci se trenutno ne učitavaju. Pokušaj ponovo za minut.';
  }
}
$('gate').addEventListener('submit', (e) => { e.preventDefault(); enter($<HTMLInputElement>('key').value.trim()); });
const saved = store.get();
if (saved) enter(saved);
