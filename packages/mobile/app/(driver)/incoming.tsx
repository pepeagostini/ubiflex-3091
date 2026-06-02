/**
 * incoming.tsx — Panel de solicitudes del conductor
 * - Viajes (filtrados por ruta del conductor) + paquetes + compras
 * - Notificación local al llegar nuevas solicitudes
 * - Al aceptar viaje: muestra info del pasajero + abre chat
 * - Modo individual / compartido configurable por conductor
 * - Descarga autorización de recogida de paquetes (cédula)
 */
import { useState, useEffect, useRef, useCallback } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, Alert, ScrollView, Modal, TextInput,
  Linking, Platform,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot,
  doc, updateDoc, serverTimestamp, getDoc, addDoc,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
  Car, Package, ShoppingBag, ArrowDown, CheckCircle,
  Users, User, MessageCircle, X, Bell, Download,
  FileText,
} from "lucide-react-native";

// ─── Types ───────────────────────────────────────────────────────────────────

type RequestType = "ride" | "package" | "shopping";

interface BaseRequest {
  id: string;
  type: RequestType;
  status: string;
  userId: string;
  createdAt: any;
  fare?: number;
  platformFeePercent?: number;
  mode?: "individual" | "shared";
}

interface RideRequest extends BaseRequest {
  type: "ride";
  origin: string;
  destination: string;
  routeId?: string;
}

interface PackageRequest extends Omit<BaseRequest, "mode"> {
  type: "package";
  origin?: string;
  destination?: string;
  originName?: string;
  destinationName?: string;
  description?: string;
  packageDescription?: string;
  weight?: string;
  packageWeight?: string;
  mode: "send" | "pickup";
  cedulaImageUrl?: string;
  authCode?: string;
  senderName?: string;
  senderCedula?: string;
  senderPhone?: string;
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
}

interface ShoppingRequest extends BaseRequest {
  type: "shopping";
  storeAddress?: string;
  items?: string;
  deliveryAddress?: string;
  originName?: string;
  destinationName?: string;
}

type AnyRequest = RideRequest | PackageRequest | ShoppingRequest;

interface UserInfo {
  name?: string;
  phone?: string;
  email?: string;
}

const TABS = [
  { key: "all" as const, label: "Todos" },
  { key: "ride" as const, label: "Viajes" },
  { key: "package" as const, label: "Paquetes" },
  { key: "shopping" as const, label: "Compras" },
];

// ─── Notification helper ──────────────────────────────────────────────────────

function useNewRequestNotification(count: number) {
  const prevCount = useRef(count);
  useEffect(() => {
    if (count > prevCount.current) {
      const n = count - prevCount.current;
      // Try to show notification (web only, native via expo-notifications)
      if (Platform.OS === "web" && "Notification" in window) {
        Notification.requestPermission().then(p => {
          if (p === "granted") {
            new Notification("UbiFlex", {
              body: `${n} nueva${n > 1 ? "s" : ""} solicitud${n > 1 ? "es" : ""} disponible${n > 1 ? "s" : ""}`,
              icon: "/icon.png",
            });
          }
        });
      } else {
        // native: just Alert for now
        Alert.alert("Nueva solicitud", `${n} nueva${n > 1 ? "s" : ""} solicitud${n > 1 ? "es" : ""}`);
      }
    }
    prevCount.current = count;
  }, [count]);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function IncomingScreen() {
  const { user } = useAuth();
  const [driverRoute, setDriverRoute] = useState<{ origin: string; destination: string; routeId?: string } | null>(null);
  const [rides, setRides] = useState<RideRequest[]>([]);
  const [packages, setPackages] = useState<PackageRequest[]>([]);
  const [shopping, setShopping] = useState<ShoppingRequest[]>([]);
  const [activeTab, setActiveTab] = useState<RequestType | "all">("all");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);
  const [modeChoice, setModeChoice] = useState<Record<string, "individual" | "shared">>({});
  const [userInfos, setUserInfos] = useState<Record<string, UserInfo>>({});
  const [chatRideId, setChatRideId] = useState<string | null>(null);
  const [acceptedPassengerId, setAcceptedPassengerId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Load driver's current route from their profile
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), snap => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.currentRoute) setDriverRoute(data.currentRoute);
      }
    }, () => {});
    return unsub;
  }, [user]);

  // Listen pending rides — filter by driver's selected route
  useEffect(() => {
    const constraints: any[] = [
      where("status", "==", "pending"),
      orderBy("createdAt", "desc"),
    ];
    // if driver has a route selected, only show rides for that route
    if (driverRoute?.routeId) {
      constraints.unshift(where("routeId", "==", driverRoute.routeId));
    }
    const q = query(collection(db, COLLECTIONS.RIDES), ...constraints);
    return onSnapshot(q, snap => {
      setRides(snap.docs.map(d => ({ ...d.data(), id: d.id, type: "ride" } as RideRequest)));
      setLoading(false);
    }, () => setLoading(false));
  }, [driverRoute]);

  // Listen pending packages
  useEffect(() => {
    const q = query(
      collection(db, COLLECTIONS.PACKAGES),
      where("status", "==", "pending"),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      setPackages(snap.docs.map(d => ({ ...d.data(), id: d.id, type: "package" } as PackageRequest)));
    }, (err) => {
      console.error("[packages snapshot error]", err?.code, err?.message);
      setActionError(`Paquetes: ${err?.code ?? err?.message ?? "error"}`);
    });
  }, []);

  // Listen pending shopping
  useEffect(() => {
    const q = query(
      collection(db, COLLECTIONS.SHOPPING_REQUESTS),
      where("status", "==", "pending"),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      setShopping(snap.docs.map(d => ({ ...d.data(), id: d.id, type: "shopping" } as ShoppingRequest)));
    }, (err) => {
      console.error("[shopping snapshot error]", err?.code, err?.message);
      setActionError(`Compras: ${err?.code ?? err?.message ?? "error"}`);
    });
  }, []);

  const allRequests: AnyRequest[] = [...rides, ...packages, ...shopping].sort((a, b) => {
    const ta = a.createdAt?.toDate?.() ?? new Date(a.createdAt ?? 0);
    const tb = b.createdAt?.toDate?.() ?? new Date(b.createdAt ?? 0);
    return tb.getTime() - ta.getTime();
  });

  const filtered = activeTab === "all" ? allRequests : allRequests.filter(r => r.type === activeTab);

  useNewRequestNotification(allRequests.length);

  const getMode = (id: string): "individual" | "shared" => modeChoice[id] ?? "individual";

  const collectionFor = (type: RequestType) => {
    if (type === "package") return COLLECTIONS.PACKAGES;
    if (type === "shopping") return COLLECTIONS.SHOPPING_REQUESTS;
    return COLLECTIONS.RIDES;
  };

  const loadUserInfo = async (uid: string) => {
    if (userInfos[uid]) return;
    try {
      const d = await getDoc(doc(db, COLLECTIONS.USERS, uid));
      if (d.exists()) setUserInfos(p => ({ ...p, [uid]: d.data() as UserInfo }));
    } catch { }
  };

  const accept = async (item: AnyRequest) => {
    setActing(item.id);
    setActionError(null);
    try {
      const updates: Record<string, any> = {
        status: "accepted",
        driverId: user!.uid,
        acceptedAt: serverTimestamp(),
      };
      if (item.type === "ride") updates.mode = getMode(item.id);
      await updateDoc(doc(db, collectionFor(item.type), item.id), updates);
      await loadUserInfo(item.userId);
      if (item.type === "ride") {
        setAcceptedPassengerId(item.userId);
        setChatRideId(item.id);
      }
    } catch (e: any) {
      console.error("[accept] error:", e?.code, e?.message);
      setActionError(`Error al aceptar: ${e?.message ?? e?.code ?? "desconocido"}`);
    }
    finally { setActing(null); }
  };

  const reject = async (item: AnyRequest) => {
    setActing(item.id + "_reject");
    setActionError(null);
    try {
      await updateDoc(doc(db, collectionFor(item.type), item.id), {
        status: "cancelled",
        cancelledBy: "driver",
        cancelledAt: serverTimestamp(),
      });
    } catch (e: any) {
      console.error("[reject] error:", e?.code, e?.message);
      setActionError(`Error al rechazar: ${e?.message ?? e?.code ?? "desconocido"}`);
    }
    finally { setActing(null); }
  };

  const openCedulaAuth = async (pkg: PackageRequest) => {
    if (!pkg.cedulaImageUrl) return Alert.alert("Error", "No hay imagen de cédula");
    // Mark as downloaded by this driver
    try {
      await updateDoc(doc(db, COLLECTIONS.PACKAGES, pkg.id), {
        authDownloadedBy: [user!.uid],
        status: "authorized",
      });
    } catch { }
    // Open image URL
    Linking.openURL(pkg.cedulaImageUrl);
  };

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", {
      dateStyle: "short", timeStyle: "short",
    });
  };

  const formatFare = (item: AnyRequest) => {
    if (!item.fare) return null;
    const pct = item.platformFeePercent ?? 10;
    const fee = item.fare * pct / 100;
    const net = item.fare - fee;
    return { total: item.fare, fee, net, pct };
  };

  const countFor = (tab: RequestType | "all") =>
    tab === "all" ? allRequests.length : allRequests.filter(r => r.type === tab).length;

  // ─── Chat Modal ────────────────────────────────────────────────────────────

  const ChatModal = ({ rideId, passengerId }: { rideId: string; passengerId: string | null }) => {
    const [msgs, setMsgs] = useState<any[]>([]);
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const passenger = passengerId ? userInfos[passengerId] : null;

    useEffect(() => {
      const q = query(
        collection(db, COLLECTIONS.CONVERSATIONS, rideId, "messages"),
        orderBy("createdAt", "asc")
      );
      return onSnapshot(q, snap => setMsgs(snap.docs.map(d => ({ ...d.data(), id: d.id }))), () => {});
    }, [rideId]);

    const sendMsg = async () => {
      if (!text.trim()) return;
      setSending(true);
      try {
        await addDoc(collection(db, COLLECTIONS.CONVERSATIONS, rideId, "messages"), {
          senderId: user!.uid,
          senderRole: "driver",
          text: text.trim(),
          createdAt: serverTimestamp(),
        });
        setText("");
      } catch { }
      finally { setSending(false); }
    };

    return (
      <Modal visible animationType="slide" onRequestClose={() => setChatRideId(null)}>
        <View style={s.chatContainer}>
          <View style={s.chatHeader}>
            <TouchableOpacity onPress={() => setChatRideId(null)}>
              <X size={22} color="#fff" />
            </TouchableOpacity>
            <View style={{ flex: 1, paddingHorizontal: 12 }}>
              <Text style={s.chatTitle}>Chat con pasajero</Text>
              {passenger?.name && <Text style={s.chatSubtitle}>{passenger.name}</Text>}
            </View>
          </View>
          {/* Passenger info banner */}
          {passenger && (
            <View style={s.passengerBanner}>
              <Text style={s.passengerTitle}>Información del pasajero</Text>
              {passenger.name && <Text style={s.passengerDetail}>👤 {passenger.name}</Text>}
              {passenger.phone && <Text style={s.passengerDetail}>📱 {passenger.phone}</Text>}
              {passenger.email && <Text style={s.passengerDetail}>✉️ {passenger.email}</Text>}
            </View>
          )}
          <ScrollView contentContainerStyle={s.chatMsgs}>
            {msgs.map(m => (
              <View key={m.id} style={[s.bubble, m.senderId === user!.uid ? s.bubbleMe : s.bubbleThem]}>
                <Text style={s.bubbleText}>{m.text}</Text>
              </View>
            ))}
          </ScrollView>
          <View style={s.chatInputRow}>
            <TextInput
              style={s.chatTextInput}
              value={text}
              onChangeText={setText}
              placeholder="Escribe un mensaje..."
              placeholderTextColor="#555"
              onSubmitEditing={sendMsg}
            />
            <TouchableOpacity style={s.sendBtn} onPress={sendMsg} disabled={sending}>
              {sending ? <ActivityIndicator color="#000" size="small" /> : <Text style={s.sendBtnText}>Enviar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  // ─── Card ──────────────────────────────────────────────────────────────────

  const renderCard = ({ item }: { item: AnyRequest }) => {
    const fare = formatFare(item);
    const isActing = acting === item.id;
    const isRejecting = acting === item.id + "_reject";
    const mode = getMode(item.id);
    const pkg = item as PackageRequest;

    return (
      <View style={s.card}>
        <View style={s.cardTop}>
          <View style={s.typeTag}>
            {item.type === "ride" && <Car size={14} color="#F97316" strokeWidth={2} />}
            {item.type === "package" && <Package size={14} color="#3B82F6" strokeWidth={2} />}
            {item.type === "shopping" && <ShoppingBag size={14} color="#10B981" strokeWidth={2} />}
            <Text style={[s.typeLabel, {
              color: item.type === "ride" ? "#F97316" : item.type === "package" ? "#3B82F6" : "#10B981"
            }]}>
              {item.type === "ride" ? "Viaje"
                : item.type === "package"
                  ? (pkg.mode === "pickup" ? "Recogida de paquete" : "Envío de paquete")
                  : "Compra"}
            </Text>
          </View>
          <Text style={s.time}>{formatTime(item.createdAt)}</Text>
        </View>

        {/* Ride content */}
        {item.type === "ride" && (
          <View style={s.routeBox}>
            <Text style={s.routeText}>{(item as RideRequest).origin}</Text>
            <ArrowDown size={12} color="#555" strokeWidth={2} style={{ marginVertical: 2 }} />
            <Text style={s.routeText}>{(item as RideRequest).destination}</Text>
          </View>
        )}

        {/* Package content */}
        {item.type === "package" && (
          <View style={s.routeBox}>
            {/* Ruta origen → destino */}
            {(pkg.originName || pkg.destinationName) && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                <Text style={{ color: "#F97316", fontSize: 10 }}>📍</Text>
                <Text style={{ color: "#888", fontSize: 11 }}>
                  {pkg.originName ?? "—"} → {pkg.destinationName ?? "—"}
                </Text>
              </View>
            )}
            {pkg.mode === "pickup" ? (
              <>
                <Text style={s.routeText}>{pkg.packageDescription}</Text>
                {pkg.senderName && <Text style={s.subText}>Remitente: {pkg.senderName}</Text>}
                {pkg.senderCedula && <Text style={s.subText}>C.I.: {pkg.senderCedula}</Text>}
                {pkg.senderPhone && <Text style={s.subText}>Tel: {pkg.senderPhone}</Text>}
                {pkg.packageWeight && <Text style={s.subText}>Peso: {pkg.packageWeight} kg</Text>}
                {pkg.authCode && (
                  <View style={s.authRow}>
                    <FileText size={12} color="#F97316" />
                    <Text style={s.authCode}>Auth: {pkg.authCode}</Text>
                  </View>
                )}
                {/* Download authorization button */}
                {pkg.cedulaImageUrl && (
                  <TouchableOpacity style={s.downloadBtn} onPress={() => openCedulaAuth(pkg)}>
                    <Download size={14} color="#000" />
                    <Text style={s.downloadBtnText}>Descargar autorización (cédula)</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <>
                {pkg.description && <Text style={s.routeText}>{pkg.description}</Text>}
                {pkg.recipientName && <Text style={s.subText}>Para: {pkg.recipientName}</Text>}
                {pkg.recipientPhone && <Text style={s.subText}>Tel: {pkg.recipientPhone}</Text>}
                {pkg.deliveryAddress && <Text style={s.subText}>Dirección: {pkg.deliveryAddress}</Text>}
              </>
            )}
          </View>
        )}

        {/* Shopping content */}
        {item.type === "shopping" && (
          <View style={s.routeBox}>
            {/* Ruta origen → destino */}
            {((item as ShoppingRequest).originName || (item as ShoppingRequest).destinationName) && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                <Text style={{ color: "#10B981", fontSize: 10 }}>📍</Text>
                <Text style={{ color: "#888", fontSize: 11 }}>
                  {(item as ShoppingRequest).originName ?? "—"} → {(item as ShoppingRequest).destinationName ?? "—"}
                </Text>
              </View>
            )}
            {(item as ShoppingRequest).storeAddress && (
              <Text style={s.routeText}>Tienda: {(item as ShoppingRequest).storeAddress}</Text>
            )}
            {(item as ShoppingRequest).items && (
              <Text style={s.subText}>{(item as ShoppingRequest).items}</Text>
            )}
            {(item as ShoppingRequest).deliveryAddress && (
              <Text style={s.subText}>Entregar en: {(item as ShoppingRequest).deliveryAddress}</Text>
            )}
          </View>
        )}

        {/* Fare breakdown */}
        {fare && (
          <View style={s.fareBox}>
            <View style={s.fareRow}>
              <Text style={s.fareLabel}>Tarifa total</Text>
              <Text style={s.fareValue}>${fare.total.toFixed(2)}</Text>
            </View>
            <View style={s.fareRow}>
              <Text style={s.fareLabel}>Comisión Ubiflex ({fare.pct}%)</Text>
              <Text style={[s.fareValue, { color: "#EF4444" }]}>-${fare.fee.toFixed(2)}</Text>
            </View>
            <View style={[s.fareRow, s.fareNet]}>
              <Text style={s.fareNetLabel}>Recibes</Text>
              <Text style={s.fareNetValue}>${fare.net.toFixed(2)}</Text>
            </View>
          </View>
        )}

        {/* Mode selector for rides */}
        {item.type === "ride" && (
          <View style={s.modeBox}>
            <Text style={s.modeTitle}>Modo del viaje:</Text>
            <View style={s.modeRow}>
              <TouchableOpacity
                style={[s.modeBtn, mode === "individual" && s.modeBtnActive]}
                onPress={() => setModeChoice(p => ({ ...p, [item.id]: "individual" }))}
              >
                <User size={14} color={mode === "individual" ? "#000" : "#888"} strokeWidth={2} />
                <Text style={[s.modeBtnText, mode === "individual" && s.modeBtnTextActive]}>Individual</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modeBtn, mode === "shared" && s.modeBtnActive]}
                onPress={() => setModeChoice(p => ({ ...p, [item.id]: "shared" }))}
              >
                <Users size={14} color={mode === "shared" ? "#000" : "#888"} strokeWidth={2} />
                <Text style={[s.modeBtnText, mode === "shared" && s.modeBtnTextActive]}>Compartido</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Actions */}
        <View style={s.actionRow}>
          <TouchableOpacity style={s.rejectBtn} onPress={() => reject(item)} disabled={!!acting}>
            {isRejecting
              ? <ActivityIndicator color="#EF4444" size="small" />
              : <Text style={s.rejectText}>Rechazar</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={s.acceptBtn} onPress={() => accept(item)} disabled={!!acting}>
            {isActing
              ? <ActivityIndicator color="#000" size="small" />
              : <Text style={s.acceptText}>
                  {item.type === "ride"
                    ? `Aceptar (${mode === "shared" ? "Compartido" : "Individual"})`
                    : "Aceptar"}
                </Text>}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Solicitudes</Text>
        {allRequests.length > 0 && (
          <View style={s.countBadge}>
            <Bell size={12} color="#000" />
            <Text style={s.countText}>{allRequests.length}</Text>
          </View>
        )}
      </View>

      {/* Driver route info */}
      {driverRoute && (
        <View style={s.routeInfo}>
          <Car size={12} color="#F97316" />
          <Text style={s.routeInfoText}>
            Ruta activa: {driverRoute.origin} → {driverRoute.destination}
          </Text>
        </View>
      )}

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabs} contentContainerStyle={s.tabsContent}>
        {TABS.map(tab => {
          const cnt = countFor(tab.key);
          return (
            <TouchableOpacity
              key={tab.key}
              style={[s.tab, activeTab === tab.key && s.tabActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[s.tabText, activeTab === tab.key && s.tabTextActive]}>{tab.label}</Text>
              {cnt > 0 && (
                <View style={[s.tabBadge, activeTab === tab.key && s.tabBadgeActive]}>
                  <Text style={[s.tabBadgeText, activeTab === tab.key && s.tabBadgeTextActive]}>{cnt}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {actionError && (
        <View style={s.errorBanner}>
          <Text style={s.errorBannerText}>{actionError}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={renderCard}
          ListEmptyComponent={
            <View style={s.empty}>
              <CheckCircle size={48} color="#222" strokeWidth={1.5} />
              <Text style={s.emptyText}>No hay solicitudes pendientes</Text>
              {!driverRoute && (
                <Text style={[s.emptyText, { fontSize: 11, marginTop: 4 }]}>
                  Selecciona una ruta en el mapa para ver solicitudes de viaje
                </Text>
              )}
            </View>
          }
        />
      )}

      {chatRideId && <ChatModal rideId={chatRideId} passengerId={acceptedPassengerId} />}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", gap: 10, padding: 20, paddingTop: 56 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  countBadge: { backgroundColor: "#F97316", borderRadius: 12, paddingHorizontal: 8,
    paddingVertical: 2, flexDirection: "row", gap: 4, alignItems: "center" },
  countText: { color: "#000", fontWeight: "700", fontSize: 13 },

  routeInfo: { flexDirection: "row", alignItems: "center", gap: 6,
    marginHorizontal: 20, marginBottom: 8, backgroundColor: "#141414",
    borderRadius: 8, padding: 8, borderWidth: 1, borderColor: "#222" },
  routeInfoText: { color: "#aaa", fontSize: 12 },

  tabs: { borderBottomWidth: 1, borderBottomColor: "#1a1a1a", maxHeight: 48 },
  tabsContent: { paddingHorizontal: 16, gap: 8, alignItems: "center" },
  tab: { flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 12, paddingHorizontal: 4 },
  tabActive: { borderBottomWidth: 2, borderBottomColor: "#F97316" },
  tabText: { color: "#555", fontSize: 13, fontWeight: "600" },
  tabTextActive: { color: "#fff" },
  tabBadge: { backgroundColor: "#222", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  tabBadgeActive: { backgroundColor: "#F97316" },
  tabBadgeText: { color: "#888", fontSize: 10, fontWeight: "700" },
  tabBadgeTextActive: { color: "#000" },

  card: { backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222" },
  cardTop: { flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", marginBottom: 10 },
  typeTag: { flexDirection: "row", alignItems: "center", gap: 5 },
  typeLabel: { fontSize: 12, fontWeight: "700" },
  time: { color: "#444", fontSize: 11 },
  routeBox: { marginBottom: 12, gap: 2 },
  routeText: { color: "#ddd", fontSize: 14, fontWeight: "600" },
  subText: { color: "#666", fontSize: 12 },

  authRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  authCode: { color: "#F97316", fontSize: 12, fontWeight: "700" },

  downloadBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8,
    backgroundColor: "#3B82F6", borderRadius: 8, padding: 10, alignSelf: "flex-start" },
  downloadBtnText: { color: "#000", fontWeight: "700", fontSize: 12 },

  fareBox: { backgroundColor: "#0D0D0D", borderRadius: 8, padding: 10, marginBottom: 12, gap: 4 },
  fareRow: { flexDirection: "row", justifyContent: "space-between" },
  fareLabel: { color: "#555", fontSize: 12 },
  fareValue: { color: "#aaa", fontSize: 12, fontWeight: "600" },
  fareNet: { borderTopWidth: 1, borderTopColor: "#222", marginTop: 4, paddingTop: 4 },
  fareNetLabel: { color: "#fff", fontSize: 13, fontWeight: "700" },
  fareNetValue: { color: "#10B981", fontSize: 14, fontWeight: "800" },

  modeBox: { marginBottom: 12 },
  modeTitle: { color: "#666", fontSize: 12, marginBottom: 6 },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    backgroundColor: "#1a1a1a", borderRadius: 8, padding: 8, borderWidth: 1, borderColor: "#2a2a2a" },
  modeBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  modeBtnText: { color: "#666", fontSize: 12, fontWeight: "600" },
  modeBtnTextActive: { color: "#000" },

  actionRow: { flexDirection: "row", gap: 8 },
  rejectBtn: { flex: 1, borderWidth: 1, borderColor: "#EF4444",
    borderRadius: 10, padding: 11, alignItems: "center" },
  rejectText: { color: "#EF4444", fontWeight: "700", fontSize: 13 },
  acceptBtn: { flex: 2, backgroundColor: "#F97316", borderRadius: 10, padding: 11, alignItems: "center" },
  acceptText: { color: "#000", fontWeight: "700", fontSize: 13 },

  errorBanner: { marginHorizontal: 16, marginBottom: 4, backgroundColor: "#EF444422", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "#EF4444" },
  errorBannerText: { color: "#EF4444", fontSize: 13, fontWeight: "600", textAlign: "center" },
  empty: { alignItems: "center", marginTop: 60, gap: 12 },
  emptyText: { color: "#555", textAlign: "center" },

  // Chat
  chatContainer: { flex: 1, backgroundColor: "#0A0A0A" },
  chatHeader: { flexDirection: "row", alignItems: "center",
    padding: 16, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#1a1a1a" },
  chatTitle: { color: "#fff", fontWeight: "700", fontSize: 16 },
  chatSubtitle: { color: "#888", fontSize: 12 },
  passengerBanner: { margin: 12, padding: 12, backgroundColor: "#141414",
    borderRadius: 10, borderWidth: 1, borderColor: "#222", gap: 4 },
  passengerTitle: { color: "#555", fontSize: 11, fontWeight: "600", marginBottom: 4 },
  passengerDetail: { color: "#ddd", fontSize: 13 },
  chatMsgs: { padding: 16, gap: 8 },
  bubble: { maxWidth: "75%", borderRadius: 14, padding: 10 },
  bubbleMe: { backgroundColor: "#F97316", alignSelf: "flex-end", borderBottomRightRadius: 2 },
  bubbleThem: { backgroundColor: "#1a1a1a", alignSelf: "flex-start", borderBottomLeftRadius: 2 },
  bubbleText: { color: "#fff", fontSize: 14 },
  chatInputRow: { flexDirection: "row", gap: 8, padding: 16,
    borderTopWidth: 1, borderTopColor: "#1a1a1a" },
  chatTextInput: { flex: 1, backgroundColor: "#141414", color: "#fff",
    borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#333" },
  sendBtn: { backgroundColor: "#F97316", borderRadius: 10,
    paddingHorizontal: 16, justifyContent: "center" },
  sendBtnText: { color: "#000", fontWeight: "700" },
});
