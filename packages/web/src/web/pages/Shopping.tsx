import { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";
import type { ShoppingRequest } from "../../lib/firebase/types";

export function Shopping() {
  const [requests, setRequests] = useState<ShoppingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.SHOPPING_REQUESTS), orderBy("createdAt", "desc"), limit(50));
    const unsub = onSnapshot(q, snap => {
      setRequests(snap.docs.map(d => ({ ...d.data(), id: d.id } as ShoppingRequest)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = requests.filter(r => statusFilter === "all" || r.status === statusFilter);

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Compras por Encargo</h1>
        <p className="text-neutral-500 text-sm">{requests.length} solicitudes</p>
      </div>

      <div className="flex gap-3 mb-5">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          <option value="all">Todos</option>
          <option value="pending">Pendiente</option>
          <option value="accepted">Aceptado</option>
          <option value="shopping">Comprando</option>
          <option value="purchased">Comprado</option>
          <option value="delivering">Entregando</option>
          <option value="completed">Completado</option>
          <option value="cancelled">Cancelado</option>
        </select>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tienda</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Ruta (Origen → Destino)</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Dirección entrega</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Estado</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tarifa servicio</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Total final</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Sin solicitudes</td></tr>
              ) : filtered.map(r => (
                <tr key={r.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3">
                    <p className="text-white font-medium">{r.storeName || "—"}</p>
                    <p className="text-neutral-500 text-xs truncate max-w-[140px]">{r.storeAddress}</p>
                  </td>
                  <td className="px-5 py-3">
                    {(r as any).originName && (r as any).destinationName ? (
                      <div>
                        <p className="text-white text-xs font-medium">📍 {(r as any).originName}</p>
                        <p className="text-neutral-400 text-xs">→ {(r as any).destinationName}</p>
                      </div>
                    ) : (
                      <span className="text-neutral-600 text-xs">Sin ruta</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-neutral-400 text-xs truncate max-w-[160px]">{r.deliveryAddress}</td>
                  <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-3">
                    {(r as any).fare != null ? (
                      <span className="text-green-400 font-semibold">${(r as any).fare.toFixed(2)}</span>
                    ) : (
                      <span className="text-neutral-600 text-xs">Pendiente</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-white font-medium">{r.finalTotal != null ? `${r.finalTotal.toFixed(2)}` : "—"}</td>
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
