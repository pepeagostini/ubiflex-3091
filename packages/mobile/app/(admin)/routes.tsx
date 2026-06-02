/**
 * (admin)/routes.tsx — Gestión de rutas con geocodificación automática de ciudades
 * Al escribir el nombre de la ciudad, busca coords via Nominatim (OpenStreetMap) automáticamente.
 */
import { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Modal, Alert, ActivityIndicator, ScrollView, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  collection, query, orderBy, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { MapPin, Plus, Edit2, Trash2, ToggleLeft, ToggleRight, X, Search } from "lucide-react-native";

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  baseFare?: number;
  fareRide?: number;
  farePackage?: number;
  fareShopping?: number;
  isActive: boolean;
  createdAt?: any;
}

const EMPTY_FORM = {
  originName: "", destinationName: "",
  originLat: undefined as number | undefined,
  originLng: undefined as number | undefined,
  destinationLat: undefined as number | undefined,
  destinationLng: undefined as number | undefined,
  baseFare: undefined as number | undefined,
  fareRide: undefined as number | undefined,
  farePackage: undefined as number | undefined,
  fareShopping: undefined as number | undefined,
  isActive: true,
};

// Geocodifica una ciudad via Nominatim (gratis, sin API key)
async function geocodeCity(name: string): Promise<{ lat: number; lng: number } | null> {
  if (!name.trim()) return null;
  try {
    const encoded = encodeURIComponent(name.trim() + ", Venezuela");
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1`,
      { headers: { "Accept-Language": "es", "User-Agent": "UbiFlex-Admin/1.0" } }
    );
    const data = await res.json();
    if (data?.length > 0) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
  } catch {}
  return null;
}

export default function AdminRoutes() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Route | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [geoLoading, setGeoLoading] = useState({ origin: false, destination: false });
  const [search, setSearch] = useState("");

  // Debounce timers
  const originTimer = useRef<any>(null);
  const destTimer = useRef<any>(null);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.ROUTES), orderBy("createdAt", "desc"));
    return onSnapshot(q, snap => {
      setRoutes(snap.docs.map(d => ({ ...d.data(), id: d.id } as Route)));
      setLoading(false);
    });
  }, []);

  // Auto-geocode cuando el usuario deja de escribir 800ms
  function handleOriginChange(v: string) {
    setForm(p => ({ ...p, originName: v, originLat: undefined, originLng: undefined }));
    clearTimeout(originTimer.current);
    if (v.trim().length < 3) return;
    originTimer.current = setTimeout(async () => {
      setGeoLoading(p => ({ ...p, origin: true }));
      const coords = await geocodeCity(v);
      setGeoLoading(p => ({ ...p, origin: false }));
      if (coords) {
        setForm(p => ({ ...p, originLat: coords.lat, originLng: coords.lng }));
      }
    }, 800);
  }

  function handleDestChange(v: string) {
    setForm(p => ({ ...p, destinationName: v, destinationLat: undefined, destinationLng: undefined }));
    clearTimeout(destTimer.current);
    if (v.trim().length < 3) return;
    destTimer.current = setTimeout(async () => {
      setGeoLoading(p => ({ ...p, destination: true }));
      const coords = await geocodeCity(v);
      setGeoLoading(p => ({ ...p, destination: false }));
      if (coords) {
        setForm(p => ({ ...p, destinationLat: coords.lat, destinationLng: coords.lng }));
      }
    }, 800);
  }

  function openNew() {
    setForm({ ...EMPTY_FORM });
    setEditing(null);
    setShowModal(true);
  }

  function openEdit(r: Route) {
    setForm({
      originName: r.originName, destinationName: r.destinationName,
      originLat: r.originLat, originLng: r.originLng,
      destinationLat: r.destinationLat, destinationLng: r.destinationLng,
      baseFare: r.baseFare,
      fareRide: r.fareRide, farePackage: r.farePackage, fareShopping: r.fareShopping,
      isActive: r.isActive,
    });
    setEditing(r);
    setShowModal(true);
  }

  async function save() {
    if (!form.originName.trim() || !form.destinationName.trim()) {
      Alert.alert("Error", "Origen y destino son requeridos");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, COLLECTIONS.ROUTES, editing.id), { ...form });
      } else {
        await addDoc(collection(db, COLLECTIONS.ROUTES), { ...form, createdAt: serverTimestamp() });
      }
      setShowModal(false);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(r: Route) {
    await updateDoc(doc(db, COLLECTIONS.ROUTES, r.id), { isActive: !r.isActive });
  }

  function confirmDelete(r: Route) {
    Alert.alert("Eliminar ruta", `¿Eliminar ${r.originName} → ${r.destinationName}?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: () => deleteDoc(doc(db, COLLECTIONS.ROUTES, r.id)) },
    ]);
  }

  const filtered = routes.filter(r => {
    if (!search) return true;
    const s = search.toLowerCase();
    return r.originName.toLowerCase().includes(s) || r.destinationName.toLowerCase().includes(s);
  });

  const renderRoute = ({ item: r }: { item: Route }) => (
    <View style={s.card}>
      <View style={s.cardTop}>
        <View style={{ flex: 1 }}>
          <View style={s.routeRow}>
            <MapPin size={14} color="#F97316" strokeWidth={2} />
            <Text style={s.cityName}>{r.originName}</Text>
            {r.originLat && <Text style={s.coords}>{r.originLat.toFixed(4)}, {r.originLng?.toFixed(4)}</Text>}
          </View>
          <View style={s.arrow}>
            <Text style={s.arrowText}>↓</Text>
          </View>
          <View style={s.routeRow}>
            <MapPin size={14} color="#10B981" strokeWidth={2} />
            <Text style={s.cityName}>{r.destinationName}</Text>
            {r.destinationLat && <Text style={s.coords}>{r.destinationLat.toFixed(4)}, {r.destinationLng?.toFixed(4)}</Text>}
          </View>
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            {r.baseFare != null && (
              <Text style={s.fare}>Base ${r.baseFare.toFixed(2)}</Text>
            )}
            {r.fareRide != null && (
              <Text style={[s.fare, { color: "#60A5FA", fontSize: 11 }]}>🚗 ${r.fareRide.toFixed(2)}</Text>
            )}
            {r.farePackage != null && (
              <Text style={[s.fare, { color: "#FB923C", fontSize: 11 }]}>📦 ${r.farePackage.toFixed(2)}</Text>
            )}
            {r.fareShopping != null && (
              <Text style={[s.fare, { color: "#C084FC", fontSize: 11 }]}>🛒 ${r.fareShopping.toFixed(2)}</Text>
            )}
          </View>
          <TouchableOpacity
            style={[s.statusBadge, r.isActive ? s.badgeGreen : s.badgeGray]}
            onPress={() => toggleActive(r)}
          >
            <Text style={[s.badgeText, { color: r.isActive ? "#10B981" : "#6B7280" }]}>
              {r.isActive ? "Activa" : "Inactiva"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={s.actions}>
        <TouchableOpacity style={[s.btn, s.btnBlue]} onPress={() => openEdit(r)}>
          <Edit2 size={13} color="#fff" strokeWidth={2} />
          <Text style={s.btnText}>Editar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.btn, s.btnRed]} onPress={() => confirmDelete(r)}>
          <Trash2 size={13} color="#fff" strokeWidth={2} />
          <Text style={s.btnText}>Eliminar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      {/* Search + Add */}
      <View style={s.topBar}>
        <View style={s.searchWrap}>
          <Search size={15} color="#666" strokeWidth={2} />
          <TextInput
            style={s.searchInput}
            placeholder="Buscar ciudad..."
            placeholderTextColor="#666"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <TouchableOpacity style={s.addBtn} onPress={openNew}>
          <Plus size={20} color="#000" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={r => r.id}
          renderItem={renderRoute}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={s.emptyIcon}>🗺️</Text>
              <Text style={s.emptyText}>No hay rutas aún</Text>
              <Text style={s.emptySub}>Toca + para crear la primera ruta</Text>
            </View>
          }
        />
      )}

      {/* Form Modal */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={s.modal} edges={["top", "bottom"]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{editing ? "Editar ruta" : "Nueva ruta"}</Text>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <X size={22} color="#888" strokeWidth={2} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ padding: 20 }} keyboardShouldPersistTaps="handled">
            {/* Origen */}
            <Text style={s.label}>Ciudad de origen</Text>
            <View style={s.cityField}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="ej. Anaco"
                placeholderTextColor="#555"
                value={form.originName}
                onChangeText={handleOriginChange}
              />
              {geoLoading.origin && <ActivityIndicator size="small" color="#F97316" style={{ marginLeft: 8 }} />}
              {form.originLat && !geoLoading.origin && (
                <View style={s.geoTag}>
                  <Text style={s.geoText}>📍 {form.originLat.toFixed(4)}</Text>
                </View>
              )}
            </View>
            {form.originLat && (
              <Text style={s.geoConfirm}>✓ Coordenadas encontradas: {form.originLat.toFixed(5)}, {form.originLng?.toFixed(5)}</Text>
            )}

            {/* Destino */}
            <Text style={[s.label, { marginTop: 16 }]}>Ciudad de destino</Text>
            <View style={s.cityField}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="ej. Aragua de Barcelona"
                placeholderTextColor="#555"
                value={form.destinationName}
                onChangeText={handleDestChange}
              />
              {geoLoading.destination && <ActivityIndicator size="small" color="#10B981" style={{ marginLeft: 8 }} />}
              {form.destinationLat && !geoLoading.destination && (
                <View style={[s.geoTag, { backgroundColor: "#10B98122" }]}>
                  <Text style={[s.geoText, { color: "#10B981" }]}>📍 {form.destinationLat.toFixed(4)}</Text>
                </View>
              )}
            </View>
            {form.destinationLat && (
              <Text style={[s.geoConfirm, { color: "#10B981" }]}>✓ Coordenadas encontradas: {form.destinationLat.toFixed(5)}, {form.destinationLng?.toFixed(5)}</Text>
            )}

            {/* Coords manuales */}
            <Text style={[s.label, { marginTop: 16 }]}>Coordenadas manuales (opcional)</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.subLabel}>Lat origen</Text>
                <TextInput
                  style={s.input}
                  placeholder="9.4357"
                  placeholderTextColor="#555"
                  keyboardType="decimal-pad"
                  value={form.originLat?.toString() ?? ""}
                  onChangeText={v => setForm(p => ({ ...p, originLat: parseFloat(v) || undefined }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.subLabel}>Lng origen</Text>
                <TextInput
                  style={s.input}
                  placeholder="-64.4739"
                  placeholderTextColor="#555"
                  keyboardType="decimal-pad"
                  value={form.originLng?.toString() ?? ""}
                  onChangeText={v => setForm(p => ({ ...p, originLng: parseFloat(v) || undefined }))}
                />
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.subLabel}>Lat destino</Text>
                <TextInput
                  style={s.input}
                  placeholder="10.0601"
                  placeholderTextColor="#555"
                  keyboardType="decimal-pad"
                  value={form.destinationLat?.toString() ?? ""}
                  onChangeText={v => setForm(p => ({ ...p, destinationLat: parseFloat(v) || undefined }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.subLabel}>Lng destino</Text>
                <TextInput
                  style={s.input}
                  placeholder="-64.8134"
                  placeholderTextColor="#555"
                  keyboardType="decimal-pad"
                  value={form.destinationLng?.toString() ?? ""}
                  onChangeText={v => setForm(p => ({ ...p, destinationLng: parseFloat(v) || undefined }))}
                />
              </View>
            </View>

            {/* Tarifas */}
            <Text style={[s.label, { marginTop: 16 }]}>Tarifa base — todos los servicios (USD)</Text>
            <TextInput
              style={s.input}
              placeholder="ej. 5.00 (aplica si no hay tarifa específica)"
              placeholderTextColor="#555"
              keyboardType="decimal-pad"
              value={form.baseFare?.toString() ?? ""}
              onChangeText={v => setForm(p => ({ ...p, baseFare: parseFloat(v) || undefined }))}
            />

            <Text style={[s.label, { marginTop: 12 }]}>🚗 Tarifa viajes (USD)</Text>
            <TextInput
              style={s.input}
              placeholder="deja vacío = usa tarifa base"
              placeholderTextColor="#555"
              keyboardType="decimal-pad"
              value={form.fareRide?.toString() ?? ""}
              onChangeText={v => setForm(p => ({ ...p, fareRide: parseFloat(v) || undefined }))}
            />

            <Text style={[s.label, { marginTop: 12 }]}>📦 Tarifa paquetería (USD)</Text>
            <TextInput
              style={s.input}
              placeholder="deja vacío = usa tarifa base"
              placeholderTextColor="#555"
              keyboardType="decimal-pad"
              value={form.farePackage?.toString() ?? ""}
              onChangeText={v => setForm(p => ({ ...p, farePackage: parseFloat(v) || undefined }))}
            />

            <Text style={[s.label, { marginTop: 12 }]}>🛒 Tarifa compras (USD)</Text>
            <TextInput
              style={s.input}
              placeholder="deja vacío = usa tarifa base"
              placeholderTextColor="#555"
              keyboardType="decimal-pad"
              value={form.fareShopping?.toString() ?? ""}
              onChangeText={v => setForm(p => ({ ...p, fareShopping: parseFloat(v) || undefined }))}
            />

            {/* Activa toggle */}
            <View style={s.toggleRow}>
              <Text style={s.label}>Ruta activa</Text>
              <TouchableOpacity
                style={[s.toggle, form.isActive && s.toggleOn]}
                onPress={() => setForm(p => ({ ...p, isActive: !p.isActive }))}
              >
                <Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>
                  {form.isActive ? "Sí" : "No"}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[s.saveBtn, (saving || geoLoading.origin || geoLoading.destination) && { opacity: 0.6 }]}
              onPress={save}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#000" /> : (
                <Text style={s.saveBtnText}>{editing ? "Guardar cambios" : "Crear ruta"}</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  topBar: { flexDirection: "row", padding: 16, gap: 10, alignItems: "center" },
  searchWrap: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: "#141414", borderRadius: 12, paddingHorizontal: 12, gap: 8, borderWidth: 1, borderColor: "#2A2A2A" },
  searchInput: { flex: 1, color: "#fff", paddingVertical: 10, fontSize: 14 },
  addBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: "#141414", borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#2A2A2A" },
  cardTop: { flexDirection: "row", gap: 12 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  cityName: { color: "#F9FAFB", fontWeight: "600", fontSize: 14, flex: 1 },
  coords: { color: "#555", fontSize: 10 },
  arrow: { marginLeft: 4, marginVertical: 2 },
  arrowText: { color: "#555", fontSize: 14 },
  fare: { color: "#F97316", fontWeight: "700", fontSize: 16 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  badgeGreen: { backgroundColor: "#10B98115", borderColor: "#10B98130" },
  badgeGray: { backgroundColor: "#6B728015", borderColor: "#6B728030" },
  badgeText: { fontSize: 11, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 8, paddingVertical: 8 },
  btnText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  btnBlue: { backgroundColor: "#2563EB" },
  btnRed: { backgroundColor: "#DC2626" },
  empty: { alignItems: "center", marginTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  emptySub: { color: "#666", fontSize: 13, marginTop: 4 },
  // Modal
  modal: { flex: 1, backgroundColor: "#0A0A0A" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1, borderBottomColor: "#2A2A2A" },
  modalTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  label: { color: "#9CA3AF", fontSize: 13, marginBottom: 6, marginTop: 4 },
  subLabel: { color: "#666", fontSize: 11, marginBottom: 4 },
  input: { backgroundColor: "#141414", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: "#F9FAFB", fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A" },
  cityField: { flexDirection: "row", alignItems: "center" },
  geoTag: { marginLeft: 8, backgroundColor: "#F9731622", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  geoText: { color: "#F97316", fontSize: 11, fontWeight: "600" },
  geoConfirm: { color: "#F97316", fontSize: 11, marginTop: 4, marginLeft: 2 },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 4 },
  toggle: { backgroundColor: "#374151", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  toggleOn: { backgroundColor: "#16A34A" },
  saveBtn: { backgroundColor: "#F97316", borderRadius: 14, paddingVertical: 15, alignItems: "center", marginTop: 24, marginBottom: 40 },
  saveBtnText: { color: "#000", fontWeight: "800", fontSize: 16 },
});
