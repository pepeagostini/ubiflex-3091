import { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { ShieldCheck, User, Mail, Phone, Lock, Car } from "lucide-react-native";
import { useAuth } from "../../contexts/AuthContext";
import type { UserRole } from "../../contexts/AuthContext";

export default function RegisterScreen() {
  const { register, loginWithGoogle, googleAvailable } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleRegister = async () => {
    if (!name || !email || !phone || !password) return Alert.alert("Error", "Completa todos los campos");
    if (password !== confirm) return Alert.alert("Error", "Las contraseñas no coinciden");
    if (password.length < 6) return Alert.alert("Error", "Mínimo 6 caracteres en la contraseña");
    setLoading(true);
    try {
      await register(email.trim(), password, name.trim(), phone.trim(), role);
      router.replace(role === "driver" ? "/(driver)/" : "/(tabs)/");
    } catch (e: any) {
      const msg =
        e.code === "auth/email-already-in-use"
          ? "Este email ya está registrado"
          : e.code === "auth/weak-password"
          ? "Contraseña muy débil"
          : e.message || "Error al crear la cuenta";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      await loginWithGoogle(role);
    } catch (e: any) {
      Alert.alert("Error", e.message || "No se pudo continuar con Google");
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={s.inner} keyboardShouldPersistTaps="handled">
        {/* Logo */}
        <View style={s.logoRow}>
          <View style={s.logoBox}>
            <ShieldCheck size={28} color="#fff" strokeWidth={2} />
          </View>
          <Text style={s.logoText}>
            Ubi<Text style={{ color: "#F97316" }}>Flex</Text>
          </Text>
        </View>
        <Text style={s.subtitle}>Crea tu cuenta</Text>

        {/* Role selector */}
        <View style={s.roleRow}>
          <TouchableOpacity
            style={[s.roleBtn, role === "user" && s.roleBtnActive]}
            onPress={() => setRole("user")}
          >
<User size={16} color={role === "user" ? "#000" : "#888"} strokeWidth={2} />
            <Text style={[s.roleText, role === "user" && s.roleTextActive]}>
              Usuario
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.roleBtn, role === "driver" && s.roleBtnActive]}
            onPress={() => setRole("driver")}
          >
<Car size={16} color={role === "driver" ? "#000" : "#888"} strokeWidth={2} />
            <Text style={[s.roleText, role === "driver" && s.roleTextActive]}>
              Conductor
            </Text>
          </TouchableOpacity>
        </View>

        {/* Fields */}
        {[
          { label: "Nombre completo", value: name, set: setName, Icon: User, auto: "words" as const },
          { label: "Correo electrónico", value: email, set: setEmail, Icon: Mail, auto: "none" as const, keyboard: "email-address" as const },
          { label: "Teléfono", value: phone, set: setPhone, Icon: Phone, auto: "none" as const, keyboard: "phone-pad" as const },
        ].map((f) => (
          <View key={f.label} style={s.inputWrap}>
            <f.Icon size={18} color="#555" strokeWidth={1.8} style={s.inputIcon} />
            <TextInput
              style={s.input}
              placeholder={f.label}
              placeholderTextColor="#555"
              autoCapitalize={f.auto}
              keyboardType={f.keyboard}
              value={f.value}
              onChangeText={f.set}
            />
          </View>
        ))}

        <View style={s.inputWrap}>
          <Lock size={18} color="#555" strokeWidth={1.8} style={s.inputIcon} />
          <TextInput
            style={s.input}
            placeholder="Contraseña (mín. 6 caracteres)"
            placeholderTextColor="#555"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </View>

        <View style={s.inputWrap}>
          <Lock size={18} color="#555" strokeWidth={1.8} style={s.inputIcon} />
          <TextInput
            style={s.input}
            placeholder="Confirmar contraseña"
            placeholderTextColor="#555"
            secureTextEntry
            value={confirm}
            onChangeText={setConfirm}
          />
        </View>

        {/* Register button */}
        <TouchableOpacity style={s.btn} onPress={handleRegister} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={s.btnText}>Crear Cuenta</Text>
          )}
        </TouchableOpacity>

        {/* Divider */}
        <View style={s.divider}>
          <View style={s.divLine} />
          <Text style={s.divText}>o continúa con</Text>
          <View style={s.divLine} />
        </View>

        {/* Google button */}
        <TouchableOpacity
          style={[s.googleBtn, !googleAvailable && s.googleBtnDisabled]}
          onPress={handleGoogle}
          disabled={!googleAvailable || googleLoading}
        >
          {googleLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <View style={s.googleIcon}>
                <Text style={s.googleIconText}>G</Text>
              </View>
              <Text style={[s.googleText, !googleAvailable && { color: "#555" }]}>
                {"Registrarse con Google"}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <Link href="/auth/login" style={s.link}>
          ¿Ya tienes cuenta?{" "}
          <Text style={{ color: "#F97316", fontWeight: "600" }}>Inicia sesión</Text>
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  inner: { flexGrow: 1, justifyContent: "center", padding: 24, paddingTop: 48 },
  logoRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  logoBox: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: "#F97316", alignItems: "center", justifyContent: "center", marginRight: 10,
  },
  logoText: { fontSize: 32, fontWeight: "800", color: "#fff" },
  subtitle: { fontSize: 15, color: "#888", textAlign: "center", marginBottom: 24 },
  roleRow: { flexDirection: "row", gap: 12, marginBottom: 20 },
  roleBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, paddingVertical: 12, borderRadius: 12,
    backgroundColor: "#141414", borderWidth: 1, borderColor: "#2A2A2A",
  },
  roleBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  roleText: { color: "#888", fontWeight: "600", fontSize: 14 },
  roleTextActive: { color: "#000" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#141414",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#2A2A2A",
    marginBottom: 14,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: "#fff", fontSize: 15, paddingVertical: 16 },
  btn: {
    backgroundColor: "#F97316",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    marginTop: 4,
  },
  btnText: { color: "#000", fontWeight: "700", fontSize: 16 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  divLine: { flex: 1, height: 1, backgroundColor: "#2A2A2A" },
  divText: { color: "#555", fontSize: 13, marginHorizontal: 12 },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1F1F1F",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#2A2A2A",
    gap: 12,
  },
  googleIcon: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: "#fff", alignItems: "center", justifyContent: "center",
  },
  googleIconText: { color: "#4285F4", fontWeight: "800", fontSize: 14 },
  googleText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  googleBtnDisabled: { opacity: 0.4 },
  link: { color: "#888", textAlign: "center", marginTop: 24, marginBottom: 32, fontSize: 14 },
});
