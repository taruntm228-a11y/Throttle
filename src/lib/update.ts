import { prettyDate } from './dates';
import { pct, usd } from './format';
import type { Alert, EngineResult, Moment } from './types';

export type Lang = 'en' | 'es' | 'pt';

const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-MX', pt: 'pt-BR' };

const T = {
  en: {
    hi: 'Hi team, pacing update as of',
    spent: (a: string, b: string, p: string) => `Spent ${a} of ${b} planned to date (${p} of plan).`,
    proj: (a: string, p: string) => `Projected month-end: ${a} (${p} of budget).`,
    onPace: (n: number, t: number) => `${n} of ${t} lines are on pace.`,
    needs: 'Needs action today:',
    none: 'Nothing needs action today.',
    fyi: 'FYI:',
    next: 'Coming up:',
    ramp: (n: string, d: string, k: string) => `${n} — ${k === 'push' ? 'ramp up from' : 'hold back from'} ${d}.`,
    sign: 'Recommendations need approval before changes go live.',
    type: { underspend: 'Underspend', overspend: 'Overspend', stall: 'Stalled', fatigue: 'Creative fatigue', cpm: 'CPM spike', missing: 'Missing data' },
    atStake: 'at stake',
    approved: 'Approved, going live today:',
  },
  es: {
    hi: 'Hola equipo, actualización de pacing al',
    spent: (a: string, b: string, p: string) => `Llevamos ${a} de ${b} planeados a la fecha (${p} del plan).`,
    proj: (a: string, p: string) => `Cierre de mes proyectado: ${a} (${p} del presupuesto).`,
    onPace: (n: number, t: number) => `${n} de ${t} líneas van en ritmo.`,
    needs: 'Requiere acción hoy:',
    none: 'Nada requiere acción hoy.',
    fyi: 'Para tu información:',
    next: 'Próximamente:',
    ramp: (n: string, d: string, k: string) => `${n} — ${k === 'push' ? 'subir inversión desde' : 'bajar inversión desde'} el ${d}.`,
    sign: 'Las recomendaciones requieren aprobación antes de aplicar cambios.',
    type: { underspend: 'Subinversión', overspend: 'Sobreinversión', stall: 'Entrega detenida', fatigue: 'Fatiga creativa', cpm: 'Alza de CPM', missing: 'Datos faltantes' },
    atStake: 'en juego',
    approved: 'Aprobado, se aplica hoy:',
  },
  pt: {
    hi: 'Oi time, atualização de pacing em',
    spent: (a: string, b: string, p: string) => `Investimos ${a} de ${b} planejados até agora (${p} do plano).`,
    proj: (a: string, p: string) => `Projeção de fechamento do mês: ${a} (${p} do orçamento).`,
    onPace: (n: number, t: number) => `${n} de ${t} linhas estão no ritmo.`,
    needs: 'Precisa de ação hoje:',
    none: 'Nada precisa de ação hoje.',
    fyi: 'Para conhecimento:',
    next: 'Próximos momentos:',
    ramp: (n: string, d: string, k: string) => `${n} — ${k === 'push' ? 'aumentar investimento a partir de' : 'segurar investimento a partir de'} ${d}.`,
    sign: 'As recomendações precisam de aprovação antes de qualquer mudança.',
    type: { underspend: 'Subinvestimento', overspend: 'Superinvestimento', stall: 'Entrega parada', fatigue: 'Fadiga criativa', cpm: 'Alta de CPM', missing: 'Dados faltando' },
    atStake: 'em jogo',
    approved: 'Aprovado, entra hoje:',
  },
};

const MARKET: Record<Lang, Record<string, string>> = {
  en: {},
  es: { Mexico: 'México', Brazil: 'Brasil' },
  pt: { Mexico: 'México', Colombia: 'Colômbia' },
};

function line(a: Alert, lang: Lang): string {
  const t = T[lang];
  const who = `${MARKET[lang][a.market] ?? a.market} ${a.platform}${a.ad ? ` (${a.ad})` : ''}`;
  return `• ${t.type[a.type]} — ${who}: ${usd(a.impactUSD)} ${t.atStake}`;
}

export function dailyUpdate(res: EngineResult, moments: Moment[], lang: Lang, decisions: Record<string, 'approved' | 'dismissed'> = {}): string {
  const t = T[lang];
  const loc = LOCALE[lang];
  const tot = res.totals;
  const onPace = res.rows.filter((r) => r.status === 'green').length;
  const act = res.alerts.filter((a) => a.severity !== 'info' && !decisions[a.id]);
  const approved = res.alerts.filter((a) => decisions[a.id] === 'approved');
  const info = res.alerts.filter((a) => a.severity === 'info');
  const upcoming = moments
    .filter((m) => m.end > res.asOf)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 2);

  const out: string[] = [];
  out.push(`${t.hi} ${prettyDate(res.asOf, loc)}.`);
  out.push('');
  out.push(t.spent(usd(tot.actualUSD), usd(tot.expectedUSD), pct(tot.actualUSD / tot.expectedUSD)));
  out.push(t.proj(usd(tot.projectedUSD), pct(tot.projectedUSD / tot.budgetUSD)));
  out.push(t.onPace(onPace, res.rows.length));
  out.push('');
  if (approved.length) {
    out.push(t.approved);
    approved.forEach((a) => out.push(line(a, lang)));
    out.push('');
  }
  if (act.length) {
    out.push(t.needs);
    act.slice(0, 5).forEach((a) => out.push(line(a, lang)));
  } else out.push(t.none);
  if (info.length) {
    out.push('');
    out.push(t.fyi);
    info.forEach((a) => out.push(line(a, lang)));
  }
  if (upcoming.length) {
    out.push('');
    out.push(t.next);
    upcoming.forEach((m) => {
      const from = new Date(Date.parse(m.start) - m.rampDays * 864e5).toISOString().slice(0, 10);
      out.push(`• ${t.ramp(m.name, prettyDate(from, loc), m.kind)}`);
    });
  }
  out.push('');
  out.push(t.sign);
  return out.join('\n');
}
