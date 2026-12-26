// A new version can take some minutes to reach everyone. Waits until the expected one is online.
export default async function () {
  const { LIVE_URL, EXPECTED_VERSION } = process.env;
  if (!LIVE_URL || !EXPECTED_VERSION) return;
  const end = Date.now() + Number(process.env.LIVE_WAIT_MS || 5 * 60_000);
  for (;;) {
    const page = await fetch(`${LIVE_URL}?check=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => '');
    if (page.includes(`name="version" content="${EXPECTED_VERSION}"`)) return;
    if (Date.now() > end) throw new Error('The expected version did not appear online in time');
    await new Promise((r) => setTimeout(r, 5000));
  }
}
