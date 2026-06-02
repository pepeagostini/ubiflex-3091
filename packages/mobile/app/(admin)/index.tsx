import { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { collection, query, where, getCountFromServer, onSnapshot, orderBy, limit } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { Users, Car, Package, TrendingUp, Map, Settings, Bell, LogOut, Palette } from "lucide-react-native";

export default function AdminDashboard() {
  const { profile, logout } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState({ users: 0, drivers: 0, rides: 0, activeRides: 0, packages: 0 });
  const [recentRides, setRecentRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function loadStats() {
    try {
      const [usersSnap, driversSnap, ridesSnap, activeSnap, pkgSnap] = await Promise.all([
        getCountFromServer(collection(db, COLLECTIONS.USERS)),
        getCountFromServer(collection(db, COLLECTIONS.DRIVER_PROFILES)),
        getCountFromServer(collection(db, COLLECTIONS.RIDES)),
        getCountFromServer(query(collection(db, COLLECTIONS.RIDES), where("status", "in", ["pending","accepted","in_progress"]))),
        getCountFromServer(collection(db, COLLECTIONS.PACKAGES)),
      ]);
      setStats({
        users: usersSnap.data().count,
        drivers: driversSnap.data().count,
        rides: ridesSnap.data().count,
        activeRides: activeSnap.data().count,
        packages: pkgSnap.data().count,
      });
    } catch (e) {
      console.warn("Stats error", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadStats();
    // Recent rides live
    const q = query(collection(db, COLLECTIONS.RIDES), orderBy("createdAt", "desc"), limit(5));
    const unsub = onSnapshot(q, snap => {
      setRecentRides(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return unsub;
  }, []);

  const STATUS_COLOR: Record<string, string> = {
    pending: "#F97316", accepted: "#3B82F6", in_progress: "#10B981",
    completed: "#6B7280", cancelled: "#EF4444",
  };

  const menuItems = [
    { icon: Users,      label: "Usuarios",      sub: `${stats.users} registrados`,   route: "/(admin)/users",    color: "#3B82F6" },
    { icon: Car,        label: "Conductores",   sub: `${stats.drivers} registrados`, route: "/(admin)/drivers",  color: "#F97316" },
    { icon: Package,    label: "Viajes",        sub: `${stats.rides} total`,         route: "/(admin)/rides",    color: "#10B981" },
    { icon: TrendingUp, label: "Estadísticas",  sub: "Ver reportes",                 route: "/(admin)/stats",    color: "#A855F7" },
    { icon: Map,        label: "Rutas",         sub: "Ciudades y coords",            route: "/(admin)/routes",   color: "#06B6D4" },
    { icon: Settings,   label: "Configuración", sub: "Ajustes del sistema",          route: "/(admin)/settings",   color: "#6B7280" },
    { icon: Palette,    label: "Apariencia",    sub: "Colores, logo, tipografía",    route: "/(admin)/appearance", color: "#EC4899" },
  ];

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadStats(); }} tintColor="#F97316" />}
    >
      {/* Header */}
      <View style={s.header}>
        <View>
          <Text style={s.greeting}>Panel Admin</Text>
          <Text style={s.sub}>Bienvenido, {profile?.name?.split(" ")[0]}</Text>
        </View>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{profile?.name?.[0]?.toUpperCase() ?? "A"}</Text>
        </View>
      </View>

      {/* Stats row */}
      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginVertical: 24 }} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.statsScroll} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
          {[
            { label: "Usuarios",       value: stats.users,       color: "#3B82F6" },
            { label: "Conductores",    value: stats.drivers,     color: "#F97316" },
            { label: "Total viajes",   value: stats.rides,       color: "#10B981" },
            { label: "Viajes activos", value: stats.activeRides, color: "#EF4444" },
            { label: "Paquetes",       value: stats.packages,    color: "#A855F7" },
          ].map(s2 => (
            <View key={s2.label} style={[s.statCard, { borderColor: s2.color + "44" }]}>
              <Text style={[s.statValue, { color: s2.color }]}>{s2.value}</Text>
              <Text style={s.statLabel}>{s2.label}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Menu grid */}
      <Text style={s.sectionTitle}>Gestión</Text>
      <View style={s.grid}>
        {menuItems.map(item => {
          const Icon = item.icon;
          return (
            <TouchableOpacity key={item.label} style={s.menuCard} onPress={() => router.push(item.route as any)}>
              <View style={[s.iconWrap, { backgroundColor: item.color + "22" }]}>
                <Icon size={26} color={item.color} strokeWidth={1.8} />
              </View>
              <Text style={s.menuLabel}>{item.label}</Text>
              <Text style={s.menuSub}>{item.sub}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Recent rides */}
      <Text style={s.sectionTitle}>Viajes recientes</Text>
      <View style={s.card}>
        {recentRides.length === 0 ? (
          <Text style={s.empty}>Sin viajes aún</Text>
        ) : recentRides.map(ride => (
          <View key={ride.id} style={s.rideRow}>
            <View style={[s.dot, { backgroundColor: STATUS_COLOR[ride.status] || "#888" }]} />
            <View style={{ flex: 1 }}>
              <Text style={s.rideOrigin} numberOfLines={1}>{ride.origin?.address || "Origen"}</Text>
              <Text style={s.rideDest} numberOfLines={1}>→ {ride.destination?.address || "Destino"}</Text>
            </View>
            <Text style={[s.rideBadge, { color: STATUS_COLOR[ride.status] || "#888" }]}>{ride.status}</Text>
          </View>
        ))}
      </View>

      {/* Logout */}
      <TouchableOpacity style={s.logoutBtn} onPress={logout}>
        <LogOut size={16} color="#EF4444" strokeWidth={2} />
        <Text style={s.logoutText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
  greeting: { fontSize: 22, fontWeight: "800", color: "#fff" },
  sub: { fontSize: 13, color: "#888", marginTop: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#000", fontWeight: "700", fontSize: 18 },
  statsScroll: { marginBottom: 8 },
  statCard: { backgroundColor: "#141414", borderRadius: 16, borderWidth: 1, padding: 16, alignItems: "center", minWidth: 110 },
  statValue: { fontSize: 28, fontWeight: "800" },
  statLabel: { color: "#888", fontSize: 12, marginTop: 4, textAlign: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#fff", marginHorizontal: 20, marginTop: 20, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 20 },
  menuCard: { width: "47%", backgroundColor: "#141414", borderRadius: 16, borderWidth: 1, borderColor: "#2A2A2A", padding: 16 },
  iconWrap: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  menuLabel: { color: "#fff", fontWeight: "700", fontSize: 14 },
  menuSub: { color: "#666", fontSize: 11, marginTop: 3 },
  card: { backgroundColor: "#141414", borderRadius: 16, borderWidth: 1, borderColor: "#2A2A2A", marginHorizontal: 20 },
  empty: { color: "#555", textAlign: "center", padding: 20, fontSize: 13 },
  rideRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#1F1F1F" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rideOrigin: { color: "#fff", fontSize: 13, fontWeight: "600" },
  rideDest: { color: "#888", fontSize: 11, marginTop: 1 },
  rideBadge: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginHorizontal: 20, marginTop: 28, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#EF444430", backgroundColor: "#EF444410" },
  logoutText: { color: "#EF4444", fontSize: 14, fontWeight: "600" },
});
