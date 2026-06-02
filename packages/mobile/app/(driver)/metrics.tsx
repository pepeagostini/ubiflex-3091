/**
 * metrics.tsx — Métricas y reportes del conductor
 * Dashboard con estadísticas de rendimiento + desglose de ganancias por tipo
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Platform,
} from "react-native";
import {
  collection, query, where, orderBy, getDocs,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { TrendingUp, Star, Package, ShoppingBag, Clock, DollarSign, Award, FileDown, Car } from "lucide-react-native";

interface MetricsData {
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  totalEarnings: number;
  avgRating: number;
  ratingCount: number;
  avgDeliveryTimeMin: number;
  // por tipo
  rideOrders: number;
  rideEarnings: number;
  packageOrders: number;
  packageEarnings: number;
  shoppingOrders: number;
  shoppingEarnings: number;
  // este mes
  thisMonthOrders: number;
  thisMonthEarnings: number;
  completionRate: number;
  // weekly breakdown
  weeklyData: { label: string; count: number; earnings: number }[];
}

const EMPTY_METRICS: MetricsData = {
  totalOrders: 0, completedOrders: 0, cancelledOrders: 0,
  totalEarnings: 0, avgRating: 0, ratingCount: 0,
  avgDeliveryTimeMin: 0,
  rideOrders: 0, rideEarnings: 0,
  packageOrders: 0, packageEarnings: 0,
  shoppingOrders: 0, shoppingEarnings: 0,
  thisMonthOrders: 0, thisMonthEarnings: 0, completionRate: 0,
  weeklyData: [],
};

export default function MetricsScreen() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<MetricsData>(EMPTY_METRICS);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<"week" | "month" | "all">("month");

  useEffect(() => {
    if (!user) return;
    loadMetrics();
  }, [user, period]);

  const loadMetrics = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const now = new Date();
      let fromDate: Date | null = null;

      if (period === "week") {
        fromDate = new Date(now);
        fromDate.setDate(now.getDate() - 7);
      } else if (period === "month") {
        fromDate = new Date(now);
        fromDate.setMonth(now.getMonth() - 1);
      }

      const filterByDate = (arr: any[]) => {
        if (!fromDate) return arr;
        return arr.filter(item => {
          const d = item.createdAt?.toDate?.() ?? new Date(item.createdAt ?? 0);
          return d >= fromDate!;
        });
      };

      // Fetch rides
      let rides: any[] = [];
      try {
        const rideSnap = await getDocs(
          query(collection(db, COLLECTIONS.RIDES), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))
        );
        rides = filterByDate(rideSnap.docs.map(d => ({ ...d.data(), id: d.id })));
      } catch { /* index may not exist, ignore */ }

      // Fetch packages
      const pkgSnap = await getDocs(
        query(collection(db, COLLECTIONS.PACKAGES), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))
      );
      let pkgs = filterByDate(pkgSnap.docs.map(d => ({ ...d.data(), id: d.id })));

      // Fetch shopping
      const shopSnap = await getDocs(
        query(collection(db, COLLECTIONS.SHOPPING_REQUESTS), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))
      );
      let shops = filterByDate(shopSnap.docs.map(d => ({ ...d.data(), id: d.id })));

      const isDone = (o: any) => o.status === "delivered" || o.status === "completed";

      // Rides earnings
      const completedRides = rides.filter(isDone);
      const rideEarnings = completedRides.reduce((a, b) => a + (b.fare ?? b.price ?? 0), 0);

      // Package earnings
      const completedPkgs = pkgs.filter(isDone);
      const packageEarnings = completedPkgs.reduce((a, b) => a + (b.fare ?? 0), 0);

      // Shopping earnings
      const completedShops = shops.filter(isDone);
      const shoppingEarnings = completedShops.reduce((a, b) => a + (b.fare ?? 0), 0);

      const allOrders = [...rides, ...pkgs, ...shops];
      const completed = [...completedRides, ...completedPkgs, ...completedShops];
      const cancelled = allOrders.filter(o => o.status === "cancelled");
      const totalEarnings = rideEarnings + packageEarnings + shoppingEarnings;

      // This month
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const thisMonth = allOrders.filter(o => {
        const d = o.createdAt?.toDate?.() ?? new Date(o.createdAt ?? 0);
        return d >= startOfMonth;
      });
      const thisMonthComplete = thisMonth.filter(isDone);

      // Ratings
      const ratingsSnap = await getDocs(
        query(collection(db, "ratings"), where("driverId", "==", user.uid))
      );
      const ratingDocs = ratingsSnap.docs.map(d => d.data());
      const ratingSum = ratingDocs.reduce((a, b) => a + (b.stars ?? 0), 0);
      const avgRating = ratingDocs.length > 0 ? ratingSum / ratingDocs.length : 0;

      // Weekly breakdown (last 7 days)
      const weeklyData: { label: string; count: number; earnings: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(now.getDate() - i);
        const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
        const dayEnd = new Date(dayStart.getTime() + 86400000);
        const label = day.toLocaleDateString("es-VE", { weekday: "short" });
        const dayOrders = allOrders.filter(o => {
          const d = o.createdAt?.toDate?.() ?? new Date(o.createdAt ?? 0);
          return d >= dayStart && d < dayEnd;
        });
        const dayComplete = dayOrders.filter(isDone);
        weeklyData.push({
          label,
          count: dayComplete.length,
          earnings: dayComplete.reduce((a, b) => a + (b.fare ?? b.price ?? 0), 0),
        });
      }

      setMetrics({
        totalOrders: allOrders.length,
        completedOrders: completed.length,
        cancelledOrders: cancelled.length,
        totalEarnings,
        avgRating,
        ratingCount: ratingDocs.length,
        avgDeliveryTimeMin: 0,
        rideOrders: completedRides.length,
        rideEarnings,
        packageOrders: completedPkgs.length,
        packageEarnings,
        shoppingOrders: completedShops.length,
        shoppingEarnings,
        thisMonthOrders: thisMonth.length,
        thisMonthEarnings: thisMonthComplete.reduce((a, b) => a + (b.fare ?? b.price ?? 0), 0),
        completionRate: allOrders.length > 0 ? (completed.length / allOrders.length) * 100 : 0,
        weeklyData,
      });
    } catch (e) {
      console.error("[loadMetrics]", e);
    } finally {
      setLoading(false);
    }
  };

  const exportCSV = async () => {
    if (!user) return;
    try {
      const [rideSnap, pkgSnap, shopSnap] = await Promise.allSettled([
        getDocs(query(collection(db, COLLECTIONS.RIDES), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))),
        getDocs(query(collection(db, COLLECTIONS.PACKAGES), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))),
        getDocs(query(collection(db, COLLECTIONS.SHOPPING_REQUESTS), where("driverId", "==", user.uid), orderBy("createdAt", "desc"))),
      ]);

      const rows: string[] = ["Tipo,Estado,Descripcion,Tarifa,Fecha"];

      if (rideSnap.status === "fulfilled") {
        rideSnap.value.docs.forEach(d => {
          const data = d.data();
          const fecha = data.createdAt?.toDate?.().toLocaleDateString("es-VE") ?? "";
          rows.push(`Viaje,${data.status},${data.destination ?? "—"},${data.fare ?? data.price ?? 0},${fecha}`);
        });
      }
      if (pkgSnap.status === "fulfilled") {
        pkgSnap.value.docs.forEach(d => {
          const data = d.data();
          const fecha = data.createdAt?.toDate?.().toLocaleDateString("es-VE") ?? "";
          const desc = (data.packageDescription ?? data.description ?? "Paquete").replace(/,/g, ";");
          rows.push(`Paquete,${data.status},${desc},${data.fare ?? 0},${fecha}`);
        });
      }
      if (shopSnap.status === "fulfilled") {
        shopSnap.value.docs.forEach(d => {
          const data = d.data();
          const fecha = data.createdAt?.toDate?.().toLocaleDateString("es-VE") ?? "";
          const desc = (data.items ?? data.storeAddress ?? "Compra").replace(/,/g, ";");
          rows.push(`Compra,${data.status},${desc},${data.fare ?? 0},${fecha}`);
        });
      }

      const csv = rows.join("\n");
      const filename = `reporte_conductor_${new Date().toISOString().split("T")[0]}.csv`;

      if (Platform.OS === "web") {
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
      } else {
        try {
          const FileSystem = require("expo-file-system");
          const path = FileSystem.documentDirectory + filename;
          await FileSystem.writeAsStringAsync(path, csv);
          const Sharing = require("expo-sharing");
          if (await Sharing.isAvailableAsync()) {
            await Sharing.shareAsync(path, { mimeType: "text/csv", dialogTitle: "Exportar reporte" });
          } else {
            Alert.alert("Reporte guardado", `Archivo guardado en: ${path}`);
          }
        } catch {
          Alert.alert("CSV generado", "El reporte fue generado.");
        }
      }
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No se pudo exportar");
    }
  };

  const maxWeekCount = Math.max(...metrics.weeklyData.map(d => d.count), 1);
  const maxWeekEarnings = Math.max(...metrics.weeklyData.map(d => d.earnings), 1);

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={s.header}>
        <Text style={s.title}>Mis Métricas</Text>
        <TouchableOpacity style={s.exportBtn} onPress={exportCSV}>
          <FileDown size={16} color="#F97316" strokeWidth={2} />
          <Text style={s.exportText}>Exportar CSV</Text>
        </TouchableOpacity>
      </View>

      {/* Period selector */}
      <View style={s.periodRow}>
        {([["week","Semana"], ["month","Mes"], ["all","Todo"]] as ["week"|"month"|"all", string][]).map(([p, label]) => (
          <TouchableOpacity key={p}
            style={[s.periodBtn, period === p && s.periodBtnActive]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[s.periodText, period === p && s.periodTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 60 }} />
      ) : (
        <>
          {/* Total earnings banner */}
          <View style={s.totalBanner}>
            <View style={[s.statIcon, { backgroundColor: "#10B98122" }]}>
              <DollarSign size={22} color="#10B981" strokeWidth={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.totalLabel}>Ganancias totales</Text>
              <Text style={s.totalAmount}>${metrics.totalEarnings.toFixed(2)}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={s.totalSub}>{metrics.completedOrders} completados</Text>
              <Text style={s.completionRate}>{metrics.completionRate.toFixed(0)}% éxito</Text>
            </View>
          </View>

          {/* Earnings breakdown by type */}
          <Text style={s.sectionTitle}>Ganancias por servicio</Text>
          <View style={s.breakdownGrid}>
            {/* Viajes */}
            <View style={[s.breakCard, { borderColor: "#3B82F633" }]}>
              <View style={[s.breakIcon, { backgroundColor: "#3B82F622" }]}>
                <Car size={20} color="#3B82F6" strokeWidth={2} />
              </View>
              <Text style={[s.breakAmount, { color: "#3B82F6" }]}>${metrics.rideEarnings.toFixed(2)}</Text>
              <Text style={s.breakLabel}>Viajes</Text>
              <Text style={s.breakCount}>{metrics.rideOrders} servicios</Text>
              <View style={s.breakBar}>
                <View style={[s.breakBarFill, {
                  width: `${metrics.totalEarnings > 0 ? (metrics.rideEarnings / metrics.totalEarnings) * 100 : 0}%`,
                  backgroundColor: "#3B82F6",
                }]} />
              </View>
            </View>

            {/* Paquetería */}
            <View style={[s.breakCard, { borderColor: "#F9731633" }]}>
              <View style={[s.breakIcon, { backgroundColor: "#F9731622" }]}>
                <Package size={20} color="#F97316" strokeWidth={2} />
              </View>
              <Text style={[s.breakAmount, { color: "#F97316" }]}>${metrics.packageEarnings.toFixed(2)}</Text>
              <Text style={s.breakLabel}>Paquetería</Text>
              <Text style={s.breakCount}>{metrics.packageOrders} servicios</Text>
              <View style={s.breakBar}>
                <View style={[s.breakBarFill, {
                  width: `${metrics.totalEarnings > 0 ? (metrics.packageEarnings / metrics.totalEarnings) * 100 : 0}%`,
                  backgroundColor: "#F97316",
                }]} />
              </View>
            </View>

            {/* Compras */}
            <View style={[s.breakCard, { borderColor: "#10B98133" }]}>
              <View style={[s.breakIcon, { backgroundColor: "#10B98122" }]}>
                <ShoppingBag size={20} color="#10B981" strokeWidth={2} />
              </View>
              <Text style={[s.breakAmount, { color: "#10B981" }]}>${metrics.shoppingEarnings.toFixed(2)}</Text>
              <Text style={s.breakLabel}>Compras</Text>
              <Text style={s.breakCount}>{metrics.shoppingOrders} servicios</Text>
              <View style={s.breakBar}>
                <View style={[s.breakBarFill, {
                  width: `${metrics.totalEarnings > 0 ? (metrics.shoppingEarnings / metrics.totalEarnings) * 100 : 0}%`,
                  backgroundColor: "#10B981",
                }]} />
              </View>
            </View>
          </View>

          {/* Donut-style summary */}
          {metrics.totalEarnings > 0 && (
            <View style={s.summaryCard}>
              <Text style={s.sectionTitle}>Distribución</Text>
              <View style={s.summaryRow}>
                {metrics.rideEarnings > 0 && (
                  <View style={s.summaryItem}>
                    <View style={[s.summaryDot, { backgroundColor: "#3B82F6" }]} />
                    <Text style={s.summaryPct}>
                      {((metrics.rideEarnings / metrics.totalEarnings) * 100).toFixed(0)}%
                    </Text>
                    <Text style={s.summaryName}>Viajes</Text>
                  </View>
                )}
                {metrics.packageEarnings > 0 && (
                  <View style={s.summaryItem}>
                    <View style={[s.summaryDot, { backgroundColor: "#F97316" }]} />
                    <Text style={s.summaryPct}>
                      {((metrics.packageEarnings / metrics.totalEarnings) * 100).toFixed(0)}%
                    </Text>
                    <Text style={s.summaryName}>Paquetería</Text>
                  </View>
                )}
                {metrics.shoppingEarnings > 0 && (
                  <View style={s.summaryItem}>
                    <View style={[s.summaryDot, { backgroundColor: "#10B981" }]} />
                    <Text style={s.summaryPct}>
                      {((metrics.shoppingEarnings / metrics.totalEarnings) * 100).toFixed(0)}%
                    </Text>
                    <Text style={s.summaryName}>Compras</Text>
                  </View>
                )}
              </View>
              {/* Progress bar */}
              <View style={s.progressBar}>
                {metrics.rideEarnings > 0 && (
                  <View style={[s.progressFill, {
                    flex: metrics.rideEarnings,
                    backgroundColor: "#3B82F6",
                  }]} />
                )}
                {metrics.packageEarnings > 0 && (
                  <View style={[s.progressFill, {
                    flex: metrics.packageEarnings,
                    backgroundColor: "#F97316",
                  }]} />
                )}
                {metrics.shoppingEarnings > 0 && (
                  <View style={[s.progressFill, {
                    flex: metrics.shoppingEarnings,
                    backgroundColor: "#10B981",
                  }]} />
                )}
              </View>
            </View>
          )}

          {/* Rating */}
          <View style={s.statsRow}>
            <View style={s.statMini}>
              <Star size={18} color="#F59E0B" strokeWidth={2} />
              <Text style={s.statMiniNum}>
                {metrics.avgRating > 0 ? metrics.avgRating.toFixed(1) : "—"}
              </Text>
              <Text style={s.statMiniLabel}>{metrics.ratingCount} reseñas</Text>
            </View>
            <View style={s.statMini}>
              <TrendingUp size={18} color="#8B5CF6" strokeWidth={2} />
              <Text style={s.statMiniNum}>{metrics.completionRate.toFixed(0)}%</Text>
              <Text style={s.statMiniLabel}>Tasa éxito</Text>
            </View>
            <View style={s.statMini}>
              <Award size={18} color="#EC4899" strokeWidth={2} />
              <Text style={s.statMiniNum}>{metrics.thisMonthOrders}</Text>
              <Text style={s.statMiniLabel}>Este mes</Text>
            </View>
          </View>

          {/* Weekly chart */}
          <View style={s.chartCard}>
            <Text style={s.sectionTitle}>Ganancias — Últimos 7 días</Text>
            <View style={s.chart}>
              {metrics.weeklyData.map((d, i) => (
                <View key={i} style={s.barWrap}>
                  <Text style={s.barEarnings}>${d.earnings > 0 ? d.earnings.toFixed(0) : "0"}</Text>
                  <View style={s.barTrack}>
                    <View style={[
                      s.bar,
                      { height: Math.max(4, (d.earnings / maxWeekEarnings) * 80) }
                    ]} />
                  </View>
                  <Text style={s.barCount}>{d.count}</Text>
                  <Text style={s.barLabel}>{d.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* This month highlight */}
          <View style={s.monthCard}>
            <View style={[s.statIcon, { backgroundColor: "#8B5CF622" }]}>
              <Award size={22} color="#8B5CF6" strokeWidth={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.monthTitle}>Este mes</Text>
              <Text style={s.monthSub}>{metrics.thisMonthOrders} órdenes · ${metrics.thisMonthEarnings.toFixed(2)}</Text>
            </View>
          </View>

          {/* Cancelled warning */}
          {metrics.cancelledOrders > 0 && (
            <View style={s.cancelCard}>
              <Text style={s.cancelText}>⚠️ {metrics.cancelledOrders} orden(es) cancelada(s)</Text>
              <Text style={s.cancelSub}>Reducir cancelaciones mejora tu puntuación</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  exportBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#F97316", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  exportText: { color: "#F97316", fontSize: 13, fontWeight: "600" },
  periodRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  periodBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: "#141414", borderWidth: 1, borderColor: "#222" },
  periodBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  periodText: { color: "#666", fontSize: 13, fontWeight: "600" },
  periodTextActive: { color: "#000" },

  // Total banner
  totalBanner: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 16, backgroundColor: "#141414", borderRadius: 16, padding: 18, borderWidth: 1, borderColor: "#10B98133", marginBottom: 20 },
  statIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  totalLabel: { color: "#888", fontSize: 12, marginBottom: 2 },
  totalAmount: { fontSize: 28, fontWeight: "800", color: "#10B981" },
  totalSub: { color: "#666", fontSize: 12 },
  completionRate: { color: "#F97316", fontSize: 13, fontWeight: "700", marginTop: 2 },

  // Section title
  sectionTitle: { color: "#fff", fontWeight: "700", fontSize: 15, paddingHorizontal: 16, marginBottom: 10 },

  // Breakdown grid
  breakdownGrid: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 16 },
  breakCard: { flex: 1, backgroundColor: "#141414", borderRadius: 14, padding: 12, borderWidth: 1, alignItems: "center", gap: 4 },
  breakIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  breakAmount: { fontSize: 17, fontWeight: "800" },
  breakLabel: { color: "#888", fontSize: 11, fontWeight: "600" },
  breakCount: { color: "#444", fontSize: 10 },
  breakBar: { width: "100%", height: 4, backgroundColor: "#1f1f1f", borderRadius: 2, marginTop: 6, overflow: "hidden" },
  breakBarFill: { height: "100%", borderRadius: 2, minWidth: 4 },

  // Distribution summary
  summaryCard: { marginHorizontal: 16, backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222", marginBottom: 14 },
  summaryRow: { flexDirection: "row", gap: 16, marginBottom: 12 },
  summaryItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  summaryDot: { width: 10, height: 10, borderRadius: 5 },
  summaryPct: { color: "#fff", fontSize: 14, fontWeight: "700" },
  summaryName: { color: "#666", fontSize: 12 },
  progressBar: { flexDirection: "row", height: 10, borderRadius: 6, overflow: "hidden", gap: 2 },
  progressFill: { borderRadius: 6, minWidth: 4 },

  // Mini stats row
  statsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginBottom: 14 },
  statMini: { flex: 1, backgroundColor: "#141414", borderRadius: 12, padding: 12, alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#222" },
  statMiniNum: { color: "#fff", fontSize: 18, fontWeight: "800" },
  statMiniLabel: { color: "#555", fontSize: 10, textAlign: "center" },

  // Chart
  chartCard: { marginHorizontal: 16, backgroundColor: "#141414", borderRadius: 14, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 12, borderWidth: 1, borderColor: "#222", marginBottom: 12 },
  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", height: 130, marginTop: 4 },
  barWrap: { alignItems: "center", gap: 4, flex: 1 },
  barEarnings: { color: "#10B981", fontSize: 9, fontWeight: "700" },
  barTrack: { width: 24, height: 80, backgroundColor: "#1a1a1a", borderRadius: 6, justifyContent: "flex-end" },
  bar: { width: "100%", backgroundColor: "#F97316", borderRadius: 6 },
  barCount: { color: "#fff", fontSize: 11, fontWeight: "700" },
  barLabel: { color: "#555", fontSize: 10 },

  // Month & cancel
  monthCard: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 16, backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#8B5CF633", marginBottom: 12 },
  monthTitle: { color: "#fff", fontWeight: "700", fontSize: 15 },
  monthSub: { color: "#888", fontSize: 13, marginTop: 2 },
  cancelCard: { marginHorizontal: 16, backgroundColor: "#EF444411", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#EF444433", marginBottom: 12 },
  cancelText: { color: "#EF4444", fontWeight: "700", fontSize: 14 },
  cancelSub: { color: "#EF444499", fontSize: 12, marginTop: 4 },
});
