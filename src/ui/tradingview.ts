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
  const script = document.createElement('script');
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify({
    ...{ symbol: 'EGX:' + place.dataset.tv, interval: 'D', theme: 'dark', autosize: true },
    ...{ timezone: 'Africa/Cairo', locale: 'en' },
  });
  // TradingView looks for exactly these class names and sets the size of the box it finds,
  // so the box is inside the place, which keeps its height. Its name and link must stay visible.
  const box = document.createElement('div');
  box.className = 'tradingview-widget-container';
  box.style.height = '100%';
  box.innerHTML =
    '<div class="tradingview-widget-container__widget" style="height:calc(100% - 32px)"></div>' +
    '<div class="tradingview-widget-copyright small"><a href="https://www.tradingview.com/" target="_blank" rel="noopener">Chart by TradingView</a></div>';
  box.append(script);
  place.replaceChildren(box);
}
