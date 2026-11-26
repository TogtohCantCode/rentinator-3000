export async function onRequestPatch({ params, request, env }) {
  const patch = await request.json();
  const raw = await env.RENTINATOR_KV.get('listings');
  const listings = raw ? JSON.parse(raw) : [];

  const idx = listings.findIndex((l) => l.id === params.id);
  if (idx === -1) {
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  }

  listings[idx] = { ...listings[idx], ...patch };
  await env.RENTINATOR_KV.put('listings', JSON.stringify(listings));
  return new Response(JSON.stringify(listings[idx]), {
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestDelete({ params, env }) {
  const raw = await env.RENTINATOR_KV.get('listings');
  const listings = raw ? JSON.parse(raw) : [];
  const filtered = listings.filter((l) => l.id !== params.id);

  await env.RENTINATOR_KV.put('listings', JSON.stringify(filtered));
  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
