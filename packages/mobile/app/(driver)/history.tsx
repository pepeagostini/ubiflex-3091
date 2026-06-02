/**
 * history.tsx — Historial del conductor
 * Todos los pedidos completados/cancelados con filtros y stats
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, Modal, ScrollView, Pressable,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot, limit,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { Package, ShoppingBag, Car, X, ChevronRight, Star, TrendingUp, Clock } from "lucide-react-native";

type Tab = "all" | "packages" | "shopping";

interface OrderDoc {
  id: string;
  _type: "package" | "shopping";
  status: string;
  createdAt: any;
  acceptedAt?: any;
  deliveredAt?: any;
  fare?: number;
  // package
  packageDescription?: string;
  description?: string;
  recipientName?: string;
  mode?: string;
  // shopping
  storeAddress?: string;
  items?: string;
  // user info
  userId?: string;
  senderId?: string;
}

const STATUS_COLORS: Record<string, string> = {
  delivered: "#10B981", completed: "#10B981", cancelled: "#EF4444",
  in_transit: "#8B5CF6", accepted: "#F59E0B", picked_up: "#8B5CF6",
};
const STATUS_LABELS: Record<string, string> = {
  delivered: "Entregado", completed: "Completado", cancelled: "Cancelado",
  in_transit: "En tránsito", accepted: "Aceptado", picked_up: "Recogido",
  on_the_way: "En camino", shopping: "Comprando",
};

export default function DriverHistoryScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<OrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<OrderDoc | null>(null);

  useEffect(() => {
    if (!user) return;
    const allItems: OrderDoc[] = [];
    let pending = 2;
    const check = () => { if (--pending === 0) setLoading(false); };

    // Packages by driver
    const qPkgs = query(
      collection(db, COLLECTIONS.PACKAGES),
      where("driverId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(200)
    );
    const unsubPkgs = onSnapshot(qPkgs, snap => {
      const pkgs = snap.docs.map(d => ({ ...d.data(), id: d.id, _type: "package" as const } as OrderDoc));
      const others = allItems.filter(i => i._type !== "package");
      allItems.length = 0;
      allItems.push(...others, ...pkgs);
      updateSorted();
      check();
    });

    // Shopping by driver
    const qShop = query(
      collection(db, COLLECTIONS.SHOPPING_REQUESTS),
      where("driverId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(200)
    );
    const unsubShop = onSnapshot(qShop, snap => {
      const shops = snap.docs.map(d => ({ ...d.data(), id: d.id, _type: "shopping" as const } as OrderDoc));
      const others = allItems.filter(i => i._type !== "shopping");
      allItems.length = 0;
      allItems.push(...others, ...shops);
      updateSorted();
      check();
    });

    function updateSorted() {
      const sorted = [...allItems].sort((a, b) => {
        const ta = a.createdAt?.toDate?.() ?? new Date(a.createdAt ?? 0);
        const tb = b.createdAt?.toDate?.() ?? new Date(b.createdAt ?? 0);
        return tb.getTime() - ta.getTime();
      });
      setItems(sorted);
    }

    return () => { unsubPkgs(); unsubShop(); };
  }, [user]);

  const filtered = tab === "all" ? items : items.filter(i => i._type === tab as any);
  const completed = items.filter(i => i.status === "delivered" || i.status === "completed");
  const cancelled = items.filter(i => i.status === "cancelled");
  const totalEarned = items.reduce((a, b) => a + (b.fare ?? 0), 0);

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  const getTitle = (item: OrderDoc) => {
    if (item._type === "package") return item.packageDescription ?? item.description ?? "Paquete";
    return item.items ?? item.storeAddress ?? "Compra";
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Mi Historial</Text>
      </View>

      {/* Stats */}
      <View style={s.statsRow}>
        <View style={s.statCard}>
          <Text style={s.statNum}>{completed.length}</Text>
          <Text style={s.statLabel}>Completados</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.statNum}>{cancelled.length}</Text>
          <Text style={[s.statLabel, { color: "#EF4444" }]}>Cancelados</Text>
        </View>
        <View style={s.statCard}>
          <Text style={[s.statNum, { color: "#10B981" }]}>${totalEarned.toFixed(0)}</Text>
          <Text style={s.statLabel}>Total ganancias</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={s.tabs}>
        {([["all","Todo"], ["packages","Paquetes"], ["shopping","Compras"]] as [Tab, string][]).map(([t, label]) => (
          <TouchableOpacity key={t} style={[s.tabBtn, tab === t && s.tabBtnActive]} onPress={() => setTab(t)}>
            <Text style={[s.tabText, tab === t && s.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={i => `${i._type}-${i.id}`}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => {
            const Icon = item._type === "package" ? Package : ShoppingBag;
            const color = item._type === "package" ? "#3B82F6" : "#10B981";
            return (
              <TouchableOpacity style={s.card} onPress={() => setSelected(item)} activeOpacity={0.8}>
                <View style={[s.typeIcon, { backgroundColor: color + "22" }]}>
                  <Icon size={18} color={color} strokeWidth={2} />
                </View>
                <View style={s.cardBody}>
                  <Text style={s.cardTitle} numberOfLines={1}>{getTitle(item)}</Text>
                  <View style={s.cardMeta}>
                    <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
                      <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
                    </View>
                    {item.fare ? <Text style={s.fare}>${item.fare}</Text> : null}
                  </View>
                  <Text style={s.time}>{formatTime(item.createdAt)}</Text>
                </View>
                <ChevronRight size={16} color="#333" strokeWidth={2} />
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>Sin órdenes aún</Text>}
        />
      )}

      {/* Detail Modal */}
      {selected && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <Pressable style={s.overlay} onPress={() => setSelected(null)} />
          <View style={s.detailSheet}>
            <View style={s.detailHeader}>
              <Text style={s.detailTitle}>Detalle de orden</Text>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <X size={22} color="#888" strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.detailBody}>
              <View style={s.detailRow}>
                <Text style={s.detailLabel}>Tipo</Text>
                <Text style={s.detailValue}>{selected._type === "package" ? "Paquete" : "Compra"}</Text>
              </View>
              <View style={s.detailRow}>
                <Text style={s.detailLabel}>Estado</Text>
                <View style={[s.badge, { backgroundColor: STATUS_COLORS[selected.status] ?? "#555" }]}>
                  <Text style={s.badgeText}>{STATUS_LABELS[selected.status] ?? selected.status}</Text>
                </View>
              </View>
              <View style={s.detailRow}>
                <Text style={s.detailLabel}>Fecha</Text>
                <Text style={s.detailValue}>{formatTime(selected.createdAt)}</Text>
              </View>
              {selected.fare && (
                <View style={s.detailRow}>
                  <Text style={s.detailLabel}>Tarifa</Text>
                  <Text style={[s.detailValue, { color: "#10B981", fontWeight: "700" }]}>${selected.fare}</Text>
                </View>
              )}
              {selected._type === "package" && (
                <>
                  <View style={s.detailRow}>
                    <Text style={s.detailLabel}>Paquete</Text>
                    <Text style={s.detailValue}>{selected.packageDescription ?? selected.description ?? "—"}</Text>
                  </View>
                  {selected.recipientName && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Destinatario</Text>
                      <Text style={s.detailValue}>{selected.recipientName}</Text>
                    </View>
                  )}
                </>
              )}
              {selected._type === "shopping" && (
                <>
                  {selected.storeAddress && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Tienda</Text>
                      <Text style={s.detailValue}>{selected.storeAddress}</Text>
                    </View>
                  )}
                  {selected.items && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Items</Text>
                      <Text style={s.detailValue}>{selected.items}</Text>
                    </View>
                  )}
                </>
              )}
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 12 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  statsRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: "#141414", borderRadius: 12, padding: 12, alignItems: "center", borderWidth: 1, borderColor: "#222" },
  statNum: { fontSize: 20, fontWeight: "800", color: "#F97316" },
  statLabel: { fontSize: 10, color: "#666", marginTop: 2, textAlign: "center" },
  tabs: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginBottom: 4 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: "#141414", borderWidth: 1, borderColor: "#222" },
  tabBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  tabText: { color: "#666", fontSize: 12, fontWeight: "600" },
  tabTextActive: { color: "#000" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#141414", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#222" },
  typeIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: "#fff", fontSize: 14, fontWeight: "600" },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "600" },
  fare: { color: "#10B981", fontSize: 12, fontWeight: "700" },
  time: { color: "#444", fontSize: 11 },
  empty: { color: "#555", textAlign: "center", marginTop: 60, fontSize: 15 },
  overlay: { flex: 1, backgroundColor: "#00000077" },
  detailSheet: { backgroundColor: "#141414", borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: "#222", maxHeight: "70%" },
  detailHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 18, borderBottomWidth: 1, borderBottomColor: "#1e1e1e" },
  detailTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  detailBody: { padding: 20, gap: 16 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  detailLabel: { color: "#666", fontSize: 14 },
  detailValue: { color: "#fff", fontSize: 14, fontWeight: "500", maxWidth: "60%", textAlign: "right" },
});
