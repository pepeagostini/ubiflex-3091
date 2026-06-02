/**
 * (admin)/settings.tsx — Configuración global de la plataforma
 * Espejo del Settings.tsx de la web, adaptado a React Native.
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  TouchableOpacity, ActivityIndicator, Alert, Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { Save, CheckCircle } from "lucide-react-native";

interface AppSettings {
  companyName: string;
  companyLogo: string;
  supportPhone: string;
  supportEmail: string;
  platformCommissionPercent: number;
  driverSearchRadiusKm: number;
  requestTimeoutSeconds: number;
  surgeEnabled: boolean;
  maintenanceMode: boolean;
  minFare: number;
  maxFare: number;
  referralBonusPoints: number;
  pointsPerRide: number;
  pointsToMoneyRate: number; // 100 pts = $1
}

const DEFAULTS: AppSettings = {
  companyName: "UbiFlex",
  companyLogo: "",
  supportPhone: "",
  supportEmail: "",
  platformCommissionPercent: 20,
  driverSearchRadiusKm: 5,
  requestTimeoutSeconds: 20,
  surgeEnabled: false,
  maintenanceMode: false,
  minFare: 1,
  maxFare: 100,
  referralBonusPoints: 100,
  pointsPerRide: 10,
  pointsToMoneyRate: 100,
};

export default function AdminSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getDoc(doc(db, COLLECTIONS.APP_SETTINGS, "config")).then(snap => {
      if (snap.exists()) setSettings({ ...DEFAULTS, ...snap.data() } as AppSettings);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true); setSaved(false);
    try {
      await setDoc(doc(db, COLLECTIONS.APP_SETTINGS, "config"), {
        ...settings,
        updatedAt: serverTimestamp(),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  function Field({ label, field, type = "text", placeholder = "" }: {
    label: string; field: keyof AppSettings; type?: "text" | "number" | "phone" | "email"; placeholder?: string;
  }) {
    return (
      <View style={s.fieldWrap}>
        <Text style={s.fieldLabel}>{label}</Text>
        <TextInput
          style={s.input}
          value={String((settings as any)[field] ?? "")}
          onChangeText={v => setSettings(p => ({
            ...p,
            [field]: type === "number" ? (parseFloat(v) || 0) : v,
          }))}
          placeholder={placeholder || label}
          placeholderTextColor="#555"
          keyboardType={type === "number" ? "decimal-pad" : type === "phone" ? "phone-pad" : type === "email" ? "email-address" : "default"}
          autoCapitalize="none"
        />
      </View>
    );
  }

  function ToggleRow({ label, field, description }: { label: string; field: keyof AppSettings; description?: string }) {
    return (
      <View style={s.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.toggleLabel}>{label}</Text>
          {description && <Text style={s.toggleDesc}>{description}</Text>}
        </View>
        <Switch
          value={Boolean((settings as any)[field])}
          onValueChange={v => setSettings(p => ({ ...p, [field]: v }))}
          trackColor={{ false: "#2A2A2A", true: "#F97316" }}
          thumbColor="#fff"
        />
      </View>
    );
  }

  if (loading) return (
    <View style={s.centered}>
      <ActivityIndicator color="#F97316" size="large" />
      <Text style={{ color: "#888", marginTop: 12 }}>Cargando configuración...</Text>
    </View>
  );

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>

        {/* Success banner */}
        {saved && (
          <View style={s.successBanner}>
            <CheckCircle size={16} color="#10B981" strokeWidth={2} />
            <Text style={s.successText}>Configuración guardada correctamente</Text>
          </View>
        )}

        {/* Empresa */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🏢 Empresa</Text>
          <Field label="Nombre de la empresa" field="companyName" />
          <Field label="Teléfono de soporte" field="supportPhone" type="phone" placeholder="+58..." />
          <Field label="Email de soporte" field="supportEmail" type="email" placeholder="soporte@ubiflex.com" />
        </View>

        {/* Operaciones */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>⚙️ Operaciones</Text>
          <Field label="Comisión plataforma (%)" field="platformCommissionPercent" type="number" placeholder="20" />
          <Field label="Radio búsqueda conductores (km)" field="driverSearchRadiusKm" type="number" placeholder="5" />
          <Field label="Timeout solicitud (segundos)" field="requestTimeoutSeconds" type="number" placeholder="20" />
          <Field label="Tarifa mínima (USD)" field="minFare" type="number" placeholder="1" />
          <Field label="Tarifa máxima (USD)" field="maxFare" type="number" placeholder="100" />
        </View>

        {/* Puntos y referidos */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>⭐ Puntos y Referidos</Text>
          <Field label="Puntos por viaje completado" field="pointsPerRide" type="number" placeholder="10" />
          <Field label="Puntos bono por referido" field="referralBonusPoints" type="number" placeholder="100" />
          <Field label="Puntos para $1 de descuento" field="pointsToMoneyRate" type="number" placeholder="100" />
        </View>

        {/* Funcionalidades */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>🔧 Funcionalidades</Text>
          <ToggleRow
            label="Surge pricing"
            field="surgeEnabled"
            description="Aumento de tarifas en hora pico"
          />
          <ToggleRow
            label="Modo mantenimiento"
            field="maintenanceMode"
            description="Bloquea nuevas solicitudes en la app"
          />
        </View>

      </ScrollView>

      {/* Save button floating */}
      <View style={s.footer}>
        <TouchableOpacity
          style={[s.saveBtn, saving && { opacity: 0.6 }]}
          onPress={save}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#000" size="small" />
          ) : (
            <>
              <Save size={16} color="#000" strokeWidth={2.5} />
              <Text style={s.saveBtnText}>Guardar configuración</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  centered: { flex: 1, backgroundColor: "#0A0A0A", alignItems: "center", justifyContent: "center" },
  successBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#10B98115", borderWidth: 1, borderColor: "#10B98130",
    borderRadius: 12, padding: 12, marginBottom: 16,
  },
  successText: { color: "#10B981", fontSize: 13, fontWeight: "600" },
  section: {
    backgroundColor: "#141414", borderRadius: 16, padding: 16,
    marginBottom: 16, borderWidth: 1, borderColor: "#2A2A2A",
  },
  sectionTitle: { color: "#fff", fontWeight: "700", fontSize: 15, marginBottom: 14 },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { color: "#9CA3AF", fontSize: 12, marginBottom: 6 },
  input: {
    backgroundColor: "#0A0A0A", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
    color: "#F9FAFB", fontSize: 14, borderWidth: 1, borderColor: "#2A2A2A",
  },
  toggleRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingVertical: 12, borderTopWidth: 1, borderTopColor: "#2A2A2A",
  },
  toggleLabel: { color: "#F9FAFB", fontSize: 14, fontWeight: "500" },
  toggleDesc: { color: "#666", fontSize: 11, marginTop: 2 },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: "#2A2A2A", backgroundColor: "#0A0A0A" },
  saveBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: "#F97316", borderRadius: 14, paddingVertical: 15,
  },
  saveBtnText: { color: "#000", fontWeight: "800", fontSize: 16 },
});
