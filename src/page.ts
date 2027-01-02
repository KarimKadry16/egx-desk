// Draws the current tab and the menu
import { value } from './calc/valuation';
import type { Data } from './data/types';
import { createState, type Context, type Files } from './state';
import { priceBars, priceLine, scatter, show } from './ui/charts';
import { html, type Html } from './ui/html';
import { loadTradingView } from './ui/tradingview';
import { available, topicOf } from './handbook';
import type { Topic } from './handbook/types';
import type { Video } from './handbook/videos';
import { listen } from './events';
import { remember } from './leave';
import { listenMetals } from './metals';
import { listenTrades } from './trades';
import { analyse } from './views/analyse';
import { COMPARE, compare } from './views/compare';
import { cycle } from './views/cycle';
import { listenGold } from './views/gold-box';
import { diary, hasDiary, listenDiary } from './views/diary';
import { listenTechnical, technicalPage } from './views/technical';
import { groups } from './views/groups';
import { handbook, meaning, play, results, type Back } from './views/handbook';
import { ideas } from './views/ideas';
import { chartPoints, markets } from './views/markets';
import { ALL_HEADLINES } from './views/briefing';
import { news } from './views/news';
import { myPortfolio } from './views/my-portfolio';
import { overview } from './views/overview';
import { planner } from './views/planner';
import { summary } from './views/summary';
import { closeToday, fillToday, listenToday } from './views/today';
import { watchlist } from './views/watchlist';
import { listenWhatIf, whatIf } from './views/what-if';
import { readButtons } from './views/widgets';

type Tab = { id: string; title: string; view: (c: Context) => Html; reading?: boolean };
/** `reading`: the tab has the three reading lengths */
const TABS: Tab[] = [
  { id: 'overview', title: 'Overview', view: overview, reading: true },
  { id: 'portfolio', title: 'My portfolio', view: myPortfolio },
  { id: 'diary', title: 'Investment diary', view: diary },
  { id: 'news', title: 'News', view: news, reading: true },
  { id: 'analyse', title: 'Analyse stocks', view: analyse, reading: true },
  { id: 'watchlist', title: 'Watchlist', view: watchlist, reading: true },
  { id: 'groups', title: 'Growth and income', view: groups },
  { id: 'ideas', title: 'Find stocks', view: ideas },
  { id: 'planner', title: 'Portfolio planner', view: planner },
  { id: 'summary', title: 'Summary table', view: summary },
  { id: 'technical', title: 'Technical check', view: technicalPage },
  { id: 'markets', title: 'Gold, silver, oil', view: markets },
  { id: 'cycle', title: 'Economic cycle', view: cycle },
  { id: 'whatif', title: 'What if?', view: whatIf },
];
const at = (id: string) => document.getElementById(id)!;

function menu({ data, state }: Context, tabs: Tab[], tab: Tab) {
  at('links').innerHTML = html`${tabs.map(
    (x) =>
      html`<a href="#${x.id}" ${x === tab ? html`aria-current="page"` : ''}>${x.title}</a
        >${x === tab && x.reading && !(x.id === 'overview' && data.news) ? html`<div class="sub">${readButtons(state, x.id === 'news' && data.news ? ALL_HEADLINES : undefined)}</div>` : ''}`,
  )}`.text;
  at('wl').innerHTML =
    html`${state.watch.map((t) => html`<a href="#s-${t}" class="small">${state.get(t)?.n || t}</a>`)}`.text;
  // On small screens the menu scrolls sideways: keep the current tab in sight
  const links = at('links');
  const current = links.querySelector<HTMLElement>('[aria-current]')!;
  links.scrollLeft = current.offsetLeft - (links.clientWidth - current.offsetWidth) / 2;
}

function charts(context: Context) {
  const { data, state } = context;
  const today = data.META.date;
  show('ix', priceLine(data.INDEX, today, null, 0));
  for (const id of ['gold', 'silver', 'brent'] as const)
    show('m-' + id, priceLine(chartPoints(data.markets[id].rows), today, null));
  show('gi', scatter(data.ALL, state.type, state.watch, !data.META.demo));
  for (const t of new Set([...state.watch, ...state.asked])) {
    const s = state.get(t);
    if (s?.s) show('c-' + t, priceLine(s.s, today, value(s, state.assume).v));
    show('b-' + t, priceBars(data.DAILY[t]));
  }
  document.querySelectorAll<HTMLElement>('[data-tv]').forEach(loadTradingView);
  fillToday(context);
  // The newest quarters are on the right
  const quarters = document.getElementById('cycle-bars');
  if (quarters) quarters.scrollLeft = quarters.scrollWidth;
}

/** A small “?” beside the title of the page and beside parts with `data-help`, if this copy has the topic */
function helpLinks(topics: Topic[], page: string) {
  const add = (at: Element | null, topic?: Topic) => {
    if (!at || !topic) return;
    const label = `Help: ${topic.title}`;
    at.insertAdjacentHTML(
      'afterend',
      html` <a class="help" href="#h-${topic.id}" aria-label="${label}" title="${label}">?</a>`.text,
    );
  };
  add(document.querySelector('#view h1'), topicOf(topics, page));
  for (const at of document.querySelectorAll<HTMLElement>('#view [data-help]'))
    add(
      at,
      topics.find((x) => x.id === at.dataset.help),
    );
}

/** Wide tables can also be scrolled with the keyboard */
const scrollable = () =>
  document.querySelectorAll<HTMLElement>('.scroll:not(.shot)').forEach((d) => {
    if (d.scrollWidth > d.clientWidth) d.tabIndex = 0;
    else d.removeAttribute('tabindex');
  });

/** `keep`: the visitor changed something on this page, so the position and open parts stay */
export type Render = (keep?: boolean) => void;

type Local = {
  files: Files;
  panel: () => Html;
  indexCheck: Context['indexCheck'];
  ownCycle?: Context['ownCycle'];
  dealers?: Context['dealers'];
  tabs: Tab[];
};

/** Jumps to a part. If the font arrives a moment later, the text above gets another height, so it jumps once more. */
function goTo(id: string) {
  const jump = () => document.getElementById(id)?.scrollIntoView();
  jump();
  const { hash } = location;
  const own = new AbortController();
  // Not if the reader has already begun to scroll
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
    addEventListener(e, () => own.abort(), { once: true, passive: true, signal: own.signal });
  void document.fonts.load('16px "Cairo Variable"').then(() => {
    // After the font is there, the page needs one drawing to take its new height
    requestAnimationFrame(() => {
      if (!own.signal.aborted && location.hash === hash) jump();
      own.abort();
    });
  });
}

/** `topics` and `videos`: the Handbook of this copy */
export function start(data: Data, topics: Topic[], videos: Map<string, Video>, local?: Local) {
  const context: Context = {
    data,
    state: createState(data, local?.files),
    panel: local?.panel,
    indexCheck: local?.indexCheck,
    ownCycle: local?.ownCycle,
    dealers: local?.dealers,
  };
  // With only the owner's companies there is nothing to find
  const own = TABS.filter((x) => x.id !== 'diary' || hasDiary(context)).map((x) =>
    local && x.id === 'ideas' ? { ...x, title: COMPARE, view: compare } : x,
  );
  const pages = [...own, ...(local?.tabs ?? [])];
  const book = available(
    topics,
    pages.map((x) => x.id),
  );
  let topic = '';
  let question = '';
  let back: Back | undefined;
  let putBack: (() => void) | undefined;
  let shown: { hash: string; tab: Tab } | undefined;
  const guide: Tab = { id: 'handbook', title: 'Handbook', view: () => handbook(book, topic, question, back, videos) };
  const tabs = [...pages, guide];
  const details = () => [...document.querySelectorAll<HTMLDetailsElement>('#view details')];

  const render: Render = (keep = false) => {
    const y = scrollY;
    // "#s-TICKER" opens the analysis of one stock
    const hash = location.hash.slice(1);
    const jump = hash.startsWith('s-') ? hash.slice(2) : '';
    // There and back so fast that this page never went away: a new drawing would lose what was typed
    if (!keep && shown?.hash === hash) return;
    // "#h-TOPIC" opens a topic of the Handbook
    topic = hash.startsWith('h-') ? hash.slice(2) : '';
    const id = jump ? (context.state.watch.includes(jump) ? 'watchlist' : 'analyse') : topic ? guide.id : hash;
    const tab = tabs.find((x) => x.id === id) ?? tabs[0]!;
    // By name, because another view of the same page can have other parts
    const name = (d: HTMLDetailsElement, i: number) => d.id || String(i);
    const open = new Map(details().map((d, i) => [name(d, i), d.open]));
    if (tab === guide && shown && shown.tab !== guide) {
      back = { hash: shown.hash, title: shown.tab.title };
      putBack = remember();
      question = '';
    }
    const returned = tab !== guide && shown?.tab === guide && back?.hash === hash ? putBack : undefined;
    if (tab !== guide) back = putBack = undefined;
    shown = { hash, tab };
    if (!keep) closeToday();
    at('view').innerHTML = tab.view(context).text;
    if (keep) details().forEach((d, i) => (d.open = !!open.get(name(d, i))));
    helpLinks(book, tab.id);
    menu(context, tabs, tab);
    charts(context);
    scrollable();
    if (keep) scrollTo(0, y);
    else if (returned) returned();
    else if (jump) goTo('a-' + jump);
    else scrollTo(0, 0);
  };
  listen(context, render);
  listenToday(render);
  listenTrades(context, render);
  listenMetals(context, render);
  listenGold(context, render);
  listenDiary(context, render);
  listenTechnical(context);
  listenWhatIf(context, render);
  context.ownCycle?.listen(context);
  document.addEventListener('input', (e) => {
    const field = e.target as HTMLInputElement;
    if (!field.matches('[data-search]')) return;
    question = field.value;
    at('hb-results').innerHTML = results(book, question).text;
  });
  document.addEventListener('click', (e) => {
    const word = (e.target as Element).closest<HTMLElement>('[data-word]');
    if (word) meaning(word, topics);
    const film = (e.target as Element).closest<HTMLElement>('[data-film]');
    if (film) play(film);
    const phase = (e.target as Element).closest<HTMLElement>('[data-phase]')?.dataset.phase;
    if (phase) {
      context.state.phase = phase;
      render(true);
      document.querySelector<HTMLElement>(`[data-phase="${phase}"]`)?.focus({ preventScroll: true });
    }
  });
  // Tables also become wide when a closed part is opened or the window gets smaller
  document.addEventListener('toggle', scrollable, true);
  addEventListener('resize', scrollable);
  render();
  return render;
}
