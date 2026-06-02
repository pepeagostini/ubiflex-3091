import { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Modal, ScrollView,
} from "react-native";
import { collection, query, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { Search, Plus, Edit2, Trash2, Star, X } from "lucide-react-native";

const PROMO_RULES = [
  { rides: 5,  bonus: 50 },
  { rides: 10, bonus: 150 },
  { rides: 25, bonus: 500 },
];

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Edit modal
  const [editUser, setEditUser] = useState<any | null>(null);
  const [draft, setDraft] = useState<any>({});
  const [editMode, setEditMode] = useState<"edit" | "new">("edit");
  const [saving, setSaving] = useState(false);

  // Promo modal
  const [promoUser, setPromoUser] = useState<any | null>(null);
  const [promoPoints, setPromoPoints] = useState("0");
  const [promoSaving, setPromoSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.USERS), orderBy("createdAt", "desc"), limit(100));
    return onSnapshot(q, snap => {
      setUsers(snap.docs.map(d => ({ ...d.data(), id: d.id })));
      setLoading(false);
    });
  }, []);

  const filtered = users.filter(u => {
    if (!search) return true;
    const s = search.toLowerCase();
    return u.name?.toLowerCase().includes(s) || u.email?.toLowerCase().includes(s) || u.phone?.includes(s);
  });

  function openNew() {
    setDraft({ name: "", email: "", phone: "", role: "user", status: "active" });
    setEditMode("new");
    setEditUser({});
  }

  function openEdit(u: any) {
    setDraft({ name: u.name || "", email: u.email || "", phone: u.phone || "", role: u.role || "user", status: u.status || "active" });
    setEditMode("edit");
    setEditUser(u);
  }

  async function saveUser() {
    if (!draft.name || !draft.email) return Alert.alert("Error", "Nombre y email son requeridos");
    setSaving(true);
    try {
      if (editMode === "new") {
        const id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
        await setDoc(doc(db, COLLECTIONS.USERS, id), {
          ...draft, uid: id, totalRides: 0, points: 0,
          avatarUrl: null, fcmToken: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, COLLECTIONS.USERS, editUser.id), { ...draft, updatedAt: serverTimestamp() });
      }
      setEditUser(null);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteUser(u: any) {
    Alert.alert("¿Eliminar usuario?", `${u.name}\nEsta acción no se puede deshacer.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: async () => {
        await deleteDoc(doc(db, COLLECTIONS.USERS, u.id));
      }},
    ]);
  }

  async function toggleStatus(u: any) {
    const next = u.status === "active" ? "suspended" : "active";
    await updateDoc(doc(db, COLLECTIONS.USERS, u.id), { status: next });
  }

  async function applyPoints() {
    if (!promoUser) return;
    setPromoSaving(true);
    try {
      const pts = parseInt(promoPoints) || 0;
      await updateDoc(doc(db, COLLECTIONS.USERS, promoUser.id), { points: (promoUser.points || 0) + pts });
      Alert.alert("✓ Puntos aplicados", `+${pts} puntos a ${promoUser.name}`);
      setPromoUser(null);
    } finally {
      setPromoSaving(false);
    }
  }

  async function applyAutoPromo(u: any) {
    const rides = u.totalRides || 0;
    const rule = [...PROMO_RULES].reverse().find(r => rides >= r.rides);
    if (!rule) return Alert.alert("Sin regla", "El usuario no cumple ninguna regla de puntos aún.");
    Alert.alert("Aplicar promoción", `Agregar ${rule.bonus} pts por ${rule.rides} viajes?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Aplicar", onPress: async () => {
        await updateDoc(doc(db, COLLECTIONS.USERS, u.id), { points: (u.points || 0) + rule.bonus });
      }},
    ]);
  }

  const roleColor = (r: string) => r === "admin" ? "#A855F7" : r === "driver" ? "#3B82F6" : "#6B7280";

  if (loading) return <View style={s.center}><ActivityIndicator color="#F97316" /></View>;

  return (
    <View style={s.container}>
      {/* Search + add */}
      <View style={s.searchRow}>
        <View style={s.searchBox}>
          <Search size={16} color="#555" strokeWidth={2} />
          <TextInput style={s.searchInput} placeholder="Buscar..." placeholderTextColor="#555" value={search} onChangeText={setSearch} />
        </View>
        <TouchableOpacity style={s.addBtn} onPress={openNew}>
          <Plus size={20} color="#000" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={i => i.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        ListEmptyComponent={<Text style={s.empty}>Sin usuarios</Text>}
        renderItem={({ item: u }) => (
          <View style={s.userCard}>
            <View style={s.userAva}>
              <Text style={s.userAvaText}>{u.name?.[0]?.toUpperCase() || "?"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={s.userTop}>
                <Text style={s.userName}>{u.name || "Sin nombre"}</Text>
                <View style={[s.roleBadge, { backgroundColor: roleColor(u.role) + "22", borderColor: roleColor(u.role) + "44" }]}>
                  <Text style={[s.roleText, { color: roleColor(u.role) }]}>{u.role}</Text>
                </View>
              </View>
              <Text style={s.userEmail}>{u.email}</Text>
              <View style={s.userMeta}>
                <Text style={s.metaText}>🚗 {u.totalRides || 0} viajes</Text>
                <Text style={s.metaText}>⭐ {u.points || 0} pts</Text>
                <Text style={[s.metaText, { color: u.status === "active" ? "#10B981" : "#EF4444" }]}>
                  {u.status === "active" ? "Activo" : "Suspendido"}
                </Text>
              </View>
            </View>
            <View style={s.actions}>
              <TouchableOpacity onPress={() => openEdit(u)} style={s.actionBtn}>
                <Edit2 size={14} color="#3B82F6" strokeWidth={2} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setPromoUser(u); setPromoPoints("0"); }} style={s.actionBtn}>
                <Star size={14} color="#F97316" strokeWidth={2} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => deleteUser(u)} style={s.actionBtn}>
                <Trash2 size={14} color="#EF4444" strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      {/* ── Edit Modal ── */}
      <Modal visible={editUser !== null} animationType="slide" transparent>
        <View style={s.overlay}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{editMode === "new" ? "Nuevo usuario" : "Editar usuario"}</Text>
              <TouchableOpacity onPress={() => setEditUser(null)}><X size={20} color="#888" /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[{ label: "Nombre", key: "name" }, { label: "Email", key: "email" }, { label: "Teléfono", key: "phone" }].map(f => (
                <View key={f.key} style={s.field}>
                  <Text style={s.fieldLabel}>{f.label}</Text>
                  <TextInput style={s.fieldInput} value={draft[f.key] || ""} onChangeText={v => setDraft((p: any) => ({ ...p, [f.key]: v }))} placeholderTextColor="#555" />
                </View>
              ))}
              <Text style={s.fieldLabel}>Rol</Text>
              <View style={s.segRow}>
                {["user","driver","admin"].map(r => (
                  <TouchableOpacity key={r} style={[s.seg, draft.role === r && s.segActive]} onPress={() => setDraft((p: any) => ({ ...p, role: r }))}>
                    <Text style={[s.segText, draft.role === r && s.segTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[s.fieldLabel, { marginTop: 14 }]}>Estado</Text>
              <View style={s.segRow}>
                {["active","suspended"].map(r => (
                  <TouchableOpacity key={r} style={[s.seg, draft.status === r && s.segActive]} onPress={() => setDraft((p: any) => ({ ...p, status: r }))}>
                    <Text style={[s.segText, draft.status === r && s.segTextActive]}>{r === "active" ? "Activo" : "Suspendido"}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setEditUser(null)}><Text style={s.cancelText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={s.saveBtn} onPress={saveUser} disabled={saving}>
                <Text style={s.saveText}>{saving ? "Guardando..." : "Guardar"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Promo Modal ── */}
      <Modal visible={promoUser !== null} animationType="slide" transparent>
        <View style={s.overlay}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Puntos / Promoción</Text>
              <TouchableOpacity onPress={() => setPromoUser(null)}><X size={20} color="#888" /></TouchableOpacity>
            </View>
            {promoUser && <>
              <Text style={s.promoInfo}>{promoUser.name} · {promoUser.points || 0} pts · {promoUser.totalRides || 0} viajes</Text>
              <Text style={s.fieldLabel}>Puntos a agregar manualmente</Text>
              <TextInput style={s.fieldInput} value={promoPoints} onChangeText={setPromoPoints} keyboardType="numeric" placeholderTextColor="#555" />
              <Text style={s.promoHint}>100 puntos = $1 de descuento en el próximo viaje</Text>
              <TouchableOpacity style={s.autoBtn} onPress={() => applyAutoPromo(promoUser)}>
                <Text style={s.autoBtnText}>Aplicar regla automática por viajes</Text>
              </TouchableOpacity>
              {PROMO_RULES.map(r => (
                <View key={r.rides} style={[s.ruleRow, (promoUser.totalRides || 0) >= r.rides && s.ruleActive]}>
                  <Text style={s.ruleText}>{r.rides} viajes → +{r.bonus} pts</Text>
                  <Text style={{ color: (promoUser.totalRides || 0) >= r.rides ? "#10B981" : "#555", fontSize: 12 }}>
                    {(promoUser.totalRides || 0) >= r.rides ? "✓" : "—"}
                  </Text>
                </View>
              ))}
            </>}
            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setPromoUser(null)}><Text style={s.cancelText}>Cancelar</Text></TouchableOpacity>
              <TouchableOpacity style={s.saveBtn} onPress={applyPoints} disabled={promoSaving}>
                <Text style={s.saveText}>{promoSaving ? "Aplicando..." : "Aplicar puntos"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  searchRow: { flexDirection: "row", gap: 10, padding: 16, paddingBottom: 8 },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#141414", borderRadius: 12, borderWidth: 1, borderColor: "#2A2A2A", paddingHorizontal: 12 },
  searchInput: { flex: 1, color: "#fff", fontSize: 14, paddingVertical: 10 },
  addBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center" },
  empty: { color: "#555", textAlign: "center", marginTop: 40, fontSize: 14 },
  userCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#2A2A2A", padding: 14, marginBottom: 10 },
  userAva: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center" },
  userAvaText: { color: "#000", fontWeight: "700", fontSize: 16 },
  userTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  userName: { color: "#fff", fontWeight: "700", fontSize: 14, flex: 1 },
  roleBadge: { borderRadius: 6, borderWidth: 1, paddingHorizontal: 6, paddingVertical: 2 },
  roleText: { fontSize: 10, fontWeight: "600" },
  userEmail: { color: "#666", fontSize: 12, marginBottom: 4 },
  userMeta: { flexDirection: "row", gap: 10 },
  metaText: { color: "#888", fontSize: 11 },
  actions: { gap: 6 },
  actionBtn: { width: 30, height: 30, borderRadius: 8, backgroundColor: "#1F1F1F", alignItems: "center", justifyContent: "center" },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modal: { backgroundColor: "#141414", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: "85%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  field: { marginBottom: 14 },
  fieldLabel: { color: "#888", fontSize: 12, marginBottom: 6 },
  fieldInput: { backgroundColor: "#1F1F1F", borderWidth: 1, borderColor: "#2A2A2A", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: "#fff", fontSize: 14 },
  segRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  seg: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: "#1F1F1F", borderWidth: 1, borderColor: "#2A2A2A", alignItems: "center" },
  segActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  segText: { color: "#888", fontSize: 13, fontWeight: "600" },
  segTextActive: { color: "#000" },
  modalBtns: { flexDirection: "row", gap: 12, marginTop: 20 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: "#2A2A2A", alignItems: "center" },
  cancelText: { color: "#fff", fontWeight: "600" },
  saveBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: "#F97316", alignItems: "center" },
  saveText: { color: "#000", fontWeight: "700" },
  promoInfo: { color: "#aaa", fontSize: 13, marginBottom: 16 },
  promoHint: { color: "#666", fontSize: 11, marginTop: 6, marginBottom: 12 },
  autoBtn: { backgroundColor: "#1F1F1F", borderWidth: 1, borderColor: "#2A2A2A", borderRadius: 12, padding: 12, alignItems: "center", marginBottom: 12 },
  autoBtnText: { color: "#F97316", fontSize: 13, fontWeight: "600" },
  ruleRow: { flexDirection: "row", justifyContent: "space-between", padding: 10, borderRadius: 10, backgroundColor: "#1F1F1F", marginBottom: 6 },
  ruleActive: { borderWidth: 1, borderColor: "#10B98140" },
  ruleText: { color: "#ccc", fontSize: 13 },
});
