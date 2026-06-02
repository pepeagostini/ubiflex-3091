/**
 * packages.tsx — Módulo de paquetes (usuario)
 * - Tarifa automática según ruta admin (baseFare)
 * - Selector de ruta origen→destino
 * - Conductor/admin puede ajustar precio si no hay tarifa fija
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  FlatList, ActivityIndicator, Modal, ScrollView,
  Image, Platform,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot,
  addDoc, serverTimestamp, doc, getDoc,
} from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { Plus, X, Package, Truck, Camera, FileText, MessageCircle, Star, MapPin, ChevronDown, DollarSign } from "lucide-react-native";
import OrderChat from "../../components/OrderChat";

type PackageMode = "send" | "pickup";

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  baseFare?: number;
  farePackage?: number;
  isActive: boolean;
}

interface PackageDoc {
  id: string;
  mode: PackageMode;
  description?: string;
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
  senderName?: string;
  senderCedula?: string;
  senderPhone?: string;
  packageDescription?: string;
  packageWeight?: string;
  cedulaImageUrl?: string;
  authCode?: string;
  status: string;
  driverId?: string;
  fare?: number;
  routeId?: string;
  originName?: string;
  destinationName?: string;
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
  pending: "#F59E0B", authorized: "#3B82F6", picked_up: "#8B5CF6",
  in_transit: "#8B5CF6", delivered: "#10B981", cancelled: "#EF4444",
};
const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente", authorized: "Autorizado", picked_up: "Recogido",
  in_transit: "En tránsito", delivered: "Entregado", cancelled: "Cancelado",
};

async function pickImage(): Promise<{ uri: string; blob: Blob } | null> {
  if (Platform.OS === "web") {
    return new Promise(resolve => {
      const input = document.createElement("input");
      input.type = "file"; input.accept = "image/*";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        resolve({ uri: URL.createObjectURL(file), blob: file });
      };
      input.click();
    });
  }
  try {
    const IP = require("expo-image-picker");
    const perm = await IP.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const result = await IP.launchImageLibraryAsync({ mediaTypes: IP.MediaTypeOptions.Images, quality: 0.7 });
    if (result.canceled) return null;
    const asset = result.assets[0];
    const resp = await fetch(asset.uri);
    const blob = await resp.blob();
    return { uri: asset.uri, blob };
  } catch { return null; }
}

/** Tarifa efectiva de la ruta para paquetes */
function getRouteFare(route: Route): number | null {
  // farePackage tiene prioridad, sino baseFare
  if (route.farePackage != null) return route.farePackage;
  if (route.baseFare != null) return route.baseFare;
  return null;
}

export default function PackagesScreen() {
  const { user } = useAuth();
  const [packages, setPackages] = useState<PackageDoc[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<PackageMode>("send");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [driverInfos, setDriverInfos] = useState<Record<string, DriverInfo>>({});
  const [chatOrder, setChatOrder] = useState<PackageDoc | null>(null);

  // Route selector
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [routeSearch, setRouteSearch] = useState("");

  const [sendForm, setSendForm] = useState({
    description: "", recipientName: "", recipientPhone: "", deliveryAddress: "",
  });
  const [pickupForm, setPickupForm] = useState({
    senderName: "", senderCedula: "", senderPhone: "",
    packageDescription: "", packageWeight: "",
  });
  const [cedulaImage, setCedulaImage] = useState<{ uri: string; blob: Blob } | null>(null);
  const [uploading, setUploading] = useState(false);

  // Load routes
  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.ROUTES), where("isActive", "==", true));
    return onSnapshot(q, snap => {
      setRoutes(snap.docs.map(d => ({ ...d.data(), id: d.id } as Route)));
    });
  }, []);

  // Load user packages
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, COLLECTIONS.PACKAGES),
      where("senderId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      const docs = snap.docs.map(d => ({ ...d.data(), id: d.id } as PackageDoc));
      setPackages(docs);
      setLoading(false);
      docs.forEach(p => {
        if (p.driverId && !driverInfos[p.driverId]) {
          getDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, p.driverId)).then(dp => {
            if (dp.exists()) {
              const data = dp.data();
              setDriverInfos(prev => ({
                ...prev,
                [p.driverId!]: {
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
    }, (e) => { console.error("[packages] snapshot error:", e); setLoading(false); });
  }, [user]);

  const computedFare = selectedRoute ? getRouteFare(selectedRoute) : null;

  const submitSend = async () => {
    const { description, recipientName, recipientPhone, deliveryAddress } = sendForm;
    if (!description || !recipientName || !recipientPhone || !deliveryAddress) {
      setError("Completa todos los campos"); return;
    }
    setError(null); setSending(true);
    try {
      await addDoc(collection(db, COLLECTIONS.PACKAGES), {
        senderId: user!.uid,
        mode: "send",
        ...sendForm,
        routeId: selectedRoute?.id ?? null,
        originName: selectedRoute?.originName ?? null,
        destinationName: selectedRoute?.destinationName ?? null,
        fare: computedFare ?? null,
        status: "pending",
        createdAt: serverTimestamp(),
      });
      setSendForm({ description: "", recipientName: "", recipientPhone: "", deliveryAddress: "" });
      setSelectedRoute(null);
      setShowForm(false);
      setSuccessMsg("Paquete registrado para envío");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (e: any) {
      setError(`Error: ${e?.message ?? e?.code ?? "desconocido"}`);
    } finally { setSending(false); }
  };

  const submitPickup = async () => {
    const { senderName, senderCedula, senderPhone, packageDescription } = pickupForm;
    if (!senderName || !senderCedula || !senderPhone || !packageDescription) {
      setError("Completa los campos obligatorios"); return;
    }
    if (!cedulaImage) { setError("Debes adjuntar una foto de tu cédula"); return; }
    setError(null); setSending(true);
    try {
      setUploading(true);
      const path = `cedulas/${user!.uid}_${Date.now()}.jpg`;
      const sRef = storageRef(storage, path);
      await uploadBytes(sRef, cedulaImage.blob);
      const cedulaImageUrl = await getDownloadURL(sRef);
      setUploading(false);
      const authCode = `PKG-${Date.now().toString(36).toUpperCase()}`;
      await addDoc(collection(db, COLLECTIONS.PACKAGES), {
        senderId: user!.uid,
        mode: "pickup",
        ...pickupForm,
        cedulaImageUrl,
        authCode,
        authDownloadedBy: [],
        routeId: selectedRoute?.id ?? null,
        originName: selectedRoute?.originName ?? null,
        destinationName: selectedRoute?.destinationName ?? null,
        fare: computedFare ?? null,
        status: "pending",
        createdAt: serverTimestamp(),
      });
      setPickupForm({ senderName: "", senderCedula: "", senderPhone: "", packageDescription: "", packageWeight: "" });
      setCedulaImage(null);
      setSelectedRoute(null);
      setShowForm(false);
      setSuccessMsg(`Solicitud creada. Código: ${authCode}`);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (e: any) {
      setUploading(false);
      setError(`Error: ${e?.message ?? e?.code ?? "desconocido"}`);
    } finally { setSending(false); }
  };

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", {
      dateStyle: "short", timeStyle: "short",
    });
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
        <Text style={s.title}>Paquetes</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => { setShowForm(!showForm); setError(null); }}>
          {showForm ? <X size={20} color="#000" strokeWidth={2.5} /> : <Plus size={20} color="#000" strokeWidth={2.5} />}
        </TouchableOpacity>
      </View>

      {successMsg && (
        <View style={s.successBanner}><Text style={s.successText}>{successMsg}</Text></View>
      )}

      {showForm && (
        <ScrollView style={s.formScroll} contentContainerStyle={s.form}>
          {/* Mode toggle */}
          <View style={s.modeRow}>
            <TouchableOpacity style={[s.modeBtn, formMode === "send" && s.modeBtnActive]} onPress={() => setFormMode("send")}>
              <Truck size={16} color={formMode === "send" ? "#000" : "#888"} strokeWidth={2} />
              <Text style={[s.modeBtnText, formMode === "send" && s.modeBtnTextActive]}>Enviar paquete</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.modeBtn, formMode === "pickup" && s.modeBtnActive]} onPress={() => setFormMode("pickup")}>
              <Package size={16} color={formMode === "pickup" ? "#000" : "#888"} strokeWidth={2} />
              <Text style={[s.modeBtnText, formMode === "pickup" && s.modeBtnTextActive]}>Recoger paquete</Text>
            </TouchableOpacity>
          </View>

          {/* Route selector */}
          <Text style={s.sectionTitle}>Ruta</Text>
          <TouchableOpacity style={s.routeSelector} onPress={() => setShowRoutePicker(true)}>
            {selectedRoute ? (
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <MapPin size={13} color="#F97316" strokeWidth={2} />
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

          {/* Form fields */}
          {formMode === "send" ? (
            <>
              <Text style={s.sectionTitle}>Datos del envío</Text>
              {[
                { key: "description", label: "Descripción del paquete" },
                { key: "recipientName", label: "Nombre del destinatario" },
                { key: "recipientPhone", label: "Teléfono del destinatario" },
                { key: "deliveryAddress", label: "Dirección de entrega" },
              ].map(f => (
                <TextInput key={f.key} style={s.input} placeholder={f.label} placeholderTextColor="#555"
                  value={(sendForm as any)[f.key]}
                  onChangeText={v => setSendForm(p => ({ ...p, [f.key]: v }))} />
              ))}
            </>
          ) : (
            <>
              <Text style={s.sectionTitle}>Datos para recogida</Text>
              <Text style={s.hint}>El conductor descargará tu autorización (foto de cédula) para retirar el paquete.</Text>
              {[
                { key: "senderName", label: "Tu nombre completo" },
                { key: "senderCedula", label: "Número de cédula" },
                { key: "senderPhone", label: "Teléfono de contacto" },
                { key: "packageDescription", label: "Descripción del paquete *" },
                { key: "packageWeight", label: "Peso aproximado (kg)" },
              ].map(f => (
                <TextInput key={f.key} style={s.input} placeholder={f.label} placeholderTextColor="#555"
                  value={(pickupForm as any)[f.key]}
                  onChangeText={v => setPickupForm(p => ({ ...p, [f.key]: v }))} />
              ))}
              <Text style={s.sectionTitle}>Foto de la cédula *</Text>
              <TouchableOpacity style={s.cedulaBtn} onPress={async () => { const img = await pickImage(); if (img) setCedulaImage(img); }}>
                {cedulaImage
                  ? <Image source={{ uri: cedulaImage.uri }} style={s.cedulaPreview} resizeMode="cover" />
                  : <View style={s.cedulaPlaceholder}>
                      <Camera size={28} color="#555" strokeWidth={1.5} />
                      <Text style={s.cedulaPlaceholderText}>Toca para adjuntar foto de cédula</Text>
                    </View>
                }
              </TouchableOpacity>
              {cedulaImage && (
                <TouchableOpacity onPress={() => setCedulaImage(null)} style={s.removeImg}>
                  <X size={14} color="#EF4444" />
                  <Text style={{ color: "#EF4444", fontSize: 12 }}>Quitar imagen</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          {error && <Text style={s.errorText}>{error}</Text>}

          <TouchableOpacity style={s.btn} onPress={formMode === "send" ? submitSend : submitPickup} disabled={sending || uploading}>
            {sending || uploading
              ? <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <ActivityIndicator color="#000" size="small" />
                  <Text style={s.btnText}>{uploading ? "Subiendo cédula..." : "Procesando..."}</Text>
                </View>
              : <Text style={s.btnText}>{formMode === "send" ? "Registrar envío" : "Solicitar recogida"}</Text>
            }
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
          {/* Clear selection option */}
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
                      <MapPin size={14} color="#F97316" strokeWidth={2} />
                      <Text style={s.routeOptionText}>{r.originName}</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, marginLeft: 2 }}>
                      <Text style={s.routeArrow}>↓</Text>
                      <MapPin size={14} color="#10B981" strokeWidth={2} />
                      <Text style={s.routeOptionDest}>{r.destinationName}</Text>
                    </View>
                  </View>
                  {fare != null ? (
                    <Text style={s.routeOptionFare}>${fare.toFixed(2)}</Text>
                  ) : (
                    <Text style={s.routeOptionNoFare}>Precio a definir</Text>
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

      {chatOrder && (
        <OrderChat
          orderId={chatOrder.id}
          orderType="package"
          orderLabel={`Paquete · ${chatOrder.mode === "send" ? (chatOrder.description ?? "") : (chatOrder.packageDescription ?? "")}`}
          driverId={chatOrder.driverId}
          status={chatOrder.status}
          onClose={() => setChatOrder(null)}
          onRated={() => setChatOrder(null)}
        />
      )}

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={packages}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => (
            <View style={s.card}>
              <View style={s.cardTop}>
                <View style={s.typeTag}>
                  {item.mode === "pickup"
                    ? <Package size={14} color="#3B82F6" strokeWidth={2} />
                    : <Truck size={14} color="#F97316" strokeWidth={2} />}
                  <Text style={[s.typeLabel, { color: item.mode === "pickup" ? "#3B82F6" : "#F97316" }]}>
                    {item.mode === "pickup" ? "Recogida" : "Envío"}
                  </Text>
                </View>
                <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
                  <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
                </View>
              </View>

              {/* Route info */}
              {item.originName && item.destinationName && (
                <View style={s.routeInfo}>
                  <MapPin size={11} color="#F97316" strokeWidth={2} />
                  <Text style={s.routeInfoText}>{item.originName} → {item.destinationName}</Text>
                </View>
              )}

              {item.mode === "send" ? (
                <>
                  <Text style={s.cardTitle}>{item.description}</Text>
                  <Text style={s.cardSub}>Para: {item.recipientName} · {item.recipientPhone}</Text>
                  <Text style={s.cardSub}>Dirección: {item.deliveryAddress}</Text>
                </>
              ) : (
                <>
                  <Text style={s.cardTitle}>{item.packageDescription}</Text>
                  <Text style={s.cardSub}>Remitente: {item.senderName} · C.I. {item.senderCedula}</Text>
                  {item.packageWeight ? <Text style={s.cardSub}>Peso: {item.packageWeight} kg</Text> : null}
                  {item.authCode && (
                    <View style={s.authRow}>
                      <FileText size={12} color="#F97316" />
                      <Text style={s.authCode}>Código: {item.authCode}</Text>
                    </View>
                  )}
                </>
              )}

              {/* Fare display */}
              {item.fare != null ? (
                <View style={s.fareRow}>
                  <DollarSign size={13} color="#10B981" strokeWidth={2} />
                  <Text style={s.fareText}>Tarifa: ${item.fare.toFixed(2)}</Text>
                </View>
              ) : (
                <Text style={s.pendingFare}>Tarifa: pendiente de asignación</Text>
              )}

              <Text style={s.time}>{formatTime(item.createdAt)}</Text>

              {/* Driver info */}
              {item.driverId && ["accepted", "authorized", "picked_up", "in_transit"].includes(item.status) && (() => {
                const driver = driverInfos[item.driverId];
                return (
                  <View style={s.driverBox}>
                    <View style={s.driverRow}>
                      <Truck size={13} color="#F97316" strokeWidth={2} />
                      <Text style={s.driverLabel}>Conductor asignado</Text>
                    </View>
                    {driver?.name && <Text style={s.driverInfo}>👤 {driver.name}</Text>}
                    {driver?.phone && <Text style={s.driverInfo}>📱 {driver.phone}</Text>}
                    {driver?.vehicleModel && <Text style={s.driverInfo}>🚗 {driver.vehicleModel}</Text>}
                    {driver?.vehiclePlate && <Text style={s.driverInfo}>🔖 {driver.vehiclePlate}</Text>}
                    {!driver && <Text style={s.driverInfo}>Cargando info del conductor...</Text>}
                  </View>
                );
              })()}

              {item.status === "delivered" && item.rated && (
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

              {(["accepted", "authorized", "picked_up", "in_transit", "delivered"].includes(item.status)) && (
                <TouchableOpacity
                  style={[s.chatBtn, item.status === "delivered" && !item.rated && s.chatBtnRate]}
                  onPress={() => setChatOrder(item)}
                >
                  {item.status === "delivered" && !item.rated ? (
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
          )}
          ListEmptyComponent={<Text style={s.empty}>No tienes paquetes aún</Text>}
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
  successBanner: { marginHorizontal: 16, marginBottom: 4, backgroundColor: "#10B98122", borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "#10B981" },
  successText: { color: "#10B981", fontSize: 13, fontWeight: "600", textAlign: "center" },
  formScroll: { maxHeight: 580 },
  form: { margin: 16, padding: 16, backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#222", gap: 10 },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: 12, backgroundColor: "#0A0A0A", borderRadius: 10, borderWidth: 1, borderColor: "#2a2a2a" },
  modeBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  modeBtnText: { color: "#888", fontWeight: "700", fontSize: 12 },
  modeBtnTextActive: { color: "#000" },
  sectionTitle: { color: "#fff", fontWeight: "700", fontSize: 14, marginTop: 4 },
  hint: { color: "#666", fontSize: 12, lineHeight: 18 },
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
  // Cedula
  cedulaBtn: { borderRadius: 10, overflow: "hidden", borderWidth: 1, borderColor: "#333", borderStyle: "dashed" },
  cedulaPlaceholder: { alignItems: "center", justifyContent: "center", padding: 32, gap: 8 },
  cedulaPlaceholderText: { color: "#555", fontSize: 13, textAlign: "center" },
  cedulaPreview: { width: "100%", height: 160 },
  removeImg: { flexDirection: "row", alignItems: "center", gap: 6 },
  errorText: { color: "#EF4444", fontSize: 13, textAlign: "center" },
  btn: { backgroundColor: "#F97316", borderRadius: 10, padding: 14, alignItems: "center" },
  btnText: { color: "#000", fontWeight: "700" },
  // Route picker modal
  pickerModal: { flex: 1, backgroundColor: "#0A0A0A" },
  pickerHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#222" },
  pickerTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  pickerSearch: { margin: 16, backgroundColor: "#141414", borderRadius: 10, padding: 14, color: "#fff", fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A" },
  routeOption: { flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: "#141414", gap: 12 },
  routeOptionActive: { backgroundColor: "#F9731611" },
  routeOptionText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  routeOptionDest: { color: "#aaa", fontSize: 14 },
  routeArrow: { color: "#555", fontSize: 14, marginLeft: 2 },
  routeOptionFare: { color: "#10B981", fontWeight: "800", fontSize: 16 },
  routeOptionNoFare: { color: "#F59E0B", fontSize: 12, fontWeight: "600" },
  noRoutes: { textAlign: "center", color: "#555", marginTop: 40, fontSize: 14 },
  // Cards
  card: { backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222", gap: 4 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  typeTag: { flexDirection: "row", alignItems: "center", gap: 5 },
  typeLabel: { fontSize: 12, fontWeight: "700" },
  cardTitle: { color: "#fff", fontWeight: "600", fontSize: 15 },
  cardSub: { color: "#777", fontSize: 12 },
  authRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  authCode: { color: "#F97316", fontSize: 12, fontWeight: "700" },
  routeInfo: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 2 },
  routeInfoText: { color: "#888", fontSize: 12 },
  fareRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 },
  fareText: { color: "#10B981", fontSize: 13, fontWeight: "700" },
  pendingFare: { color: "#555", fontSize: 12, fontStyle: "italic", marginTop: 2 },
  time: { color: "#444", fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  empty: { color: "#555", textAlign: "center", marginTop: 40 },
  driverBox: { marginTop: 10, padding: 10, backgroundColor: "#0D0D0D", borderRadius: 10, borderWidth: 1, borderColor: "#F9731633", gap: 3 },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  driverLabel: { color: "#F97316", fontSize: 11, fontWeight: "700" },
  driverInfo: { color: "#bbb", fontSize: 13 },
  chatBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderWidth: 1, borderColor: "#F97316", borderRadius: 10, paddingVertical: 9, marginTop: 6 },
  chatBtnRate: { backgroundColor: "#F9731611" },
  chatBtnText: { color: "#F97316", fontWeight: "700", fontSize: 13 },
  ratedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  ratedText: { color: "#555", fontSize: 11, marginLeft: 4 },
});
