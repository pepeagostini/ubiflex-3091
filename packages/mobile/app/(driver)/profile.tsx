import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, ActivityIndicator, Alert, TextInput, Modal,
} from "react-native";
import { doc, onSnapshot, updateDoc, serverTimestamp } from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import {
  User, Phone, Mail, Car, Star, TrendingUp,
  LogOut, Edit3, X, Check, Shield, FileText,
} from "lucide-react-native";
import { useRouter } from "expo-router";

export default function DriverProfileScreen() {
  const { user, profile, logout } = useAuth();
  const router = useRouter();
  const [driverDoc, setDriverDoc] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editModal, setEditModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ name: "", phone: "", vehiclePlate: "", vehicleModel: "" });

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), snap => {
      if (snap.exists()) setDriverDoc({ id: snap.id, ...snap.data() });
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, [user]);

  const openEdit = () => {
    setDraft({
      name: driverDoc?.name ?? profile?.name ?? "",
      phone: driverDoc?.phone ?? profile?.phone ?? "",
      vehiclePlate: driverDoc?.vehiclePlate ?? "",
      vehicleModel: driverDoc?.vehicleModel ?? "",
    });
    setEditModal(true);
  };

  const saveEdit = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), {
        name: draft.name,
        phone: draft.phone,
        vehiclePlate: draft.vehiclePlate,
        vehicleModel: draft.vehicleModel,
        updatedAt: serverTimestamp(),
      });
      setEditModal(false);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => setShowLogoutModal(true);

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    try {
      await logout();
      router.replace("/auth/login");
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  if (loading) {
    return (
      <View style={s.centered}>
        <ActivityIndicator color="#F97316" size="large" />
      </View>
    );
  }

  const name = driverDoc?.name ?? profile?.name ?? "Conductor";
  const email = driverDoc?.email ?? profile?.email ?? "";
  const phone = driverDoc?.phone ?? profile?.phone ?? "—";
  const plate = driverDoc?.vehiclePlate ?? "—";
  const model = driverDoc?.vehicleModel ?? "—";
  const rating = driverDoc?.rating ?? 0;
  const totalTrips = driverDoc?.totalTrips ?? 0;
  const totalEarnings = driverDoc?.earnings?.total ?? 0;
  const membership = driverDoc?.membership;
  const isOnline = driverDoc?.isOnline ?? false;
  const verificationStatus = driverDoc?.verificationStatus ?? "pending";
  const isVerified = driverDoc?.isVerified ?? false;

  const verBadge: Record<string, { label: string; bg: string; text: string; border: string }> = {
    pending:  { label: "Pendiente de revisión", bg: "#1A1500", text: "#F59E0B", border: "#F59E0B" },
    approved: { label: "Cuenta activa",          bg: "#052E16", text: "#10B981", border: "#10B981" },
    rejected: { label: "Cuenta rechazada",        bg: "#1A0000", text: "#EF4444", border: "#EF4444" },
  };
  const vb = verBadge[verificationStatus] ?? verBadge.pending;

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.headerTitle}>Mi Perfil</Text>
        <TouchableOpacity style={s.editBtn} onPress={openEdit}>
          <Edit3 size={16} color="#F97316" />
          <Text style={s.editBtnText}>Editar</Text>
        </TouchableOpacity>
      </View>

      {/* Avatar + name */}
      <View style={s.avatarSection}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={s.name}>{name}</Text>
        {/* Verification status */}
        <View style={[s.verBadge, { backgroundColor: vb.bg, borderColor: vb.border }]}>
          <Text style={[s.verBadgeText, { color: vb.text }]}>{vb.label}</Text>
        </View>
        {/* Online status */}
        <View style={[s.statusBadge, isOnline ? s.statusOnline : s.statusOffline]}>
          <View style={[s.statusDot, isOnline ? s.dotOnline : s.dotOffline]} />
          <Text style={[s.statusText, isOnline ? s.statusTextOn : s.statusTextOff]}>
            {isOnline ? "En línea" : "Fuera de línea"}
          </Text>
        </View>
      </View>

      {/* Stats */}
      <View style={s.statsRow}>
        <View style={s.statCard}>
          <Star size={20} color="#F97316" strokeWidth={1.8} />
          <Text style={s.statValue}>{rating.toFixed(1)}</Text>
          <Text style={s.statLabel}>Calificación</Text>
        </View>
        <View style={s.statCard}>
          <TrendingUp size={20} color="#10B981" strokeWidth={1.8} />
          <Text style={s.statValue}>{totalTrips}</Text>
          <Text style={s.statLabel}>Viajes</Text>
        </View>
        <View style={s.statCard}>
          <Text style={s.statValueGreen}>${totalEarnings.toFixed(0)}</Text>
          <Text style={s.statLabel}>Ganancias</Text>
        </View>
      </View>

      {/* Info personal */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Información personal</Text>
        <View style={s.infoCard}>
          <InfoRow icon={<User size={16} color="#F97316" />} label="Nombre" value={name} />
          <Divider />
          <InfoRow icon={<Mail size={16} color="#F97316" />} label="Correo" value={email} />
          <Divider />
          <InfoRow icon={<Phone size={16} color="#F97316" />} label="Teléfono" value={phone} />
        </View>
      </View>

      {/* Vehículo */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Vehículo</Text>
        <View style={s.infoCard}>
          <InfoRow icon={<Car size={16} color="#F97316" />} label="Placa" value={plate} />
          <Divider />
          <InfoRow icon={<Car size={16} color="#F97316" />} label="Modelo" value={model} />
        </View>
      </View>

      {/* Documentos */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Documentos</Text>
        <TouchableOpacity style={s.docsCard} onPress={() => router.push("/(driver)/documents" as any)}>
          <FileText size={20} color="#F97316" />
          <View style={{ flex: 1 }}>
            <Text style={s.docsTitle}>Mis documentos</Text>
            <Text style={s.docsSub}>Licencia · Carnet · Certificado médico</Text>
          </View>
          <Text style={s.docsArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Membresía */}
      {membership && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>Membresía</Text>
          <View style={[s.infoCard, s.membershipCard]}>
            <Shield size={20} color="#F97316" />
            <View style={{ flex: 1 }}>
              <Text style={s.memberName}>{membership.planName}</Text>
              <Text style={s.memberSub}>
                {membership.period === "monthly" ? "Mensual" : membership.period === "quarterly" ? "Trimestral" : "Anual"}
                {membership.expiresAt ? ` · Vence ${new Date(membership.expiresAt.seconds * 1000).toLocaleDateString("es-VE")}` : ""}
              </Text>
            </View>
            <View style={s.memberBadge}>
              <Text style={s.memberBadgeText}>Activa</Text>
            </View>
          </View>
        </View>
      )}

      {/* Logout */}
      <View style={s.section}>
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout}>
          <LogOut size={18} color="#EF4444" />
          <Text style={s.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>

      {/* Logout confirmation modal */}
      <Modal visible={showLogoutModal} transparent animationType="fade" onRequestClose={() => setShowLogoutModal(false)}>
        <View style={s.modalOverlay}>
          <View style={[s.modalSheet, { borderRadius: 20, margin: 24 }]}>
            <View style={{ padding: 24, alignItems: "center", gap: 12 }}>
              <LogOut size={32} color="#EF4444" />
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 18 }}>Cerrar sesión</Text>
              <Text style={{ color: "#888", fontSize: 14, textAlign: "center" }}>¿Estás seguro de que deseas salir?</Text>
            </View>
            <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: "#222" }}>
              <TouchableOpacity
                style={{ flex: 1, padding: 16, alignItems: "center" }}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={{ color: "#888", fontWeight: "600", fontSize: 15 }}>Cancelar</Text>
              </TouchableOpacity>
              <View style={{ width: 1, backgroundColor: "#222" }} />
              <TouchableOpacity
                style={{ flex: 1, padding: 16, alignItems: "center" }}
                onPress={confirmLogout}
              >
                <Text style={{ color: "#EF4444", fontWeight: "700", fontSize: 15 }}>Salir</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal visible={editModal} transparent animationType="slide" onRequestClose={() => setEditModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalSheet}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Editar perfil</Text>
              <TouchableOpacity onPress={() => setEditModal(false)}>
                <X size={20} color="#888" />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              <Field label="Nombre" value={draft.name} onChange={(v: string) => setDraft((d: any) => ({ ...d, name: v }))} />
              <Field label="Teléfono" value={draft.phone} onChange={(v: string) => setDraft((d: any) => ({ ...d, phone: v }))} keyboardType="phone-pad" />
              <Field label="Placa del vehículo" value={draft.vehiclePlate} onChange={(v: string) => setDraft((d: any) => ({ ...d, vehiclePlate: v.toUpperCase() }))} />
              <Field label="Modelo del vehículo" value={draft.vehicleModel} onChange={(v: string) => setDraft((d: any) => ({ ...d, vehicleModel: v }))} />
              <TouchableOpacity style={s.saveBtn} onPress={saveEdit} disabled={saving}>
                {saving ? <ActivityIndicator color="#000" size="small" /> : (
                  <>
                    <Check size={16} color="#000" />
                    <Text style={s.saveBtnText}>Guardar cambios</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function InfoRow({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      {icon}
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}
function Divider() { return <View style={s.divider} />; }
function Field({ label, value, onChange, keyboardType }: any) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput style={s.fieldInput} value={value} onChangeText={onChange}
        placeholderTextColor="#444" keyboardType={keyboardType ?? "default"} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, paddingTop: 56 },
  headerTitle: { fontSize: 24, fontWeight: "700", color: "#fff" },
  editBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#1A0F00", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: "#F97316" },
  editBtnText: { color: "#F97316", fontWeight: "600", fontSize: 13 },
  avatarSection: { alignItems: "center", paddingVertical: 20, gap: 10 },
  avatar: { width: 90, height: 90, borderRadius: 45, backgroundColor: "#1A0F00", borderWidth: 3, borderColor: "#F97316", alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 36, fontWeight: "800", color: "#F97316" },
  name: { fontSize: 22, fontWeight: "700", color: "#fff" },
  verBadge: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5, borderWidth: 1 },
  verBadgeText: { fontWeight: "700", fontSize: 12 },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1 },
  statusOnline: { backgroundColor: "#052E16", borderColor: "#10B981" },
  statusOffline: { backgroundColor: "#141414", borderColor: "#333" },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: "#10B981" },
  dotOffline: { backgroundColor: "#444" },
  statusText: { fontWeight: "600", fontSize: 13 },
  statusTextOn: { color: "#10B981" },
  statusTextOff: { color: "#555" },
  statsRow: { flexDirection: "row", marginHorizontal: 16, gap: 10, marginBottom: 8 },
  statCard: { flex: 1, backgroundColor: "#141414", borderRadius: 14, padding: 14, alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#222" },
  statValue: { color: "#fff", fontSize: 20, fontWeight: "800" },
  statValueGreen: { color: "#10B981", fontSize: 20, fontWeight: "800" },
  statLabel: { color: "#555", fontSize: 11 },
  section: { marginHorizontal: 16, marginTop: 16 },
  sectionTitle: { color: "#555", fontSize: 12, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 },
  infoCard: { backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#222", overflow: "hidden" },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  infoLabel: { color: "#666", fontSize: 13, width: 80 },
  infoValue: { color: "#fff", fontSize: 14, fontWeight: "500", flex: 1, textAlign: "right" },
  divider: { height: 1, backgroundColor: "#1A1A1A", marginHorizontal: 14 },
  docsCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#333" },
  docsTitle: { color: "#fff", fontWeight: "600", fontSize: 14 },
  docsSub: { color: "#666", fontSize: 12, marginTop: 2 },
  docsArrow: { color: "#555", fontSize: 22, fontWeight: "300" },
  membershipCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  memberName: { color: "#fff", fontWeight: "700", fontSize: 15 },
  memberSub: { color: "#888", fontSize: 12, marginTop: 2 },
  memberBadge: { backgroundColor: "#F97316", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  memberBadgeText: { color: "#000", fontWeight: "700", fontSize: 11 },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#1A0000", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#EF4444" },
  logoutText: { color: "#EF4444", fontWeight: "700", fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: "#000000aa", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#141414", borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "80%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: "#222" },
  modalTitle: { color: "#fff", fontWeight: "700", fontSize: 16 },
  fieldWrap: { gap: 6 },
  fieldLabel: { color: "#888", fontSize: 12, fontWeight: "600" },
  fieldInput: { backgroundColor: "#0A0A0A", borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 12, color: "#fff", fontSize: 14 },
  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#F97316", borderRadius: 12, padding: 14, marginTop: 8 },
  saveBtnText: { color: "#000", fontWeight: "700", fontSize: 15 },
});
