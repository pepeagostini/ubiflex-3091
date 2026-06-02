import { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot, where } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";
import type { Ride } from "../../lib/firebase/types";

export function Rides() {
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.RIDES), orderBy("createdAt", "desc"), limit(50));
    const unsub = onSnapshot(q, snap => {
      setRides(snap.docs.map(d => ({ ...d.data(), id: d.id } as Ride)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = rides.filter(r => {
    const matchStatus = statusFilter === "all" || r.status === statusFilter;
    const matchSearch = !search || r.origin?.address?.toLowerCase().includes(search.toLowerCase()) || r.destination?.address?.toLowerCase().includes(search.toLowerCase()) || r.userId?.includes(search);
    return matchStatus && matchSearch;
  });

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Viajes</h1>
          <p className="text-neutral-500 text-sm">{rides.length} registros</p>
        </div>
      </div>

      <div className="flex gap-3 mb-5">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por dirección o ID usuario..."
          className="flex-1 bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500"
        >
          <option value="all">Todos</option>
          <option value="pending">Pendiente</option>
          <option value="searching">Buscando</option>
          <option value="accepted">Aceptado</option>
          <option value="in_progress">En curso</option>
          <option value="completed">Completado</option>
          <option value="cancelled">Cancelado</option>
        </select>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Origen → Destino</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Estado</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tarifa</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Pago</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-10 text-neutral-500">Sin viajes</td></tr>
              ) : filtered.map(r => (
                <tr key={r.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3 max-w-xs">
                    <p className="text-white truncate">{r.origin?.address || "—"}</p>
                    <p className="text-neutral-500 text-xs truncate">→ {r.destination?.address || "—"}</p>
                    <p className="text-neutral-600 text-xs">{r.estimatedDistanceKm?.toFixed(1)} km · {r.estimatedDurationMin} min</p>
                  </td>
                  <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-3">
                    <p className="text-white font-medium">${(r.finalFare || r.estimatedFare || 0).toFixed(2)}</p>
                    {r.discountApplied > 0 && <p className="text-green-400 text-xs">-${r.discountApplied.toFixed(2)}</p>}
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-neutral-400 capitalize">{r.paymentMethod}</p>
                    <StatusBadge status={r.paymentStatus || "pending"} />
                  </td>
                  <td className="px-5 py-3 text-neutral-500 text-xs">{formatTime(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
