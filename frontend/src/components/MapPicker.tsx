import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Point, Provider } from '../lib/types';

export function MapPicker({
  point,
  onPick,
  providers = [],
  selected,
}: {
  point: Point;
  onPick: (point: Point) => void;
  providers?: Provider[];
  selected?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  const [tileError, setTileError] = useState(false);
  onPickRef.current = onPick;
  useEffect(() => {
    if (!host.current) return;
    const instance = L.map(host.current, { scrollWheelZoom: false }).setView(
      [point.latitude, point.longitude],
      13,
    );
    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.on('tileload', () => setTileError(false));
    tiles.addTo(instance);
    instance.on('click', (e) =>
      onPickRef.current({
        latitude: Number(e.latlng.lat.toFixed(6)),
        longitude: Number(e.latlng.lng.toFixed(6)),
      }),
    );
    map.current = instance;
    layers.current = L.layerGroup().addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
      layers.current = null;
    };
    // Initialise the map once, then update markers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!layers.current || !map.current) return;
    layers.current.clearLayers();
    const origin: L.LatLngTuple = [point.latitude, point.longitude];
    L.circleMarker(origin, {
      radius: 9,
      color: '#fff',
      weight: 3,
      fillColor: '#F26A21',
      fillOpacity: 1,
    })
      .bindTooltip('Your selected location')
      .addTo(layers.current);
    const bounds = L.latLngBounds([origin]);
    providers.forEach((p) => {
      const marker: L.LatLngTuple = [p.latitude, p.longitude];
      const label = document.createElement('span');
      label.textContent = p.name;
      L.circleMarker(marker, {
        radius: p.branchId === selected ? 9 : 6,
        color: '#fff',
        weight: 2,
        fillColor: '#237C80',
        fillOpacity: 1,
      })
        .bindTooltip(label)
        .addTo(layers.current!);
      bounds.extend(marker);
    });
    if (providers.length) map.current.fitBounds(bounds.pad(0.2), { maxZoom: 13 });
    else map.current.setView(origin, 13);
  }, [point.latitude, point.longitude, providers, selected]);
  return (
    <div className="map-shell">
      <div ref={host} className="map" aria-label="Select breakdown location on a map" />
      {tileError && (
        <div className="map-warning">
          Map tiles unavailable. You can still enter coordinates or use GPS.
        </div>
      )}
    </div>
  );
}
