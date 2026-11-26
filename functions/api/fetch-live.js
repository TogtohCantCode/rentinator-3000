export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const res = await fetch(
    `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/scrape.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Rentinator-3000',
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: {
          dongs: JSON.stringify(body.dongs || (body.dong ? [body.dong] : [])),
          maxDeposit: String(body.maxDeposit || 2000),
          maxRent: String(body.maxRent || 85),
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return new Response(JSON.stringify({ error: errText }), { status: 500 });
  }

  const raw = await env.RENTINATOR_KV.get('listings');
  const listings = raw ? JSON.parse(raw) : [];

  return new Response(
    JSON.stringify({
      addedCount: 0,
      totalFetched: 0,
      triggeredRemote: true,
      message: 'Cloud scrape started on GitHub! Reload in ~45 seconds to see new listings.',
      listings,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
}
