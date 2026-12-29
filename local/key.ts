// The key of another person, entered on the page. It is written to a file on this computer, sent only to the
// provider, and never given back to the page or written into a message.
import { type Eodhd, LoadError } from './eodhd.ts';
import type { Store } from './store.ts';

export async function saveKey(store: Store, api: Eodhd, body: any): Promise<string[]> {
  if (body?.remove === true) {
    store.removeKey();
    return ['Your key is removed from this computer. Stored prices stay.'];
  }
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  if (!/^[\w.-]{8,100}$/.test(key) || key === 'your-key')
    return ['That does not look like a key. Please copy it again from your EODHD account.'];
  const old = store.key();
  store.saveKey(key);
  try {
    // One request that is needed anyway: the names of all companies
    store.saveSymbols(await api.symbols());
    return ['Your key works and is stored on this computer. It is not shown again.'];
  } catch (e) {
    if (e instanceof LoadError && e.refused) {
      if (old) store.saveKey(old);
      else store.removeKey();
      return [
        `EODHD does not accept this key, so it was not stored.${old ? ' Your earlier key is still used.' : ''} Please copy it again.`,
      ];
    }
    const why = e instanceof LoadError ? ` ${e.message}` : '';
    return [`Your key is stored on this computer, but it could not be tried out yet.${why}`];
  }
}
