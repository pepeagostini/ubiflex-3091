import { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from "react-native";
import { Link } from "expo-router";
import { ShieldCheck, Mail, Lock, Eye, EyeOff } from "lucide-react-native";
import { useAuth } from "../../contexts/AuthContext";

export default function LoginScreen() {
  const { login, loginWithGoogle, googleAvailable } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) return Alert.alert("Error", "Completa todos los campos");
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (e: any) {
      const msg =
        e.code === "auth/invalid-credential" || e.code === "auth/wrong-password"
          ? "Email o contraseña incorrectos"
          : e.code === "auth/user-not-found"
          ? "No existe una cuenta con ese email"
          : e.message || "Error al iniciar sesión";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      await loginWithGoogle("user");
    } catch (e: any) {
      Alert.alert("Error", e.message || "No se pudo iniciar sesión con Google");
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={s.inner}>
        {/* Logo */}
        <View style={s.logoRow}>
          <View style={s.logoBox}>
            <ShieldCheck size={28} color="#fff" strokeWidth={2} />
          </View>
          <Text style={s.logoText}>
            Ubi<Text style={{ color: "#F97316" }}>Flex</Text>
          </Text>
        </View>
        <Text style={s.subtitle}>Bienvenido de vuelta</Text>

        {/* Email */}
        <View style={s.inputWrap}>
          <Mail size={18} color="#555" strokeWidth={1.8} style={s.inputIcon} />
          <TextInput
            style={s.input}
            placeholder="Correo electrónico"
            placeholderTextColor="#555"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
        </View>

        {/* Password */}
        <View style={s.inputWrap}>
          <Lock size={18} color="#555" strokeWidth={1.8} style={s.inputIcon} />
          <TextInput
            style={[s.input, { paddingRight: 48 }]}
            placeholder="Contraseña"
            placeholderTextColor="#555"
            secureTextEntry={!showPass}
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity style={s.eyeBtn} onPress={() => setShowPass(!showPass)}>
            {showPass ? <EyeOff size={18} color="#555" strokeWidth={1.8} /> : <Eye size={18} color="#555" strokeWidth={1.8} />}
          </TouchableOpacity>
        </View>

        {/* Login button */}
        <TouchableOpacity style={s.btn} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={s.btnText}>Iniciar Sesión</Text>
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
                {"Continuar con Google"}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Register link */}
        <Link href="/auth/register" style={s.link}>
          ¿No tienes cuenta? <Text style={{ color: "#F97316", fontWeight: "600" }}>Regístrate</Text>
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  inner: { flex: 1, justifyContent: "center", padding: 24 },
  logoRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 8 },
  logoBox: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: "#F97316", alignItems: "center", justifyContent: "center", marginRight: 10,
  },
  logoText: { fontSize: 32, fontWeight: "800", color: "#fff" },
  subtitle: { fontSize: 15, color: "#888", textAlign: "center", marginBottom: 36 },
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
  eyeBtn: { position: "absolute", right: 14, padding: 4 },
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
  link: { color: "#888", textAlign: "center", marginTop: 24, fontSize: 14 },
});
