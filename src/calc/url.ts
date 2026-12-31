// Its own file, because the local program needs it too
/** Only complete https addresses may become links */
export function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password ? url : null;
  } catch {
    return null;
  }
}
