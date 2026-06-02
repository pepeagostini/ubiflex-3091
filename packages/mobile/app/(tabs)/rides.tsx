/**
 * rides.tsx — Viajes para el pasajero
 * - Rutas cargadas desde Firestore (colección "routes" creada por el admin)
 * - Se filtran por proximidad a la ubicación del usuario (origen más cercano)
 * - Muestra info del conductor al ser aceptado el viaje
 * - Abre chat con el conductor al aceptar
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  FlatList, ActivityIndicator, Alert, ScrollView, Modal,
  TextInput,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot,
  addDoc, serverTimestamp, doc, getDoc,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
  Plus, X, User, Users, MapPin, ArrowRight,
  MessageCircle, ChevronDown,
} from "lucide-react-native";
import { useLocation } from "../../hooks/useLocation";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  baseFare?: number;
  isActive: boolean;
}

interface Ride {
  id: string;
  origin: string;
  destination: string;
  routeId?: string;
  status: string;
  fare?: number;
  mode?: "individual" | "shared";
  driverId?: string;
  createdAt: any;
}

interface DriverInfo {
  name?: string;
  phone?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  photoUrl?: string;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "#F59E0B",
  accepted: "#3B82F6",
  in_progress: "#8B5CF6",
  completed: "#10B981",
  cancelled: "#EF4444",
};
const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  accepted: "Aceptado",
  in_progress: "En curso",
  completed: "Completado",
  cancelled: "Cancelado",
};

// haversine distance km
function distKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function RidesScreen() {
  const { user } = useAuth();
  const { coords: location } = useLocation();
  const [rides, setRides] = useState<Ride[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [mode, setMode] = useState<"individual" | "shared">("individual");

  const [driverInfos, setDriverInfos] = useState<Record<string, DriverInfo>>({});
  const [chatRideId, setChatRideId] = useState<string | null>(null);
  const [onlineRouteIds, setOnlineRouteIds] = useState<Set<string>>(new Set());
  const [requestError, setRequestError] = useState<string | null>(null);

  // Load admin-defined routes
  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.ROUTES), where("isActive", "==", true));
    return onSnapshot(q, snap => {
      const all = snap.docs.map(d => ({ ...d.data(), id: d.id } as Route));
      // Sort by distance to user's location (origin coords)
      if (location && all.length) {
        all.sort((a, b) => {
          const dA = (a.originLat && a.originLng)
            ? distKm(location.latitude, location.longitude, a.originLat, a.originLng) : 9999;
          const dB = (b.originLat && b.originLng)
            ? distKm(location.latitude, location.longitude, b.originLat, b.originLng) : 9999;
          return dA - dB;
        });
      }
      setRoutes(all);
    }, () => {});
  }, [location]);

  // Listen to online drivers and collect their active routeIds
  useEffect(() => {
    const q = query(
      collection(db, COLLECTIONS.DRIVER_PROFILES),
      where("isOnline", "==", true)
    );
    return onSnapshot(q, snap => {
      const ids = new Set<string>();
      snap.docs.forEach(d => {
        const data = d.data();
        const routeId = data.currentRoute?.routeId;
        if (routeId) ids.add(routeId);
      });
      setOnlineRouteIds(ids);
    }, () => {});
  }, []);

  // Load user rides
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, COLLECTIONS.RIDES),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      const r = snap.docs.map(d => ({ ...d.data(), id: d.id } as Ride));
      setRides(r);
      setLoading(false);
      // Load driver info for accepted rides
      r.filter(x => x.driverId && x.status === "accepted").forEach(async ride => {
        if (driverInfos[ride.driverId!]) return;
        try {
          const d = await getDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, ride.driverId!));
          if (d.exists()) {
            setDriverInfos(p => ({ ...p, [ride.driverId!]: d.data() as DriverInfo }));
          }
        } catch { }
      });
    }, () => setLoading(false));
  }, [user]);

  // Show all active routes; if we have location, sort by distance but still show all
  // onlineRouteIds is used only to show availability badge, not to filter out routes
  const nearbyRoutes = routes; // already filtered by isActive==true from Firestore query

  const requestRide = async () => {
    if (!user) { setRequestError("No estás autenticado. Cierra sesión y vuelve a entrar."); return; }
    if (!selectedRoute) { setRequestError("Selecciona una ruta"); return; }
    setRequestError(null);
    setRequesting(true);
    console.log("[requestRide] user:", user.uid, "route:", selectedRoute.id, "mode:", mode);
    try {
      const payload = {
        userId: user.uid,
        routeId: selectedRoute.id,
        origin: selectedRoute.originName,
        destination: selectedRoute.destinationName,
        mode,
        fare: selectedRoute.baseFare ?? null,
        status: "pending",
        createdAt: serverTimestamp(),
        userLat: location?.latitude ?? null,
        userLng: location?.longitude ?? null,
      };
      console.log("[requestRide] payload:", JSON.stringify(payload, null, 2));
      const ref = await addDoc(collection(db, COLLECTIONS.RIDES), payload);
      console.log("[requestRide] success, id:", ref.id);
      setSelectedRoute(null);
      setShowForm(false);
      setRequestError(null);
    } catch (e: any) {
      console.error("[requestRide] ERROR code:", e?.code, "message:", e?.message, "full:", e);
      const msg = e?.code === "permission-denied"
        ? "Permiso denegado por Firestore. Verifica que tu sesión esté activa."
        : e?.code === "unauthenticated"
        ? "No autenticado. Cierra sesión y vuelve a entrar."
        : `Error: ${e?.message ?? "desconocido"} (${e?.code ?? "?"})`;
      setRequestError(msg);
    }
    finally { setRequesting(false); }
  };

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", {
      dateStyle: "short", timeStyle: "short",
    });
  };

  // ─── Route picker modal ──────────────────────────────────────────────────

  const RoutePicker = () => (
    <Modal visible={showRoutePicker} transparent animationType="slide" onRequestClose={() => setShowRoutePicker(false)}>
      <View style={s.modalOverlay}>
        <View style={s.modalSheet}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>Seleccionar ruta</Text>
            <TouchableOpacity onPress={() => setShowRoutePicker(false)}>
              <X size={20} color="#888" />
            </TouchableOpacity>
          </View>
          {nearbyRoutes.length === 0 ? (
            <Text style={s.empty}>No hay rutas disponibles en tu área</Text>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 8, padding: 16 }}>
              {nearbyRoutes.map(r => (
                <TouchableOpacity
                  key={r.id}
                  style={[s.routeItem, selectedRoute?.id === r.id && s.routeItemActive]}
                  onPress={() => { setSelectedRoute(r); setShowRoutePicker(false); }}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={s.routeOrigin}>{r.originName}</Text>
                      {onlineRouteIds.has(r.id) && (
                        <View style={s.driverDot} />
                      )}
                    </View>
                    <ArrowRight size={12} color="#555" style={{ marginVertical: 2 }} />
                    <Text style={s.routeDest}>{r.destinationName}</Text>
                  </View>
                  {r.baseFare != null && (
                    <Text style={s.routeFare}>${r.baseFare.toFixed(2)}</Text>
                  )}
                  {location && r.originLat && r.originLng && (
                    <Text style={s.routeDist}>
                      {distKm(location.latitude, location.longitude, r.originLat, r.originLng).toFixed(0)} km
                    </Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );

  // ─── Chat modal ──────────────────────────────────────────────────────────

  const ChatModal = ({ rideId }: { rideId: string }) => {
    const [msgs, setMsgs] = useState<any[]>([]);
    const [text, setText] = useState("");
    const [sending2, setSending2] = useState(false);

    useEffect(() => {
      const q = query(
        collection(db, COLLECTIONS.CONVERSATIONS, rideId, "messages"),
        orderBy("createdAt", "asc")
      );
      return onSnapshot(q, snap => setMsgs(snap.docs.map(d => ({ ...d.data(), id: d.id }))), () => {});
    }, [rideId]);

    const sendMsg = async () => {
      if (!text.trim()) return;
      setSending2(true);
      try {
        await addDoc(collection(db, COLLECTIONS.CONVERSATIONS, rideId, "messages"), {
          senderId: user!.uid,
          senderRole: "passenger",
          text: text.trim(),
          createdAt: serverTimestamp(),
        });
        setText("");
      } catch { }
      finally { setSending2(false); }
    };

    return (
      <Modal visible animationType="slide" onRequestClose={() => setChatRideId(null)}>
        <View style={s.chatContainer}>
          <View style={s.chatHeader}>
            <TouchableOpacity onPress={() => setChatRideId(null)}>
              <X size={22} color="#fff" />
            </TouchableOpacity>
            <Text style={s.chatTitle}>Chat con conductor</Text>
            <View style={{ width: 22 }} />
          </View>
          <ScrollView contentContainerStyle={s.chatMsgs}>
            {msgs.map(m => (
              <View key={m.id} style={[s.bubble, m.senderId === user!.uid ? s.bubbleMe : s.bubbleThem]}>
                <Text style={s.bubbleText}>{m.text}</Text>
              </View>
            ))}
          </ScrollView>
          <View style={s.chatInput}>
            <TextInput
              style={s.chatTextInput}
              value={text}
              onChangeText={setText}
              placeholder="Escribe un mensaje..."
              placeholderTextColor="#555"
              onSubmitEditing={sendMsg}
            />
            <TouchableOpacity style={s.sendBtn} onPress={sendMsg} disabled={sending2}>
              {sending2 ? <ActivityIndicator color="#000" size="small" /> : <Text style={s.sendBtnText}>Enviar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Viajes</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => setShowForm(!showForm)}>
          {showForm ? <X size={20} color="#000" strokeWidth={2.5} /> : <Plus size={20} color="#000" strokeWidth={2.5} />}
        </TouchableOpacity>
      </View>

      {showForm && (
        <View style={s.form}>
          {/* Route selector */}
          <TouchableOpacity style={s.routeSelector} onPress={() => setShowRoutePicker(true)}>
            <MapPin size={16} color="#F97316" />
            {selectedRoute ? (
              <View style={{ flex: 1 }}>
                <Text style={s.routeSelectorText}>{selectedRoute.originName}</Text>
                <Text style={{ color: "#888", fontSize: 11 }}>→ {selectedRoute.destinationName}</Text>
              </View>
            ) : (
              <Text style={s.routeSelectorPlaceholder}>Seleccionar ruta disponible</Text>
            )}
            <ChevronDown size={16} color="#555" />
          </TouchableOpacity>

          <Text style={s.locationHint}>
            <MapPin size={10} color="#555" /> {location ? "Mostrando rutas cercanas a tu ubicación" : "Mostrando todas las rutas disponibles"}
          </Text>

          {/* Mode */}
          <View>
            <Text style={s.modeLabel}>Tipo de viaje</Text>
            <View style={s.modeRow}>
              <TouchableOpacity
                style={[s.modeBtn, mode === "individual" && s.modeBtnActive]}
                onPress={() => setMode("individual")}
              >
                <User size={16} color={mode === "individual" ? "#000" : "#888"} strokeWidth={2} />
                <Text style={[s.modeBtnText, mode === "individual" && s.modeBtnTextActive]}>Individual</Text>
                <Text style={[s.modeDesc, mode === "individual" && s.modeDescActive]}>Solo para ti</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modeBtn, mode === "shared" && s.modeBtnActive]}
                onPress={() => setMode("shared")}
              >
                <Users size={16} color={mode === "shared" ? "#000" : "#888"} strokeWidth={2} />
                <Text style={[s.modeBtnText, mode === "shared" && s.modeBtnTextActive]}>Compartido</Text>
                <Text style={[s.modeDesc, mode === "shared" && s.modeDescActive]}>Comparte y ahorra</Text>
              </TouchableOpacity>
            </View>
          </View>

          {selectedRoute?.baseFare != null && (
            <View style={s.farePreview}>
              <Text style={s.farePreviewLabel}>
                {mode === "shared" ? "Tarifa por asiento" : "Tarifa base"}
              </Text>
              <Text style={s.farePreviewValue}>
                ${selectedRoute.baseFare.toFixed(2)}
              </Text>
            </View>
          )}

          {requestError && (
            <Text style={s.errorText}>{requestError}</Text>
          )}

          <TouchableOpacity style={s.btn} onPress={requestRide} disabled={requesting}>
            {requesting ? <ActivityIndicator color="#000" /> : <Text style={s.btnText}>Solicitar viaje</Text>}
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={rides}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => {
            const driver = item.driverId ? driverInfos[item.driverId] : null;
            return (
              <View style={s.card}>
                <View style={s.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.route}>{item.origin} → {item.destination}</Text>
                    <View style={s.metaRow}>
                      <Text style={s.time}>{formatTime(item.createdAt)}</Text>
                      {item.mode && (
                        <View style={s.modeTag}>
                          {item.mode === "shared"
                            ? <Users size={10} color="#F97316" strokeWidth={2} />
                            : <User size={10} color="#888" strokeWidth={2} />}
                          <Text style={[s.modeTagText, item.mode === "shared" && { color: "#F97316" }]}>
                            {item.mode === "shared" ? "Compartido" : "Individual"}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
                    <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
                  </View>
                </View>

                {item.fare != null && (
                  <Text style={s.fare}>Tarifa: ${item.fare.toFixed(2)}</Text>
                )}

                {/* Driver info when accepted */}
                {item.status === "accepted" && driver && (
                  <View style={s.driverBox}>
                    <Text style={s.driverTitle}>Tu conductor</Text>
                    <Text style={s.driverName}>{driver.name ?? "Conductor"}</Text>
                    {driver.phone && <Text style={s.driverDetail}>📱 {driver.phone}</Text>}
                    {driver.vehicleModel && (
                      <Text style={s.driverDetail}>🚗 {driver.vehicleModel} {driver.vehiclePlate ? `· ${driver.vehiclePlate}` : ""}</Text>
                    )}
                    <TouchableOpacity style={s.chatBtn} onPress={() => setChatRideId(item.id)}>
                      <MessageCircle size={14} color="#000" strokeWidth={2} />
                      <Text style={s.chatBtnText}>Abrir chat</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Chat button even without driver info loaded */}
                {item.status === "accepted" && !driver && (
                  <TouchableOpacity style={s.chatBtn} onPress={() => setChatRideId(item.id)}>
                    <MessageCircle size={14} color="#000" strokeWidth={2} />
                    <Text style={s.chatBtnText}>Chat con conductor</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
          ListEmptyComponent={<Text style={s.empty}>No tienes viajes aún</Text>}
        />
      )}

      <RoutePicker />
      {chatRideId && <ChatModal rideId={chatRideId} />}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 56 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  addBtn: { backgroundColor: "#F97316", borderRadius: 20, width: 36, height: 36, alignItems: "center", justifyContent: "center" },

  form: { margin: 16, padding: 16, backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#222", gap: 12 },

  routeSelector: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#0A0A0A",
    borderRadius: 10, padding: 14, borderWidth: 1, borderColor: "#333" },
  routeSelectorText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  routeSelectorPlaceholder: { color: "#555", fontSize: 14, flex: 1 },
  locationHint: { color: "#555", fontSize: 11 },

  modeLabel: { color: "#666", fontSize: 12, marginBottom: 8 },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: { flex: 1, alignItems: "center", gap: 4, padding: 12, backgroundColor: "#0A0A0A",
    borderRadius: 10, borderWidth: 1, borderColor: "#2a2a2a" },
  modeBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  modeBtnText: { color: "#888", fontWeight: "700", fontSize: 13 },
  modeBtnTextActive: { color: "#000" },
  modeDesc: { color: "#555", fontSize: 10 },
  modeDescActive: { color: "#00000088" },

  farePreview: { flexDirection: "row", justifyContent: "space-between",
    backgroundColor: "#0D0D0D", borderRadius: 8, padding: 10 },
  farePreviewLabel: { color: "#777", fontSize: 13 },
  farePreviewValue: { color: "#10B981", fontWeight: "700", fontSize: 13 },

  btn: { backgroundColor: "#F97316", borderRadius: 10, padding: 14, alignItems: "center" },
  btnText: { color: "#000", fontWeight: "700" },

  card: { backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222" },
  cardRow: { flexDirection: "row", alignItems: "center" },
  route: { color: "#fff", fontWeight: "600", fontSize: 15 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  time: { color: "#555", fontSize: 12 },
  modeTag: { flexDirection: "row", alignItems: "center", gap: 3 },
  modeTagText: { color: "#888", fontSize: 11 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  fare: { color: "#F97316", marginTop: 8, fontWeight: "600" },

  driverBox: { marginTop: 12, padding: 12, backgroundColor: "#0D0D0D", borderRadius: 10, gap: 4 },
  driverTitle: { color: "#555", fontSize: 11, fontWeight: "600" },
  driverName: { color: "#fff", fontWeight: "700", fontSize: 16 },
  driverDetail: { color: "#aaa", fontSize: 13 },

  chatBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10,
    backgroundColor: "#F97316", borderRadius: 8, padding: 10, alignSelf: "flex-start" },
  chatBtnText: { color: "#000", fontWeight: "700", fontSize: 13 },

  empty: { color: "#555", textAlign: "center", marginTop: 40 },
  errorText: { color: "#EF4444", fontSize: 13, textAlign: "center", paddingVertical: 4 },

  // Modal route picker
  modalOverlay: { flex: 1, backgroundColor: "#000000aa", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#141414", borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "70%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 16, borderBottomWidth: 1, borderBottomColor: "#222" },
  modalTitle: { color: "#fff", fontWeight: "700", fontSize: 16 },
  routeItem: { backgroundColor: "#0A0A0A", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#222" },
  routeItemActive: { borderColor: "#F97316" },
  routeOrigin: { color: "#fff", fontWeight: "600", fontSize: 14 },
  driverDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#10B981" },
  routeDest: { color: "#aaa", fontSize: 13 },
  routeFare: { color: "#10B981", fontWeight: "700", fontSize: 14, marginRight: 8 },
  routeDist: { color: "#555", fontSize: 11 },

  // Chat
  chatContainer: { flex: 1, backgroundColor: "#0A0A0A" },
  chatHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: 16, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#1a1a1a" },
  chatTitle: { color: "#fff", fontWeight: "700", fontSize: 16 },
  chatMsgs: { padding: 16, gap: 8 },
  bubble: { maxWidth: "75%", borderRadius: 14, padding: 10 },
  bubbleMe: { backgroundColor: "#F97316", alignSelf: "flex-end", borderBottomRightRadius: 2 },
  bubbleThem: { backgroundColor: "#1a1a1a", alignSelf: "flex-start", borderBottomLeftRadius: 2 },
  bubbleText: { color: "#fff", fontSize: 14 },
  chatInput: { flexDirection: "row", gap: 8, padding: 16, borderTopWidth: 1, borderTopColor: "#1a1a1a" },
  chatTextInput: { flex: 1, backgroundColor: "#141414", color: "#fff", borderRadius: 10,
    padding: 12, borderWidth: 1, borderColor: "#333" },
  sendBtn: { backgroundColor: "#F97316", borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
  sendBtnText: { color: "#000", fontWeight: "700" },
});
