import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Alert, Modal, TextInput, ActivityIndicator, Platform, FlatList,
} from "react-native";
import { collection, addDoc, deleteDoc, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { useLocation } from "../../hooks/useLocation";
import {
  User, Mail, Phone, Shield, CreditCard, Banknote,
  Wallet, Star, Trash2, LogOut, Plus, Smartphone, Bitcoin,
  MapPin, ChevronDown,
} from "lucide-react-native";

// ─── Venezuelan banks for Pago Móvil ──────────────────────────────────────────
const VE_BANKS = [
  { code: "0102", name: "Banco de Venezuela" },
  { code: "0104", name: "Venezolano de Crédito" },
  { code: "0105", name: "Mercantil" },
  { code: "0108", name: "Provincial (BBVA)" },
  { code: "0114", name: "Bancaribe" },
  { code: "0115", name: "Exterior" },
  { code: "0116", name: "Occidental de Descuento (BOD)" },
  { code: "0128", name: "Caroní" },
  { code: "0134", name: "Banesco" },
  { code: "0137", name: "Sofitasa" },
  { code: "0138", name: "Mibanco" },
  { code: "0146", name: "Bangente" },
  { code: "0149", name: "Banco del Pueblo" },
  { code: "0151", name: "BFC Banco Fondo Común" },
  { code: "0156", name: "100% Banco" },
  { code: "0157", name: "DelSur" },
  { code: "0163", name: "Banco del Tesoro" },
  { code: "0166", name: "Agrícola de Venezuela" },
  { code: "0168", name: "Bancrecer" },
  { code: "0169", name: "Mi Banco" },
  { code: "0171", name: "Activo (CITIBANK)" },
  { code: "0172", name: "Bancamiga" },
  { code: "0173", name: "Internacional de Desarrollo (BANINDES)" },
  { code: "0174", name: "Banplus" },
  { code: "0175", name: "Bicentenario" },
  { code: "0176", name: "Restricción" },
  { code: "0177", name: "IGTV" },
  { code: "0178", name: "N58 Banco Digital" },
  { code: "0191", name: "BNC Nacional de Crédito" },
];

// ─── Types ─────────────────────────────────────────────────────────────────────
type PaymentType = "card" | "cash" | "pago_movil" | "zinli" | "facebank" | "crypto";

const PAYMENT_OPTIONS: { type: PaymentType; label: string; color: string }[] = [
  { type: "card",       label: "Tarjeta",     color: "#3B82F6" },
  { type: "cash",       label: "Efectivo",    color: "#10B981" },
  { type: "pago_movil", label: "Pago Móvil",  color: "#8B5CF6" },
  { type: "zinli",      label: "Zinli",       color: "#F59E0B" },
  { type: "facebank",   label: "FaceBank",    color: "#EC4899" },
  { type: "crypto",     label: "Cripto",      color: "#F97316" },
];

const CARD_BRANDS = ["VISA", "Mastercard", "Amex", "Maestro", "Otra"];
const CRYPTO_NETWORKS = ["USDT (TRC-20)", "USDT (BEP-20)", "USDT (ERC-20)", "Bitcoin (BTC)", "Ethereum (ETH)", "USDC", "BNB"];

interface PaymentMethod {
  id: string;
  type: PaymentType;
  label: string;
  isDefault: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function TypeIcon({ type, color, size }: { type: PaymentType; color: string; size: number }) {
  const sw = 1.8;
  if (type === "card")       return <CreditCard  size={size} color={color} strokeWidth={sw} />;
  if (type === "cash")       return <Banknote    size={size} color={color} strokeWidth={sw} />;
  if (type === "pago_movil") return <Smartphone  size={size} color={color} strokeWidth={sw} />;
  if (type === "zinli")      return <Wallet      size={size} color={color} strokeWidth={sw} />;
  if (type === "facebank")   return <Wallet      size={size} color={color} strokeWidth={sw} />;
  if (type === "crypto")     return <Bitcoin     size={size} color={color} strokeWidth={sw} />;
  return <Wallet size={size} color={color} strokeWidth={sw} />;
}

function confirmLogout(onConfirm: () => void) {
  if (Platform.OS === "web") { if ((window as any).confirm("¿Cerrar sesión?")) onConfirm(); }
  else Alert.alert("Cerrar sesión", "¿Estás seguro?", [
    { text: "Cancelar", style: "cancel" },
    { text: "Salir", style: "destructive", onPress: onConfirm },
  ]);
}

function confirmDelete(onConfirm: () => void) {
  if (Platform.OS === "web") { if ((window as any).confirm("¿Eliminar este método de pago?")) onConfirm(); }
  else Alert.alert("Eliminar método", "¿Eliminar este método?", [
    { text: "Cancelar", style: "cancel" },
    { text: "Eliminar", style: "destructive", onPress: onConfirm },
  ]);
}

// ─── Bank picker modal ────────────────────────────────────────────────────────
function BankPicker({ visible, onSelect, onClose }: {
  visible: boolean;
  onSelect: (bank: typeof VE_BANKS[0]) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const filtered = VE_BANKS.filter(b =>
    b.name.toLowerCase().includes(search.toLowerCase()) || b.code.includes(search)
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={bp.overlay}>
        <View style={bp.sheet}>
          <View style={bp.header}>
            <Text style={bp.title}>Seleccionar Banco</Text>
            <TouchableOpacity onPress={onClose}><Text style={bp.close}>✕</Text></TouchableOpacity>
          </View>
          <TextInput
            style={bp.search}
            placeholder="Buscar banco o código..."
            placeholderTextColor="#555"
            value={search}
            onChangeText={setSearch}
          />
          <FlatList
            data={filtered}
            keyExtractor={i => i.code}
            style={{ maxHeight: 360 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={bp.bankRow} onPress={() => { onSelect(item); onClose(); }}>
                <View style={bp.bankCode}><Text style={bp.bankCodeText}>{item.code}</Text></View>
                <Text style={bp.bankName}>{item.name}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const bp = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#141414", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 40 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  title: { color: "#fff", fontSize: 17, fontWeight: "700" },
  close: { color: "#555", fontSize: 18 },
  search: { backgroundColor: "#1a1a1a", color: "#fff", borderRadius: 10, padding: 12, fontSize: 14, borderWidth: 1, borderColor: "#2a2a2a", marginBottom: 12 },
  bankRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#1f1f1f" },
  bankCode: { backgroundColor: "#8B5CF622", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  bankCodeText: { color: "#8B5CF6", fontSize: 13, fontWeight: "700" },
  bankName: { color: "#fff", fontSize: 14 },
});

// ─── Default form state ───────────────────────────────────────────────────────
const EMPTY: {
  type: PaymentType;
  // card
  brand: string; last4: string;
  // pago_movil
  pmBank: typeof VE_BANKS[0] | null; pmCedula: string; pmPhone: string;
  // zinli
  zinliEmail: string; zinliPhone: string;
  // facebank
  fbName: string; fbCedula: string; fbPhone: string; fbEmail: string; fbAccount: string;
  // crypto
  cryptoNetwork: string; cryptoAddress: string; cryptoAlias: string;
} = {
  type: "card",
  brand: "VISA", last4: "",
  pmBank: null, pmCedula: "", pmPhone: "",
  zinliEmail: "", zinliPhone: "",
  fbName: "", fbCedula: "", fbPhone: "", fbEmail: "", fbAccount: "",
  cryptoNetwork: "USDT (TRC-20)", cryptoAddress: "", cryptoAlias: "",
};

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const { user, profile, logout } = useAuth();
  const { coords, loading: locLoading } = useLocation();

  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loadingMethods, setLoadingMethods] = useState(true);
  const [showPayModal, setShowPayModal] = useState(false);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });

  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      collection(db, `users/${user.uid}/payment_methods`),
      snap => { setMethods(snap.docs.map(d => ({ ...d.data(), id: d.id } as PaymentMethod))); setLoadingMethods(false); },
      () => setLoadingMethods(false)
    );
  }, [user]);

  const set = (patch: Partial<typeof EMPTY>) => setForm(p => ({ ...p, ...patch }));

  // ── Build display label ──
  const buildLabel = (): string => {
    switch (form.type) {
      case "card":       return `${form.brand} •••• ${form.last4 || "????"}`;
      case "cash":       return "Efectivo";
      case "pago_movil": {
        const bk = form.pmBank;
        return bk ? `PM · ${bk.code} ${bk.name} · C.I. ${form.pmCedula} · ${form.pmPhone}` : "Pago Móvil";
      }
      case "zinli":      return `Zinli · ${form.zinliEmail || form.zinliPhone || "—"}`;
      case "facebank":   return `FaceBank · ${form.fbName || "—"}`;
      case "crypto":     return `${form.cryptoNetwork}${form.cryptoAlias ? ` · ${form.cryptoAlias}` : ""}`;
      default:           return "Método";
    }
  };

  // ── Validate ──
  const validate = (): string | null => {
    if (form.type === "card") {
      if (form.last4.length !== 4 || !/^\d{4}$/.test(form.last4)) return "Ingresa los últimos 4 dígitos";
    }
    if (form.type === "pago_movil") {
      if (!form.pmBank) return "Selecciona el banco";
      if (!form.pmCedula || !/^\d+$/.test(form.pmCedula)) return "Ingresa tu número de cédula";
      if (!form.pmPhone || form.pmPhone.length < 10) return "Ingresa el número de teléfono (ej: 04141234567)";
    }
    if (form.type === "zinli") {
      if (!form.zinliEmail && !form.zinliPhone) return "Ingresa el correo o teléfono de Zinli";
    }
    if (form.type === "facebank") {
      if (!form.fbName) return "Ingresa el nombre completo";
      if (!form.fbCedula || !/^\d+$/.test(form.fbCedula)) return "Ingresa la cédula";
      if (!form.fbPhone) return "Ingresa el teléfono";
      if (!form.fbEmail) return "Ingresa el correo FaceBank";
    }
    if (form.type === "crypto") {
      if (!form.cryptoAddress && !form.cryptoAlias) return "Ingresa la dirección o alias de la wallet";
    }
    return null;
  };

  // ── Add method ──
  const addMethod = async () => {
    const err = validate();
    if (err) { Alert.alert("Datos incompletos", err); return; }
    setSaving(true);
    try {
      const base: any = { type: form.type, label: buildLabel(), isDefault: methods.length === 0 };
      if (form.type === "card") { base.brand = form.brand; base.last4 = form.last4; }
      if (form.type === "pago_movil") { base.bankCode = form.pmBank?.code; base.bankName = form.pmBank?.name; base.cedula = form.pmCedula; base.phone = form.pmPhone; }
      if (form.type === "zinli") { base.email = form.zinliEmail; base.phone = form.zinliPhone; }
      if (form.type === "facebank") { base.name = form.fbName; base.cedula = form.fbCedula; base.phone = form.fbPhone; base.email = form.fbEmail; base.account = form.fbAccount; }
      if (form.type === "crypto") { base.network = form.cryptoNetwork; base.address = form.cryptoAddress; base.alias = form.cryptoAlias; }
      await addDoc(collection(db, `users/${user!.uid}/payment_methods`), base);
      setForm({ ...EMPTY });
      setShowPayModal(false);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  const setDefault = async (id: string) => {
    if (!user) return;
    await Promise.all(methods.map(m =>
      updateDoc(doc(db, `users/${user.uid}/payment_methods`, m.id), { isDefault: m.id === id })
    ));
  };

  const removeMethod = (id: string) => confirmDelete(async () => {
    await deleteDoc(doc(db, `users/${user!.uid}/payment_methods`, id));
  });

  const selectedOpt = PAYMENT_OPTIONS.find(o => o.type === form.type)!;

  const profileRows = [
    { Icon: User,   label: "Nombre",    value: profile?.name },
    { Icon: Mail,   label: "Correo",    value: profile?.email },
    { Icon: Phone,  label: "Teléfono",  value: profile?.phone },
    { Icon: Shield, label: "Rol",       value: profile?.role === "driver" ? "Conductor" : profile?.role === "admin" ? "Administrador" : "Usuario" },
    {
      Icon: MapPin,
      label: "Ubicación",
      value: locLoading
        ? "Detectando..."
        : coords
          ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
          : "No disponible",
    },
  ];

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      {/* Avatar & name */}
      <View style={s.avatarWrap}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{profile?.name?.[0]?.toUpperCase() ?? "U"}</Text>
        </View>
        <Text style={s.name}>{profile?.name ?? "—"}</Text>
        <View style={s.roleBadge}>
          <Text style={s.roleText}>
            {profile?.role === "driver" ? "CONDUCTOR" : profile?.role === "admin" ? "ADMIN" : "USUARIO"}
          </Text>
        </View>
      </View>

      {/* Profile info */}
      <View style={s.section}>
        {profileRows.map((r, i) => (
          <View key={r.label} style={[s.row, i === profileRows.length - 1 && { borderBottomWidth: 0 }]}>
            <r.Icon size={20} color="#F97316" strokeWidth={1.8} />
            <View style={s.rowContent}>
              <Text style={s.rowLabel}>{r.label}</Text>
              <Text style={s.rowValue}>{r.value ?? "—"}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* Payment methods */}
      <View style={s.sectionHeader}>
        <Text style={s.sectionTitle}>Métodos de Pago</Text>
        <TouchableOpacity style={s.addPayBtn} onPress={() => setShowPayModal(true)}>
          <Plus size={16} color="#000" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <View style={[s.section, { marginBottom: 24 }]}>
        {loadingMethods ? (
          <ActivityIndicator color="#F97316" style={{ padding: 20 }} />
        ) : methods.length === 0 ? (
          <View style={s.emptyPay}>
            <CreditCard size={28} color="#333" strokeWidth={1.5} />
            <Text style={s.emptyPayText}>Sin métodos de pago</Text>
            <Text style={s.emptyPaySub}>Agrega tarjeta, Pago Móvil, Zinli, FaceBank o cripto</Text>
          </View>
        ) : (
          methods.map((m, i) => {
            const opt = PAYMENT_OPTIONS.find(o => o.type === m.type);
            return (
              <View key={m.id} style={[s.payRow, i === methods.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[s.payIconWrap, { backgroundColor: (opt?.color ?? "#888") + "22" }]}>
                  <TypeIcon type={m.type} size={20} color={opt?.color ?? "#888"} />
                </View>
                <View style={s.payInfo}>
                  <Text style={s.payLabel}>{m.label}</Text>
                  {m.isDefault && <Text style={s.defaultTag}>Predeterminado</Text>}
                </View>
                <View style={s.payActions}>
                  {!m.isDefault && (
                    <TouchableOpacity onPress={() => setDefault(m.id)} style={s.payActionBtn}>
                      <Star size={16} color="#555" strokeWidth={1.8} />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => removeMethod(m.id)} style={s.payActionBtn}>
                    <Trash2 size={16} color="#EF4444" strokeWidth={1.8} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Logout */}
      <TouchableOpacity style={s.logoutBtn} onPress={() => confirmLogout(logout)}>
        <LogOut size={20} color="#EF4444" strokeWidth={1.8} />
        <Text style={s.logoutText}>Cerrar Sesión</Text>
      </TouchableOpacity>

      {/* ── Bank Picker ── */}
      <BankPicker
        visible={showBankPicker}
        onSelect={b => set({ pmBank: b })}
        onClose={() => setShowBankPicker(false)}
      />

      {/* ── Add Payment Modal ── */}
      <Modal visible={showPayModal} transparent animationType="slide" onRequestClose={() => setShowPayModal(false)}>
        <View style={s.overlay}>
          <ScrollView contentContainerStyle={s.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={s.modal}>
              {/* Header */}
              <View style={s.modalHeader}>
                <Text style={s.modalTitle}>Agregar método de pago</Text>
                <TouchableOpacity onPress={() => setShowPayModal(false)}>
                  <Text style={s.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* Type selector */}
              <View style={s.typeGrid}>
                {PAYMENT_OPTIONS.map(o => (
                  <TouchableOpacity
                    key={o.type}
                    style={[s.typeChip, form.type === o.type && { borderColor: o.color, backgroundColor: o.color + "18" }]}
                    onPress={() => set({ type: o.type })}
                  >
                    <TypeIcon type={o.type} size={15} color={form.type === o.type ? o.color : "#666"} />
                    <Text style={[s.typeChipText, form.type === o.type && { color: o.color }]}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* ── TARJETA ── */}
              {form.type === "card" && (
                <>
                  <Text style={s.fieldLabel}>Red / Banco</Text>
                  <View style={s.chipRow}>
                    {CARD_BRANDS.map(b => (
                      <TouchableOpacity key={b} style={[s.chip, form.brand === b && s.chipActive]} onPress={() => set({ brand: b })}>
                        <Text style={[s.chipText, form.brand === b && s.chipTextActive]}>{b}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={s.fieldLabel}>Últimos 4 dígitos</Text>
                  <TextInput style={s.input} placeholder="1234" placeholderTextColor="#555"
                    keyboardType="numeric" maxLength={4} value={form.last4}
                    onChangeText={v => set({ last4: v })} />
                </>
              )}

              {/* ── PAGO MÓVIL ── */}
              {form.type === "pago_movil" && (
                <>
                  <Text style={s.fieldLabel}>Banco</Text>
                  <TouchableOpacity style={s.bankSelector} onPress={() => setShowBankPicker(true)}>
                    {form.pmBank ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <View style={bp.bankCode}><Text style={bp.bankCodeText}>{form.pmBank.code}</Text></View>
                        <Text style={{ color: "#fff", flex: 1 }}>{form.pmBank.name}</Text>
                      </View>
                    ) : (
                      <Text style={s.bankPlaceholder}>Seleccionar banco...</Text>
                    )}
                    <ChevronDown size={18} color="#555" />
                  </TouchableOpacity>

                  <Text style={s.fieldLabel}>Cédula de identidad</Text>
                  <TextInput style={s.input} placeholder="Ej: 12345678" placeholderTextColor="#555"
                    keyboardType="numeric" value={form.pmCedula}
                    onChangeText={v => set({ pmCedula: v })} />

                  <Text style={s.fieldLabel}>Número de teléfono</Text>
                  <TextInput style={s.input} placeholder="Ej: 04141234567" placeholderTextColor="#555"
                    keyboardType="phone-pad" value={form.pmPhone}
                    onChangeText={v => set({ pmPhone: v })} />
                </>
              )}

              {/* ── ZINLI ── */}
              {form.type === "zinli" && (
                <>
                  <Text style={s.fieldLabel}>Correo electrónico Zinli</Text>
                  <TextInput style={s.input} placeholder="correo@ejemplo.com" placeholderTextColor="#555"
                    keyboardType="email-address" autoCapitalize="none" value={form.zinliEmail}
                    onChangeText={v => set({ zinliEmail: v })} />
                  <Text style={s.fieldLabel}>Teléfono (opcional)</Text>
                  <TextInput style={s.input} placeholder="Ej: +584141234567" placeholderTextColor="#555"
                    keyboardType="phone-pad" value={form.zinliPhone}
                    onChangeText={v => set({ zinliPhone: v })} />
                </>
              )}

              {/* ── FACEBANK ── */}
              {form.type === "facebank" && (
                <>
                  <Text style={s.fieldLabel}>Nombre completo</Text>
                  <TextInput style={s.input} placeholder="Ej: Juan Pérez" placeholderTextColor="#555"
                    value={form.fbName} onChangeText={v => set({ fbName: v })} />

                  <Text style={s.fieldLabel}>Cédula de identidad</Text>
                  <TextInput style={s.input} placeholder="Ej: 12345678" placeholderTextColor="#555"
                    keyboardType="numeric" value={form.fbCedula}
                    onChangeText={v => set({ fbCedula: v })} />

                  <Text style={s.fieldLabel}>Teléfono registrado en FaceBank</Text>
                  <TextInput style={s.input} placeholder="Ej: 04141234567" placeholderTextColor="#555"
                    keyboardType="phone-pad" value={form.fbPhone}
                    onChangeText={v => set({ fbPhone: v })} />

                  <Text style={s.fieldLabel}>Correo FaceBank</Text>
                  <TextInput style={s.input} placeholder="correo@facebank.com" placeholderTextColor="#555"
                    keyboardType="email-address" autoCapitalize="none" value={form.fbEmail}
                    onChangeText={v => set({ fbEmail: v })} />

                  <Text style={s.fieldLabel}>Número de cuenta (opcional)</Text>
                  <TextInput style={s.input} placeholder="Ej: 01910000000000000000" placeholderTextColor="#555"
                    keyboardType="numeric" value={form.fbAccount}
                    onChangeText={v => set({ fbAccount: v })} />
                </>
              )}

              {/* ── CRIPTO ── */}
              {form.type === "crypto" && (
                <>
                  <Text style={s.fieldLabel}>Red / Token</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {CRYPTO_NETWORKS.map(n => (
                        <TouchableOpacity key={n} style={[s.chip, form.cryptoNetwork === n && s.chipActive]} onPress={() => set({ cryptoNetwork: n })}>
                          <Text style={[s.chipText, form.cryptoNetwork === n && s.chipTextActive]}>{n}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>

                  <Text style={s.fieldLabel}>Dirección de wallet</Text>
                  <TextInput style={s.input} placeholder="Ej: TXyz123..." placeholderTextColor="#555"
                    autoCapitalize="none" value={form.cryptoAddress}
                    onChangeText={v => set({ cryptoAddress: v })} />

                  <Text style={s.fieldLabel}>Alias / Descripción (opcional)</Text>
                  <TextInput style={s.input} placeholder="Ej: Mi wallet principal" placeholderTextColor="#555"
                    value={form.cryptoAlias} onChangeText={v => set({ cryptoAlias: v })} />
                </>
              )}

              {/* ── EFECTIVO ── */}
              {form.type === "cash" && (
                <View style={s.cashNote}>
                  <Text style={s.cashNoteText}>💵 El pago se realizará en efectivo al conductor al finalizar el servicio.</Text>
                </View>
              )}

              {/* Preview */}
              <View style={s.previewRow}>
                <TypeIcon type={form.type} size={17} color={selectedOpt.color} />
                <Text style={[s.previewText, { color: selectedOpt.color }]} numberOfLines={2}>{buildLabel()}</Text>
              </View>

              {/* Actions */}
              <View style={s.modalActions}>
                <TouchableOpacity style={s.cancelBtn} onPress={() => setShowPayModal(false)}>
                  <Text style={s.cancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.saveBtn} onPress={addMethod} disabled={saving}>
                  {saving ? <ActivityIndicator color="#000" size="small" /> : <Text style={s.saveText}>Agregar</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  content: { padding: 20, paddingTop: 56 },
  avatarWrap: { alignItems: "center", marginBottom: 28 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  avatarText: { color: "#000", fontWeight: "800", fontSize: 32 },
  name: { color: "#fff", fontSize: 22, fontWeight: "700" },
  roleBadge: { marginTop: 6, backgroundColor: "#1a1a1a", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1, borderColor: "#333" },
  roleText: { color: "#F97316", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  section: { backgroundColor: "#141414", borderRadius: 16, borderWidth: 1, borderColor: "#222", marginBottom: 20, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: 1, borderBottomColor: "#222", gap: 14 },
  rowContent: { flex: 1 },
  rowLabel: { color: "#555", fontSize: 12 },
  rowValue: { color: "#fff", fontSize: 15, marginTop: 2, fontWeight: "500" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  addPayBtn: { backgroundColor: "#F97316", borderRadius: 16, width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  emptyPay: { alignItems: "center", padding: 28, gap: 6 },
  emptyPayText: { color: "#555", fontSize: 14, fontWeight: "600" },
  emptyPaySub: { color: "#333", fontSize: 12, textAlign: "center" },
  payRow: { flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: 1, borderBottomColor: "#222", gap: 12 },
  payIconWrap: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  payInfo: { flex: 1 },
  payLabel: { color: "#fff", fontSize: 13, fontWeight: "500" },
  defaultTag: { color: "#F97316", fontSize: 11, marginTop: 2 },
  payActions: { flexDirection: "row", gap: 4 },
  payActionBtn: { padding: 8 },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#2a1010", marginBottom: 32 },
  logoutText: { color: "#EF4444", fontWeight: "700", fontSize: 16 },
  // Modal
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)" },
  modalScroll: { flexGrow: 1, justifyContent: "flex-end" },
  modal: { backgroundColor: "#141414", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 36, borderWidth: 1, borderColor: "#252525" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  modalClose: { color: "#555", fontSize: 18, padding: 4 },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  typeChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: "#1F1F1F", borderWidth: 1, borderColor: "#2A2A2A", minWidth: "30%", flex: 1 },
  typeChipText: { color: "#666", fontSize: 12, fontWeight: "600" },
  fieldLabel: { color: "#888", fontSize: 12, fontWeight: "600", marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: "#1A1A1A", color: "#fff", borderRadius: 12, padding: 14, fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A", marginBottom: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: "#1F1F1F", borderWidth: 1, borderColor: "#2A2A2A" },
  chipActive: { borderColor: "#F97316", backgroundColor: "#2A1A0A" },
  chipText: { color: "#666", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#F97316" },
  bankSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#1A1A1A", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#2A2A2A", marginBottom: 4 },
  bankPlaceholder: { color: "#555", fontSize: 14, flex: 1 },
  cashNote: { backgroundColor: "#0D1F14", borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: "#1a3a22" },
  cashNoteText: { color: "#10B981", fontSize: 13 },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#1A1A1A", borderRadius: 10, padding: 12, marginBottom: 16, marginTop: 8 },
  previewText: { fontSize: 13, fontWeight: "600", flex: 1 },
  modalActions: { flexDirection: "row", gap: 12 },
  cancelBtn: { flex: 1, padding: 14, backgroundColor: "#1F1F1F", borderRadius: 12, alignItems: "center" },
  cancelText: { color: "#888", fontWeight: "600" },
  saveBtn: { flex: 1, padding: 14, backgroundColor: "#F97316", borderRadius: 12, alignItems: "center" },
  saveText: { color: "#000", fontWeight: "700" },
});
