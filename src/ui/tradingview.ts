import type { Data } from '../data/types';

/** Shown only if the data allows it, and only on the web address of the site or on this computer */
export const showsTradingView = (data: Data) =>
  data.META.tradingView && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(globalThis.location?.hostname ?? '');

/** Loads TradingView's own chart when its place comes into view. Nothing is read out of it. */
export function loadTradingView(place: HTMLElement) {
  new IntersectionObserver(
    (seen, observer) => {
      if (!seen.some((x) => x.isIntersecting)) return;
      observer.disconnect();
      fill(place);
    },
    { rootMargin: '200px' },
  ).observe(place);
}

function fill(place: HTMLElement) {
  const t = place.dataset.tv!;
  widget(place, 'advanced-chart', 'Chart by TradingView', {
    ...{ symbol: t.includes(':') ? t : 'EGX:' + t, interval: 'D', theme: 'dark', autosize: true },
    ...{ timezone: 'Africa/Cairo', locale: 'en' },
  });
}

/** Price and change today for several companies, in one table. Nothing is read out of it. */
export function loadToday(place: HTMLElement, symbols: string[]) {
  // Not transparent: on this dark page the browser would put white behind it. 61 pixels for each line. A very long list scrolls inside the table.
  const height = Math.min(900, symbols.length * 61 + 60);
  place.style.height = height + 32 + 'px';
  widget(place, 'market-overview', 'Prices by TradingView', {
    ...{ colorTheme: 'dark', dateRange: '1D', showChart: false, isTransparent: false, width: '100%', height },
    ...{ locale: 'en', tabs: [{ title: 'EGX', symbols: symbols.map((s) => ({ s })) }] },
  });
}

function widget(place: HTMLElement, name: string, credit: string, settings: object) {
  const script = document.createElement('script');
  script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`;
  script.async = true;
  script.textContent = JSON.stringify(settings);
  script.addEventListener('error', () => {
    place.style.height = 'auto';
    place.textContent = 'TradingView cannot be reached at the moment. Everything else on this page works as usual.';
  });
  // TradingView looks for exactly these class names and sets the size of the box it finds,
  // so the box is inside the place, which keeps its height. Its name and link must stay visible.
  const box = document.createElement('div');
  box.className = 'tradingview-widget-container';
  box.style.height = '100%';
  box.innerHTML =
    '<div class="tradingview-widget-container__widget" style="height:calc(100% - 32px)"></div>' +
    `<div class="tradingview-widget-copyright small"><a href="https://www.tradingview.com/" target="_blank" rel="noopener">${credit}</a></div>`;
  box.append(script);
  place.replaceChildren(box);
}
