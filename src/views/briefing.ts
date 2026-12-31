// The reading lengths of the real news: fixed sentences filled with checked data. Local mode only.
import { age, important, largest, lastMove, recent, RULES, type Move } from '../calc/briefing';
import { priceEarnings } from '../calc/prices';
import type { NewsHeadline, NewsPage, Stock } from '../data/types';
import type { Context } from '../state';
import { dayText, f, longDay } from '../ui/format';
import { html, joinHtml, link, type Html } from '../ui/html';

/** `t`: the company under which the headline stands */
export const headline = (x: NewsHeadline, t?: string) =>
  html`<article class="art" data-news>
    <span class="kick small">${x.about.length ? x.about.join(', ') : 'Market'}</span>
    <span class="small dim"
      >${dayText(x.day)}${(t ? !x.named.includes(t) : x.about.length && !x.named.length) ? '. Named only in the text or in a list of shares' : ''}</span
    >
    <h3 dir="auto" lang="${x.lang}" style="margin:2px 0 6px;color:var(--ink);font-size:18px">${x.title}</h3>
    <p class="small dim">
      Read at the source:
      ${joinHtml(
        x.links.map((l) => link(l.source, l.url)),
        ', ',
      )}
    </p>
    ${x.links.slice(1).map((l) => html`<p class="small dim" dir="auto" lang="${x.lang}">${l.source}: ${l.title}</p>`)}
  </article>`;

/** Sources that did not work must be seen wherever headlines are shown */
export function problems(n: NewsPage, here = false) {
  const bad = n.sources.filter((s) => s.on && s.error);
  return bad.length
    ? html`<p class="small" data-news-problems style="color:var(--mid)">
        ${bad.length} of ${n.sources.filter((s) => s.on).length} sources did not work at the last look:
        ${bad.map((s) => s.name).join(', ')}. News may be missing.
        ${here ? 'The reasons are under “Sources and names”.' : html`<a href="#news">Details</a>`}
      </p>`
    : '';
}

/** "up 2.1%", also for the change of the index */
const change = (pct: number) =>
  Math.abs(pct) < 0.05 ? 'unchanged' : `${f(Math.abs(pct), 1)}% ${pct > 0 ? 'higher' : 'lower'}`;
const colour = (pct: number) => (Math.abs(pct) < 0.05 ? '' : `color:var(--${pct > 0 ? 'good' : 'low'})`);
/** Every move with its day and the day it is compared with */
const sentence = (m: Move) =>
  html`closed <b style="${colour(m.pct)}">${change(m.pct)}</b> at EGP ${f(m.close)} on ${longDay(m.day)}, compared with
    ${longDay(m.before)}`;

const own = ({ data, state }: Context) => state.watch.map((t) => lastMove(t, data.DAILY[t]));

function moves(c: Context) {
  const { data, state } = c;
  const all = own(c);
  const top = largest(all, data.META.day);
  const left = state.watch.filter((_, i) => all[i]?.day !== data.META.day);
  return html`<h3>Largest price moves of my companies</h3>
    ${
      top.length
        ? html`<ul data-moves>
            ${top.map(
              (m) =>
                html`<li>
                  <a href="#s-${m.t}"><b>${m.t}</b></a> ${sentence(m)}.
                </li>`,
            )}
          </ul>`
        : html`<p class="dim">
            ${data.META.day ? `No price changed on ${longDay(data.META.day)}.` : 'No prices are stored yet.'}
          </p>`
    }
    ${left.length && data.META.day ? html`<p class="small dim">Without a usable price move on ${longDay(data.META.day)}: ${left.join(', ')}.</p>` : ''}`;
}

function index({ data }: Context) {
  const [a, b] = data.INDEX.slice(-2);
  if (!a || !b) return html`<p class="dim">Index: no closing values are stored yet.</p>`;
  const day = (x: string) => longDay(x.replace(/ (\d\d)$/, ' 20$1'));
  const pct = (b[1] / a[1] - 1) * 100;
  return html`<p data-index>
    <b>EGX30</b> closed <b style="${colour(pct)}">${change(pct)}</b> at ${f(b[1], 0)} on ${day(b[0])}, compared with
    ${day(a[0])}.
  </p>`;
}

const notices = (n: NewsPage) =>
  html`<h3>New notices</h3>
    ${
      n.notices.length
        ? html`<ul data-new-notices>
              ${n.notices.map(
                (x) =>
                  html`<li>
                    <a href="#s-${x.t}"><b>${x.t}</b></a
                    >: ${x.text} <span class="small dim">Noticed on ${dayText(x.at)}.</span>
                  </li>`,
              )}
            </ul>
            <p class="small"><a href="#overview">Mark as read on the first page</a></p>`
        : html`<p class="dim">Nothing new.</p>`
    }`;

/** Why there is no headline: not looked yet, not complete, or nothing found. Never "nothing happened". */
export const none = (n: NewsPage, days = 0, who = '') => {
  if (!n.tried) return 'The program has not looked for news yet. It does so when it starts.';
  const but = 'That does not mean that nothing happened.';
  return n.since && days && age({ day: n.since }, n.today) < days - 1
    ? `News collected only since ${dayText(n.since)}. No headline found since then${who}. ${but}`
    : `No headline found${days ? ` in the last ${days} days` : ''}${who}. ${but}`;
};

/** The third view: there is no full article, so it has its own name */
export const ALL_HEADLINES = 'All headlines';
const count = (n: number, one: string, many: string) => `${n || 'no'} ${n === 1 ? one : many}`;
const headlines = (n: number) => count(n, 'headline', 'headlines');

/** What the chosen view shows, and how much */
export function shown({ data, state }: Context, list: NewsHeadline[], week: number, whose: string) {
  const n = data.news!;
  if (state.read === '30')
    return `30 seconds: ${headlines(important(n.items, n.today).length)} of today and yesterday, the most important first.`;
  if (state.read === '3') {
    const news = recent(n.items, n.today, RULES.longDays);
    const with_ = state.watch.filter((t) => news.some((x) => x.about.includes(t))).length;
    return `3 minutes: ${count(with_, 'company', 'companies')} with news in the last ${RULES.longDays} days.`;
  }
  return `${ALL_HEADLINES}: ${headlines(list.length)}${whose}${list.length ? `, ${week || 'none'} from the last ${RULES.longDays} days` : ''}.`;
}

/** 30 seconds. The first page already shows the index and the notices above. */
export function short(c: Context, first = false) {
  const n = c.data.news!;
  const top = important(n.items, n.today);
  return html`<section data-short>
    ${
      first
        ? ''
        : html`<h2 style="margin-top:22px">The most important first</h2>
            ${index(c)}`
    }${moves(c)}${first ? '' : notices(n)}
    <h3 style="margin-top:18px">Most important headlines, today and yesterday</h3>
    ${top.length ? top.map((x) => headline(x)) : html`<p class="dim" data-none>${none(n, RULES.shortDays)}</p>`}${first ? problems(n) : ''}
  </section>`;
}

type Line = { name: string; value: string; note: Html | string };
/** Only figures the owner has confirmed, each with its period. Otherwise a dash with the reason. */
export function checkedFigures(s: Stock | undefined): Line[] {
  const row = (name: string) => s?.report?.rows.find((r) => r.name === name);
  const none = (name: string, why?: string): Line => ({ name, value: '–', note: why || 'No checked figure yet.' });
  const plain = (name: string): Line => {
    const r = row(name);
    const value = r?.adjusted ?? r?.value;
    if (!r || !value) return none(name, r?.reason);
    return { name, value, note: `${r.period}${r.adjusted ? ', in today’s shares' : ''}` };
  };
  const eps = 'Earnings per share';
  const profit = row('Profit');
  const old = s?.remarks?.old ? ' Old figures.' : '';
  if (!s || s.missing || s.eps == null)
    return [
      ...[plain('Profit'), plain(eps), plain('Dividend per share')],
      none('P/E', s?.missing ?? row(eps)?.reason ?? 'The earnings per share are not confirmed yet.'),
    ];
  const pe = priceEarnings(s);
  const period = row(eps)?.period ?? profit?.period ?? '';
  const calculated = s.printed?.eps != null || !row(eps);
  return [
    plain('Profit'),
    {
      name: eps,
      value: `EGP ${f(s.eps, s.digits?.eps ?? 2)}`,
      note: `${period}${calculated ? ', calculated from the report' : ''}`,
    },
    plain('Dividend per share'),
    pe == null || !(pe > 0)
      ? none('P/E', 'The company made a loss.')
      : { name: 'P/E', value: f(pe, 1), note: `Price of ${longDay(s.d)}, earnings of ${period}.${old}` },
  ];
}

/** 3 minutes: each company with news of the last 7 days */
export function long(c: Context) {
  const { data, state } = c;
  const n = data.news!;
  const week = recent(n.items, n.today, RULES.longDays);
  const list = state.watch.map((t) => ({
    t,
    named: week.filter((x) => x.named.includes(t)),
    also: week.filter((x) => x.about.includes(t) && !x.named.includes(t)),
  }));
  const quiet = list.filter((x) => !x.named.length && !x.also.length).map((x) => x.t);
  return html`<section data-long>
    <h2 style="margin-top:30px">My companies with news in the last ${RULES.longDays} days</h2>
    ${list
      .filter((x) => x.named.length || x.also.length)
      .map(({ t, named, also }) => {
        const s = state.get(t);
        const m = lastMove(t, data.DAILY[t]);
        return html`<section class="panel" style="margin-top:14px" data-with-news="${t}">
          <h3><a href="#s-${t}">${s?.n ?? t} (${t})</a></h3>
          ${named.length ? named.slice(0, RULES.perCompany).map((x) => headline(x, t)) : html`<p class="dim">No headline names this company.</p>`}
          ${named.length > RULES.perCompany ? html`<p class="small dim">${named.length - RULES.perCompany} more in “${ALL_HEADLINES}”.</p>` : ''}
          ${
            also.length
              ? html`<details data-also id="also-${t}" style="margin-top:12px">
                  <summary>Also mentioned in: ${also.length} ${also.length === 1 ? 'headline' : 'headlines'}</summary>
                  ${also.map((x) => headline(x, t))}
                </details>`
              : ''
          }
          <p style="margin-top:14px">
            ${m ? html`The share ${sentence(m)}.` : `Price move: – ${data.DAILY[t]?.stop ?? 'No two closing prices are stored yet.'}`}
          </p>
          <dl class="facts" style="margin:12px 0">
            ${checkedFigures(s).map(
              (x) =>
                html`<div>
                  <dt class="small dim">${x.name}</dt>
                  <dd style="margin:0"><b style="font-size:20px">${x.value}</b><span>${x.note}</span></dd>
                </div>`,
            )}
          </dl>
        </section>`;
      })}
    ${quiet.length ? html`<p class="dim" style="margin-top:14px">${none(n, RULES.longDays, ` for ${quiet.join(', ')}`)}</p>` : ''}
    <p class="small dim">
      Figures come from the companies’ reports and were
      ${data.META.sender ? 'checked by the sender of the file, not by you' : 'confirmed by you'}. A price move beside a
      headline does not mean that the news caused it.
    </p>
  </section>`;
}
