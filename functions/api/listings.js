export async function onRequestGet({ env }) {
  const raw = await env.RENTINATOR_KV.get('listings');
  return new Response(raw || '[]', {
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestPost({ request, env }) {
  const body = await request.json();
  const raw = await env.RENTINATOR_KV.get('listings');
  const existing = raw ? JSON.parse(raw) : [];

  // Bulk sync from GitHub Actions scraper (authenticated via x-sync-secret)
  if (Array.isArray(body)) {
    const secret = request.headers.get('x-sync-secret');
    if (!secret || secret !== env.SYNC_SECRET) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const cleanExisting = existing.filter((item) => !item.id.startsWith('seed-'));
    const existingIds = new Set(cleanExisting.map((e) => e.id));
    const brandNew = body.filter((f) => !existingIds.has(f.id));
    const merged = [...brandNew, ...cleanExisting];

    await env.RENTINATOR_KV.put('listings', JSON.stringify(merged));
    return new Response(
      JSON.stringify({ ok: true, addedCount: brandNew.length, total: merged.length }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Single manual listing added from the frontend UI
  const newListing = {
    id: Date.now().toString(),
    createdAt: new Date().toISOString(),
    ratings: { me: 'unrated', gf: 'unrated' },
    lat: body.lat || 37.5612,
    lng: body.lng || 127.0371,
    ...body,
  };

  existing.unshift(newListing);
  await env.RENTINATOR_KV.put('listings', JSON.stringify(existing));
  return new Response(JSON.stringify(newListing), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
}
