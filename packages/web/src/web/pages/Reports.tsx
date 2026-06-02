import { useEffect, useState, useMemo } from "react";
import {
  collection, query, orderBy, getDocs, where, Timestamp,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";

// ── Types ──────────────────────────────────────────────────────────────────
type Period = "7d" | "30d" | "90d" | "365d";

interface DayStat {
  date: string;
  packages: number;
  shopping: number;
  total: number;
  revenue: number;
}

interface DriverStat {
  id: string;
  name: string;
  vehiclePlate: string;
  completions: number;
  revenue: number;
  rating: number;
  ratingCount: number;
  packages: number;
  shopping: number;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function fmtDate(d: Date) {
  return d.toISOString().split("T")[0];
}

function periodLabel(p: Period) {
  return { "7d": "7 días", "30d": "30 días", "90d": "90 días", "365d": "1 año" }[p];
}

function startOf(period: Period) {
  const d = new Date();
  const days = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 }[period];
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d;
}

function buildDateRange(period: Period): string[] {
  const days: string[] = [];
  const start = startOf(period);
  const end = new Date();
  const cur = new Date(start);
  while (cur <= end) {
    days.push(fmtDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function toDate(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val?.seconds) return new Date(val.seconds * 1000);
  if (typeof val === "string") return new Date(val);
  return null;
}

// ── Mini bar chart ─────────────────────────────────────────────────────────
function BarChart({ data, height = 120 }: { data: DayStat[]; height?: number }) {
  const maxVal = Math.max(...data.map(d => d.total), 1);
  const showEvery = data.length > 30 ? Math.ceil(data.length / 10) : data.length > 14 ? 3 : 1;

  return (
    <div className="relative" style={{ height }}>
      <div className="flex items-end gap-[2px] h-full">
        {data.map((d, i) => {
          const pkgH = (d.packages / maxVal) * (height - 20);
          const shpH = (d.shopping / maxVal) * (height - 20);
          return (
            <div key={d.date} className="flex-1 flex flex-col items-center justify-end group relative">
              <div className="w-full flex flex-col items-stretch">
                <div
                  className="w-full bg-blue-500/70 rounded-t-sm transition-all"
                  style={{ height: `${pkgH}px` }}
                  title={`Paquetes: ${d.packages}`}
                />
                <div
                  className="w-full bg-orange-500/70 rounded-b-sm transition-all"
                  style={{ height: `${shpH}px` }}
                  title={`Compras: ${d.shopping}`}
                />
              </div>
              {/* tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-[#1F1F1F] border border-[#2A2A2A] rounded-lg px-2 py-1 text-xs text-white whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-10 shadow-xl">
                <p className="font-semibold">{d.date}</p>
                <p className="text-blue-400">📦 {d.packages}</p>
                <p className="text-orange-400">🛒 {d.shopping}</p>
                <p className="text-green-400">$ {d.revenue.toFixed(0)}</p>
              </div>
              {i % showEvery === 0 && (
                <span className="text-[9px] text-neutral-600 mt-0.5 rotate-45 origin-left hidden md:block">
                  {d.date.slice(5)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Revenue sparkline ──────────────────────────────────────────────────────
function RevenueSparkline({ data }: { data: DayStat[] }) {
  const maxRev = Math.max(...data.map(d => d.revenue), 1);
  const w = 400;
  const h = 80;
  const pts = data.map((d, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (d.revenue / maxRev) * (h - 8) - 4;
    return `${x},${y}`;
  });
  const path = pts.join(" L ");
  const area = `M ${pts[0]} L ${path} L ${w},${h} L 0,${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height: h }}>
      <defs>
        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={`M ${area}`} fill="url(#revGrad)" />
      <polyline points={path} fill="none" stroke="#f97316" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────
export function Reports() {
  const [period, setPeriod] = useState<Period>("30d");
  const [loading, setLoading] = useState(true);
  const [packages, setPackages] = useState<any[]>([]);
  const [shopping, setShopping] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [ratings, setRatings] = useState<any[]>([]);
  const [exporting, setExporting] = useState(false);

  // Load data whenever period changes
  useEffect(() => {
    setLoading(true);
    const start = startOf(period);
    const startTs = Timestamp.fromDate(start);

    Promise.all([
      getDocs(query(
        collection(db, COLLECTIONS.PACKAGES),
        where("createdAt", ">=", startTs),
        orderBy("createdAt", "desc"),
      )),
      getDocs(query(
        collection(db, "shopping_requests"),
        where("createdAt", ">=", startTs),
        orderBy("createdAt", "desc"),
      )),
      getDocs(collection(db, COLLECTIONS.DRIVER_PROFILES)),
      getDocs(query(collection(db, "ratings"), where("createdAt", ">=", startTs))),
    ]).then(([pkgSnap, shpSnap, drvSnap, ratSnap]) => {
      setPackages(pkgSnap.docs.map(d => ({ ...d.data(), id: d.id })));
      setShopping(shpSnap.docs.map(d => ({ ...d.data(), id: d.id })));
      setDrivers(drvSnap.docs.map(d => ({ ...d.data(), id: d.id })));
      setRatings(ratSnap.docs.map(d => ({ ...d.data(), id: d.id })));
      setLoading(false);
    }).catch(e => {
      console.error("[Reports] load error:", e);
      setLoading(false);
    });
  }, [period]);

  // ── Build daily stats ────────────────────────────────────────────────────
  const dayStats = useMemo<DayStat[]>(() => {
    const dateRange = buildDateRange(period);
    const map: Record<string, DayStat> = {};
    dateRange.forEach(d => { map[d] = { date: d, packages: 0, shopping: 0, total: 0, revenue: 0 }; });

    packages.forEach(p => {
      const d = toDate(p.createdAt);
      if (!d) return;
      const key = fmtDate(d);
      if (map[key]) {
        map[key].packages++;
        map[key].total++;
        map[key].revenue += Number(p.price || p.estimatedCost || 0);
      }
    });

    shopping.forEach(s => {
      const d = toDate(s.createdAt);
      if (!d) return;
      const key = fmtDate(d);
      if (map[key]) {
        map[key].shopping++;
        map[key].total++;
        map[key].revenue += Number(s.estimatedCost || s.totalCost || 0);
      }
    });

    return dateRange.map(d => map[d]);
  }, [packages, shopping, period]);

  // ── Summary stats ────────────────────────────────────────────────────────
  const summary = useMemo(() => {
    const totalOrders = packages.length + shopping.length;
    const completedPkg = packages.filter(p => p.status === "delivered" || p.status === "completed").length;
    const completedShp = shopping.filter(s => s.status === "delivered" || s.status === "completed").length;
    const completed = completedPkg + completedShp;
    const revenue = dayStats.reduce((s, d) => s + d.revenue, 0);
    const avgPerDay = dayStats.filter(d => d.total > 0).length
      ? (totalOrders / dayStats.filter(d => d.total > 0).length)
      : 0;
    const completionRate = totalOrders > 0 ? (completed / totalOrders) * 100 : 0;
    return { totalOrders, completed, revenue, avgPerDay, completionRate, completedPkg, completedShp };
  }, [packages, shopping, dayStats]);

  // ── Driver leaderboard ───────────────────────────────────────────────────
  const driverStats = useMemo<DriverStat[]>(() => {
    const map: Record<string, DriverStat> = {};

    drivers.forEach(d => {
      const id = d.userId || d.id;
      map[id] = {
        id,
        name: d.name || `Conductor ${id.slice(0, 6)}`,
        vehiclePlate: d.vehiclePlate || "—",
        completions: 0, revenue: 0, rating: 0, ratingCount: 0, packages: 0, shopping: 0,
      };
    });

    packages
      .filter(p => p.driverId && (p.status === "delivered" || p.status === "completed"))
      .forEach(p => {
        if (map[p.driverId]) {
          map[p.driverId].completions++;
          map[p.driverId].packages++;
          map[p.driverId].revenue += Number(p.price || p.estimatedCost || 0);
        }
      });

    shopping
      .filter(s => s.driverId && (s.status === "delivered" || s.status === "completed"))
      .forEach(s => {
        if (map[s.driverId]) {
          map[s.driverId].completions++;
          map[s.driverId].shopping++;
          map[s.driverId].revenue += Number(s.estimatedCost || s.totalCost || 0);
        }
      });

    ratings.forEach(r => {
      const id = r.driverId;
      if (map[id]) {
        map[id].ratingCount++;
        map[id].rating += Number(r.rating || r.score || 0);
      }
    });

    return Object.values(map)
      .filter(d => d.completions > 0)
      .map(d => ({
        ...d,
        rating: d.ratingCount > 0 ? d.rating / d.ratingCount : 0,
      }))
      .sort((a, b) => b.completions - a.completions);
  }, [packages, shopping, drivers, ratings]);

  // ── Status breakdown ─────────────────────────────────────────────────────
  const statusBreakdown = useMemo(() => {
    const all = [...packages, ...shopping];
    const counts: Record<string, number> = {};
    all.forEach(o => {
      const s = o.status || "unknown";
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [packages, shopping]);

  // ── Export CSV ───────────────────────────────────────────────────────────
  function exportCSV() {
    setExporting(true);
    const rows = [
      ["Fecha", "Paquetes", "Compras", "Total", "Ingresos"],
      ...dayStats.map(d => [d.date, d.packages, d.shopping, d.total, d.revenue.toFixed(2)]),
    ];
    const csv = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ubiflex-reporte-${period}-${fmtDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setTimeout(() => setExporting(false), 1000);
  }

  function exportDriverCSV() {
    const rows = [
      ["Conductor", "Placa", "Completados", "Paquetes", "Compras", "Ingresos", "Rating", "Reseñas"],
      ...driverStats.map(d => [d.name, d.vehiclePlate, d.completions, d.packages, d.shopping, d.revenue.toFixed(2), d.rating.toFixed(2), d.ratingCount]),
    ];
    const csv = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ubiflex-conductores-${period}-${fmtDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Top performing day ───────────────────────────────────────────────────
  const bestDay = useMemo(() => dayStats.reduce((best, d) => d.total > (best?.total ?? 0) ? d : best, dayStats[0]), [dayStats]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Reportes</h1>
          <p className="text-neutral-500 text-sm">Análisis de operaciones · últimos {periodLabel(period)}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Period selector */}
          <div className="flex gap-1 bg-[#141414] border border-[#2A2A2A] rounded-xl p-1">
            {(["7d", "30d", "90d", "365d"] as Period[]).map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  period === p ? "bg-orange-500 text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                {periodLabel(p)}
              </button>
            ))}
          </div>
          <button
            onClick={exportCSV}
            disabled={exporting}
            className="text-xs px-3 py-1.5 bg-[#1F1F1F] border border-[#2A2A2A] text-neutral-300 hover:text-white rounded-xl transition-colors disabled:opacity-50"
          >
            {exporting ? "Exportando..." : "⬇ CSV Órdenes"}
          </button>
          <button
            onClick={exportDriverCSV}
            className="text-xs px-3 py-1.5 bg-[#1F1F1F] border border-[#2A2A2A] text-neutral-300 hover:text-white rounded-xl transition-colors"
          >
            ⬇ CSV Conductores
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {[
          { label: "Total órdenes", value: summary.totalOrders.toLocaleString(), sub: `${summary.avgPerDay.toFixed(1)}/día promedio`, color: "text-white" },
          { label: "Completadas", value: summary.completed.toLocaleString(), sub: `${summary.completionRate.toFixed(1)}% tasa`, color: "text-green-400" },
          { label: "Paquetes", value: packages.length.toLocaleString(), sub: `${summary.completedPkg} completados`, color: "text-blue-400" },
          { label: "Compras", value: shopping.length.toLocaleString(), sub: `${summary.completedShp} completadas`, color: "text-purple-400" },
          { label: "Ingresos estimados", value: `$${summary.revenue.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sub: bestDay ? `Mejor día: ${bestDay.date}` : "", color: "text-orange-400" },
        ].map(card => (
          <div key={card.label} className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-4">
            <p className="text-xs text-neutral-500 mb-1">{card.label}</p>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            <p className="text-xs text-neutral-600 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Orders over time chart */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white">Órdenes por día</h2>
          <div className="flex items-center gap-4 text-xs text-neutral-500">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-500/70 inline-block" />Paquetes</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-orange-500/70 inline-block" />Compras</span>
          </div>
        </div>
        <BarChart data={dayStats} height={140} />
      </div>

      {/* Revenue sparkline */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-white">Tendencia de ingresos</h2>
          <span className="text-xs text-neutral-500">Estimado basado en costo de órdenes</span>
        </div>
        <RevenueSparkline data={dayStats} />
        <div className="flex justify-between mt-1 text-xs text-neutral-600">
          <span>{dayStats[0]?.date}</span>
          <span>{dayStats[dayStats.length - 1]?.date}</span>
        </div>
      </div>

      {/* Two columns: status breakdown + best driver */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Status breakdown */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Estado de órdenes</h2>
          {statusBreakdown.length === 0 ? (
            <p className="text-neutral-600 text-xs">Sin datos</p>
          ) : (
            <div className="space-y-2">
              {statusBreakdown.map(([status, count]) => {
                const total = packages.length + shopping.length;
                const pct = total > 0 ? (count / total) * 100 : 0;
                const colors: Record<string, string> = {
                  delivered: "bg-green-500",
                  completed: "bg-green-400",
                  pending: "bg-yellow-500",
                  accepted: "bg-blue-500",
                  in_transit: "bg-blue-400",
                  rejected: "bg-red-500",
                  cancelled: "bg-red-400",
                };
                const labels: Record<string, string> = {
                  delivered: "Entregado",
                  completed: "Completado",
                  pending: "Pendiente",
                  accepted: "Aceptado",
                  in_transit: "En tránsito",
                  rejected: "Rechazado",
                  cancelled: "Cancelado",
                };
                return (
                  <div key={status}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-neutral-400">{labels[status] || status}</span>
                      <span className="text-white">{count} <span className="text-neutral-600">({pct.toFixed(1)}%)</span></span>
                    </div>
                    <div className="h-1.5 bg-[#2A2A2A] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${colors[status] || "bg-neutral-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top driver snapshot */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Top 5 conductores</h2>
          {driverStats.length === 0 ? (
            <p className="text-neutral-600 text-xs">Sin actividad en el período</p>
          ) : (
            <div className="space-y-3">
              {driverStats.slice(0, 5).map((d, i) => (
                <div key={d.id} className="flex items-center gap-3">
                  <span className={`text-sm font-bold w-5 shrink-0 ${i === 0 ? "text-yellow-400" : i === 1 ? "text-neutral-300" : i === 2 ? "text-orange-400" : "text-neutral-600"}`}>
                    #{i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{d.name}</p>
                    <p className="text-neutral-500 text-xs">{d.vehiclePlate} · {d.completions} entregas</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-yellow-400 text-xs font-medium">★ {d.rating.toFixed(1)}</p>
                    <p className="text-green-400 text-xs">${d.revenue.toFixed(0)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Driver leaderboard full table */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2A2A2A]">
          <h2 className="text-sm font-semibold text-white">Rendimiento de conductores</h2>
          <button onClick={exportDriverCSV} className="text-xs text-orange-400 hover:text-orange-300 transition-colors">
            ⬇ Exportar
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                {["#", "Conductor", "Placa", "Paquetes", "Compras", "Total", "Ingresos", "Rating"].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-neutral-500 font-medium text-xs">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {driverStats.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-10 text-neutral-600 text-xs">Sin actividad en el período seleccionado</td></tr>
              ) : driverStats.map((d, i) => (
                <tr key={d.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3 text-neutral-500 text-xs">#{i + 1}</td>
                  <td className="px-5 py-3 text-white font-medium">{d.name}</td>
                  <td className="px-5 py-3 text-neutral-400 text-xs font-mono">{d.vehiclePlate}</td>
                  <td className="px-5 py-3 text-blue-400">{d.packages}</td>
                  <td className="px-5 py-3 text-purple-400">{d.shopping}</td>
                  <td className="px-5 py-3 text-white font-semibold">{d.completions}</td>
                  <td className="px-5 py-3 text-green-400 font-medium">${d.revenue.toFixed(2)}</td>
                  <td className="px-5 py-3">
                    <span className="text-yellow-400">★ {d.rating.toFixed(1)}</span>
                    <span className="text-neutral-600 text-xs ml-1">({d.ratingCount})</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
