// Puts an earlier version back online. Runs only inside the publishing workflow.
// GitHub needs a new, unique name for every deployment, so the run number is part of it.

export async function restore({ env, fetch, wait, log }) {
  const call = async (url, token, body) => {
    const r = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      body: body && JSON.stringify(body),
    });
    // Only the status is logged: answers may contain access data
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return r.json();
  };
  const { value } = await call(env.ACTIONS_ID_TOKEN_REQUEST_URL, env.ACTIONS_ID_TOKEN_REQUEST_TOKEN);
  const api = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/pages/deployments`;
  const version = `${env.GOOD_SHA}-restored-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}`;
  const made = await call(api, env.GITHUB_TOKEN, {
    artifact_id: Number(env.ARTIFACT_ID),
    pages_build_version: version,
    oidc_token: value,
  });
  const id = made.id ?? version;
  for (let i = 0; i < 60; i++) {
    const { status } = await call(`${api}/${id}`, env.GITHUB_TOKEN);
    log(`Status: ${status}`);
    if (status === 'succeed') return;
    if (/fail|error|cancel|lost/.test(status ?? '')) throw new Error(`Restoring failed: ${status}`);
    await wait(5000);
  }
  throw new Error('Restoring took longer than five minutes');
}

if (import.meta.main) {
  await restore({ env: process.env, fetch, wait: (ms) => new Promise((r) => setTimeout(r, ms)), log: console.log });
}
