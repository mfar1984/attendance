import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, Search } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { T, useLabels } from '../lib/translation';

/** Where the map opens when the location has no coordinates yet: Sibu, the form's own sample. */
const FALLBACK: [number, number] = [2.287, 111.8305];

interface Place {
  label: string;
  lat: number;
  lng: number;
}

/**
 * A map for choosing a location's coordinates.
 *
 * Typing a latitude and longitude means finding them somewhere else first. Here the place is
 * searched for by name, the pin is dropped by clicking or dragged into position, and the two
 * numbers follow it. The circle is the geofence radius, so its reach is seen against the
 * actual buildings rather than imagined from a number of metres.
 *
 * The map and the search come from OpenStreetMap. The search is sent only when asked for
 * (Enter or the button), never per keystroke — its usage policy forbids autocomplete, and
 * there is no reason to send half-typed words anywhere.
 */
export function LocationMap({
  latitude,
  longitude,
  radius,
  onPick,
}: {
  latitude: number | null;
  longitude: number | null;
  radius: number;
  onPick: (latitude: number, longitude: number) => void;
}): ReactNode {
  const { t } = useLabels();
  const holder = useRef<HTMLDivElement | null>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const circle = useRef<L.Circle | null>(null);
  // Read by map handlers created once, so they always call the current `onPick`.
  const pick = useRef(onPick);
  pick.current = onPick;

  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (holder.current === null) return undefined;
    const created = L.map(holder.current, { attributionControl: true }).setView(FALLBACK, 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(created);
    created.on('click', (event: L.LeafletMouseEvent) => {
      pick.current(round(event.latlng.lat), round(event.latlng.lng));
    });
    map.current = created;
    // The dialog animates open, and a map measured mid-animation draws half its tiles.
    const timer = setTimeout(() => created.invalidateSize(), 250);
    return () => {
      clearTimeout(timer);
      created.remove();
      map.current = null;
      marker.current = null;
      circle.current = null;
    };
  }, []);

  // Keep the pin and the circle where the form says they are, whichever side moved them.
  useEffect(() => {
    const current = map.current;
    if (current === null) return;
    if (latitude === null || longitude === null) {
      marker.current?.remove();
      circle.current?.remove();
      marker.current = null;
      circle.current = null;
      return;
    }
    const at: [number, number] = [latitude, longitude];
    if (marker.current === null) {
      const created = L.marker(at, { draggable: true, icon: PIN }).addTo(current);
      created.on('dragend', () => {
        const where = created.getLatLng();
        pick.current(round(where.lat), round(where.lng));
      });
      marker.current = created;
      current.setView(at, Math.max(current.getZoom(), 16));
    } else {
      marker.current.setLatLng(at);
      if (!current.getBounds().contains(at)) current.panTo(at);
    }
    const reach = Number.isFinite(radius) && radius > 0 ? radius : 0;
    if (circle.current === null) {
      circle.current = L.circle(at, { radius: reach, color: '#2563eb', weight: 1, fillOpacity: 0.12 }).addTo(current);
    } else {
      circle.current.setLatLng(at);
      circle.current.setRadius(reach);
    }
  }, [latitude, longitude, radius]);

  async function search(): Promise<void> {
    const wanted = query.trim();
    if (wanted === '') return;
    setBusy(true);
    setFailed(false);
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '5');
      url.searchParams.set('q', wanted);
      // The public search can take ten seconds and sometimes never answers; a spinner that
      // never stops is worse than being told to use the map instead.
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const found = (await response.json()) as { display_name: string; lat: string; lon: string }[];
      setPlaces(
        found
          .map((row) => ({ label: row.display_name, lat: Number(row.lat), lng: Number(row.lon) }))
          .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng)),
      );
    } catch {
      setPlaces(null);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                // Enter inside a dialog form would otherwise save the location.
                event.preventDefault();
                void search();
              }
            }}
            placeholder={t('org.loc.map.search.placeholder')}
            aria-label={t('org.loc.map.search.placeholder')}
            className="focus:border-brand-500 focus:ring-brand-500/20 w-full rounded-[1px] border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:ring-2"
          />
        </div>
        <button
          type="button"
          onClick={() => void search()}
          disabled={busy || query.trim() === ''}
          className="inline-flex items-center gap-2 rounded-[1px] border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          <T k="org.loc.map.search" />
        </button>
      </div>

      {failed && (
        <p role="alert" className="text-xs text-rose-700">
          <T k="org.loc.map.search.failed" />
        </p>
      )}
      {places !== null && places.length === 0 && (
        <p className="text-xs text-slate-500">
          <T k="org.loc.map.search.none" />
        </p>
      )}
      {places !== null && places.length > 0 && (
        <ul className="max-h-32 divide-y divide-slate-100 overflow-y-auto rounded-[1px] border border-slate-200 text-sm">
          {places.map((place) => (
            <li key={`${String(place.lat)},${String(place.lng)}`}>
              <button
                type="button"
                onClick={() => {
                  onPick(round(place.lat), round(place.lng));
                  map.current?.setView([place.lat, place.lng], 17);
                  setPlaces(null);
                }}
                className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50"
              >
                {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* `isolate` keeps the map's own stacking (its controls sit at z-index 1000) inside this box. */}
      <div ref={holder} className="isolate h-64 w-full rounded-[1px] border border-slate-300" />
      <p className="text-xs text-slate-500">
        <T k="org.loc.map.hint" />
      </p>
    </div>
  );
}

/** Six decimals is about ten centimetres — finer than any pin can be placed. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/**
 * Drawn here rather than using the library's image pin, whose files a bundler does not find
 * without extra wiring — the usual result is a map with a broken-image marker.
 */
const PIN = L.divIcon({
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  html: '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="#2563eb" stroke="#ffffff" stroke-width="1.5"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#ffffff" stroke="none"/></svg>',
});
