import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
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
  orderBy,
  where,
  limit,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";

const STATUS_FILTERS = ["all", "pending", "accepted", "in_progress", "completed", "cancelled"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

const STATUS_COLORS: Record<string, string> = {
  pending: "#D97706",
  accepted: "#2563EB",
  in_progress: "#7C3AED",
  completed: "#16A34A",
  cancelled: "#DC2626",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  in_progress: "En curso",
  completed: "Completado",
  cancelled: "Cancelado",
};

interface Ride {
  id: string;
  userId?: string;
  driverId?: string;
  status?: string;
  fare?: number;
  createdAt?: any;
  origin?: { address?: string };
  destination?: { address?: string };
  type?: string;
}

async function fetchRides(status: StatusFilter): Promise<Ride[]> {
  const col = collection(db, COLLECTIONS.RIDES);
  const constraints: any[] = [orderBy("createdAt", "desc"), limit(100)];
  if (status !== "all") constraints.push(where("status", "==", status));
  const snap = await getDocs(query(col, ...constraints));
  return snap.docs.map((d) => ({ ...(d.data() as Ride), id: d.id }));
}

function formatDate(val: any) {
  if (!val) return "—";
  const d = val.toDate ? val.toDate() : new Date(val);
  return d.toLocaleDateString("es-VE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function AdminRidesScreen() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const { data: rides = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["admin-rides", statusFilter],
    queryFn: () => fetchRides(statusFilter),
  });

  const filtered = rides.filter(
    (r) =>
      (r.userId || "").includes(search) ||
      (r.driverId || "").includes(search) ||
      (r.origin?.address || "").toLowerCase().includes(search.toLowerCase()) ||
      (r.destination?.address || "").toLowerCase().includes(search.toLowerCase())
  );

  const renderRide = ({ item: r }: { item: Ride }) => {
    const color = STATUS_COLORS[r.status || ""] ?? "#6B7280";
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.rideId}>#{r.id.slice(-6).toUpperCase()}</Text>
          <View style={[styles.statusBadge, { backgroundColor: color + "33" }]}>
            <Text style={[styles.statusText, { color }]}>
              {STATUS_LABELS[r.status || ""] ?? r.status}
            </Text>
          </View>
        </View>
        <View style={styles.route}>
          <View style={styles.routeDot} />
          <Text style={styles.routeText} numberOfLines={1}>
            {r.origin?.address || "Origen desconocido"}
          </Text>
        </View>
        <View style={styles.route}>
          <View style={[styles.routeDot, { backgroundColor: "#DC2626" }]} />
          <Text style={styles.routeText} numberOfLines={1}>
            {r.destination?.address || "Destino desconocido"}
          </Text>
        </View>
        <View style={styles.cardFooter}>
          <Text style={styles.footerText}>
            {r.fare != null ? `$${r.fare.toFixed(2)}` : "—"}
          </Text>
          <Text style={styles.footerText}>{formatDate(r.createdAt)}</Text>
        </View>
        {r.userId && (
          <Text style={styles.ids}>
            Usuario: {r.userId.slice(0, 10)}…{r.driverId ? `  ·  Conductor: ${r.driverId.slice(0, 10)}…` : ""}
          </Text>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.search}
          placeholder="Buscar por ID, dirección..."
          placeholderTextColor="#9CA3AF"
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <View style={styles.filtersRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={STATUS_FILTERS}
          keyExtractor={(s) => s}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          renderItem={({ item: s }) => (
            <TouchableOpacity
              style={[styles.filterChip, statusFilter === s && styles.filterChipActive]}
              onPress={() => setStatusFilter(s)}
            >
              <Text style={[styles.filterText, statusFilter === s && styles.filterTextActive]}>
                {s === "all" ? "Todos" : STATUS_LABELS[s] ?? s}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>
      {isLoading ? (
        <ActivityIndicator color="#6366F1" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(r) => r.id}
          renderItem={renderRide}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#6366F1" />}
          ListEmptyComponent={
            <Text style={{ textAlign: "center", color: "#9CA3AF", marginTop: 40 }}>
              No hay viajes
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111827" },
  searchRow: { padding: 16, paddingBottom: 8 },
  search: {
    backgroundColor: "#1F2937",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: "#F9FAFB",
    fontSize: 14,
  },
  filtersRow: { paddingVertical: 8 },
  filterChip: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: "#1F2937",
  },
  filterChipActive: { backgroundColor: "#6366F1" },
  filterText: { color: "#9CA3AF", fontSize: 13 },
  filterTextActive: { color: "#fff", fontWeight: "600" },
  card: {
    backgroundColor: "#1F2937",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  rideId: { color: "#F9FAFB", fontWeight: "700", fontSize: 14 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 12, fontWeight: "600" },
  route: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  routeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#16A34A" },
  routeText: { color: "#D1D5DB", fontSize: 13, flex: 1 },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#374151",
  },
  footerText: { color: "#9CA3AF", fontSize: 12 },
  ids: { color: "#4B5563", fontSize: 11, marginTop: 6 },
});
