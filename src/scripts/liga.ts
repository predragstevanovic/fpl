import type { Mate, Rival, Rivals } from '../lib/rivals.ts';
import { el, fixed, gate, read } from './dom.ts';

function man(p: Mate) {
  const img = document.createElement('img');
  Object.assign(img, { src: p.jersey, alt: '', width: 110, height: 145, referrerPolicy: 'no-referrer' });
  const item = el('li', [el('span', [img], 'shirt'), el('b', p.name), el('span', `${p.points} poena`), el('small', `£${p.price.toFixed(1)}m`)]);
  if (p.captain) item.prepend(el('em', 'Kapiten'));
  item.title = `${p.name}, ${p.club}`;
  return item;
}
const pitch = (team: Mate[]) => el('div', [
  el('div', (['GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => el('ul', team.filter((p) => !p.bench && p.pos === pos).map(man))), 'floor turf-floor'),
  el('ul', team.filter((p) => p.bench).map(man), 'subs four'),
], 'court');

function row(t: Rival, lead: number, key: string) {
  const team = el('div', 'Učitavam tim…');
  const node = el('details', [
    el('summary', [
      el('span', `${t.position}.`),
      el('div', [el('b', t.name), el('small', t.value === null ? 'Vrednost nije poznata' : `Vrednost £${t.value.toFixed(1)}m · banka £${t.bank!.toFixed(1)}m`)]),
      el('div', [el('strong', String(t.total)), el('small', t.total < lead ? `−${lead - t.total}` : 'prvo mesto')]),
    ]),
    team,
  ], t.me ? 'me' : '');
  let asked = false;
  node.addEventListener('toggle', async () => {
    if (asked) return;
    asked = true;
    try { team.replaceChildren(pitch(await read(`fpl?team=${t.id}`, key))); }
    catch { asked = false; team.textContent = 'Tim se trenutno ne učitava. Zatvori i otvori ponovo.'; }
  });
  return node;
}

gate(async (key) => {
  const data: Omit<Rivals, 'squads'> = await read('fpl', key);
  const table = el('div', '', 'league');
  const select = document.createElement('select');
  select.id = 'which';
  select.append(...data.leagues.map((l, i) => new Option(`${l.name} (${l.teams.length})`, String(i))));
  const order = document.createElement('select');
  order.id = 'order';
  order.append(new Option('Po poenima', 'total'), new Option('Po vrednosti tima', 'value'));
  const draw = () => {
    const teams = [...data.leagues[+select.value].teams];
    const lead = Math.max(...teams.map((t) => t.total));
    if (order.value === 'value') teams.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    table.replaceChildren(...teams.map((t) => row(t, lead, key)));
  };
  select.addEventListener('change', draw);
  order.addEventListener('change', draw);
  if (data.leagues.length) draw();
  const label = (text: string, input: HTMLSelectElement) => { const l = el('label', text) as HTMLLabelElement; l.htmlFor = input.id; return el('p', [l, input]); };
  return [
    el('p', `Vrednost uključuje novac u banci i važi od poslednjeg roka (GW${data.gw}). Klikni na ime da vidiš tim.`, 'lead'),
    el('div', [label('Liga', select), label('Redosled', order)], 'choose'), table,
  ];
});
