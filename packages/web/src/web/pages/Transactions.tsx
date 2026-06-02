import { useEffect, useState } from "react";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";
import { StatCard } from "../components/StatCard";
import type { Transaction } from "../../lib/firebase/types";

export function Transactions() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.TRANSACTIONS), orderBy("createdAt", "desc"), limit(100));
    const unsub = onSnapshot(q, snap => {
      setTransactions(snap.docs.map(d => ({ ...d.data(), id: d.id } as Transaction)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = transactions.filter(t => {
    const matchStatus = statusFilter === "all" || t.status === statusFilter;
    const matchType = typeFilter === "all" || t.referenceType === typeFilter;
    return matchStatus && matchType;
  });

  const totalRevenue = transactions.filter(t => t.status === "completed").reduce((a, t) => a + (t.amount || 0), 0);
  const pending = transactions.filter(t => t.status === "pending").reduce((a, t) => a + (t.amount || 0), 0);
  const refunded = transactions.filter(t => t.status === "refunded").reduce((a, t) => a + (t.amount || 0), 0);

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Finanzas</h1>
        <p className="text-neutral-500 text-sm">{transactions.length} transacciones</p>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <StatCard label="Ingresos totales" value={`$${totalRevenue.toFixed(2)}`} icon="💰" color="green" />
        <StatCard label="Pendiente cobro" value={`$${pending.toFixed(2)}`} icon="⏳" color="yellow" />
        <StatCard label="Reembolsado" value={`$${refunded.toFixed(2)}`} icon="↩️" color="red" />
      </div>

      <div className="flex gap-3 mb-5">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          <option value="all">Todos los estados</option>
          <option value="completed">Completado</option>
          <option value="pending">Pendiente</option>
          <option value="failed">Fallido</option>
          <option value="refunded">Reembolsado</option>
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          <option value="all">Todos los tipos</option>
          <option value="ride">Viajes</option>
          <option value="package">Paquetes</option>
          <option value="shopping">Compras</option>
          <option value="wallet_topup">Recarga wallet</option>
        </select>
      </div>

      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">ID</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Tipo</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Gateway</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Monto</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Estado</th>
                <th className="text-left px-5 py-3 text-neutral-500 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-10 text-neutral-500">Sin transacciones</td></tr>
              ) : filtered.map(t => (
                <tr key={t.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3"><span className="font-mono text-neutral-500 text-xs">{t.id?.slice(0, 10)}...</span></td>
                  <td className="px-5 py-3"><span className="capitalize text-neutral-300">{t.referenceType}</span></td>
                  <td className="px-5 py-3"><span className="capitalize text-neutral-400">{t.gateway}</span></td>
                  <td className="px-5 py-3"><span className="text-white font-semibold">${(t.amount || 0).toFixed(2)}</span></td>
                  <td className="px-5 py-3"><StatusBadge status={t.status} /></td>
                  <td className="px-5 py-3 text-neutral-500 text-xs">{formatTime(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
