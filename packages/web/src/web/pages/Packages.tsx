import { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";
import type { Package } from "../../lib/firebase/types";

export function Packages() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.PACKAGES), orderBy("createdAt", "desc"), limit(50));
    const unsub = onSnapshot(q, snap => {
      setPackages(snap.docs.map(d => ({ ...d.data(), id: d.id } as Package)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = packages.filter(p => {
    const matchStatus = statusFilter === "all" || p.status === statusFilter;
    const matchSearch = !search || p.trackingCode?.toLowerCase().includes(search.toLowerCase()) || p.recipientName?.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Paquetes / Encomiendas</h1>
        <p className="text-neutral-500 text-sm">{packages.length} registros</p>
      </div>

      <div className="flex gap-3 mb-5">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por código de rastreo o destinatario..."
          className="flex-1 bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500"
        />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          <option value="all">Todos</option>
          <option value="pending">Pendiente</option>
          <option value="driver_assigned">Asignado</option>
          <option value="collected">Recogido</option>
          <option value="in_transit">En tránsito</option>
          <option value="delivered">Entregado</option>
          <option value="failed">Fallido</option>
        </select>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Código</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Ruta (Origen → Destino)</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Destinatario</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tipo</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Estado</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tarifa</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Sin paquetes</td></tr>
              ) : filtered.map(p => (
                <tr key={p.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3">
                    <span className="font-mono text-orange-400 text-xs bg-orange-500/10 px-2 py-1 rounded-lg">{p.trackingCode}</span>
                  </td>
                  <td className="px-5 py-3">
                    {(p as any).originName && (p as any).destinationName ? (
                      <div>
                        <p className="text-white font-medium text-xs">📍 {(p as any).originName}</p>
                        <p className="text-neutral-400 text-xs">→ {(p as any).destinationName}</p>
                      </div>
                    ) : (
                      <span className="text-neutral-600 text-xs">Sin ruta</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <p className="text-white">{p.recipientName}</p>
                    <p className="text-neutral-500 text-xs">{p.recipientPhone}</p>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-col gap-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full border w-fit ${(p as any).mode === "pickup" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" : "bg-purple-500/10 text-purple-400 border-purple-500/20"}`}>
                        {(p as any).mode === "pickup" ? "Recogida" : "Envío"}
                      </span>
                      {(p as any).cedulaImageUrl && (
                        <a
                          href={(p as any).cedulaImageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-orange-400 hover:text-orange-300 underline"
                        >
                          Ver cédula ↗
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                  <td className="px-5 py-3">
                    {(p as any).fare != null ? (
                      <span className="text-green-400 font-semibold">${(p as any).fare.toFixed(2)}</span>
                    ) : (p as any).packageFare != null ? (
                      <span className="text-white font-medium">${(p as any).packageFare.toFixed(2)}</span>
                    ) : (
                      <span className="text-neutral-600 text-xs">Pendiente</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-neutral-500 text-xs">{formatTime(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
