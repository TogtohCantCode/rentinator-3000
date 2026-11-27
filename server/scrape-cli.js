import { chromium } from 'playwright';

const COORD_CACHE = {
  이문동: { lat: 37.5968, lng: 127.0615 },
  회기동: { lat: 37.5897, lng: 127.0579 },
  왕십리동: { lat: 37.5612, lng: 127.0371 },
  복정동: { lat: 37.4507, lng: 127.1288 },
  태평동: { lat: 37.4425, lng: 127.1275 },
  안암동: { lat: 37.5863, lng: 127.0293 },
  사근동: { lat: 37.5615, lng: 127.0436 },
  신림동: { lat: 37.4842, lng: 126.9297 },
};

async function resolveDongCoords(dong) {
  const clean = dong.trim();
  if (COORD_CACHE[clean]) return COORD_CACHE[clean];

  try {
    const zbRes = await fetch(
      `https://apis.zigbang.com/v2/search?leaseYn=N&q=${encodeURIComponent(clean)}&serviceType=원룸`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.zigbang.com/',
        },
      }
    );
    if (zbRes.ok) {
      const zbData = await zbRes.json();
      const match = zbData.items?.find((i) => i.lat && i.lng);
      if (match) {
        const coords = { lat: Number(match.lat), lng: Number(match.lng) };
        COORD_CACHE[clean] = coords;
        console.log(`Geocoded [${clean}] via Zigbang -> ${coords.lat}, ${coords.lng}`);
        return coords;
      }
    }
  } catch {}

  try {
    const osmRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&q=${encodeURIComponent(
        `${clean}, South Korea`
      )}`,
      {
        headers: {
          'User-Agent': 'Rentinator3000-StudentHousingScout/1.0',
        },
      }
    );
    if (osmRes.ok) {
      const osmData = await osmRes.json();
      if (osmData?.[0]?.lat && osmData?.[0]?.lon) {
        const coords = { lat: Number(osmData[0].lat), lng: Number(osmData[0].lon) };
        COORD_CACHE[clean] = coords;
        console.log(`Geocoded [${clean}] via OSM -> ${coords.lat}, ${coords.lng}`);
        return coords;
      }
    }
  } catch {}

  return { lat: 37.5612, lng: 127.0371 };
}

function jitterCoord(base, seedStr) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  return base + ((hash % 100) / 100) * 0.0045;
}

function extractZigbangItems(obj, found = []) {
  if (!obj || typeof obj !== 'object') return found;
  if (Array.isArray(obj)) {
    for (const entry of obj) extractZigbangItems(entry, found);
    return found;
  }
  if ((obj.item_id || obj.id) && typeof obj.deposit === 'number' && typeof obj.rent === 'number') {
    found.push(obj);
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') extractZigbangItems(val, found);
  }
  return found;
}

async function scrapeDongInContext(context, dong, maxDeposit, maxRent) {
  const results = [];
  const coords = await resolveDongCoords(dong);

  // 1. ZIGBANG
  try {
    const page = await context.newPage();
    const zigbangRaw = [];

    page.on('response', async (res) => {
      if (res.url().includes('apis.zigbang.com') && res.status() === 200) {
        try {
          const json = await res.json();
          extractZigbangItems(json, zigbangRaw);
        } catch {}
      }
    });

    await page.goto(
      `https://www.zigbang.com/home/oneroom/map?lat=${coords.lat}&lng=${coords.lng}&zoom=5`,
      { waitUntil: 'domcontentloaded', timeout: 20000 }
    );
    await page.waitForTimeout(3000);

    const listBtn = page.locator('button:has-text("목록"), [data-testid*="list"]').first();
    if (await listBtn.isVisible().catch(() => false)) {
      await listBtn.click().catch(() => {});
      await page.waitForTimeout(1800);
    }

    const seenZb = new Set();
    for (const item of zigbangRaw) {
      const id = item.item_id || item.id;
      if (!id || seenZb.has(id)) continue;
      seenZb.add(id);

      const deposit = Number(item.deposit || 0);
      const rent = Number(item.rent || 0);
      if (rent === 0 || deposit > maxDeposit || rent > maxRent) continue;

      const floorStr = String(item.floor || '2F');
      const isBasement = floorStr.includes('반지') || floorStr.includes('지하');
      const isRooftop = floorStr.includes('옥탑');

      results.push({
        id: `zb-${id}`,
        title: item.title || `${dong} Zigbang Wonrum`,
        platform: 'Zigbang',
        dong,
        lat: Number(item.lat || item.random_location?.lat || jitterCoord(coords.lat, `zb-${id}-lat`)),
        lng: Number(item.lng || item.random_location?.lng || jitterCoord(coords.lng, `zb-${id}-lng`)),
        deposit,
        monthlyRent: rent,
        maintenanceFee: Math.round(Number(item.manage_cost || 0) / 10000) || 7,
        areaSqm: Math.round(
          (Number(
            item.전용면적_m2 ??
              item.전용면적?.m2 ??
              (typeof item.전용면적 === 'number' ? item.전용면적 : 0) ??
              item.size_m2 ??
              item.area_m2 ??
              item.size
          ) || 21) * 10
        ) / 10,
        floorType: isBasement ? 'semi-basement' : isRooftop ? 'rooftop' : 'standard',
        floorLabel: floorStr,
        fullOption: true,
        url: `https://www.zigbang.com/home/oneroom/items/${id}`,
        notes: `${item.service_type || '원룸'} • ${item.address1 || dong}`,
        ratings: { me: 'unrated', gf: 'unrated' },
        createdAt: new Date().toISOString(),
      });
    }
    console.log(`Zigbang [${dong}]: captured ${results.length} units`);
    await page.close();
  } catch (err) {
    console.error(`Zigbang [${dong}]:`, err.message);
  }

  // 2. DABANG
  try {
    const page = await context.newPage();
    const dabangRooms = [];

    page.on('response', async (res) => {
      const url = res.url();
      if (url.includes('dabangapp.com/api/') && url.includes('room-list') && res.status() === 200) {
        try {
          const json = await res.json();
          const list = json.result?.roomList || json.rooms || [];
          dabangRooms.push(...list);
        } catch {}
      }
    });

    await page.goto(
      `https://www.dabangapp.com/map/onetwo?m_lat=${coords.lat}&m_lng=${coords.lng}&m_zoom=15`,
      { waitUntil: 'domcontentloaded', timeout: 20000 }
    );
    await page.waitForTimeout(3000);

    let dbCount = 0;
    const seenDb = new Set();
    for (const r of dabangRooms) {
      if (!r.id || seenDb.has(r.id)) continue;
      seenDb.add(r.id);
      if (r.priceTypeName && r.priceTypeName !== '월세') continue;

      const [depStr, rentStr] = String(r.priceTitle || '1000/55').split('/');
      const deposit = Number(depStr.replace(/[^0-9]/g, '')) || 1000;
      const rent = Number(rentStr?.replace(/[^0-9]/g, '')) || 0;
      if (rent === 0 || deposit > maxDeposit || rent > maxRent) continue;

      const desc = r.roomDesc || '';
      const isBasement = desc.includes('반지') || desc.includes('지하');
      const isRooftop = desc.includes('옥탑');

      results.push({
        id: `db-${r.id}`,
        title: r.roomTitle || `${dong} Dabang Room`,
        platform: 'Dabang',
        dong,
        lat: Number(r.randomLocation?.lat || jitterCoord(coords.lat, `db-${r.id}-lat`)),
        lng: Number(r.randomLocation?.lng || jitterCoord(coords.lng, `db-${r.id}-lng`)),
        deposit,
        monthlyRent: rent,
        maintenanceFee: 7,
        areaSqm: Math.round(
          (Number(
            r.roomSize ||
              r.exclusiveArea ||
              r.area ||
              desc.match(/([\d.]+)\s*(?:㎡|m²|m2)/i)?.[1] ||
              (desc.match(/([\d.]+)\s*평/)?.[1]
                ? Number(desc.match(/([\d.]+)\s*평/)[1]) * 3.3058
                : 0)
          ) || 21) * 10
        ) / 10,
        floorType: isBasement ? 'semi-basement' : isRooftop ? 'rooftop' : 'standard',
        floorLabel: desc.split(',')[0]?.trim() || '2F',
        fullOption: true,
        url: `https://www.dabangapp.com/room/${r.id}`,
        notes: desc || 'Captured from Dabang',
        ratings: { me: 'unrated', gf: 'unrated' },
        createdAt: new Date().toISOString(),
      });
      dbCount++;
    }
    console.log(`Dabang [${dong}]: captured ${dbCount} units`);
    await page.close();
  } catch (err) {
    console.error(`Dabang [${dong}]:`, err.message);
  }

  // 3. PETERPAN
  try {
    const page = await context.newPage();
    const peterpanHouses = [];

    page.on('response', async (res) => {
      const url = res.url();
      if (url.includes('api.peterpanz.com') && url.includes('houses') && res.status() === 200) {
        try {
          const json = await res.json();
          const withoutFee = json.houses?.withoutFee?.image || [];
          const normal = json.houses?.normal?.image || [];
          peterpanHouses.push(...withoutFee, ...normal);
        } catch {}
      }
    });

    await page.goto(
      `https://www.peterpanz.com/house?query=${encodeURIComponent(dong)}`,
      { waitUntil: 'domcontentloaded', timeout: 20000 }
    );
    await page.waitForTimeout(2800);

    let ppCount = 0;
    const seenPp = new Set();
    for (const h of peterpanHouses) {
      if (!h.hidx || seenPp.has(h.hidx)) continue;
      seenPp.add(h.hidx);

      const deposit = Math.round(Number(h.deposit || 0) / 10000);
      const rent = Math.round(Number(h.monthly_fee || 0) / 10000);
      if (rent === 0 || deposit > maxDeposit || rent > maxRent) continue;

      const floorStr = String(h.floor || '2');
      results.push({
        id: `pp-${h.hidx}`,
        title: h.subject || `${dong} Peterpan Listing`,
        platform: 'Peterpan',
        dong,
        lat: Number(h.latitude || jitterCoord(coords.lat, `pp-${h.hidx}-lat`)),
        lng: Number(h.longitude || jitterCoord(coords.lng, `pp-${h.hidx}-lng`)),
        deposit,
        monthlyRent: rent,
        maintenanceFee: Math.round(Number(h.maintenance_cost || 50000) / 10000),
        areaSqm: Number(h.supplied_area || 22),
        floorType: floorStr.includes('반지')
          ? 'semi-basement'
          : floorStr.includes('옥탑')
          ? 'rooftop'
          : 'standard',
        floorLabel: `${floorStr}F`,
        fullOption: true,
        url: `https://www.peterpanz.com/house/${h.hidx}`,
        notes: h.is_direct ? 'Direct Owner Deal (No Broker Fee)' : 'Captured from Peterpan',
        ratings: { me: 'unrated', gf: 'unrated' },
        createdAt: new Date().toISOString(),
      });
      ppCount++;
    }
    console.log(`Peterpan [${dong}]: captured ${ppCount} units`);
    await page.close();
  } catch (err) {
    console.error(`Peterpan [${dong}]:`, err.message);
  }

  return results;
}

async function main() {
  const rawDongs = process.env.SCRAPE_DONGS ? JSON.parse(process.env.SCRAPE_DONGS) : [];
  const maxDeposit = Number(process.env.MAX_DEPOSIT || 2000);
  const maxRent = Number(process.env.MAX_RENT || 85);

  let targetList = Array.isArray(rawDongs) ? rawDongs.map((d) => d.trim()).filter(Boolean) : [];
  if (targetList.length === 0 || targetList.includes('ALL')) {
    targetList = ['이문동', '회기동', '왕십리동', '복정동'];
  }

  console.log('Starting cloud scrape for:', targetList, { maxDeposit, maxRent });
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    viewport: { width: 1366, height: 850 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });

  const fetched = [];
  try {
    for (const target of targetList) {
      const batch = await scrapeDongInContext(context, target, maxDeposit, maxRent);
      fetched.push(...batch);
    }
  } finally {
    await browser.close();
  }

  console.log(`Total scraped: ${fetched.length} units. Syncing to Cloudflare...`);
  const res = await fetch(`${process.env.CLOUDFLARE_URL}/api/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-sync-secret': process.env.SYNC_SECRET,
    },
    body: JSON.stringify(fetched),
  });

  if (!res.ok) {
    throw new Error(`Cloudflare sync failed (${res.status}): ${await res.text()}`);
  }
  console.log('Cloudflare sync result:', await res.json());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
