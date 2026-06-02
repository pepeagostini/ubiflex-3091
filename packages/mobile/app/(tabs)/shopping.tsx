/**
 * shopping.tsx — Compras (usuario)
 * - Selector de ruta origen→destino con tarifa automática del admin
 * - La tienda puede estar en otra ciudad — la ruta define el costo base
 * - Conductor/admin puede ajustar precio si no hay tarifa definida
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  FlatList, ActivityIndicator, Modal, ScrollView,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot,
  addDoc, serverTimestamp, doc, getDoc,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
  Plus, X, ShoppingBag, Truck, MessageCircle, Star,
  MapPin, ChevronDown, DollarSign,
} from "lucide-react-native";
import OrderChat from "../../components/OrderChat";

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  baseFare?: number;
  fareShopping?: number;
  isActive: boolean;
}

interface ShoppingRequest {
  id: string;
  storeAddress: string;
  storeCity?: string;
  items: string;
  deliveryAddress: string;
  status: string;
  totalAmount?: number;
  fare?: number;
  routeId?: string;
  originName?: string;
  destinationName?: string;
  driverId?: string;
  rated?: boolean;
  ratingStars?: number;
  createdAt: any;
}

interface DriverInfo {
  name?: string;
  phone?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "#F59E0B", accepted: "#F59E0B", shopping: "#3B82F6",
  on_the_way: "#8B5CF6", delivered: "#10B981", cancelled: "#EF4444",
};
const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente", accepted: "Aceptado", shopping: "Comprando",
  on_the_way: "En camino", delivered: "Entregado", cancelled: "Cancelado",
};

/** Tarifa efectiva para compras */
function getRouteFare(route: Route): number | null {
  if (route.fareShopping != null) return route.fareShopping;
  if (route.baseFare != null) return route.baseFare;
  return null;
}

export default function ShoppingScreen() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<ShoppingRequest[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({ storeAddress: "", items: "", deliveryAddress: "" });
  const [driverInfos, setDriverInfos] = useState<Record<string, DriverInfo>>({});
  const [chatOrder, setChatOrder] = useState<ShoppingRequest | null>(null);

  // Route selector
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [routeSearch, setRouteSearch] = useState("");

  // Load active routes
  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.ROUTES), where("isActive", "==", true));
    return onSnapshot(q, snap => {
      setRoutes(snap.docs.map(d => ({ ...d.data(), id: d.id } as Route)));
    });
  }, []);

  // Load shopping requests
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, COLLECTIONS.SHOPPING_REQUESTS),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      const docs = snap.docs.map(d => ({ ...d.data(), id: d.id } as ShoppingRequest));
      setRequests(docs);
      setLoading(false);
      docs.forEach(r => {
        if (r.driverId && !driverInfos[r.driverId]) {
          getDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, r.driverId)).then(dp => {
            if (dp.exists()) {
              const data = dp.data();
              setDriverInfos(p => ({
                ...p,
                [r.driverId!]: {
                  name: data.fullName ?? data.name,
                  phone: data.phone,
                  vehiclePlate: data.vehiclePlate ?? data.plate,
                  vehicleModel: data.vehicleModel ?? data.model,
                }
              }));
            }
          }).catch(() => {});
        }
      });
    }, (e) => { console.error("[shopping] snapshot:", e); setLoading(false); });
  }, [user]);

  const computedFare = selectedRoute ? getRouteFare(selectedRoute) : null;

  const submit = async () => {
    const { storeAddress, items, deliveryAddress } = form;
    if (!storeAddress || !items || !deliveryAddress) {
      setError("Completa todos los campos"); return;
    }
    setError(null); setSending(true);
    try {
      await addDoc(collection(db, COLLECTIONS.SHOPPING_REQUESTS), {
        userId: user!.uid,
        storeAddress,
        items,
        deliveryAddress,
        routeId: selectedRoute?.id ?? null,
        originName: selectedRoute?.originName ?? null,
        destinationName: selectedRoute?.destinationName ?? null,
        fare: computedFare ?? null,
        status: "pending",
        createdAt: serverTimestamp(),
      });
      setForm({ storeAddress: "", items: "", deliveryAddress: "" });
      setSelectedRoute(null);
      setShowForm(false);
    } catch (e: any) {
      setError(`Error: ${e?.message ?? e?.code ?? "desconocido"}`);
    } finally { setSending(false); }
  };

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  const filteredRoutes = routeSearch
    ? routes.filter(r =>
        r.originName.toLowerCase().includes(routeSearch.toLowerCase()) ||
        r.destinationName.toLowerCase().includes(routeSearch.toLowerCase())
      )
    : routes;

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Mis Compras</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => { setShowForm(!showForm); setError(null); }}>
          {showForm ? <X size={20} color="#000" strokeWidth={2.5} /> : <Plus size={20} color="#000" strokeWidth={2.5} />}
        </TouchableOpacity>
      </View>

      {showForm && (
        <ScrollView style={s.formScroll} contentContainerStyle={s.form}>

          {/* Route selector */}
          <Text style={s.sectionTitle}>¿Desde dónde traerán la compra?</Text>
          <Text style={s.hint}>La tarifa se calcula según la ruta que selecciones.</Text>
          <TouchableOpacity style={s.routeSelector} onPress={() => setShowRoutePicker(true)}>
            {selectedRoute ? (
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <MapPin size={13} color="#10B981" strokeWidth={2} />
                  <Text style={s.routeSelectorText}>
                    {selectedRoute.originName} → {selectedRoute.destinationName}
                  </Text>
                </View>
                {computedFare != null && (
                  <Text style={s.routeSelectorFare}>Tarifa: ${computedFare.toFixed(2)}</Text>
                )}
              </View>
            ) : (
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                <MapPin size={13} color="#555" strokeWidth={2} />
                <Text style={s.routeSelectorPlaceholder}>
                  {routes.length === 0 ? "No hay rutas disponibles" : "Seleccionar ruta (opcional)"}
                </Text>
              </View>
            )}
            <ChevronDown size={16} color="#555" strokeWidth={2} />
          </TouchableOpacity>

          {/* Fare preview */}
          {computedFare != null && (
            <View style={s.farePreview}>
              <DollarSign size={16} color="#10B981" strokeWidth={2} />
              <Text style={s.farePreviewLabel}>Costo del servicio</Text>
              <Text style={s.farePreviewValue}>${computedFare.toFixed(2)}</Text>
            </View>
          )}
          {selectedRoute && computedFare == null && (
            <View style={s.noFareNote}>
              <Text style={s.noFareText}>⚠️ Sin tarifa fija — el conductor o admin asignará el precio</Text>
            </View>
          )}

          {/* Store & items */}
          <Text style={s.sectionTitle}>Detalles del pedido</Text>
          <TextInput
            style={s.input}
            placeholder="Dirección de la tienda"
            placeholderTextColor="#555"
            value={form.storeAddress}
            onChangeText={v => setForm(p => ({ ...p, storeAddress: v }))}
          />
          <TextInput
            style={[s.input, { height: 80, textAlignVertical: "top" }]}
            placeholder="Lista de artículos (ej: 2 leches, 1 pan...)"
            placeholderTextColor="#555"
            multiline
            value={form.items}
            onChangeText={v => setForm(p => ({ ...p, items: v }))}
          />
          <TextInput
            style={s.input}
            placeholder="Dirección de entrega"
            placeholderTextColor="#555"
            value={form.deliveryAddress}
            onChangeText={v => setForm(p => ({ ...p, deliveryAddress: v }))}
          />

          {error && <Text style={s.errorText}>{error}</Text>}
          <TouchableOpacity style={s.btn} onPress={submit} disabled={sending}>
            {sending ? <ActivityIndicator color="#000" /> : <Text style={s.btnText}>Solicitar Compra</Text>}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Route picker modal */}
      <Modal visible={showRoutePicker} animationType="slide" presentationStyle="pageSheet">
        <View style={s.pickerModal}>
          <View style={s.pickerHeader}>
            <Text style={s.pickerTitle}>Seleccionar ruta</Text>
            <TouchableOpacity onPress={() => setShowRoutePicker(false)}>
              <X size={22} color="#888" strokeWidth={2} />
            </TouchableOpacity>
          </View>
          <TextInput
            style={s.pickerSearch}
            placeholder="Buscar ciudad..."
            placeholderTextColor="#555"
            value={routeSearch}
            onChangeText={setRouteSearch}
          />
          <TouchableOpacity style={s.routeOption} onPress={() => { setSelectedRoute(null); setShowRoutePicker(false); }}>
            <Text style={[s.routeOptionText, { color: "#666" }]}>Sin ruta específica</Text>
          </TouchableOpacity>
          <ScrollView>
            {filteredRoutes.map(r => {
              const fare = getRouteFare(r);
              return (
                <TouchableOpacity
                  key={r.id}
                  style={[s.routeOption, selectedRoute?.id === r.id && s.routeOptionActive]}
                  onPress={() => { setSelectedRoute(r); setShowRoutePicker(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <MapPin size={14} color="#10B981" strokeWidth={2} />
                      <Text style={s.routeOptionText}>{r.originName}</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, marginLeft: 2 }}>
                      <Text style={s.routeArrow}>↓</Text>
                      <MapPin size={14} color="#F97316" strokeWidth={2} />
                      <Text style={s.routeOptionDest}>{r.destinationName}</Text>
                    </View>
                  </View>
                  {fare != null ? (
                    <Text style={s.routeOptionFare}>${fare.toFixed(2)}</Text>
                  ) : (
                    <Text style={s.routeOptionNoFare}>A definir</Text>
                  )}
                </TouchableOpacity>
              );
            })}
            {filteredRoutes.length === 0 && (
              <Text style={s.noRoutes}>No se encontraron rutas</Text>
            )}
          </ScrollView>
        </View>
      </Modal>

      {loading ? <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} /> : (
        <FlatList
          data={requests}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => {
            const driver = item.driverId ? driverInfos[item.driverId] : null;
            const isActive = ["accepted", "shopping", "on_the_way"].includes(item.status);
            const isDelivered = item.status === "delivered";
            const showChat = isActive || isDelivered;

            return (
              <View style={s.card}>
                <View style={s.cardRow}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 }}>
                      <ShoppingBag size={14} color="#10B981" strokeWidth={2} />
                      <Text style={s.store}>{item.storeAddress}</Text>
                    </View>

                    {/* Route info */}
                    {item.originName && item.destinationName && (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 2 }}>
                        <MapPin size={11} color="#10B981" strokeWidth={2} />
                        <Text style={s.routeInfoText}>{item.originName} → {item.destinationName}</Text>
                      </View>
                    )}

                    <Text style={s.items} numberOfLines={2}>{item.items}</Text>
                    <Text style={s.dest}>Entrega: {item.deliveryAddress}</Text>
                    <Text style={s.time}>{formatTime(item.createdAt)}</Text>
                  </View>
                  <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
                    <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
                  </View>
                </View>

                {/* Fare */}
                {item.fare != null ? (
                  <View style={s.fareRow}>
                    <DollarSign size={13} color="#10B981" strokeWidth={2} />
                    <Text style={s.fareText}>Tarifa: ${item.fare.toFixed(2)}</Text>
                    {item.totalAmount != null && item.totalAmount !== item.fare && (
                      <Text style={s.totalText}> + ${(item.totalAmount - item.fare).toFixed(2)} compra</Text>
                    )}
                  </View>
                ) : item.totalAmount != null ? (
                  <Text style={s.totalAmount}>Total: ${item.totalAmount.toFixed(2)}</Text>
                ) : (
                  <Text style={s.pendingFare}>Tarifa: pendiente de asignación</Text>
                )}

                {/* Driver info */}
                {isActive && driver && (
                  <View style={s.driverBox}>
                    <View style={s.driverRow}>
                      <Truck size={13} color="#F97316" strokeWidth={2} />
                      <Text style={s.driverLabel}>Conductor asignado</Text>
                    </View>
                    {driver.name && <Text style={s.driverInfo}>👤 {driver.name}</Text>}
                    {driver.phone && <Text style={s.driverInfo}>📱 {driver.phone}</Text>}
                    {driver.vehicleModel && <Text style={s.driverInfo}>🚗 {driver.vehicleModel}</Text>}
                    {driver.vehiclePlate && <Text style={s.driverInfo}>🔖 {driver.vehiclePlate}</Text>}
                  </View>
                )}

                {isDelivered && item.rated && (
                  <View style={s.ratedRow}>
                    {[1,2,3,4,5].map(n => (
                      <Star key={n} size={14}
                        color={n <= (item.ratingStars ?? 0) ? "#F97316" : "#333"}
                        fill={n <= (item.ratingStars ?? 0) ? "#F97316" : "transparent"}
                        strokeWidth={1.5} />
                    ))}
                    <Text style={s.ratedText}>Calificado</Text>
                  </View>
                )}

                {showChat && (
                  <TouchableOpacity style={[s.chatBtn, isDelivered && !item.rated && s.chatBtnRate]} onPress={() => setChatOrder(item)}>
                    {isDelivered && !item.rated ? (
                      <>
                        <Star size={15} color="#F97316" fill="#F97316" strokeWidth={1.5} />
                        <Text style={[s.chatBtnText, { color: "#F97316" }]}>Calificar conductor</Text>
                      </>
                    ) : (
                      <>
                        <MessageCircle size={15} color="#F97316" strokeWidth={2} />
                        <Text style={s.chatBtnText}>Chat con conductor</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>No tienes solicitudes aún</Text>}
        />
      )}

      {chatOrder && (
        <OrderChat
          orderId={chatOrder.id}
          orderType="shopping"
          orderLabel={`Compra · ${chatOrder.storeAddress}`}
          driverId={chatOrder.driverId}
          status={chatOrder.status}
          onClose={() => setChatOrder(null)}
          onRated={() => setChatOrder(null)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 56 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  addBtn: { backgroundColor: "#F97316", borderRadius: 20, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  formScroll: { maxHeight: 580 },
  form: { margin: 16, padding: 16, backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#222", gap: 10 },
  sectionTitle: { color: "#fff", fontWeight: "700", fontSize: 14, marginTop: 4 },
  hint: { color: "#666", fontSize: 12, lineHeight: 18, marginTop: -4 },
  input: { backgroundColor: "#0A0A0A", color: "#fff", borderRadius: 10, padding: 14, fontSize: 14, borderWidth: 1, borderColor: "#333" },
  // Route selector
  routeSelector: { flexDirection: "row", alignItems: "center", backgroundColor: "#0A0A0A", borderRadius: 10, padding: 14, borderWidth: 1, borderColor: "#333", gap: 8 },
  routeSelectorText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  routeSelectorFare: { color: "#10B981", fontSize: 12, fontWeight: "700", marginTop: 2 },
  routeSelectorPlaceholder: { color: "#555", fontSize: 14 },
  farePreview: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#10B98115", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#10B98133" },
  farePreviewLabel: { flex: 1, color: "#aaa", fontSize: 13 },
  farePreviewValue: { color: "#10B981", fontWeight: "800", fontSize: 16 },
  noFareNote: { backgroundColor: "#F59E0B11", borderRadius: 8, padding: 10, borderWidth: 1, borderColor: "#F59E0B33" },
  noFareText: { color: "#F59E0B", fontSize: 12 },
  errorText: { color: "#EF4444", fontSize: 13, textAlign: "center" },
  btn: { backgroundColor: "#F97316", borderRadius: 10, padding: 14, alignItems: "center" },
  btnText: { color: "#000", fontWeight: "700" },
  // Route picker modal
  pickerModal: { flex: 1, backgroundColor: "#0A0A0A" },
  pickerHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#222" },
  pickerTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  pickerSearch: { margin: 16, backgroundColor: "#141414", borderRadius: 10, padding: 14, color: "#fff", fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A" },
  routeOption: { flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: "#141414", gap: 12 },
  routeOptionActive: { backgroundColor: "#10B98111" },
  routeOptionText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  routeOptionDest: { color: "#aaa", fontSize: 14 },
  routeArrow: { color: "#555", fontSize: 14, marginLeft: 2 },
  routeOptionFare: { color: "#10B981", fontWeight: "800", fontSize: 16 },
  routeOptionNoFare: { color: "#F59E0B", fontSize: 12, fontWeight: "600" },
  noRoutes: { textAlign: "center", color: "#555", marginTop: 40, fontSize: 14 },
  // Cards
  card: { backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222", gap: 6 },
  cardRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  store: { color: "#fff", fontWeight: "600", fontSize: 14, flex: 1 },
  routeInfoText: { color: "#888", fontSize: 11 },
  items: { color: "#888", fontSize: 13 },
  dest: { color: "#666", fontSize: 12 },
  time: { color: "#555", fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: "flex-start" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  fareRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  fareText: { color: "#10B981", fontSize: 13, fontWeight: "700" },
  totalText: { color: "#888", fontSize: 12 },
  totalAmount: { color: "#10B981", fontWeight: "600", fontSize: 13 },
  pendingFare: { color: "#555", fontSize: 12, fontStyle: "italic" },
  empty: { color: "#555", textAlign: "center", marginTop: 40 },
  driverBox: { padding: 10, backgroundColor: "#0D0D0D", borderRadius: 10, borderWidth: 1, borderColor: "#F9731633", gap: 3 },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  driverLabel: { color: "#F97316", fontSize: 11, fontWeight: "700" },
  driverInfo: { color: "#bbb", fontSize: 13 },
  chatBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderWidth: 1, borderColor: "#F97316", borderRadius: 10, paddingVertical: 9 },
  chatBtnRate: { backgroundColor: "#F9731611" },
  chatBtnText: { color: "#F97316", fontWeight: "700", fontSize: 13 },
  ratedRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  ratedText: { color: "#555", fontSize: 11, marginLeft: 4 },
});
