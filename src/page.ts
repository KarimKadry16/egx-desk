// Draws the current tab and the menu
import { value } from './calc/valuation';
import type { Data } from './data/types';
import { createState, type Context, type Files } from './state';
import { priceBars, priceLine, scatter, show } from './ui/charts';
import { html, type Html } from './ui/html';
import { loadTradingView } from './ui/tradingview';
import { listen } from './events';
import { listenTrades } from './trades';
import { analyse } from './views/analyse';
import { COMPARE, compare } from './views/compare';
import { groups } from './views/groups';
import { ideas } from './views/ideas';
import { news } from './views/news';
import { myPortfolio } from './views/my-portfolio';
import { overview } from './views/overview';
import { planner } from './views/planner';
import { summary } from './views/summary';
import { watchlist } from './views/watchlist';
import { readButtons } from './views/widgets';

type Tab = { id: string; title: string; view: (c: Context) => Html; reading?: boolean };
/** `reading`: the tab has the three reading lengths */
const TABS: Tab[] = [
  { id: 'overview', title: 'Overview', view: overview, reading: true },
  { id: 'news', title: 'News', view: news, reading: true },
  { id: 'analyse', title: 'Analyse stocks', view: analyse, reading: true },
  { id: 'watchlist', title: 'Watchlist', view: watchlist, reading: true },
  { id: 'groups', title: 'Growth and income', view: groups },
  { id: 'ideas', title: 'Find stocks', view: ideas },
  { id: 'planner', title: 'Portfolio planner', view: planner },
  { id: 'summary', title: 'Summary table', view: summary },
];
const at = (id: string) => document.getElementById(id)!;

function menu({ data, state }: Context, tabs: Tab[], tab: Tab) {
  at('links').innerHTML = html`${tabs.map(
    (x) =>
      html`<a href="#${x.id}" ${x === tab ? html`aria-current="page"` : ''}>${x.title}</a
        >${x === tab && x.reading && !(x.id === 'overview' && data.news) ? html`<div class="sub">${readButtons(state)}</div>` : ''}`,
  )}`.text;
  at('wl').innerHTML =
    html`${state.watch.map((t) => html`<a href="#s-${t}" class="small">${state.get(t)?.n || t}</a>`)}`.text;
  // On small screens the menu scrolls sideways: keep the current tab in sight
  const links = at('links');
  const current = links.querySelector<HTMLElement>('[aria-current]')!;
  links.scrollLeft = current.offsetLeft - (links.clientWidth - current.offsetWidth) / 2;
}

function charts({ data, state }: Context) {
  const today = data.META.date;
  show('ix', priceLine(data.INDEX, today, null, 0));
  show('gi', scatter(data.ALL, state.type, state.watch, !data.META.demo));
  for (const t of new Set([...state.watch, ...state.asked])) {
    const s = state.get(t);
    if (s?.s) show('c-' + t, priceLine(s.s, today, value(s, state.assume).v));
    show('b-' + t, priceBars(data.DAILY[t]));
  }
  document.querySelectorAll<HTMLElement>('[data-tv]').forEach(loadTradingView);
}

/** Wide tables can also be scrolled with the keyboard */
const scrollable = () =>
  document.querySelectorAll<HTMLElement>('.scroll:not(.shot)').forEach((d) => {
    if (d.scrollWidth > d.clientWidth) d.tabIndex = 0;
    else d.removeAttribute('tabindex');
  });

/** `keep`: the visitor changed something on this page, so the position and open parts stay */
export type Render = (keep?: boolean) => void;

type Local = { files: Files; panel: () => Html; tabs: Tab[] };

export function start(data: Data, local?: Local) {
  const context: Context = { data, state: createState(data, local?.files), panel: local?.panel };
  // With only the owner's companies there is nothing to find
  const own = TABS.map((x) => (local && x.id === 'ideas' ? { ...x, title: COMPARE, view: compare } : x));
  const mine: Tab[] = local ? [{ id: 'portfolio', title: 'My portfolio', view: myPortfolio }] : [];
  const tabs = [own[0]!, ...mine, ...own.slice(1), ...(local?.tabs ?? [])];
  const details = () => [...document.querySelectorAll<HTMLDetailsElement>('#view details')];

  const render: Render = (keep = false) => {
    const y = scrollY;
    // "#s-TICKER" opens the analysis of one stock
    const hash = location.hash.slice(1);
    const jump = hash.startsWith('s-') ? hash.slice(2) : '';
    const id = jump ? (context.state.watch.includes(jump) ? 'watchlist' : 'analyse') : hash;
    const tab = tabs.find((x) => x.id === id) ?? tabs[0]!;
    const open = details().map((d) => d.open);
    at('view').innerHTML = tab.view(context).text;
    if (keep) details().forEach((d, i) => (d.open = !!open[i]));
    menu(context, tabs, tab);
    charts(context);
    scrollable();
    if (keep) scrollTo(0, y);
    else if (jump) document.getElementById('a-' + jump)?.scrollIntoView();
    else scrollTo(0, 0);
  };
  listen(context, render);
  if (local) listenTrades(context, render);
  // Tables also become wide when a closed part is opened or the window gets smaller
  document.addEventListener('toggle', scrollable, true);
  addEventListener('resize', scrollable);
  render();
  return render;
}
