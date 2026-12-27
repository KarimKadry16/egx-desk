import type { Data } from '../data/types';

/** Shown only if the data allows it, and only on the web address of the site or on this computer */
export const showsTradingView = (data: Data) =>
  data.META.tradingView && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(globalThis.location?.hostname ?? '');

/** Loads TradingView's own chart into its place on the page. Nothing is read out of it. */
export function loadTradingView(place: HTMLElement) {
  const script = document.createElement('script');
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify({
    ...{ symbol: 'EGX:' + place.dataset.tv, interval: 'D', theme: 'dark', autosize: true },
    ...{ timezone: 'Africa/Cairo', locale: 'en' },
  });
  place.innerHTML = '<div class="tradingview-widget-container__widget" style="height:100%"></div>';
  place.append(script);
}
