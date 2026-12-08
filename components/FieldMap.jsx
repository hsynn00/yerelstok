'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Kullanıcı metinlerini HTML olarak değil, düz metin olarak göster (güvenlik)
const tip = (text) => {
  const el = document.createElement('div');
  el.textContent = text;
  return el;
};

const ZONE_STYLE = {
  MINE: { color: '#2563eb', fill: '#3b82f6', dash: null, opacity: 0.18 },
  OTHER: { color: '#f58220', fill: '#fb923c', dash: null, opacity: 0.22 },
  DONE: { color: '#94a3b8', fill: '#cbd5e1', dash: '6 6', opacity: 0.12 }
};

export default function FieldMap({ zones, shops, draft, picking, onMapClick, focus, center, zoom }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const clickRef = useRef(onMapClick);
  const pickingRef = useRef(picking);
  clickRef.current = onMapClick;
  pickingRef.current = picking;

  // Haritayı bir kez kur
  useEffect(() => {
    if (mapRef.current || !elRef.current) return;
    const map = L.map(elRef.current).setView([center.lat, center.lng], zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap katkıda bulunanlar'
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      if (pickingRef.current) clickRef.current(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bölgeler, esnaflar ve taslak işareti çiz
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    zones.forEach((z) => {
      const s = ZONE_STYLE[z.kind] || ZONE_STYLE.OTHER;
      L.circle([z.lat, z.lng], {
        radius: z.radiusM,
        color: s.color,
        weight: 2,
        dashArray: s.dash,
        fillColor: s.fill,
        fillOpacity: s.opacity
      })
        .bindTooltip(tip(z.label))
        .addTo(layer);
    });

    shops.forEach((s) => {
      L.circleMarker([s.lat, s.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: s.color,
        fillOpacity: 1
      })
        .bindTooltip(tip(s.label))
        .addTo(layer);
    });

    if (draft) {
      if (draft.radiusM > 0) {
        L.circle([draft.lat, draft.lng], {
          radius: draft.radiusM,
          color: '#2563eb',
          weight: 2,
          dashArray: '4 6',
          fillColor: '#3b82f6',
          fillOpacity: 0.1
        }).addTo(layer);
      }
      L.circleMarker([draft.lat, draft.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1
      }).addTo(layer);
    }
  }, [zones, shops, draft]);

  // Haritaya dokunma modunda imleci değiştir
  useEffect(() => {
    if (mapRef.current) mapRef.current.getContainer().style.cursor = picking ? 'crosshair' : '';
  }, [picking]);

  // Belirli bir noktaya git
  useEffect(() => {
    if (focus && mapRef.current) mapRef.current.flyTo([focus.lat, focus.lng], focus.zoom || 15);
  }, [focus]);

  return <div ref={elRef} style={{ height: '100%', width: '100%' }} />;
}