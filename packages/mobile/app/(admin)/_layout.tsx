import { Stack } from "expo-router";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../contexts/AuthContext";

export default function AdminLayout() {
  const { logout, profile } = useAuth();
  const router = useRouter();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "#0A0A0A" },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "700", color: "#fff" },
        headerRight: () => (
          <TouchableOpacity onPress={() => logout()} style={{ marginRight: 16 }}>
            <Text style={{ color: "#F97316", fontSize: 13, fontWeight: "600" }}>Salir</Text>
          </TouchableOpacity>
        ),
        contentStyle: { backgroundColor: "#0A0A0A" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Panel Admin" }} />
      <Stack.Screen name="users" options={{ title: "Usuarios" }} />
      <Stack.Screen name="drivers" options={{ title: "Conductores" }} />
      <Stack.Screen name="rides" options={{ title: "Viajes" }} />
      <Stack.Screen name="stats" options={{ title: "Estadísticas" }} />
      <Stack.Screen name="routes" options={{ title: "Rutas" }} />
      <Stack.Screen name="settings" options={{ title: "Configuración" }} />
      <Stack.Screen name="appearance" options={{ title: "Apariencia" }} />
    </Stack>
  );
}
