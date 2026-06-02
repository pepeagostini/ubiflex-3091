import { Tabs } from "expo-router";
import { Home, Car, Package, ShoppingBag, User, History } from "lucide-react-native";
import { useEffect, useState } from "react";
import { View, Text } from "react-native";
import { collection, query, where, onSnapshot, limit } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";

function useChatUnread() {
  // Unread notifications badge for tab bar
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "notifications", user.uid, "items"),
      where("read", "==", false),
      limit(50)
    );
    return onSnapshot(q, snap => setCount(snap.size));
  }, [user]);
  return count;
}

function TabIcon({ icon: Icon, color, size, badge }: { icon: any; color: string; size: number; badge?: number }) {
  return (
    <View style={{ position: "relative" }}>
      <Icon size={size} color={color} strokeWidth={1.8} />
      {badge != null && badge > 0 && (
        <View style={{
          position: "absolute", top: -4, right: -6,
          backgroundColor: "#EF4444", borderRadius: 8,
          minWidth: 16, height: 16, alignItems: "center", justifyContent: "center",
          paddingHorizontal: 2,
        }}>
          <Text style={{ color: "#fff", fontSize: 9, fontWeight: "700" }}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      )}
    </View>
  );
}

export default function TabsLayout() {
  const unread = useChatUnread();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#141414",
          borderTopColor: "#222",
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: "#F97316",
        tabBarInactiveTintColor: "#555",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "500" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Inicio",
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="rides"
        options={{
          title: "Viajes",
          tabBarIcon: ({ color, size }) => <Car size={size} color={color} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="packages"
        options={{
          title: "Paquetes",
          tabBarIcon: ({ color, size }) => <TabIcon icon={Package} color={color} size={size} badge={unread} />,
        }}
      />
      <Tabs.Screen
        name="shopping"
        options={{
          title: "Compras",
          tabBarIcon: ({ color, size }) => <ShoppingBag size={size} color={color} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "Historial",
          tabBarIcon: ({ color, size }) => <History size={size} color={color} strokeWidth={1.8} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Perfil",
          tabBarIcon: ({ color, size }) => <User size={size} color={color} strokeWidth={1.8} />,
        }}
      />
    </Tabs>
  );
}
