import { useEffect, useState } from "react";
import { collection, query, where, onSnapshot, orderBy, limit, getDocs } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatCard } from "../components/StatCard";
import { StatusBadge } from "../components/StatusBadge";
import type { Ride, DriverProfile, Transaction } from "../../lib/firebase/types";

export function Dashboard() {
  const [activeRides, setActiveRides] = useState(0);
  const [onlineDrivers, setOnlineDrivers] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [pendingRides, setPendingRides] = useState(0);
  const [recentRides, setRecentRides] = useState<Ride[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [todayRevenue, setTodayRevenue] = useState(0);

  useEffect(() => {
    // Active rides
    const unsubActive = onSnapshot(
      query(collection(db, COLLECTIONS.RIDES), where("status", "in", ["accepted", "in_progress", "driver_arriving"])),
      snap => setActiveRides(snap.size)
    );
    // Online drivers
    const unsubDrivers = onSnapshot(
      query(collection(db, COLLECTIONS.DRIVER_PROFILES), where("isOnline", "==", true)),
      snap => setOnlineDrivers(snap.size)
    );
    // Pending rides
    const unsubPending = onSnapshot(
      query(collection(db, COLLECTIONS.RIDES), where("status", "in", ["pending", "searching"])),
      snap => setPendingRides(snap.size)
    );
    // Recent rides
    const unsubRides = onSnapshot(
      query(collection(db, COLLECTIONS.RIDES), orderBy("createdAt", "desc"), limit(6)),
      snap => setRecentRides(snap.docs.map(d => ({ id: d.id, ...d.data() } as Ride)))
    );
    // Recent transactions
    const unsubTx = onSnapshot(
      query(collection(db, COLLECTIONS.TRANSACTIONS), orderBy("createdAt", "desc"), limit(5)),
      snap => setRecentTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)))
    );
    // Total users
    getDocs(collection(db, COLLECTIONS.USERS)).then(s => setTotalUsers(s.size));

    // Today revenue
    const startOfDay = new Date(); startOfDay.setHours(0,0,0,0);
    getDocs(query(
      collection(db, COLLECTIONS.TRANSACTIONS),
      where("status", "==", "completed"),
      where("createdAt", ">=", startOfDay)
    )).then(s => {
      const total = s.docs.reduce((acc, d) => acc + (d.data().amount || 0), 0);
      setTodayRevenue(total);
    });

    return () => { unsubActive(); unsubDrivers(); unsubPending(); unsubRides(); unsubTx(); };
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-neutral-500 text-sm">Resumen en tiempo real</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Viajes activos" value={activeRides} icon="🗺️" color="orange" sub="en tiempo real" />
        <StatCard label="Conductores online" value={onlineDrivers} icon="🚗" color="blue" sub="disponibles ahora" />
        <StatCard label="Solicitudes pendientes" value={pendingRides} icon="⏳" color="yellow" />
        <StatCard label="Ingresos hoy" value={`$${todayRevenue.toFixed(2)}`} icon="💰" color="green" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-2 gap-4 mb-8">
        <StatCard label="Total usuarios" value={totalUsers} icon="👥" color="purple" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent rides */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
          <h2 className="font-semibold text-white mb-4">Últimos viajes</h2>
          {recentRides.length === 0 ? (
            <p className="text-neutral-500 text-sm">Sin viajes aún</p>
          ) : (
            <div className="space-y-3">
              {recentRides.map(ride => (
                <div key={ride.id} className="flex items-center justify-between py-2 border-b border-[#2A2A2A] last:border-0">
                  <div>
                    <p className="text-sm text-white truncate max-w-[200px]">{ride.origin?.address || "—"}</p>
                    <p className="text-xs text-neutral-500">→ {ride.destination?.address || "—"}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={ride.status} />
                    <p className="text-xs text-neutral-500 mt-1">${ride.estimatedFare?.toFixed(2)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent transactions */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
          <h2 className="font-semibold text-white mb-4">Últimas transacciones</h2>
          {recentTransactions.length === 0 ? (
            <p className="text-neutral-500 text-sm">Sin transacciones aún</p>
          ) : (
            <div className="space-y-3">
              {recentTransactions.map(tx => (
                <div key={tx.id} className="flex items-center justify-between py-2 border-b border-[#2A2A2A] last:border-0">
                  <div>
                    <p className="text-sm text-white capitalize">{tx.referenceType}</p>
                    <p className="text-xs text-neutral-500">{tx.gateway}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-white">${tx.amount?.toFixed(2)}</p>
                    <StatusBadge status={tx.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
