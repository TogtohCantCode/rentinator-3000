import React, { useState, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import {
  Search, Heart, X, Minus, Plus, ArrowUpRight, SlidersHorizontal,
  Bookmark, Trash2, Compass, ChevronDown, Loader2, Building2, MapPin,
  TrendingDown, Info, ExternalLink, Map as MapIcon, List, Train, Check
} from 'lucide-react';
import { SEED_LISTINGS } from './data/seedListings';
import { SEOUL_METRO_DISTRICTS, ALL_METRO_DONGS } from './data/seoulMetroDongs';

const CAMPUSES = {
  gachon: {
    name: 'Gachon University (Global)',
    short: 'Gachon Univ.',
    line: 'Suin-Bundang / Line 8 (Bokjeong)',
    lat: 37.4507,
    lng: 127.1288,
    color: '#93c5fd',
  },
  hufs: {
    name: 'HUFS (Seoul Campus)',
    short: 'HUFS',
    line: 'Line 1 (Hankuk Univ. of Foreign Studies)',
    lat: 37.5973,
    lng: 127.0588,
    color: '#fda4af',
  },
};

const QUICK_HUBS = [
  { label: '이문동', value: '이문동' },
  { label: '회기동', value: '회기동' },
  { label: '왕십리동', value: '왕십리동' },
  { label: '복정동', value: '복정동' },
  { label: '태평동', value: '태평동' },
  { label: '안암동', value: '안암동' },
  { label: '사근동', value: '사근동' },
  { label: '신림동', value: '신림동' },
];

const PLATFORM_STYLES = {
  Zigbang: 'bg-amber-200/10 text-amber-200 border-amber-200/20',
  Dabang: 'bg-sky-200/10 text-sky-200 border-sky-200/20',
  Peterpan: 'bg-emerald-200/10 text-emerald-200 border-emerald-200/20',
  Naver: 'bg-lime-200/10 text-lime-200 border-lime-200/20',
};

const HUB_PASTELS = [
  'bg-violet-200/10 text-violet-200 border-violet-200/20 hover:bg-violet-200/20',
  'bg-sky-200/10 text-sky-200 border-sky-200/20 hover:bg-sky-200/20',
  'bg-emerald-200/10 text-emerald-200 border-emerald-200/20 hover:bg-emerald-200/20',
  'bg-amber-200/10 text-amber-200 border-amber-200/20 hover:bg-amber-200/20',
  'bg-rose-200/10 text-rose-200 border-rose-200/20 hover:bg-rose-200/20',
  'bg-teal-200/10 text-teal-200 border-teal-200/20 hover:bg-teal-200/20',
];

function estimateTransitMins(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(6, Math.round(km * 2.3 + 6));
}

function getItemCoords(item) {
  if (item.lat && item.lng) return { lat: Number(item.lat), lng: Number(item.lng) };
  const seed = String(item.id || '0').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return {
    lat: 37.5612 + (((seed % 20) - 10) * 0.0003),
    lng: 127.0371 + ((((seed * 7) % 20) - 10) * 0.0003),
  };
}

function getListingUrl(item) {
  if (item.url && item.url.startsWith('http')) return item.url;
  const rawId = String(item.id || '');
  if (rawId.startsWith('zb-')) return `https://www.zigbang.com/home/oneroom/items/${rawId.replace('zb-', '')}`;
  if (rawId.startsWith('db-')) return `https://www.dabangapp.com/room/${rawId.replace('db-', '')}`;
  if (rawId.startsWith('pp-')) return `https://www.peterpanz.com/house/${rawId.replace('pp-', '')}`;
  return 'https://www.zigbang.com';
}

function formatManwonToKRW(manwon) {
  return `${(Number(manwon || 0) * 10000).toLocaleString()} KRW`;
}

function explainFloor(floorType, floorLabel) {
  if (floorType === 'semi-basement') {
    return `${floorLabel || 'B1'} — Semi-basement (반지하): partially below street level; check humidity and daylight.`;
  }
  if (floorType === 'rooftop') {
    return `${floorLabel || 'Rooftop'} — Rooftop unit (옥탑방): top-floor terrace access; runs warmer in summer and colder in winter.`;
  }
  return `${floorLabel || 'Standard'} — Above-ground standard residential floor.`;
}

function CampusCommuteMap({ listings, selectedId, onSelectListing }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [37.524, 127.093],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    Object.values(CAMPUSES).forEach((campus) => {
      const icon = L.divIcon({
        className: 'custom-campus-pin',
        html: `
          <div style="display:flex;align-items:center;gap:6px;background:#141720;border:1.5px solid ${campus.color};color:${campus.color};padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.6);">
            <span style="width:7px;height:7px;border-radius:9999px;background:${campus.color};"></span>
            ${campus.short}
          </div>
        `,
        iconSize: [120, 28],
        iconAnchor: [60, 14],
      });

      L.marker([campus.lat, campus.lng], { icon, zIndexOffset: 1000 })
        .bindPopup(
          `<div style="font-size:12px;">
            <strong style="color:${campus.color};">${campus.name}</strong><br/>
            <span style="color:#a1a1aa;font-size:11px;">${campus.line}</span>
          </div>`
        )
        .addTo(layer);
    });

    L.polyline(
      [
        [CAMPUSES.gachon.lat, CAMPUSES.gachon.lng],
        [37.5612, 127.0371],
        [CAMPUSES.hufs.lat, CAMPUSES.hufs.lng],
      ],
      {
        color: '#c4b5fd',
        weight: 2,
        opacity: 0.4,
        dashArray: '6, 6',
      }
    ).addTo(layer);

    listings.forEach((item) => {
      const coords = getItemCoords(item);
      const trueCost = Number(item.monthlyRent || 0) + Number(item.maintenanceFee || 0);
      const isMatch = item.ratings?.me === 'love' && item.ratings?.gf === 'love';
      const isSelected = selectedId === item.id;
      const gachonMins = estimateTransitMins(coords.lat, coords.lng, CAMPUSES.gachon.lat, CAMPUSES.gachon.lng);
      const hufsMins = estimateTransitMins(coords.lat, coords.lng, CAMPUSES.hufs.lat, CAMPUSES.hufs.lng);

      const bg = isMatch ? '#fda4af' : isSelected ? '#ddd6fe' : '#1e2230';
      const text = isMatch || isSelected ? '#09090b' : '#e4e4e7';
      const border = isMatch ? '#fda4af' : isSelected ? '#c4b5fd' : '#3f3f46';

      const icon = L.divIcon({
        className: 'custom-listing-pin',
        html: `
          <div style="background:${bg};color:${text};border:1px solid ${border};padding:2px 7px;border-radius:9999px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.5);">
            ${trueCost}만
          </div>
        `,
        iconSize: [52, 22],
        iconAnchor: [26, 11],
      });

      const marker = L.marker([coords.lat, coords.lng], {
        icon,
        zIndexOffset: isSelected ? 900 : isMatch ? 500 : 100,
      });

      marker.bindPopup(
        `<div style="font-size:12px;min-width:170px;">
          <div style="font-weight:600;color:#f4f4f5;margin-bottom:2px;">${item.title}</div>
          <div style="color:#c4b5fd;font-weight:600;">${trueCost}만원/mo <span style="color:#71717a;font-weight:400;">(${item.deposit}/${item.monthlyRent}+${item.maintenanceFee})</span></div>
          <div style="margin-top:6px;padding-top:6px;border-top:1px solid #27272a;font-size:11px;color:#a1a1aa;">
            Gachon: <strong style="color:#93c5fd;">~${gachonMins}m</strong> · HUFS: <strong style="color:#fda4af;">~${hufsMins}m</strong>
          </div>
        </div>`
      );

      marker.on('click', () => onSelectListing(item.id));
      marker.addTo(layer);

      if (isSelected) {
        map.panTo([coords.lat, coords.lng], { animate: true });
      }
    });
  }, [listings, selectedId, onSelectListing]);

  const focusCampus = (lat, lng, zoom = 14) => {
    mapRef.current?.flyTo([lat, lng], zoom, { duration: 0.8 });
  };

  return (
    <div className="bg-[#141720] rounded-2xl border border-zinc-800/90 overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
            <MapIcon className="w-3.5 h-3.5 text-violet-300" />
            Commute Corridor Map
          </span>
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-300" />
              Gachon Univ.
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-300" />
              HUFS
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            onClick={() => focusCampus(37.524, 127.093, 11)}
            className="px-2.5 py-1 rounded-full bg-zinc-800/90 text-zinc-300 hover:bg-zinc-700 transition cursor-pointer"
          >
            Full Corridor
          </button>
          <button
            onClick={() => focusCampus(CAMPUSES.gachon.lat, CAMPUSES.gachon.lng, 14)}
            className="px-2.5 py-1 rounded-full bg-sky-200/10 text-sky-200 border border-sky-200/20 hover:bg-sky-200/20 transition cursor-pointer"
          >
            Zoom Gachon
          </button>
          <button
            onClick={() => focusCampus(CAMPUSES.hufs.lat, CAMPUSES.hufs.lng, 14)}
            className="px-2.5 py-1 rounded-full bg-rose-200/10 text-rose-200 border border-rose-200/20 hover:bg-rose-200/20 transition cursor-pointer"
          >
            Zoom HUFS
          </button>
        </div>
      </div>

      <div ref={mapContainerRef} className="w-full h-[340px] z-10" />
    </div>
  );
}

export default function App() {
  const [listings, setListings] = useState([]);
  const [activeUser, setActiveUser] = useState('me');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('cost');
  const [showMap, setShowMap] = useState(true);

  // Filters (Multi-area support)
  const [maxTrueCost, setMaxTrueCost] = useState(85);
  const [maxDeposit, setMaxDeposit] = useState(2000);
  const [hideBasement, setHideBasement] = useState(true);
  const [hideRooftop, setHideRooftop] = useState(false);
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [selectedAreas, setSelectedAreas] = useState([]); // [] = All

  // Multi-Gu & Multi-Dong Live Pull States
  const [selectedGus, setSelectedGus] = useState([]); // [] = All 25 Gu + Gyeonggi
  const [targetDongs, setTargetDongs] = useState([]); // [] = Default Corridor
  const [customDongInput, setCustomDongInput] = useState('');
  const [dongSearch, setDongSearch] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [toasts, setToasts] = useState([]);

  const [form, setForm] = useState({
    title: '',
    platform: 'Zigbang',
    dong: '이문동',
    deposit: 1000,
    monthlyRent: 50,
    maintenanceFee: 7,
    areaSqm: 22,
    floorType: 'standard',
    floorLabel: '2F',
    url: '',
    notes: '',
  });

  const pushToast = (message, tone = 'neutral') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  useEffect(() => {
    fetch('/api/listings')
      .then((res) => res.json())
      .then((data) => setListings(data.length > 0 ? data : SEED_LISTINGS))
      .catch(() => setListings(SEED_LISTINGS));
  }, []);

  // Toggle helpers for Multi-Gu, Multi-Dong, and Multi-Area Feed Filter
  const toggleGu = (gu) => {
    setSelectedGus((prev) =>
      prev.includes(gu) ? prev.filter((g) => g !== gu) : [...prev, gu]
    );
  };

  const toggleTargetDong = (dongKo) => {
    const clean = dongKo.trim();
    if (!clean) return;
    setTargetDongs((prev) =>
      prev.includes(clean) ? prev.filter((d) => d !== clean) : [...prev, clean]
    );
  };

  const addAllVisibleDongs = () => {
    const toAdd = visibleDirectoryDongs.map((d) => d.ko);
    setTargetDongs((prev) => [...new Set([...prev, ...toAdd])]);
    pushToast(`Queued ${toAdd.length} dongs for Live Pull`, 'neutral');
  };

  const handleAddCustomDongs = (e) => {
    e.preventDefault();
    if (!customDongInput.trim()) return;
    const parsed = customDongInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setTargetDongs((prev) => [...new Set([...prev, ...parsed])]);
    setCustomDongInput('');
  };

  const toggleFeedArea = (dong) => {
    setSelectedAreas((prev) =>
      prev.includes(dong) ? prev.filter((a) => a !== dong) : [...prev, dong]
    );
  };

  // Filtered Metro Dongs based on Multi-Gu selection + search
  const visibleDirectoryDongs = useMemo(() => {
    const q = dongSearch.trim().toLowerCase();
    return ALL_METRO_DONGS.filter((d) => {
      if (selectedGus.length > 0 && !selectedGus.includes(d.gu)) return false;
      if (q) {
        return (
          d.ko.toLowerCase().includes(q) ||
          d.en.toLowerCase().includes(q) ||
          d.gu.toLowerCase().includes(q) ||
          d.guEn.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [selectedGus, dongSearch]);

  const handleAutoFetch = async () => {
    const batchDongs = targetDongs.length > 0 ? targetDongs : ['ALL'];
    setIsFetching(true);
    try {
      const res = await fetch('/api/fetch-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dongs: batchDongs,
          maxDeposit,
          maxRent: maxTrueCost,
        }),
      });
      const data = await res.json();
      if (data.listings?.length > 0) {
        setListings(data.listings);
      }
      setSelectedAreas([]);

      if (data.addedCount > 0) {
        pushToast(
          `Added ${data.addedCount} live units across ${data.searchedDongs?.length || 1} dongs`,
          'success'
        );
      } else {
        pushToast(
          `No new units found for ${batchDongs.join(', ')} under ${maxTrueCost}만.`,
          'warn'
        );
      }
    } catch {
      pushToast('Backend offline — verify npm run dev:all is running.', 'error');
    } finally {
      setIsFetching(false);
    }
  };

  const getTrueCost = (item) =>
    Number(item.monthlyRent || 0) + Number(item.maintenanceFee || 0);

  const enrichedListings = useMemo(() => {
    return listings.map((item) => {
      const coords = getItemCoords(item);
      const gachonMins = estimateTransitMins(
        coords.lat,
        coords.lng,
        CAMPUSES.gachon.lat,
        CAMPUSES.gachon.lng
      );
      const hufsMins = estimateTransitMins(
        coords.lat,
        coords.lng,
        CAMPUSES.hufs.lat,
        CAMPUSES.hufs.lng
      );
      return {
        ...item,
        gachonMins,
        hufsMins,
        combinedCommute: gachonMins + hufsMins,
      };
    });
  }, [listings]);

  const areaStats = useMemo(() => {
    const valid = enrichedListings.filter((item) => {
      if (hideBasement && item.floorType === 'semi-basement') return false;
      if (hideRooftop && item.floorType === 'rooftop') return false;
      return true;
    });

    const map = {};
    for (const item of valid) {
      const key = item.dong || 'Other';
      if (!map[key]) map[key] = { dong: key, sum: 0, count: 0 };
      map[key].sum += getTrueCost(item);
      map[key].count += 1;
    }

    return Object.values(map)
      .map((g) => ({
        dong: g.dong,
        avg: Math.round(g.sum / g.count),
        count: g.count,
      }))
      .sort((a, b) => a.avg - b.avg);
  }, [enrichedListings, hideBasement, hideRooftop]);

  const filteredListings = useMemo(() => {
    return enrichedListings
      .filter((item) => {
        if (getTrueCost(item) > maxTrueCost) return false;
        if (item.deposit > maxDeposit) return false;
        if (hideBasement && item.floorType === 'semi-basement') return false;
        if (hideRooftop && item.floorType === 'rooftop') return false;
        if (selectedAreas.length > 0 && !selectedAreas.includes(item.dong)) return false;
        if (onlyMatches && !(item.ratings?.me === 'love' && item.ratings?.gf === 'love')) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            item.title?.toLowerCase().includes(q) ||
            item.dong?.toLowerCase().includes(q) ||
            item.platform?.toLowerCase().includes(q) ||
            item.notes?.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'commute') return a.combinedCommute - b.combinedCommute;
        if (sortBy === 'deposit') return a.deposit - b.deposit;
        if (sortBy === 'area') return (b.areaSqm || 0) - (a.areaSqm || 0);
        return getTrueCost(a) - getTrueCost(b);
      });
  }, [
    enrichedListings,
    maxTrueCost,
    maxDeposit,
    hideBasement,
    hideRooftop,
    selectedAreas,
    onlyMatches,
    searchQuery,
    sortBy,
  ]);

  const mutualCount = enrichedListings.filter(
    (l) => l.ratings?.me === 'love' && l.ratings?.gf === 'love'
  ).length;

  const handleRate = (e, id, rating) => {
    e.stopPropagation();
    setListings((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const current = item.ratings?.[activeUser];
        const nextRating = current === rating ? 'unrated' : rating;
        const newRatings = { ...item.ratings, [activeUser]: nextRating };

        if (!id.startsWith('seed-')) {
          fetch(`/api/listings/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ratings: newRatings }),
          });
        }
        return { ...item, ratings: newRatings };
      })
    );
  };

  const handleAddListing = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        deposit: Number(form.deposit),
        monthlyRent: Number(form.monthlyRent),
        maintenanceFee: Number(form.maintenanceFee),
        areaSqm: Number(form.areaSqm),
        fullOption: true,
      }),
    });
    const saved = await res.json();
    setListings((prev) => [saved, ...prev.filter((i) => !i.id.startsWith('seed-'))]);
    setDrawer(null);
    pushToast(`Saved "${saved.title}"`, 'success');
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    if (!id.startsWith('seed-')) {
      await fetch(`/api/listings/${id}`, { method: 'DELETE' });
    }
    setListings((prev) => prev.filter((item) => item.id !== id));
    pushToast('Listing removed', 'neutral');
  };

  const openRealListing = (item) => {
    window.open(getListingUrl(item), '_blank', 'noopener,noreferrer');
  };

  const bookmarkletHref = `javascript:(function(){const title=prompt('Title:',document.title);if(!title)return;const dong=prompt('Dong:','이문동');const deposit=Number(prompt('Deposit (만원):','1000'));const monthlyRent=Number(prompt('Monthly Rent (만원):','50'));const maintenanceFee=Number(prompt('관리비 (만원):','7'));const platform=location.hostname.includes('zigbang')?'Zigbang':location.hostname.includes('dabang')?'Dabang':location.hostname.includes('peterpan')?'Peterpan':'Naver';fetch('http://localhost:3001/api/listings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,platform,dong,deposit,monthlyRent,maintenanceFee,areaSqm:22,floorType:'standard',floorLabel:'2F',fullOption:true,url:location.href,notes:'Clipped'})}).then(()=>alert('Saved to Rentinator 3000'));})();`;

  return (
    <div className="min-h-screen bg-[#0D0F14] text-zinc-100 antialiased selection:bg-violet-300/30 selection:text-violet-100">
      {/* Dark Pastel Top Bar */}
      <header className="sticky top-0 z-30 bg-[#13161E]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-violet-300/15 border border-violet-300/25 text-violet-200 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-semibold tracking-tight text-base text-zinc-100">
                Rentinator <span className="text-violet-300">3000</span>
              </span>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-200/10 text-emerald-200 border border-emerald-200/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                Gachon × HUFS · 수도권
              </span>
            </div>
          </div>

          {/* Voter Switcher */}
          <div className="flex items-center bg-[#0D0F14] p-1 rounded-full border border-zinc-800">
            <button
              onClick={() => setActiveUser('me')}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                activeUser === 'me'
                  ? 'bg-violet-300/20 text-violet-200 border border-violet-300/30'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${activeUser === 'me' ? 'bg-violet-300' : 'bg-zinc-600'}`} />
              Me
            </button>
            <button
              onClick={() => setActiveUser('gf')}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                activeUser === 'gf'
                  ? 'bg-rose-300/20 text-rose-200 border border-rose-300/30'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${activeUser === 'gf' ? 'bg-rose-300' : 'bg-zinc-600'}`} />
              GF
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowMap(!showMap)}
              className={`px-3 py-1.5 text-xs font-medium border rounded-xl transition cursor-pointer flex items-center gap-1.5 ${
                showMap
                  ? 'bg-violet-200/15 text-violet-200 border-violet-200/30'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
              }`}
            >
              {showMap ? <List className="w-3.5 h-3.5" /> : <MapIcon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{showMap ? 'Hide Map' : 'Show Map'}</span>
            </button>
            <button
              onClick={() => setDrawer(drawer === 'clipper' ? null : 'clipper')}
              className="px-3 py-1.5 text-xs font-medium text-sky-200 bg-sky-200/10 hover:bg-sky-200/15 border border-sky-200/20 rounded-xl transition cursor-pointer flex items-center gap-1.5"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clipper</span>
            </button>
            <button
              onClick={() => setDrawer('add')}
              className="px-3.5 py-1.5 text-xs font-semibold bg-violet-300 hover:bg-violet-200 text-zinc-950 rounded-xl transition cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>

        {/* Collapsible Clipper Bar */}
        {drawer === 'clipper' && (
          <div className="border-t border-zinc-800 bg-[#161A24] px-5 py-3">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-zinc-300">
                Drag <strong className="text-violet-200">+ Rentinator</strong> to your bookmarks bar to clip listings from Zigbang, Dabang, Peterpan, or Naver in one click.
              </span>
              <a
                href={bookmarkletHref}
                onClick={(e) => e.preventDefault()}
                className="px-3 py-1 bg-violet-300 text-zinc-950 rounded-lg font-semibold cursor-grab"
              >
                + Rentinator
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-5 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Control Rail */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Multi-Gu & Multi-Dong Live Pull Card */}
          <div className="bg-[#141720] rounded-2xl border border-zinc-800/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                Multi-Area Pull
              </span>
              <span className="text-[11px] text-zinc-400">
                {targetDongs.length > 0 ? `${targetDongs.length} dongs queued` : 'Default corridor'}
              </span>
            </div>

            {/* Quick Corridor Toggle Pills */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_HUBS.map((hub, idx) => {
                const isSelected = targetDongs.includes(hub.value);
                const colorClass = HUB_PASTELS[idx % HUB_PASTELS.length];
                return (
                  <button
                    key={hub.value}
                    type="button"
                    onClick={() => toggleTargetDong(hub.value)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer flex items-center gap-1 ${
                      isSelected
                        ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                        : colorClass
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5" />}
                    {hub.label}
                  </button>
                );
              })}
            </div>

            {/* Multi-Gu (District) Toggle Strip */}
            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400 font-medium">
                  Filter Districts (구/시) {selectedGus.length > 0 && `· ${selectedGus.length} selected`}
                </span>
                {selectedGus.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedGus([])}
                    className="text-violet-300 hover:text-violet-200 cursor-pointer"
                  >
                    Reset Gu
                  </button>
                )}
              </div>

              <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1 p-1.5 rounded-xl bg-[#0D0F14] border border-zinc-800/90">
                {SEOUL_METRO_DISTRICTS.map((d) => {
                  const active = selectedGus.includes(d.gu);
                  return (
                    <button
                      key={d.gu}
                      type="button"
                      onClick={() => toggleGu(d.gu)}
                      className={`px-2 py-0.5 rounded-md text-[11px] border transition cursor-pointer ${
                        active
                          ? 'bg-sky-200/20 text-sky-200 border-sky-200/40 font-medium'
                          : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      {d.gu}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Searchable Multi-Dong Directory */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={dongSearch}
                  onChange={(e) => setDongSearch(e.target.value)}
                  placeholder={`Search ${visibleDirectoryDongs.length} dongs (Korean / Eng)...`}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl focus:outline-none focus:border-violet-300/50"
                />
                {selectedGus.length > 0 && visibleDirectoryDongs.length > 0 && (
                  <button
                    type="button"
                    onClick={addAllVisibleDongs}
                    className="px-2.5 py-1.5 text-[11px] font-medium bg-sky-200/15 text-sky-200 border border-sky-200/25 rounded-xl hover:bg-sky-200/25 transition cursor-pointer shrink-0"
                    title="Queue all dongs in selected districts"
                  >
                    + All ({visibleDirectoryDongs.length})
                  </button>
                )}
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl bg-[#0D0F14] border border-zinc-800/90 divide-y divide-zinc-800/60">
                {visibleDirectoryDongs.map((d) => {
                  const isPicked = targetDongs.includes(d.ko);
                  return (
                    <button
                      key={`${d.gu}-${d.ko}`}
                      type="button"
                      onClick={() => toggleTargetDong(d.ko)}
                      className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition cursor-pointer ${
                        isPicked
                          ? 'bg-violet-300/20 text-violet-200 font-semibold'
                          : 'text-zinc-300 hover:bg-zinc-900'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                            isPicked
                              ? 'bg-violet-300 border-violet-300 text-zinc-950'
                              : 'border-zinc-700'
                          }`}
                        >
                          {isPicked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>
                          {d.ko}{' '}
                          <span className="text-[11px] text-zinc-500 font-normal">({d.en})</span>
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0 ml-2">
                        {d.gu}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Queued Multi-Dong Chips */}
            {targetDongs.length > 0 && (
              <div className="p-2.5 rounded-xl bg-[#0D0F14] border border-zinc-800/90 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Selected Queue ({targetDongs.length})</span>
                  <button
                    type="button"
                    onClick={() => setTargetDongs([])}
                    className="text-rose-200 hover:text-rose-100 cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {targetDongs.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-300/20 text-violet-200 border border-violet-300/30"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => toggleTargetDong(d)}
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Custom Comma-Separated Input + Batch Fetch Trigger */}
            <form onSubmit={handleAddCustomDongs} className="flex gap-2">
              <input
                type="text"
                value={customDongInput}
                onChange={(e) => setCustomDongInput(e.target.value)}
                placeholder="Add custom 동 (e.g. 성수동, 잠실동)..."
                className="flex-1 px-3 py-2 text-xs bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl focus:outline-none focus:border-violet-300/50 transition"
              />
              {customDongInput.trim() && (
                <button
                  type="submit"
                  className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium rounded-xl transition cursor-pointer shrink-0"
                >
                  Queue
                </button>
              )}
              <button
                type="button"
                onClick={handleAutoFetch}
                disabled={isFetching}
                className="px-4 py-2 bg-violet-300 hover:bg-violet-200 disabled:opacity-50 text-zinc-950 text-xs font-semibold rounded-xl transition cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                {isFetching ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Pulling
                  </>
                ) : targetDongs.length > 0 ? (
                  `Fetch (${targetDongs.length})`
                ) : (
                  'Fetch Corridor'
                )}
              </button>
            </form>
          </div>

          {/* Filter Parameters */}
          <div className="bg-[#141720] rounded-2xl border border-zinc-800/90 p-5 space-y-5">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
              Parameters
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Max True Monthly</span>
                <span className="px-2 py-0.5 rounded-full bg-violet-300/15 text-violet-200 font-semibold tabular-nums">
                  {maxTrueCost}만원
                </span>
              </div>
              <input
                type="range"
                min="35"
                max="150"
                step="5"
                value={maxTrueCost}
                onChange={(e) => setMaxTrueCost(Number(e.target.value))}
                className="w-full accent-violet-300 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-400">Max Deposit (보증금)</span>
                <span className="px-2 py-0.5 rounded-full bg-sky-300/15 text-sky-200 font-semibold tabular-nums">
                  {maxDeposit}만원
                </span>
              </div>
              <input
                type="range"
                min="100"
                max="5000"
                step="100"
                value={maxDeposit}
                onChange={(e) => setMaxDeposit(Number(e.target.value))}
                className="w-full accent-sky-300 cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t border-zinc-800/80 space-y-2.5 text-xs">
              <label className="flex items-center justify-between cursor-pointer text-zinc-300">
                <span>Exclude 반지하 (Semi-basement)</span>
                <input
                  type="checkbox"
                  checked={hideBasement}
                  onChange={(e) => setHideBasement(e.target.checked)}
                  className="accent-violet-300 rounded"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer text-zinc-300">
                <span>Exclude 옥탑방 (Rooftop)</span>
                <input
                  type="checkbox"
                  checked={hideRooftop}
                  onChange={(e) => setHideRooftop(e.target.checked)}
                  className="accent-violet-300 rounded"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer font-medium text-rose-200 pt-1">
                <span className="flex items-center gap-1.5">
                  Mutual Favorites Only
                  <span className="px-2 py-0.5 text-[10px] rounded-full bg-rose-300/15 text-rose-200 border border-rose-300/20">
                    {mutualCount}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={onlyMatches}
                  onChange={(e) => setOnlyMatches(e.target.checked)}
                  className="accent-rose-300 rounded"
                />
              </label>
            </div>
          </div>
        </aside>

        {/* Right Feed + Interactive Map */}
        <section className="lg:col-span-8 space-y-5">
          {showMap && (
            <CampusCommuteMap
              listings={filteredListings}
              selectedId={expandedId}
              onSelectListing={(id) => setExpandedId(id)}
            />
          )}

          {/* Multi-Select Neighborhood Average Cost Strip */}
          {areaStats.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setSelectedAreas([])}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition shrink-0 cursor-pointer ${
                  selectedAreas.length === 0
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                    : 'bg-[#141720] text-zinc-400 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                All ({enrichedListings.length})
              </button>

              {areaStats.map((area, i) => {
                const isCheapest = i === 0;
                const isSelected = selectedAreas.includes(area.dong);
                return (
                  <button
                    key={area.dong}
                    onClick={() => toggleFeedArea(area.dong)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-violet-300/20 text-violet-200 border-violet-300/40'
                        : isCheapest
                        ? 'bg-emerald-300/10 text-emerald-200 border-emerald-300/25 hover:bg-emerald-300/15'
                        : 'bg-[#141720] text-zinc-300 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 text-violet-200" />}
                    {!isSelected && isCheapest && <TrendingDown className="w-3 h-3 text-emerald-300" />}
                    <span>{area.dong}</span>
                    <span
                      className={`tabular-nums ${
                        isSelected
                          ? 'text-violet-200'
                          : isCheapest
                          ? 'text-emerald-300'
                          : 'text-zinc-500'
                      }`}
                    >
                      ~{area.avg}만
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Search & Sort Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by keyword, platform, or dong..."
                className="w-full pl-9 pr-3 py-2 bg-[#141720] text-zinc-100 border border-zinc-800 rounded-xl text-xs focus:outline-none focus:border-violet-300/50 transition"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-zinc-800/80 text-zinc-300 font-medium tabular-nums">
                {filteredListings.length} units
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 bg-[#141720] border border-zinc-800 rounded-xl font-medium text-zinc-300 focus:outline-none cursor-pointer"
              >
                <option value="cost">Lowest True Cost</option>
                <option value="commute">Best Dual Commute</option>
                <option value="deposit">Lowest Deposit</option>
                <option value="area">Largest Size</option>
              </select>
            </div>
          </div>

          {/* Listing Cards */}
          <div className="space-y-3">
            {filteredListings.map((item) => {
              const trueCost = getTrueCost(item);
              const isMatch =
                item.ratings?.me === 'love' && item.ratings?.gf === 'love';
              const isExpanded = expandedId === item.id;
              const myVote = item.ratings?.[activeUser];
              const isValuePick = trueCost <= 55;
              const pyeong = (Number(item.areaSqm || 20) * 0.3025).toFixed(1);
              const sqft = Math.round(Number(item.areaSqm || 20) * 10.7639);
              const realUrl = getListingUrl(item);

              return (
                <div
                  key={item.id}
                  onClick={() => openRealListing(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && openRealListing(item)}
                  className={`group bg-[#141720] rounded-2xl border transition-all duration-200 cursor-pointer hover:bg-[#181C27] ${
                    isMatch
                      ? 'border-rose-300/40 ring-1 ring-rose-300/20'
                      : isExpanded
                      ? 'border-violet-300/40'
                      : 'border-zinc-800/90 hover:border-zinc-700'
                  }`}
                >
                  <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-2.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-medium border ${
                            PLATFORM_STYLES[item.platform] ||
                            'bg-zinc-800 text-zinc-300 border-zinc-700'
                          }`}
                        >
                          {item.platform}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full bg-violet-200/10 text-violet-200 border border-violet-200/20 font-medium flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5" />
                          {item.dong}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full bg-sky-200/10 text-sky-200 border border-sky-200/20 font-medium flex items-center gap-1 tabular-nums">
                          <Train className="w-2.5 h-2.5" />
                          Gachon ~{item.gachonMins}m
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full bg-rose-200/10 text-rose-200 border border-rose-200/20 font-medium flex items-center gap-1 tabular-nums">
                          <Train className="w-2.5 h-2.5" />
                          HUFS ~{item.hufsMins}m
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full bg-zinc-800/90 text-zinc-300 font-medium">
                          {item.floorLabel} · {item.areaSqm}㎡ ({pyeong}평)
                        </span>

                        {isValuePick && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-200/10 text-emerald-200 border border-emerald-200/20 font-medium">
                            Value Pick
                          </span>
                        )}

                        {isMatch && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-300/20 text-rose-200 border border-rose-300/30 font-medium">
                            Mutual Match
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <h3 className="font-medium text-sm text-zinc-100 truncate group-hover:text-violet-200 transition-colors">
                          {item.title}
                        </h3>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-500 group-hover:text-violet-300 transition-colors shrink-0">
                          Open
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex flex-wrap items-center gap-2.5 pt-0.5 cursor-default"
                      >
                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => handleRate(e, item.id, 'love')}
                            className={`p-1.5 rounded-lg border transition cursor-pointer ${
                              myVote === 'love'
                                ? 'bg-rose-300/25 text-rose-200 border-rose-300/40'
                                : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-rose-200 hover:border-rose-300/30'
                            }`}
                            title="Love"
                          >
                            <Heart className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleRate(e, item.id, 'maybe')}
                            className={`p-1.5 rounded-lg border transition cursor-pointer ${
                              myVote === 'maybe'
                                ? 'bg-amber-200/25 text-amber-200 border-amber-200/40'
                                : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-amber-200 hover:border-amber-200/30'
                            }`}
                            title="Maybe"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleRate(e, item.id, 'pass')}
                            className={`p-1.5 rounded-lg border transition cursor-pointer ${
                              myVote === 'pass'
                                ? 'bg-zinc-700 text-zinc-100 border-zinc-600'
                                : 'bg-zinc-900/80 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700'
                            }`}
                            title="Pass"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded-full bg-violet-200/10 text-violet-200">
                            M: {item.ratings?.me || '—'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-rose-200/10 text-rose-200">
                            GF: {item.ratings?.gf || '—'}
                          </span>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedId(isExpanded ? null : item.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition flex items-center gap-1 cursor-pointer ${
                            isExpanded
                              ? 'bg-sky-200/15 text-sky-200 border-sky-200/30'
                              : 'bg-zinc-900/80 text-zinc-300 border-zinc-800 hover:border-sky-200/30 hover:text-sky-200'
                          }`}
                        >
                          <Info className="w-3 h-3" />
                          <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                          <ChevronDown
                            className={`w-3 h-3 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-zinc-800/80">
                      <div className="text-lg font-semibold tracking-tight tabular-nums text-violet-200">
                        {trueCost}
                        <span className="text-xs font-normal text-zinc-500">만/mo</span>
                      </div>
                      <div className="text-[11px] text-zinc-400 tabular-nums">
                        보증금 <strong className="text-zinc-200 font-medium">{item.deposit}</strong> · {item.monthlyRent}+{item.maintenanceFee}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Breakdown Panel */}
                  {isExpanded && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="px-5 py-4 border-t border-zinc-800/90 bg-[#10131A] rounded-b-2xl space-y-3.5 text-xs cursor-default"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-[#141720] border border-zinc-800/80 space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                            Cost Breakdown (월세 구조)
                          </div>
                          <div className="flex justify-between text-zinc-300">
                            <span className="text-zinc-400">Deposit (보증금):</span>
                            <span className="font-medium tabular-nums">
                              {item.deposit}만원 ({formatManwonToKRW(item.deposit)})
                            </span>
                          </div>
                          <div className="flex justify-between text-zinc-300">
                            <span className="text-zinc-400">Base Rent (월세):</span>
                            <span className="font-medium tabular-nums">
                              {item.monthlyRent}만원 ({formatManwonToKRW(item.monthlyRent)})
                            </span>
                          </div>
                          <div className="flex justify-between text-zinc-300">
                            <span className="text-zinc-400">Maint. Fee (관리비):</span>
                            <span className="font-medium tabular-nums">
                              {item.maintenanceFee}만원 ({formatManwonToKRW(item.maintenanceFee)})
                            </span>
                          </div>
                          <div className="pt-1.5 border-t border-zinc-800 flex justify-between text-emerald-200 font-semibold">
                            <span>True Monthly Total:</span>
                            <span className="tabular-nums">
                              {trueCost}만원 ({formatManwonToKRW(trueCost)})
                            </span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-[#141720] border border-zinc-800/80 space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                            Space & Campus Commute
                          </div>
                          <div className="text-zinc-300">
                            <span className="text-zinc-400">Area (전용면적): </span>
                            <span className="font-medium">
                              {item.areaSqm}㎡ = {pyeong} pyeong (~{sqft} sq ft)
                            </span>
                          </div>
                          <div className="text-zinc-300">
                            <span className="text-zinc-400">Transit Est.: </span>
                            <span>
                              Gachon ~{item.gachonMins}m · HUFS ~{item.hufsMins}m
                            </span>
                          </div>
                          <div className="text-zinc-300">
                            <span className="text-zinc-400">Floor Level: </span>
                            <span>{explainFloor(item.floorType, item.floorLabel)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-zinc-400">
                        <div className="space-y-0.5">
                          <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                            Original Listing Notes
                          </span>
                          <span className="text-zinc-300">{item.notes || 'No extra notes provided.'}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={`https://translate.google.com/?sl=ko&tl=en&text=${encodeURIComponent(
                              `${item.title}\n${item.notes || ''}`
                            )}&op=translate`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-sky-200/10 text-sky-200 border border-sky-200/20 hover:bg-sky-200/20 font-medium flex items-center gap-1 transition"
                          >
                            Translate Korean
                            <ExternalLink className="w-3 h-3" />
                          </a>

                          <a
                            href={realUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-violet-200/10 text-violet-200 border border-violet-200/20 hover:bg-violet-200/20 font-medium flex items-center gap-1 transition"
                          >
                            Open {item.platform}
                            <ArrowUpRight className="w-3 h-3" />
                          </a>

                          <button
                            onClick={(e) => handleDelete(e, item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-200/10 text-rose-200 border border-rose-200/20 hover:bg-rose-200/20 flex items-center gap-1 font-medium transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredListings.length === 0 && (
              <div className="bg-[#141720] rounded-2xl border border-zinc-800/90 p-12 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-200">No units match these filters</p>
                <p className="text-xs text-zinc-500">
                  Select multiple districts or dongs in <strong className="text-zinc-300">Multi-Area Pull</strong> on the left and click <strong className="text-zinc-300">Fetch</strong>.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Dark Mode Add Unit Modal */}
      {drawer === 'add' && (
        <div
          onClick={() => setDrawer(null)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddListing}
            className="bg-[#141720] rounded-2xl border border-zinc-800 max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-sm text-zinc-100">New Listing</h3>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="text-zinc-400 block mb-1">Title</label>
                <input
                  required
                  placeholder="Sunny studio near station"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2 focus:outline-none focus:border-violet-300/50"
                />
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Platform</label>
                <select
                  value={form.platform}
                  onChange={(e) => setForm({ ...form, platform: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                >
                  <option>Zigbang</option>
                  <option>Dabang</option>
                  <option>Peterpan</option>
                  <option>Naver</option>
                </select>
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Dong (동)</label>
                <input
                  required
                  list="metro-dong-options"
                  value={form.dong}
                  onChange={(e) => setForm({ ...form, dong: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                />
                <datalist id="metro-dong-options">
                  {ALL_METRO_DONGS.map((d) => (
                    <option key={`${d.gu}-${d.ko}`} value={d.ko}>
                      {d.en} ({d.gu})
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Deposit (만원)</label>
                <input
                  type="number"
                  required
                  value={form.deposit}
                  onChange={(e) => setForm({ ...form, deposit: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Rent (만원)</label>
                <input
                  type="number"
                  required
                  value={form.monthlyRent}
                  onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">관리비 (만원)</label>
                <input
                  type="number"
                  required
                  value={form.maintenanceFee}
                  onChange={(e) => setForm({ ...form, maintenanceFee: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                />
              </div>

              <div>
                <label className="text-zinc-400 block mb-1">Floor</label>
                <select
                  value={form.floorType}
                  onChange={(e) => setForm({ ...form, floorType: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                >
                  <option value="standard">Standard</option>
                  <option value="semi-basement">반지하</option>
                  <option value="rooftop">옥탑방</option>
                </select>
              </div>

              <div className="col-span-2">
                <label className="text-zinc-400 block mb-1">Real Listing Link</label>
                <input
                  placeholder="https://www.zigbang.com/home/oneroom/items/..."
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  className="w-full bg-[#0D0F14] text-zinc-100 border border-zinc-800 rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-violet-300 hover:bg-violet-200 text-zinc-950 text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              Save Unit
            </button>
          </form>
        </div>
      )}

      {/* Dark Mode Toast Stack */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#181C27]/95 backdrop-blur-md text-zinc-100 text-xs font-medium shadow-xl border border-zinc-800"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                t.tone === 'success'
                  ? 'bg-emerald-300'
                  : t.tone === 'error'
                  ? 'bg-rose-300'
                  : 'bg-amber-200'
              }`}
            />
            <span className="leading-relaxed">{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}