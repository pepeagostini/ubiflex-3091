import React from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";

interface Stats {
  totalUsers: number;
  totalDrivers: number;
  totalRides: number;
  completedRides: number;
  cancelledRides: number;
  pendingRides: number;
  inProgressRides: number;
  totalEarnings: number;
  avgFare: number;
  verifiedDrivers: number;
  driversBasic: number;
  driversStandard: number;
  driversPremium: number;
  recentRides: any[];
}

async function fetchStats(): Promise<Stats> {
  const [usersSnap, driversSnap, ridesSnap] = await Promise.all([
    getDocs(collection(db, COLLECTIONS.USERS)),
    getDocs(collection(db, COLLECTIONS.DRIVER_PROFILES)),
    getDocs(query(collection(db, COLLECTIONS.RIDES), orderBy("createdAt", "desc"), limit(200))),
  ]);

  const rides = ridesSnap.docs.map((d) => d.data() as any);
  const drivers = driversSnap.docs.map((d) => d.data() as any);

  const completed = rides.filter((r) => r.status === "completed");
  const totalEarnings = completed.reduce((s, r) => s + (r.fare || 0), 0);

  return {
    totalUsers: usersSnap.size,
    totalDrivers: driversSnap.size,
    totalRides: ridesSnap.size,
    completedRides: completed.length,
    cancelledRides: rides.filter((r) => r.status === "cancelled").length,
    pendingRides: rides.filter((r) => r.status === "pending").length,
    inProgressRides: rides.filter((r) => r.status === "in_progress").length,
    totalEarnings,
    avgFare: completed.length ? totalEarnings / completed.length : 0,
    verifiedDrivers: drivers.filter((d) => d.isVerified).length,
    driversBasic: drivers.filter((d) => d.membership?.plan === "basic").length,
    driversStandard: drivers.filter((d) => d.membership?.plan === "standard").length,
    driversPremium: drivers.filter((d) => d.membership?.plan === "premium").length,
    recentRides: rides.slice(0, 5),
  };
}

function StatCard({
  label,
  value,
  color = "#6366F1",
  sub,
}: {
  label: string;
  value: string | number;
  color?: string;
  sub?: string;
}) {
  return (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <Text style={[styles.statVal, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      {sub && <Text style={styles.statSub}>{sub}</Text>}
    </View>
  );
}

export default function AdminStatsScreen() {
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: fetchStats,
  });

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <ActivityIndicator color="#6366F1" style={{ marginTop: 60 }} />
      </SafeAreaView>
    );
  }

  if (!data) return null;

  const completionRate = data.totalRides
    ? ((data.completedRides / data.totalRides) * 100).toFixed(1)
    : "0";

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#6366F1" />}
      >
        {/* Users & Drivers */}
        <Text style={styles.section}>Usuarios y Conductores</Text>
        <View style={styles.grid}>
          <StatCard label="Usuarios" value={data.totalUsers} color="#6366F1" />
          <StatCard label="Conductores" value={data.totalDrivers} color="#8B5CF6" />
          <StatCard label="Verificados" value={data.verifiedDrivers} color="#16A34A" sub={`de ${data.totalDrivers}`} />
        </View>

        {/* Memberships */}
        <Text style={styles.section}>Membresías de conductores</Text>
        <View style={styles.grid}>
          <StatCard label="Básico" value={data.driversBasic} color="#D97706" />
          <StatCard label="⭐ Estándar" value={data.driversStandard} color="#2563EB" />
          <StatCard label="🏆 Premium" value={data.driversPremium} color="#7C3AED" />
        </View>

        {/* Rides */}
        <Text style={styles.section}>Viajes (últimos 200)</Text>
        <View style={styles.grid}>
          <StatCard label="Total" value={data.totalRides} color="#6366F1" />
          <StatCard label="Completados" value={data.completedRides} color="#16A34A" sub={`${completionRate}% completados`} />
          <StatCard label="Cancelados" value={data.cancelledRides} color="#DC2626" />
          <StatCard label="Pendientes" value={data.pendingRides} color="#D97706" />
          <StatCard label="En curso" value={data.inProgressRides} color="#2563EB" />
        </View>

        {/* Earnings */}
        <Text style={styles.section}>Ingresos</Text>
        <View style={styles.earningsCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.earningsVal}>${data.totalEarnings.toFixed(2)}</Text>
            <Text style={styles.earningsLabel}>Ingresos totales</Text>
          </View>
          <View style={{ flex: 1, alignItems: "flex-end" }}>
            <Text style={styles.earningsVal}>${data.avgFare.toFixed(2)}</Text>
            <Text style={styles.earningsLabel}>Tarifa promedio</Text>
          </View>
        </View>

        {/* Completion bar */}
        <View style={styles.barContainer}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
            <Text style={styles.barLabel}>Tasa de completado</Text>
            <Text style={styles.barLabel}>{completionRate}%</Text>
          </View>
          <View style={styles.barBg}>
            <View style={[styles.barFill, { width: `${parseFloat(completionRate)}%` }]} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111827" },
  section: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 20,
    marginBottom: 10,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: {
    backgroundColor: "#1F2937",
    borderRadius: 10,
    padding: 14,
    flex: 1,
    minWidth: "45%",
    borderLeftWidth: 3,
  },
  statVal: { fontSize: 26, fontWeight: "800" },
  statLabel: { color: "#9CA3AF", fontSize: 12, marginTop: 2 },
  statSub: { color: "#4B5563", fontSize: 11, marginTop: 1 },
  earningsCard: {
    backgroundColor: "#1F2937",
    borderRadius: 12,
    padding: 20,
    flexDirection: "row",
  },
  earningsVal: { color: "#F9FAFB", fontSize: 28, fontWeight: "800" },
  earningsLabel: { color: "#9CA3AF", fontSize: 13, marginTop: 4 },
  barContainer: {
    backgroundColor: "#1F2937",
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  },
  barLabel: { color: "#9CA3AF", fontSize: 13 },
  barBg: { height: 8, backgroundColor: "#374151", borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: "#16A34A", borderRadius: 4 },
});
