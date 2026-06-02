/**
 * LiveMap.tsx — Admin: mapa en tiempo real de conductores online
 * Muestra todos los conductores con isOnline=true, su posición, ruta activa y estado
 */
import { useState, useEffect, useRef } from "react";
import {
  collection, query, where, onSnapshot,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";

interface DriverProfile {
  id: string;
  name?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  isOnline: boolean;
  location?: { lat: number; lng: number };
  currentRoute?: {
    origin: string;
    destination: string;
  };
}

function buildMapHtml(drivers: DriverProfile[]) {
  const online = drivers.filter(d => d.isOnline && d.location);
  const center = online.length > 0
    ? [online[0].location!.lat, online[0].location!.lng]
    : [10.06, -64.69];

  const markersJs = online.map(d => {
    const label = `${d.name ?? "Conductor"}<br/>${d.vehicleModel ?? ""} ${d.vehiclePlate ?? ""}<br/>${d.currentRoute ? `${d.currentRoute.origin} → ${d.currentRoute.destination}` : ""}`;
    return `L.marker([${d.location!.lat},${d.location!.lng}],{icon:driverIcon}).addTo(map).bindPopup(\`${label.replace(/`/g, "")}\`);`;
  }).join("\n");

  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{margin:0;padding:0;height:100%;background:#0A0A0A}</style>
</head><body>
<div id="map"></div>
<script>
const map = L.map('map').setView([${center[0]},${center[1]}],8);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{
  maxZoom:19,attribution:'CartoDB'
}).addTo(map);
const driverIcon = L.divIcon({html:'<div style="background:#F97316;width:14px;height:14px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 10px #F97316"></div>',iconSize:[14,14],className:''});
${markersJs}
</script></body></html>`;
}

export function LiveMap() {
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const q = query(collection(db, "driver_profiles"), where("isOnline", "==", true));
    return onSnapshot(q, snap => {
      setDrivers(snap.docs.map(d => ({ ...d.data(), id: d.id } as DriverProfile)));
      setLoading(false);
    }, () => setLoading(false));
  }, []);

  const mapHtml = buildMapHtml(drivers);

  return (
    <div className="flex flex-col h-full" style={{ height: "calc(100vh - 64px)" }}>
      {/* Header */}
      <div className="p-4 pb-0 flex items-center justify-between shrink-0">
        <div>
          <h1 className="text-xl font-bold text-white">Mapa en vivo</h1>
          <p className="text-neutral-500 text-xs mt-0.5">
            {drivers.filter(d => d.isOnline && d.location).length} conductores online
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
          <span className="text-green-400 text-xs font-semibold">En vivo</span>
        </div>
      </div>

      <div className="flex gap-4 p-4 h-full min-h-0">
        {/* Map */}
        <div className="flex-1 rounded-xl overflow-hidden border border-[#2A2A2A] min-h-0">
          {loading ? (
            <div className="w-full h-full bg-[#0D0D0D] flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              srcDoc={mapHtml}
              className="w-full h-full border-0"
              title="Mapa conductores"
            />
          )}
        </div>

        {/* Sidebar list */}
        <div className="w-72 flex flex-col gap-3 overflow-y-auto shrink-0">
          <h2 className="text-sm font-semibold text-neutral-400">Conductores online</h2>
          {drivers.filter(d => d.isOnline).length === 0 ? (
            <div className="text-neutral-600 text-sm text-center py-8">
              Ningún conductor online ahora
            </div>
          ) : (
            drivers.filter(d => d.isOnline).map(d => (
              <div key={d.id} className="bg-[#141414] border border-[#2A2A2A] rounded-xl p-4 gap-2 flex flex-col">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${d.location ? "bg-green-500" : "bg-yellow-500"}`} />
                  <span className="text-white font-semibold text-sm">{d.name ?? "Conductor"}</span>
                </div>
                {(d.vehicleModel || d.vehiclePlate) && (
                  <span className="text-neutral-500 text-xs">🚗 {d.vehicleModel} {d.vehiclePlate}</span>
                )}
                {d.currentRoute && (
                  <div className="bg-[#0A0A0A] rounded-lg px-3 py-2">
                    <span className="text-orange-400 text-xs font-semibold">
                      {d.currentRoute.origin} → {d.currentRoute.destination}
                    </span>
                  </div>
                )}
                {d.location ? (
                  <span className="text-neutral-600 text-xs">
                    {d.location.lat.toFixed(4)}, {d.location.lng.toFixed(4)}
                  </span>
                ) : (
                  <span className="text-yellow-600 text-xs">Ubicación pendiente</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
