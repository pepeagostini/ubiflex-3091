/**
 * history.tsx — Historial completo del usuario
 * Muestra viajes, paquetes y compras pasadas con filtros y detalles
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
import { Car, Package, ShoppingBag, X, ChevronRight, Star, Clock, MapPin } from "lucide-react-native";

type Tab = "all" | "rides" | "packages" | "shopping";

interface HistoryItem {
  id: string;
  _type: "ride" | "package" | "shopping";
  status: string;
  createdAt: any;
  fare?: number;
  // ride
  origin?: string;
  destination?: string;
  // package
  mode?: string;
  description?: string;
  packageDescription?: string;
  recipientName?: string;
  deliveryAddress?: string;
  // shopping
  storeAddress?: string;
  items?: string;
  // common
  driverId?: string;
  rated?: boolean;
  ratingStars?: number;
}

const STATUS_COLORS: Record<string, string> = {
  delivered: "#10B981", completed: "#10B981", cancelled: "#EF4444",
  pending: "#F59E0B", accepted: "#3B82F6", in_transit: "#8B5CF6",
  shopping: "#3B82F6", on_the_way: "#8B5CF6", picked_up: "#8B5CF6",
};
const STATUS_LABELS: Record<string, string> = {
  delivered: "Entregado", completed: "Completado", cancelled: "Cancelado",
  pending: "Pendiente", accepted: "Aceptado", in_transit: "En tránsito",
  shopping: "Comprando", on_the_way: "En camino", picked_up: "Recogido",
  authorized: "Autorizado",
};

const TYPE_CONFIG = {
  ride: { icon: Car, color: "#F97316", label: "Viaje" },
  package: { icon: Package, color: "#3B82F6", label: "Paquete" },
  shopping: { icon: ShoppingBag, color: "#10B981", label: "Compra" },
};

export default function HistoryScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<HistoryItem | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const allItems: HistoryItem[] = [];
    let pending = 3;
    const check = () => { if (--pending === 0) { setLoading(false); } };

    // Rides
    const qRides = query(
      collection(db, COLLECTIONS.RIDES),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    const unsubRides = onSnapshot(qRides, snap => {
      const rides = snap.docs.map(d => ({ ...d.data(), id: d.id, _type: "ride" as const } as HistoryItem));
      const others = allItems.filter(i => i._type !== "ride");
      allItems.length = 0;
      allItems.push(...others, ...rides);
      updateSorted();
      check();
    });

    // Packages
    const qPkgs = query(
      collection(db, COLLECTIONS.PACKAGES),
      where("senderId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    const unsubPkgs = onSnapshot(qPkgs, snap => {
      const pkgs = snap.docs.map(d => ({ ...d.data(), id: d.id, _type: "package" as const } as HistoryItem));
      const others = allItems.filter(i => i._type !== "package");
      allItems.length = 0;
      allItems.push(...others, ...pkgs);
      updateSorted();
      check();
    });

    // Shopping
    const qShop = query(
      collection(db, COLLECTIONS.SHOPPING_REQUESTS),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    const unsubShop = onSnapshot(qShop, snap => {
      const shops = snap.docs.map(d => ({ ...d.data(), id: d.id, _type: "shopping" as const } as HistoryItem));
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

    return () => { unsubRides(); unsubPkgs(); unsubShop(); };
  }, [user]);

  const filtered = tab === "all" ? items : items.filter(i => i._type === tab as any);

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", {
      dateStyle: "short", timeStyle: "short",
    });
  };

  const getTitle = (item: HistoryItem) => {
    if (item._type === "ride") return `${item.origin ?? "—"} → ${item.destination ?? "—"}`;
    if (item._type === "package") return item.packageDescription ?? item.description ?? "Paquete";
    return item.items ?? item.storeAddress ?? "Compra";
  };

  const totalSpent = items
    .filter(i => ["delivered", "completed"].includes(i.status) && i.fare)
    .reduce((a, b) => a + (b.fare ?? 0), 0);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Mi Historial</Text>
      </View>

      {/* Stats bar */}
      <View style={s.statsRow}>
        <View style={s.statCard}>
          <Text style={s.statNum}>{items.filter(i => ["delivered","completed"].includes(i.status)).length}</Text>
          <Text style={s.statLabel}>Completados</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.statNum}>{items.length}</Text>
          <Text style={s.statLabel}>Total pedidos</Text>
        </View>
        <View style={s.statCard}>
          <Text style={[s.statNum, { color: "#10B981" }]}>${totalSpent.toFixed(0)}</Text>
          <Text style={s.statLabel}>Total gastado</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={s.tabs}>
        {(["all","rides","packages","shopping"] as Tab[]).map(t => (
          <TouchableOpacity key={t} style={[s.tabBtn, tab === t && s.tabBtnActive]} onPress={() => setTab(t)}>
            <Text style={[s.tabText, tab === t && s.tabTextActive]}>
              {t === "all" ? "Todo" : t === "rides" ? "Viajes" : t === "packages" ? "Paquetes" : "Compras"}
            </Text>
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
            const cfg = TYPE_CONFIG[item._type];
            const Icon = cfg.icon;
            return (
              <TouchableOpacity style={s.card} onPress={() => setSelected(item)} activeOpacity={0.8}>
                <View style={[s.typeIcon, { backgroundColor: cfg.color + "22" }]}>
                  <Icon size={18} color={cfg.color} strokeWidth={2} />
                </View>
                <View style={s.cardBody}>
                  <Text style={s.cardTitle} numberOfLines={1}>{getTitle(item)}</Text>
                  <View style={s.cardMeta}>
                    <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
                      <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
                    </View>
                    {item.fare && <Text style={s.fare}>${item.fare}</Text>}
                  </View>
                  <Text style={s.time}>{formatTime(item.createdAt)}</Text>
                </View>
                {item.rated && (
                  <View style={s.ratedBadge}>
                    <Star size={12} color="#F97316" fill="#F97316" strokeWidth={1.5} />
                    <Text style={s.ratedNum}>{item.ratingStars}</Text>
                  </View>
                )}
                <ChevronRight size={16} color="#333" strokeWidth={2} />
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>Sin historial aún</Text>}
        />
      )}

      {/* Detail Modal */}
      {selected && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <Pressable style={s.overlay} onPress={() => setSelected(null)} />
          <View style={s.detailSheet}>
            <View style={s.detailHeader}>
              <Text style={s.detailTitle}>Detalle</Text>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <X size={22} color="#888" strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.detailBody}>
              {/* Type + Status */}
              <View style={s.detailRow}>
                <Text style={s.detailLabel}>Tipo</Text>
                <View style={[s.typeTag, { backgroundColor: TYPE_CONFIG[selected._type].color + "22" }]}>
                  <Text style={{ color: TYPE_CONFIG[selected._type].color, fontWeight: "700", fontSize: 13 }}>
                    {TYPE_CONFIG[selected._type].label}
                  </Text>
                </View>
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
                  <Text style={s.detailLabel}>Costo</Text>
                  <Text style={[s.detailValue, { color: "#10B981", fontWeight: "700" }]}>${selected.fare}</Text>
                </View>
              )}
              {/* Ride specific */}
              {selected._type === "ride" && (
                <>
                  {selected.origin && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Origen</Text>
                      <Text style={s.detailValue}>{selected.origin}</Text>
                    </View>
                  )}
                  {selected.destination && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Destino</Text>
                      <Text style={s.detailValue}>{selected.destination}</Text>
                    </View>
                  )}
                </>
              )}
              {/* Package specific */}
              {selected._type === "package" && (
                <>
                  <View style={s.detailRow}>
                    <Text style={s.detailLabel}>Descripción</Text>
                    <Text style={s.detailValue}>{selected.packageDescription ?? selected.description ?? "—"}</Text>
                  </View>
                  {selected.recipientName && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Destinatario</Text>
                      <Text style={s.detailValue}>{selected.recipientName}</Text>
                    </View>
                  )}
                  {selected.deliveryAddress && (
                    <View style={s.detailRow}>
                      <Text style={s.detailLabel}>Dirección</Text>
                      <Text style={s.detailValue}>{selected.deliveryAddress}</Text>
                    </View>
                  )}
                </>
              )}
              {/* Shopping specific */}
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
              {/* Rating */}
              {selected.rated && (
                <View style={s.detailRow}>
                  <Text style={s.detailLabel}>Calificación</Text>
                  <View style={{ flexDirection: "row", gap: 3 }}>
                    {[1,2,3,4,5].map(n => (
                      <Star key={n} size={16}
                        color={n <= (selected.ratingStars ?? 0) ? "#F97316" : "#333"}
                        fill={n <= (selected.ratingStars ?? 0) ? "#F97316" : "transparent"}
                        strokeWidth={1.5} />
                    ))}
                  </View>
                </View>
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
  statNum: { fontSize: 22, fontWeight: "800", color: "#F97316" },
  statLabel: { fontSize: 10, color: "#666", marginTop: 2, textAlign: "center" },
  tabs: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginBottom: 4 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: "#141414", borderWidth: 1, borderColor: "#222" },
  tabBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  tabText: { color: "#666", fontSize: 12, fontWeight: "600" },
  tabTextActive: { color: "#000" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#141414", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "#222" },
  typeIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: "#fff", fontSize: 14, fontWeight: "600" },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "600" },
  fare: { color: "#10B981", fontSize: 12, fontWeight: "700" },
  time: { color: "#444", fontSize: 11 },
  ratedBadge: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#F9731611", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 3 },
  ratedNum: { color: "#F97316", fontSize: 11, fontWeight: "700" },
  empty: { color: "#555", textAlign: "center", marginTop: 60, fontSize: 15 },
  overlay: { flex: 1, backgroundColor: "#00000077" },
  detailSheet: { backgroundColor: "#141414", borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: "#222", maxHeight: "75%" },
  detailHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 18, borderBottomWidth: 1, borderBottomColor: "#1e1e1e" },
  detailTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  detailBody: { padding: 20, gap: 16 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  detailLabel: { color: "#666", fontSize: 14 },
  detailValue: { color: "#fff", fontSize: 14, fontWeight: "500", maxWidth: "60%", textAlign: "right" },
  typeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
});
