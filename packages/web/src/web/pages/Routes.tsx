/**
 * Routes.tsx — Admin: gestión de rutas predefinidas (origen → destino)
 * Geocodificación automática via Nominatim (OpenStreetMap) al escribir la ciudad.
 */
import { useState, useEffect, useRef } from "react";
import {
  collection, query, orderBy, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";

// Geocodifica via Nominatim (gratis, sin API key)
async function geocodeCity(name: string): Promise<{ lat: number; lng: number } | null> {
  if (!name.trim() || name.trim().length < 3) return null;
  try {
    const encoded = encodeURIComponent(name.trim() + ", Venezuela");
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1`,
      { headers: { "Accept-Language": "es", "User-Agent": "UbiFlex-Admin/1.0" } }
    );
    const data = await res.json();
    if (data?.length > 0) return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch {}
  return null;
}

const ROUTES_COL = "routes";

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  baseFare?: number;
  fareRide?: number;
  farePackage?: number;
  fareShopping?: number;
  isActive: boolean;
  createdAt?: any;
}

const empty: Omit<Route, "id"> = {
  originName: "",
  destinationName: "",
  originLat: undefined,
  originLng: undefined,
  destinationLat: undefined,
  destinationLng: undefined,
  baseFare: undefined,
  fareRide: undefined,
  farePackage: undefined,
  fareShopping: undefined,
  isActive: true,
};

export function Routes() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Route | null>(null);
  const [form, setForm] = useState<Omit<Route, "id">>(empty);
  const [saving, setSaving] = useState(false);
  const [geoLoading, setGeoLoading] = useState({ origin: false, destination: false });
  const [search, setSearch] = useState("");
  const originTimer = useRef<any>(null);
  const destTimer = useRef<any>(null);

  useEffect(() => {
    const q = query(collection(db, ROUTES_COL), orderBy("createdAt", "desc"));
    return onSnapshot(q, snap => {
      setRoutes(snap.docs.map(d => ({ ...d.data(), id: d.id } as Route)));
      setLoading(false);
    });
  }, []);

  // Auto-geocode con debounce 800ms
  function handleOriginChange(v: string) {
    setForm(p => ({ ...p, originName: v, originLat: undefined, originLng: undefined }));
    clearTimeout(originTimer.current);
    if (v.trim().length < 3) return;
    originTimer.current = setTimeout(async () => {
      setGeoLoading(p => ({ ...p, origin: true }));
      const coords = await geocodeCity(v);
      setGeoLoading(p => ({ ...p, origin: false }));
      if (coords) setForm(p => ({ ...p, originLat: coords.lat, originLng: coords.lng }));
    }, 800);
  }

  function handleDestChange(v: string) {
    setForm(p => ({ ...p, destinationName: v, destinationLat: undefined, destinationLng: undefined }));
    clearTimeout(destTimer.current);
    if (v.trim().length < 3) return;
    destTimer.current = setTimeout(async () => {
      setGeoLoading(p => ({ ...p, destination: true }));
      const coords = await geocodeCity(v);
      setGeoLoading(p => ({ ...p, destination: false }));
      if (coords) setForm(p => ({ ...p, destinationLat: coords.lat, destinationLng: coords.lng }));
    }, 800);
  }

  const openNew = () => { setForm(empty); setEditing(null); setShowForm(true); };
  const openEdit = (r: Route) => {
    setForm({
      originName: r.originName, destinationName: r.destinationName,
      originLat: r.originLat, originLng: r.originLng,
      destinationLat: r.destinationLat, destinationLng: r.destinationLng,
      baseFare: r.baseFare,
      fareRide: r.fareRide, farePackage: r.farePackage, fareShopping: r.fareShopping,
      isActive: r.isActive,
    });
    setEditing(r);
    setShowForm(true);
  };

  const save = async () => {
    if (!form.originName.trim() || !form.destinationName.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, ROUTES_COL, editing.id), { ...form });
      } else {
        await addDoc(collection(db, ROUTES_COL), { ...form, createdAt: serverTimestamp() });
      }
      setShowForm(false);
    } catch (e: any) { alert(e.message); }
    finally { setSaving(false); }
  };

  const toggleActive = async (r: Route) => {
    await updateDoc(doc(db, ROUTES_COL, r.id), { isActive: !r.isActive });
  };

  const remove = async (r: Route) => {
    if (!confirm(`¿Eliminar ruta ${r.originName} → ${r.destinationName}?`)) return;
    await deleteDoc(doc(db, ROUTES_COL, r.id));
  };

  const field = (key: keyof typeof form, label: string, type = "text", placeholder = "") => (
    <div key={key}>
      <label className="text-xs text-neutral-500 mb-1 block">{label}</label>
      <input
        type={type}
        className="w-full bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-orange-500"
        placeholder={placeholder || label}
        value={(form as any)[key] ?? ""}
        onChange={e => setForm(p => ({ ...p, [key]: type === "number" ? parseFloat(e.target.value) || undefined : e.target.value }))}
      />
    </div>
  );

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Rutas</h1>
          <p className="text-neutral-400 text-sm mt-1">
            Define las rutas disponibles para conductores y pasajeros.
          </p>
        </div>
        <button
          onClick={openNew}
          className="bg-orange-500 hover:bg-orange-600 text-black font-semibold px-4 py-2 rounded-lg text-sm transition"
        >
          + Nueva ruta
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-xl p-6 mb-6">
          <h3 className="text-white font-semibold mb-4">{editing ? "Editar ruta" : "Nueva ruta"}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Ciudad origen con auto-geocode */}
            <div>
              <label className="text-xs text-neutral-500 mb-1 block">Ciudad de origen</label>
              <div className="relative">
                <input
                  type="text"
                  className="w-full bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-orange-500"
                  placeholder="ej. Anaco"
                  value={form.originName}
                  onChange={e => handleOriginChange(e.target.value)}
                />
                {geoLoading.origin && <span className="absolute right-3 top-2 text-orange-400 text-xs animate-pulse">📍 buscando...</span>}
                {form.originLat && !geoLoading.origin && <span className="absolute right-3 top-2 text-green-400 text-xs">✓ {form.originLat.toFixed(4)}</span>}
              </div>
              {form.originLat && !geoLoading.origin && (
                <p className="text-xs text-green-400 mt-1">📍 {form.originLat.toFixed(5)}, {form.originLng?.toFixed(5)}</p>
              )}
            </div>

            {/* Ciudad destino con auto-geocode */}
            <div>
              <label className="text-xs text-neutral-500 mb-1 block">Ciudad de destino</label>
              <div className="relative">
                <input
                  type="text"
                  className="w-full bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-orange-500"
                  placeholder="ej. Aragua de Barcelona"
                  value={form.destinationName}
                  onChange={e => handleDestChange(e.target.value)}
                />
                {geoLoading.destination && <span className="absolute right-3 top-2 text-orange-400 text-xs animate-pulse">📍 buscando...</span>}
                {form.destinationLat && !geoLoading.destination && <span className="absolute right-3 top-2 text-green-400 text-xs">✓ {form.destinationLat.toFixed(4)}</span>}
              </div>
              {form.destinationLat && !geoLoading.destination && (
                <p className="text-xs text-green-400 mt-1">📍 {form.destinationLat.toFixed(5)}, {form.destinationLng?.toFixed(5)}</p>
              )}
            </div>

            {/* Coords manuales — auto-llenadas pero editables */}
            {field("originLat", "Lat origen (auto)", "number", "ej. 9.4357")}
            {field("originLng", "Lng origen (auto)", "number", "ej. -64.4739")}
            {field("destinationLat", "Lat destino (auto)", "number", "ej. 10.0601")}
            {field("destinationLng", "Lng destino (auto)", "number", "ej. -64.8134")}
            <div className="col-span-2">
              <p className="text-xs text-neutral-600 mb-3 mt-1">
                💡 <strong className="text-neutral-400">Tarifa base</strong> aplica a todos los servicios si no se especifica una individual.
                Las tarifas individuales tienen prioridad sobre la base.
              </p>
            </div>
            {field("baseFare", "Tarifa base — todos los servicios (USD)", "number", "ej. 5.00")}
            {field("fareRide", "Tarifa viajes (USD)", "number", "deja vacío = usa tarifa base")}
            {field("farePackage", "Tarifa paquetería (USD)", "number", "deja vacío = usa tarifa base")}
            {field("fareShopping", "Tarifa compras (USD)", "number", "deja vacío = usa tarifa base")}
          </div>
          <div className="flex items-center gap-3 mt-4">
            <label className="text-sm text-neutral-400">Activa</label>
            <button
              onClick={() => setForm(p => ({ ...p, isActive: !p.isActive }))}
              className={`w-11 h-6 rounded-full transition-colors ${form.isActive ? "bg-orange-500" : "bg-neutral-700"} relative`}
            >
              <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${form.isActive ? "translate-x-5" : "translate-x-0.5"}`} />
            </button>
          </div>
          <div className="flex gap-3 mt-5">
            <button onClick={save} disabled={saving}
              className="bg-orange-500 hover:bg-orange-600 text-black font-semibold px-5 py-2 rounded-lg text-sm transition disabled:opacity-50">
              {saving ? "Guardando..." : "Guardar"}
            </button>
            <button onClick={() => setShowForm(false)}
              className="border border-neutral-700 text-neutral-400 px-5 py-2 rounded-lg text-sm hover:text-white transition">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Buscar por ciudad..."
          className="bg-[#141414] border border-[#2A2A2A] rounded-lg px-4 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-orange-500 w-72"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-neutral-500 text-sm">Cargando...</div>
      ) : routes.length === 0 ? (
        <div className="text-center py-16 text-neutral-600">
          <div className="text-4xl mb-3">🗺️</div>
          <p>No hay rutas definidas aún</p>
          <p className="text-xs mt-1">Crea la primera ruta para que los conductores y pasajeros puedan usarla</p>
        </div>
      ) : (
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A] text-neutral-500">
                <th className="text-left p-4">Origen → Destino</th>
                <th className="text-left p-4">Coordenadas</th>
                <th className="text-left p-4">Tarifas (USD)</th>
                <th className="text-left p-4">Estado</th>
                <th className="text-left p-4">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {routes.filter(r => {
                if (!search) return true;
                const s = search.toLowerCase();
                return r.originName.toLowerCase().includes(s) || r.destinationName.toLowerCase().includes(s);
              }).map(r => (
                <tr key={r.id} className="border-b border-[#1A1A1A] hover:bg-[#1A1A1A] transition">
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <span className="text-orange-400 text-xs">📍</span>
                      <span className="text-white font-semibold">{r.originName}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-neutral-500 text-xs ml-1">↓</span>
                      <span className="text-neutral-300">{r.destinationName}</span>
                    </div>
                  </td>
                  <td className="p-4 text-neutral-500 text-xs">
                    {r.originLat ? (
                      <span className="text-green-400">📍 {r.originLat.toFixed(4)}</span>
                    ) : <span className="text-neutral-600">Sin coords</span>}
                    {r.destinationLat && <><br/><span className="text-green-400">📍 {r.destinationLat.toFixed(4)}</span></>}
                  </td>
                  <td className="p-4">
                    <div className="flex flex-col gap-1 text-sm">
                      {r.baseFare != null && (
                        <span className="text-neutral-400">Base: <span className="text-white font-medium">${r.baseFare.toFixed(2)}</span></span>
                      )}
                      {r.fareRide != null && (
                        <span className="text-blue-400">🚗 Viaje: <span className="text-white font-medium">${r.fareRide.toFixed(2)}</span></span>
                      )}
                      {r.farePackage != null && (
                        <span className="text-orange-400">📦 Paquete: <span className="text-white font-medium">${r.farePackage.toFixed(2)}</span></span>
                      )}
                      {r.fareShopping != null && (
                        <span className="text-purple-400">🛒 Compras: <span className="text-white font-medium">${r.fareShopping.toFixed(2)}</span></span>
                      )}
                      {r.baseFare == null && r.fareRide == null && r.farePackage == null && r.fareShopping == null && (
                        <span className="text-neutral-600 text-xs">Sin tarifa</span>
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <button
                      onClick={() => toggleActive(r)}
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${r.isActive ? "bg-green-500/20 text-green-400" : "bg-neutral-700 text-neutral-400"}`}
                    >
                      {r.isActive ? "Activa" : "Inactiva"}
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(r)}
                        className="text-xs text-orange-400 hover:text-orange-300 border border-orange-500/30 px-2 py-1 rounded">
                        Editar
                      </button>
                      <button onClick={() => remove(r)}
                        className="text-xs text-red-400 hover:text-red-300 border border-red-500/30 px-2 py-1 rounded">
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
