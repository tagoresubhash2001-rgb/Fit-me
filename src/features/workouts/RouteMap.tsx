import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type { CircleMarker, Map as LMap, Polyline } from 'leaflet';
import type { Fix } from '../../domain/route';

/**
 * Live route map (Leaflet + OpenStreetMap tiles, free with attribution; no API key, no paid map service).
 * Loaded only when the route tracker opens.
 */
export default function RouteMap({ points }: { points: Fix[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const line = useRef<Polyline | null>(null);
  const dot = useRef<CircleMarker | null>(null);
  const pointsRef = useRef<Fix[]>(points);
  pointsRef.current = points;

  useEffect(() => {
    let live = true;
    void import('leaflet').then((L) => {
      if (!live || !el.current || map.current) return;
      const color = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#1FA45B';
      map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([20.6, 78.9], 4);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current);
      line.current = L.polyline([], { color, weight: 5 }).addTo(map.current);
      dot.current = L.circleMarker([20.6, 78.9], { radius: 6, color: '#ffffff', weight: 2, fillColor: color, fillOpacity: 1 });

      // Apply any points that existed before Leaflet finished lazy-loading (e.g. recovered routes).
      if (pointsRef.current.length) {
        const ll = pointsRef.current.map((p) => [p.lat, p.lng] as [number, number]);
        line.current.setLatLngs(ll);
        const last = ll[ll.length - 1];
        dot.current.setLatLng(last).addTo(map.current);
        map.current.setView(last, 17);
      }
    });
    return () => {
      live = false;
      map.current?.remove();
      map.current = null;
      line.current = null;
      dot.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !line.current || !points.length) return;
    const ll = points.map((p) => [p.lat, p.lng] as [number, number]);
    line.current.setLatLngs(ll);
    const last = ll[ll.length - 1];
    if (dot.current) {
      dot.current.setLatLng(last);
      if (!map.current.hasLayer(dot.current)) dot.current.addTo(map.current);
    }
    if (ll.length === 1) map.current.setView(last, 17);
    else map.current.panTo(last);
  }, [points]);

  return (
    <div
      ref={el}
      role="img"
      aria-label=""
      className="aspect-square max-h-72 w-full overflow-hidden rounded-card bg-raised"
      id="route-map"
    />
  );
}
