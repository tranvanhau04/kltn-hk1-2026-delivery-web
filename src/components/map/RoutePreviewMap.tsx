'use client';

import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { divIcon, latLngBounds } from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
}

interface RoutePreviewMapProps {
  pickup?: MapPoint | null;
  delivery?: MapPoint | null;
  height?: string;
}

const pickupIcon = divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:999px;background:#10B981;border:3px solid #fff;box-shadow:0 3px 10px rgba(16,185,129,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;">A</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const deliveryIcon = divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:999px;background:#FA7070;border:3px solid #fff;box-shadow:0 3px 10px rgba(250,112,112,0.45);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px;">B</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function isValidPoint(pt?: MapPoint | null): pt is MapPoint {
  return Boolean(
    pt &&
      Number.isFinite(pt.lat) &&
      Number.isFinite(pt.lng) &&
      !(pt.lat === 0 && pt.lng === 0),
  );
}

function FitBoundsHelper({
  pickup,
  delivery,
}: {
  pickup?: MapPoint | null;
  delivery?: MapPoint | null;
}) {
  const map = useMap();

  useEffect(() => {
    const pts: [number, number][] = [];
    if (isValidPoint(pickup)) pts.push([pickup.lat, pickup.lng]);
    if (isValidPoint(delivery)) pts.push([delivery.lat, delivery.lng]);

    if (pts.length === 2) {
      map.fitBounds(latLngBounds(pts), { padding: [40, 40], maxZoom: 15 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 14);
    }
  }, [map, pickup, delivery]);

  return null;
}

export default function RoutePreviewMap({
  pickup,
  delivery,
  height = '260px',
}: RoutePreviewMapProps) {
  const validPickup = isValidPoint(pickup) ? pickup : null;
  const validDelivery = isValidPoint(delivery) ? delivery : null;
  const center: [number, number] = validPickup
    ? [validPickup.lat, validPickup.lng]
    : validDelivery
      ? [validDelivery.lat, validDelivery.lng]
      : [10.798345, 106.711823];

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 isolate z-0" style={{ height }}>
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://openstreetmap.org">OpenStreetMap</a>'
        />
        <FitBoundsHelper pickup={validPickup} delivery={validDelivery} />
        {validPickup && (
          <Marker position={[validPickup.lat, validPickup.lng]} icon={pickupIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-emerald-700">Điểm lấy hàng (A)</p>
                {validPickup.label && <p className="text-slate-600 mt-0.5">{validPickup.label}</p>}
              </div>
            </Popup>
          </Marker>
        )}
        {validDelivery && (
          <Marker position={[validDelivery.lat, validDelivery.lng]} icon={deliveryIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-rose-700">Điểm giao hàng (B)</p>
                {validDelivery.label && <p className="text-slate-600 mt-0.5">{validDelivery.label}</p>}
              </div>
            </Popup>
          </Marker>
        )}
        {pickup && delivery && (
          <Polyline
            positions={[
              [pickup.lat, pickup.lng],
              [delivery.lat, delivery.lng],
            ]}
            pathOptions={{ color: '#FA7070', weight: 3, dashArray: '6 8', opacity: 0.85 }}
          />
        )}
      </MapContainer>
    </div>
  );
}
