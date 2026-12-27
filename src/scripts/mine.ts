import type { AppPlan } from '../fel/plan.ts';
import type { League, RivalPlayer } from '../fel/types.ts';
import { el, fixed, gate, read } from './dom.ts';

function shirt(p: Pick<RivalPlayer, 'jersey' | 'number' | 'color'>) {
  const img = document.createElement('img');
  Object.assign(img, { src: p.jersey, alt: '', width: 100, height: 162, loading: 'lazy', referrerPolicy: 'no-referrer' });
  const box = el('span', p.number ? [img, el('i', p.number)] : [img], 'jersey');
  box.style.color = p.color;
  return box;
}
type Shown = Omit<RivalPlayer, 'pos'> & { pos: string };
function man(p: Shown) {
  const [first, ...rest] = p.name.split(' ');
  const role = p.captain ? 'Kapiten' : p.sixth ? 'Šesti igrač' : p.pos === 'HC' ? 'Trener' : '';
  const item = el('li', [shirt(p), el('b', rest.join(' ') || first), el('span', `${fixed(p.points)} poena`), el('small', `${fixed(p.credits)} kr.`)], p.captain ? 'cap' : '');
  if (role) item.prepend(el('em', role));
  item.title = `${p.name}, ${p.club}`;
  return item;
}
/** The starting five on the court, the others beside it. */
function court(team: Shown[]) {
  const five = team.filter((p) => !p.bench && !p.sixth && p.pos !== 'HC');
  const line = (pos: string) => el('ul', five.filter((p) => p.pos === pos).map(man));
  return el('div', [
    el('div', [line('C'), line('F'), line('G')], 'floor'),
    el('ul', [...team.filter((p) => p.sixth), ...team.filter((p) => p.bench), ...team.filter((p) => p.pos === 'HC')].map(man), 'subs'),
  ], 'court');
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
    const as = (p: any, role: Partial<Shown> = {}): Shown => ({ ...p, bench: false, sixth: false, captain: p.name === lineup.captain, ...role });
    out.push(court([...lineup.starters.map((p: any) => as(p)), as(lineup.sixth, { sixth: true }), ...lineup.bench.map((p: any) => as(p, { bench: true })), as(lineup.coach)]));
  }
  if (league) {
    const lead = league.teams[0]?.total ?? 0;
    out.push(el('h2', 'Liga', 'title'), el('p', `Klikni na ime da vidiš tim iz kola ${league.round}.`));
    out.push(el('div', league.teams.map((t) => el('details', [
      el('summary', [
        el('span', `${t.position}.`),
        el('div', [el('b', t.name), el('small', t.value === null ? 'Vrednost nije poznata' : `Vrednost tima: ${fixed(t.value)} kredita`)]),
        el('div', [el('strong', fixed(t.total)), el('small', t.total < lead ? `−${fixed(lead - t.total)}` : 'prvo mesto')]),
      ]),
      t.team ? court(t.team) : el('p', 'Tim nije vidljiv.'),
    ], t.me ? 'me' : '')), 'league'));
  }
  return out;
}

gate(async (key) => {
  const [plan, lineup, league] = await Promise.all(['plan', 'lineup', 'league'].map((view) => read(`fel?view=${view}`, key)));
  return show(plan, lineup, league);
});
