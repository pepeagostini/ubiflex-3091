/**
 * (admin)/drivers.tsx — CRUD completo de conductores + membresía
 * Crear, editar, eliminar, asignar membresía.
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Modal, Alert, ActivityIndicator, ScrollView, RefreshControl, Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  collection, query, orderBy, onSnapshot, doc,
  updateDoc, deleteDoc, setDoc, serverTimestamp, getDoc,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { Plus, Edit2, Trash2, Star, X, Search, Shield } from "lucide-react-native";

const MEMBERSHIP_PLANS = [
  { id: "basic",    label: "Básico",       badge: "",   commission: 12, maxRides: 100,  price: 20, color: "#6B7280",
    perks: ["100 viajes/mes", "12% comisión", "Soporte estándar"] },
  { id: "standard", label: "⭐ Estándar",  badge: "⭐", commission: 10, maxRides: 300,  price: 35, color: "#F59E0B",
    perks: ["300 viajes/mes", "10% comisión", "Soporte prioritario"] },
  { id: "premium",  label: "🏆 Premium",   badge: "🏆", commission: 7,  maxRides: null, price: 60, color: "#8B5CF6",
    perks: ["Viajes ilimitados", "7% comisión", "Rutas premium", "Soporte 24/7"] },
];

const EMPTY_DRIVER = {
  displayName: "", email: "", phone: "",
  vehiclePlate: "", vehicleModel: "", vehicleColor: "", vehicleType: "car",
  licenseNumber: "", isVerified: false,
};

interface Driver {
  id: string;
  displayName?: string;
  email?: string;
  phone?: string;
  status?: string;
  isVerified?: boolean;
  rating?: number;
  totalRides?: number;
  vehicle?: { plate?: string; model?: string; color?: string; type?: string };
  vehiclePlate?: string;
  vehicleModel?: string;
  vehicleColor?: string;
  vehicleType?: string;
  membership?: { plan: string; expiresAt?: string; assignedBy?: string; assignedAt?: string };
  createdAt?: any;
}

export default function AdminDriversScreen() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  // Edit/New modal
  const [editModal, setEditModal] = useState(false);
  const [editMode, setEditMode] = useState<"edit" | "new">("edit");
  const [selected, setSelected] = useState<Driver | null>(null);
  const [draft, setDraft] = useState({ ...EMPTY_DRIVER });
  const [saving, setSaving] = useState(false);

  // Membership modal
  const [memberModal, setMemberModal] = useState(false);
  const [memberTarget, setMemberTarget] = useState<Driver | null>(null);
  const [memberSaving, setMemberSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.DRIVER_PROFILES), orderBy("createdAt", "desc"));
    return onSnapshot(q, async snap => {
      const list: Driver[] = [];
      for (const d of snap.docs) {
        const data: Driver = { ...d.data() as Driver, id: d.id };
        // merge user info
        try {
          const u = await getDoc(doc(db, COLLECTIONS.USERS, d.id));
          if (u.exists()) {
            const ud = u.data() as any;
            data.displayName = data.displayName || ud.displayName || ud.name;
            data.email = data.email || ud.email;
            data.phone = data.phone || ud.phone;
          }
        } catch {}
        list.push(data);
      }
      setDrivers(list);
      setLoading(false);
      setRefreshing(false);
    });
  }, []);

  const filtered = drivers.filter(d => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (d.displayName || "").toLowerCase().includes(s) ||
      (d.email || "").toLowerCase().includes(s) ||
      (d.vehiclePlate || d.vehicle?.plate || "").toLowerCase().includes(s) ||
      (d.phone || "").includes(s)
    );
  });

  function openNew() {
    setDraft({ ...EMPTY_DRIVER });
    setEditMode("new");
    setSelected(null);
    setEditModal(true);
  }

  function openEdit(d: Driver) {
    setDraft({
      displayName: d.displayName || "",
      email: d.email || "",
      phone: d.phone || "",
      vehiclePlate: d.vehiclePlate || d.vehicle?.plate || "",
      vehicleModel: d.vehicleModel || d.vehicle?.model || "",
      vehicleColor: d.vehicleColor || d.vehicle?.color || "",
      vehicleType: d.vehicleType || d.vehicle?.type || "car",
      licenseNumber: (d as any).licenseNumber || "",
      isVerified: d.isVerified || false,
    });
    setEditMode("edit");
    setSelected(d);
    setEditModal(true);
  }

  async function saveDriver() {
    if (!draft.vehiclePlate.trim()) {
      Alert.alert("Error", "La placa del vehículo es requerida");
      return;
    }
    setSaving(true);
    try {
      if (editMode === "new") {
        const id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
        const vehicleDoc = { plate: draft.vehiclePlate, model: draft.vehicleModel, color: draft.vehicleColor, type: draft.vehicleType };
        await setDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id), {
          uid: id, userId: id,
          displayName: draft.displayName,
          email: draft.email,
          phone: draft.phone,
          vehicle: vehicleDoc,
          vehiclePlate: draft.vehiclePlate,
          vehicleModel: draft.vehicleModel,
          vehicleColor: draft.vehicleColor,
          vehicleType: draft.vehicleType,
          licenseNumber: draft.licenseNumber,
          isVerified: draft.isVerified,
          isOnline: false, isAvailable: false,
          rating: 0, totalRatings: 0, totalRides: 0,
          earnings: { today: 0, week: 0, month: 0, total: 0 },
          createdAt: serverTimestamp(),
        });
        // Also create users doc
        await setDoc(doc(db, COLLECTIONS.USERS, id), {
          uid: id, name: draft.displayName, email: draft.email,
          phone: draft.phone, role: "driver", status: "active",
          totalRides: 0, points: 0, avatarUrl: null, fcmToken: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      } else if (selected) {
        const vehicleDoc = { plate: draft.vehiclePlate, model: draft.vehicleModel, color: draft.vehicleColor, type: draft.vehicleType };
        await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, selected.id), {
          displayName: draft.displayName,
          email: draft.email,
          phone: draft.phone,
          vehicle: vehicleDoc,
          vehiclePlate: draft.vehiclePlate,
          vehicleModel: draft.vehicleModel,
          vehicleColor: draft.vehicleColor,
          vehicleType: draft.vehicleType,
          licenseNumber: draft.licenseNumber,
          isVerified: draft.isVerified,
          updatedAt: serverTimestamp(),
        });
      }
      setEditModal(false);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(d: Driver) {
    Alert.alert(
      "Eliminar conductor",
      `¿Eliminar a ${d.displayName || d.email || d.id}?\nEsta acción no se puede deshacer.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, d.id));
            } catch (e: any) {
              Alert.alert("Error", e.message);
            }
          },
        },
      ]
    );
  }

  async function assignMembership(planId: string) {
    if (!memberTarget) return;
    setMemberSaving(true);
    try {
      const now = new Date();
      const expires = new Date(now);
      expires.setMonth(expires.getMonth() + 1);
      await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, memberTarget.id), {
        membership: {
          plan: planId,
          assignedAt: now.toISOString(),
          expiresAt: expires.toISOString(),
          assignedBy: "admin",
        },
        updatedAt: serverTimestamp(),
      });
      setMemberModal(false);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setMemberSaving(false);
    }
  }

  async function toggleVerified(d: Driver) {
    await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, d.id), {
      isVerified: !d.isVerified,
      verificationStatus: !d.isVerified ? "approved" : "pending",
      updatedAt: serverTimestamp(),
    });
  }

  const renderDriver = ({ item: d }: { item: Driver }) => {
    const plan = MEMBERSHIP_PLANS.find(p => p.id === d.membership?.plan);
    const plate = d.vehiclePlate || d.vehicle?.plate;
    const model = d.vehicleModel || d.vehicle?.model;
    const color = d.vehicleColor || d.vehicle?.color;

    return (
      <View style={s.card}>
        <View style={s.cardHeader}>
          <View style={[s.avatar, { backgroundColor: plan ? plan.color : "#374151" }]}>
            <Text style={s.avatarText}>{(d.displayName || d.email || "?")[0].toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{d.displayName || "Sin nombre"}</Text>
            <Text style={s.sub}>{d.email}</Text>
            {plate && <Text style={s.sub}>🚗 {plate} · {model} · {color}</Text>}
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            <View style={[s.badge, d.isVerified ? s.badgeGreen : s.badgeOrange]}>
              <Text style={[s.badgeText, { color: d.isVerified ? "#10B981" : "#F59E0B" }]}>
                {d.isVerified ? "✓ Verificado" : "Pendiente"}
              </Text>
            </View>
            {plan && (
              <View style={[s.badge, { backgroundColor: plan.color + "22", borderColor: plan.color + "44" }]}>
                <Text style={[s.badgeText, { color: plan.color }]}>{plan.label}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={s.statsRow}>
          <View style={s.stat}>
            <Text style={s.statVal}>{(d.rating || 0).toFixed(1)}</Text>
            <Text style={s.statLabel}>★ Rating</Text>
          </View>
          <View style={s.stat}>
            <Text style={s.statVal}>{d.totalRides || 0}</Text>
            <Text style={s.statLabel}>Viajes</Text>
          </View>
          <View style={s.stat}>
            <Text style={s.statVal}>{plan ? `${plan.commission}%` : "—"}</Text>
            <Text style={s.statLabel}>Comisión</Text>
          </View>
        </View>

        <View style={s.actions}>
          <TouchableOpacity style={[s.btn, s.btnBlue]} onPress={() => openEdit(d)}>
            <Edit2 size={12} color="#fff" strokeWidth={2} />
            <Text style={s.btnText}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.btn, s.btnPurple]} onPress={() => { setMemberTarget(d); setMemberModal(true); }}>
            <Star size={12} color="#fff" strokeWidth={2} />
            <Text style={s.btnText}>Membresía</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.btn, d.isVerified ? s.btnOrange : s.btnGreen]} onPress={() => toggleVerified(d)}>
            <Shield size={12} color="#fff" strokeWidth={2} />
            <Text style={s.btnText}>{d.isVerified ? "Revocar" : "Verificar"}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.btn, s.btnRed]} onPress={() => confirmDelete(d)}>
            <Trash2 size={12} color="#fff" strokeWidth={2} />
            <Text style={s.btnText}>Eliminar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ── Input helper ──────────────────────────────────────────────────────────
  function InputRow({ label, field, placeholder = "", keyboardType = "default", multiline = false }: any) {
    return (
      <View style={s.fieldWrap}>
        <Text style={s.fieldLabel}>{label}</Text>
        <TextInput
          style={[s.input, multiline && { height: 80, textAlignVertical: "top" }]}
          value={(draft as any)[field]}
          onChangeText={v => setDraft(p => ({ ...p, [field]: v }))}
          placeholder={placeholder}
          placeholderTextColor="#555"
          keyboardType={keyboardType}
          autoCapitalize={field === "vehiclePlate" ? "characters" : "none"}
          multiline={multiline}
        />
      </View>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      {/* Top bar */}
      <View style={s.topBar}>
        <View style={s.searchWrap}>
          <Search size={14} color="#666" strokeWidth={2} />
          <TextInput
            style={s.searchInput}
            placeholder="Nombre, email, placa..."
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
          keyExtractor={d => d.id}
          renderItem={renderDriver}
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => setRefreshing(true)}
              tintColor="#F97316"
            />
          }
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={s.emptyIcon}>🚗</Text>
              <Text style={s.emptyText}>No hay conductores</Text>
              <Text style={s.emptySub}>Toca + para agregar el primero</Text>
            </View>
          }
        />
      )}

      {/* ── Edit/New Modal ── */}
      <Modal visible={editModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={s.modal} edges={["top", "bottom"]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{editMode === "new" ? "Agregar conductor" : "Editar conductor"}</Text>
            <TouchableOpacity onPress={() => setEditModal(false)}>
              <X size={22} color="#888" strokeWidth={2} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 20 }} keyboardShouldPersistTaps="handled">
            <InputRow label="Nombre completo" field="displayName" placeholder="Juan Pérez" />
            <InputRow label="Email" field="email" placeholder="juan@email.com" keyboardType="email-address" />
            <InputRow label="Teléfono" field="phone" placeholder="+58..." keyboardType="phone-pad" />
            <InputRow label="Placa del vehículo *" field="vehiclePlate" placeholder="ABC-123" />
            <InputRow label="Modelo" field="vehicleModel" placeholder="Toyota Corolla" />
            <InputRow label="Color" field="vehicleColor" placeholder="Blanco" />
            <InputRow label="Número de licencia" field="licenseNumber" placeholder="V-12345678" />

            <Text style={s.fieldLabel}>Tipo de vehículo</Text>
            <View style={s.typeRow}>
              {["car", "motorcycle", "van"].map(t => (
                <TouchableOpacity
                  key={t}
                  style={[s.typeBtn, draft.vehicleType === t && s.typeBtnActive]}
                  onPress={() => setDraft(p => ({ ...p, vehicleType: t }))}
                >
                  <Text style={[s.typeBtnText, draft.vehicleType === t && { color: "#F97316" }]}>
                    {t === "car" ? "🚗 Carro" : t === "motorcycle" ? "🏍️ Moto" : "🚐 Van"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={s.verifiedRow}>
              <View>
                <Text style={s.fieldLabel}>Verificado</Text>
                <Text style={s.fieldSubLabel}>Marcar como conductor verificado</Text>
              </View>
              <Switch
                value={draft.isVerified}
                onValueChange={v => setDraft(p => ({ ...p, isVerified: v }))}
                trackColor={{ false: "#2A2A2A", true: "#F97316" }}
                thumbColor="#fff"
              />
            </View>

            <TouchableOpacity
              style={[s.saveBtn, saving && { opacity: 0.6 }]}
              onPress={saveDriver}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#000" /> : (
                <Text style={s.saveBtnText}>{editMode === "new" ? "Crear conductor" : "Guardar cambios"}</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Membership Modal ── */}
      <Modal visible={memberModal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={s.modal} edges={["top", "bottom"]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>Asignar membresía</Text>
            <TouchableOpacity onPress={() => setMemberModal(false)}>
              <X size={22} color="#888" strokeWidth={2} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 20 }}>
            <Text style={{ color: "#9CA3AF", marginBottom: 4 }}>Conductor:</Text>
            <Text style={{ color: "#F9FAFB", fontWeight: "700", marginBottom: 4 }}>
              {memberTarget?.displayName || memberTarget?.email}
            </Text>
            <Text style={{ color: "#9CA3AF", marginBottom: 16, fontSize: 12 }}>
              Plan actual: {
                memberTarget?.membership?.plan
                  ? MEMBERSHIP_PLANS.find(p => p.id === memberTarget?.membership?.plan)?.label
                  : "Sin membresía"
              }
            </Text>

            {MEMBERSHIP_PLANS.map(plan => {
              const isActive = memberTarget?.membership?.plan === plan.id;
              return (
                <TouchableOpacity
                  key={plan.id}
                  style={[s.planCard, isActive && { borderColor: plan.color }]}
                  onPress={() => assignMembership(plan.id)}
                  disabled={memberSaving}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={[s.planName, { color: plan.color }]}>{plan.label}</Text>
                    <Text style={[s.planPrice, { color: plan.color }]}>${plan.price}/mes</Text>
                  </View>
                  {plan.perks.map(perk => (
                    <Text key={perk} style={s.perk}>✓ {perk}</Text>
                  ))}
                  {isActive && (
                    <View style={[s.badge, { backgroundColor: plan.color + "22", borderColor: plan.color + "44", marginTop: 10, alignSelf: "flex-start" }]}>
                      <Text style={[s.badgeText, { color: plan.color }]}>Plan actual ✓</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
            {memberSaving && <ActivityIndicator color="#F97316" style={{ marginTop: 12 }} />}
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
  // Card
  card: { backgroundColor: "#141414", borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#2A2A2A" },
  cardHeader: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 18 },
  name: { color: "#F9FAFB", fontWeight: "700", fontSize: 14 },
  sub: { color: "#9CA3AF", fontSize: 12, marginTop: 1 },
  badge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: "700" },
  badgeGreen: { backgroundColor: "#10B98115", borderColor: "#10B98130" },
  badgeOrange: { backgroundColor: "#F59E0B15", borderColor: "#F59E0B30" },
  // Stats
  statsRow: { flexDirection: "row", marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#2A2A2A" },
  stat: { flex: 1, alignItems: "center" },
  statVal: { color: "#F9FAFB", fontWeight: "700", fontSize: 18 },
  statLabel: { color: "#9CA3AF", fontSize: 11, marginTop: 1 },
  // Actions
  actions: { flexDirection: "row", gap: 6, marginTop: 12, flexWrap: "wrap" },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 10 },
  btnText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  btnBlue: { backgroundColor: "#2563EB" },
  btnPurple: { backgroundColor: "#7C3AED" },
  btnGreen: { backgroundColor: "#16A34A" },
  btnOrange: { backgroundColor: "#D97706" },
  btnRed: { backgroundColor: "#DC2626" },
  // Empty
  empty: { alignItems: "center", marginTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  emptySub: { color: "#666", fontSize: 13, marginTop: 4 },
  // Modal
  modal: { flex: 1, backgroundColor: "#0A0A0A" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1, borderBottomColor: "#2A2A2A" },
  modalTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { color: "#9CA3AF", fontSize: 12, marginBottom: 6, marginTop: 8 },
  fieldSubLabel: { color: "#666", fontSize: 10, marginBottom: 4 },
  input: { backgroundColor: "#141414", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: "#F9FAFB", fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A" },
  typeRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  typeBtn: { flex: 1, borderRadius: 10, paddingVertical: 10, alignItems: "center", backgroundColor: "#141414", borderWidth: 1, borderColor: "#2A2A2A" },
  typeBtnActive: { borderColor: "#F97316", backgroundColor: "#F9731615" },
  typeBtnText: { color: "#888", fontSize: 12, fontWeight: "600" },
  verifiedRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, marginBottom: 4, borderTopWidth: 1, borderTopColor: "#2A2A2A" },
  saveBtn: { backgroundColor: "#F97316", borderRadius: 14, paddingVertical: 15, alignItems: "center", marginTop: 16, marginBottom: 40 },
  saveBtnText: { color: "#000", fontWeight: "800", fontSize: 16 },
  // Membership
  planCard: { backgroundColor: "#141414", borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 2, borderColor: "#2A2A2A" },
  planName: { fontWeight: "700", fontSize: 16 },
  planPrice: { fontWeight: "700", fontSize: 16 },
  perk: { color: "#9CA3AF", fontSize: 12, marginTop: 4 },
});
