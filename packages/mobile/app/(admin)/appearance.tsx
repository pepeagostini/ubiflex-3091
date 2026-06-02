/**
 * Admin — Módulo de personalización visual
 * Edita colores, tipografía, radio de bordes, logo, nombre de la app
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Alert, ActivityIndicator, Image, Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme, DEFAULT_THEME, type AppTheme } from "../../contexts/ThemeContext";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { storage } from "../../lib/firebase";
import { ChevronLeft, RotateCcw, Check, Upload, Palette } from "lucide-react-native";


const COLOR_FIELDS: { key: keyof AppTheme; label: string; desc: string }[] = [
  { key: "primaryColor",    label: "Color primario",      desc: "Botones, acentos principales" },
  { key: "secondaryColor",  label: "Color secundario",    desc: "Elementos secundarios" },
  { key: "accentColor",     label: "Color acento",        desc: "Links, destacados" },
  { key: "bgColor",         label: "Fondo principal",     desc: "Fondo de pantallas" },
  { key: "bgCardColor",     label: "Fondo de tarjetas",   desc: "Cards y modales" },
  { key: "textColor",       label: "Texto principal",     desc: "Texto en pantalla" },
  { key: "textMutedColor",  label: "Texto secundario",    desc: "Subtítulos y labels" },
  { key: "borderColor",     label: "Bordes",              desc: "Bordes de tarjetas" },
  { key: "dangerColor",     label: "Color de error",      desc: "Botones destructivos, errores" },
  { key: "successColor",    label: "Color de éxito",      desc: "Confirmaciones, success" },
];

export default function AppearanceScreen() {
  const router = useRouter();
  const { theme, saveTheme } = useTheme();
  const [draft, setDraft] = useState<AppTheme>(theme);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => { setDraft(theme); }, [theme]);

  const set = (key: keyof AppTheme, value: any) => {
    setDraft(d => ({ ...d, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveTheme(draft);
      Alert.alert("Guardado", "El tema se ha aplicado a toda la aplicación.");
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    Alert.alert("Restablecer tema", "¿Restablecer todos los colores al valor por defecto?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Restablecer", style: "destructive", onPress: () => setDraft(DEFAULT_THEME) },
    ]);
  };

  const pickLogo = async () => {
    if (Platform.OS === "web") {
      // Web: use a hidden file input
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = async (e: any) => {
        const file: File = e.target.files[0];
        if (!file) return;
        setUploadingLogo(true);
        try {
          const storageRef = ref(storage, "app_assets/logo.png");
          const task = uploadBytesResumable(storageRef, file);
          await new Promise<void>((resolve, reject) => {
            task.on("state_changed", () => {}, reject, resolve);
          });
          const url = await getDownloadURL(task.snapshot.ref);
          set("logoUrl", url);
        } catch (e: any) {
          Alert.alert("Error al subir logo", e.message);
        } finally {
          setUploadingLogo(false);
        }
      };
      input.click();
      return;
    }
    // Native: use expo-image-picker dynamically to avoid web crash
    const IP = require("expo-image-picker");
    const perm = await IP.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permiso requerido"); return; }
    const result = await IP.launchImageLibraryAsync({
      mediaTypes: IP.MediaTypeOptions.Images,
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || !result.assets?.[0]) return;
    setUploadingLogo(true);
    try {
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const storageRef = ref(storage, "app_assets/logo.png");
      const task = uploadBytesResumable(storageRef, blob);
      await new Promise<void>((resolve, reject) => {
        task.on("state_changed", () => {}, reject, resolve);
      });
      const url = await getDownloadURL(task.snapshot.ref);
      set("logoUrl", url);
    } catch (e: any) {
      Alert.alert("Error al subir logo", e.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const preview = draft;

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <ChevronLeft size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Apariencia</Text>
        <TouchableOpacity onPress={handleReset} style={s.resetBtn}>
          <RotateCcw size={16} color="#888" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>

        {/* Live preview */}
        <View style={[s.previewCard, { backgroundColor: preview.bgColor, borderColor: preview.borderColor }]}>
          <Text style={[s.previewLabel, { color: preview.textMutedColor }]}>Vista previa</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 }}>
            {preview.logoUrl ? (
              <Image source={{ uri: preview.logoUrl }} style={[s.previewLogo, { borderRadius: preview.borderRadius / 2 }]} />
            ) : (
              <View style={[s.previewLogoPlaceholder, { backgroundColor: preview.primaryColor, borderRadius: preview.borderRadius / 2 }]}>
                <Palette size={16} color="#fff" />
              </View>
            )}
            <Text style={[s.previewAppName, { color: preview.textColor }]}>{preview.appName}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <View style={[s.previewBtn, { backgroundColor: preview.primaryColor, borderRadius: preview.borderRadius / 2 }]}>
              <Text style={{ color: "#000", fontWeight: "700", fontSize: 12 }}>Primario</Text>
            </View>
            <View style={[s.previewBtn, { backgroundColor: preview.bgCardColor, borderRadius: preview.borderRadius / 2, borderWidth: 1, borderColor: preview.borderColor }]}>
              <Text style={{ color: preview.textColor, fontSize: 12 }}>Tarjeta</Text>
            </View>
            <View style={[s.previewBtn, { backgroundColor: preview.dangerColor, borderRadius: preview.borderRadius / 2 }]}>
              <Text style={{ color: "#fff", fontSize: 12 }}>Error</Text>
            </View>
            <View style={[s.previewBtn, { backgroundColor: preview.successColor, borderRadius: preview.borderRadius / 2 }]}>
              <Text style={{ color: "#000", fontSize: 12 }}>Éxito</Text>
            </View>
          </View>
        </View>

        {/* App name */}
        <Section title="Identidad">
          <Field label="Nombre de la app" value={draft.appName} onChange={v => set("appName", v)} />
          {/* Logo */}
          <View style={s.logoRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.fieldLabel}>Logo de la app</Text>
              <Text style={s.fieldDesc}>PNG cuadrado recomendado</Text>
            </View>
            {draft.logoUrl ? (
              <Image source={{ uri: draft.logoUrl }} style={s.logoThumb} />
            ) : null}
            <TouchableOpacity style={s.logoUploadBtn} onPress={pickLogo} disabled={uploadingLogo}>
              {uploadingLogo ? <ActivityIndicator color="#F97316" size="small" /> : (
                <>
                  <Upload size={14} color="#F97316" />
                  <Text style={s.logoUploadText}>{draft.logoUrl ? "Cambiar" : "Subir"}</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </Section>

        {/* Colors */}
        <Section title="Colores">
          {COLOR_FIELDS.map(cf => (
            <ColorRow
              key={cf.key}
              label={cf.label}
              desc={cf.desc}
              value={draft[cf.key] as string}
              onChange={v => set(cf.key, v)}
            />
          ))}
        </Section>

        {/* Border radius */}
        <Section title="Forma de elementos">
          <View style={s.sliderRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.fieldLabel}>Radio de bordes</Text>
              <Text style={s.fieldDesc}>Afecta tarjetas, botones y modales</Text>
            </View>
            <View style={s.radioPicker}>
              {[6, 10, 14, 20, 28].map(r => (
                <TouchableOpacity
                  key={r}
                  style={[s.radioBtn, draft.borderRadius === r && s.radioBtnActive]}
                  onPress={() => set("borderRadius", r)}
                >
                  <Text style={[s.radioBtnText, draft.borderRadius === r && s.radioBtnTextActive]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Section>

        {/* Save */}
        <TouchableOpacity style={s.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator color="#000" size="small" /> : (
            <>
              <Check size={18} color="#000" />
              <Text style={s.saveBtnText}>Aplicar cambios</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={s.sectionCard}>{children}</View>
    </View>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput style={s.fieldInput} value={value} onChangeText={onChange} placeholderTextColor="#444" />
    </View>
  );
}

function ColorRow({ label, desc, value, onChange }: { label: string; desc: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.colorRow}>
      <View style={[s.colorSwatch, { backgroundColor: value }]} />
      <View style={{ flex: 1 }}>
        <Text style={s.fieldLabel}>{label}</Text>
        <Text style={s.fieldDesc}>{desc}</Text>
      </View>
      <TextInput
        style={s.colorInput}
        value={value}
        onChangeText={v => onChange(v.startsWith("#") ? v : "#" + v)}
        placeholderTextColor="#444"
        maxLength={7}
        autoCapitalize="none"
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, paddingTop: 56 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#141414", alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#fff" },
  resetBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#141414", alignItems: "center", justifyContent: "center" },

  previewCard: { borderRadius: 16, padding: 16, borderWidth: 1 },
  previewLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.8 },
  previewLogo: { width: 36, height: 36 },
  previewLogoPlaceholder: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  previewAppName: { fontSize: 18, fontWeight: "800" },
  previewBtn: { paddingHorizontal: 12, paddingVertical: 6, alignItems: "center", justifyContent: "center" },

  sectionTitle: { color: "#555", fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 },
  sectionCard: { backgroundColor: "#141414", borderRadius: 14, borderWidth: 1, borderColor: "#222", padding: 16, gap: 16 },

  fieldWrap: { gap: 6 },
  fieldLabel: { color: "#ccc", fontSize: 13, fontWeight: "600" },
  fieldDesc: { color: "#555", fontSize: 11, marginTop: 1 },
  fieldInput: { backgroundColor: "#0A0A0A", borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 11, color: "#fff", fontSize: 14 },

  colorRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  colorSwatch: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: "#333" },
  colorInput: { backgroundColor: "#0A0A0A", borderRadius: 8, borderWidth: 1, borderColor: "#333", padding: 8, color: "#fff", fontSize: 13, width: 90, textAlign: "center" },

  logoRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoThumb: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: "#333" },
  logoUploadBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#1A0F00", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: "#F97316" },
  logoUploadText: { color: "#F97316", fontWeight: "600", fontSize: 13 },

  sliderRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  radioPicker: { flexDirection: "row", gap: 6 },
  radioBtn: { width: 34, height: 34, borderRadius: 8, backgroundColor: "#0A0A0A", borderWidth: 1, borderColor: "#333", alignItems: "center", justifyContent: "center" },
  radioBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  radioBtnText: { color: "#666", fontSize: 12, fontWeight: "600" },
  radioBtnTextActive: { color: "#000" },

  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#F97316", borderRadius: 14, padding: 16 },
  saveBtnText: { color: "#000", fontWeight: "700", fontSize: 16 },
});
