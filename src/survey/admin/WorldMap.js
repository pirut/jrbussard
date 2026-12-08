/* A slippy map for the operator console (Leaflet). Shows every point and, in
   the editor, the one being edited; a click picks lat/lon. Imagery is Esri
   World Imagery (satellite) with OpenStreetMap as the other layer. Only the
   console loads this file, so public pages never fetch tiles. */
import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const COLORS = { released: '#00a91c', draft: '#71767a', pack: '#0b2341', editing: '#d54309' };

function layers() {
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
  });
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors',
  });
  return { Satellite: sat, Map: osm };
}

export default function WorldMap({ points = [], value, onPick, onSelect, height = 420, focus }) {
  const box = useRef(null);
  const map = useRef(null);
  const group = useRef(null);
  const pickRef = useRef(onPick);
  const selectRef = useRef(onSelect);
  pickRef.current = onPick;
  selectRef.current = onSelect;

  useEffect(() => {
    const ls = layers();
    const m = L.map(box.current, { worldCopyJump: true, layers: [ls.Satellite], zoomControl: true }).setView([20, 0], 2);
    L.control.layers(ls, null, { position: 'topright' }).addTo(m);
    L.control.scale({ imperial: false }).addTo(m);
    m.on('click', (e) => {
      if (!pickRef.current) return;
      const ll = e.latlng.wrap();
      pickRef.current(Math.round(ll.lat * 1e5) / 1e5, Math.round(ll.lng * 1e5) / 1e5);
    });
    group.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.clearLayers();
    for (const p of points) {
      if (typeof p.lat !== 'number') continue;
      const color = p.origin === 'pack' ? COLORS.pack : p.released ? COLORS.released : COLORS.draft;
      const mk = L.circleMarker([p.lat, p.lon], { radius: 6, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 });
      mk.bindTooltip(`${p.sid}${p.anchor ? ` (in ${p.anchor})` : ''} · ${p.title}`);
      if (selectRef.current) mk.on('click', () => selectRef.current(p.sid));
      mk.addTo(g);
    }
    if (value && typeof value.lat === 'number' && typeof value.lon === 'number') {
      L.circleMarker([value.lat, value.lon], { radius: 9, color: '#fff', weight: 3, fillColor: COLORS.editing, fillOpacity: 1 })
        .bindTooltip(value.label || 'This point', { permanent: false })
        .addTo(g);
    }
  }, [points, value]);

  /* Zoom to the edited point once it has a place, or when asked. */
  const focusKey = focus ? `${focus.lat},${focus.lon},${focus.zoom}` : '';
  useEffect(() => {
    if (map.current && focus && typeof focus.lat === 'number') {
      map.current.setView([focus.lat, focus.lon], focus.zoom ?? Math.max(map.current.getZoom(), 12));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  return <div ref={box} className="op-map" style={{ height }} role="application" aria-label="World map" />;
}

export const MAP_COLORS = COLORS;
