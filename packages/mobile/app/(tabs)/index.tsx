import { View, Text, StyleSheet, TouchableOpacity, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../contexts/AuthContext";
import { useLocation } from "../../hooks/useLocation";
import { Car, Package, ShoppingBag } from "lucide-react-native";
import NotificationBell from "../../components/NotificationBell";

const services = [
  { icon: Car,         label: "Solicitar Viaje", route: "/(tabs)/rides",    color: "#F97316" },
  { icon: Package,     label: "Enviar Paquete",  route: "/(tabs)/packages", color: "#3B82F6" },
  { icon: ShoppingBag, label: "Pedir Compra",    route: "/(tabs)/shopping", color: "#10B981" },
];

function buildMapHTML(lat: number, lng: number) {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>*{margin:0;padding:0}html,body,#map{width:100%;height:100%;background:#0a0a0a}</style>
</head>
<body>
<div id="map"></div>
<script>
var map = L.map('map',{zoomControl:false,attributionControl:false}).setView([${lat},${lng}],14);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:19,subdomains:'abcd'}).addTo(map);
var pulseIcon = L.divIcon({className:'',html:'<div style="width:18px;height:18px;background:#F97316;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 6px #F9731630"></div>',iconAnchor:[9,9]});
L.marker([${lat},${lng}],{icon:pulseIcon}).addTo(map);
</script>
</body>
</html>`;
}

const FALLBACK_HTML = buildMapHTML(10.4806, -66.9036);

function MapSection() {
  const { coords } = useLocation();
  const html = coords ? buildMapHTML(coords.latitude, coords.longitude) : FALLBACK_HTML;

  if (Platform.OS === "web") {
    return (
      <View style={s.mapWrap}>
        {/* @ts-ignore */}
        <iframe
          key={coords ? `${coords.latitude.toFixed(4)},${coords.longitude.toFixed(4)}` : "default"}
          title="map"
          srcDoc={html}
          width="100%"
          height="100%"
          style={{ border: 0 }}
          sandbox="allow-scripts allow-same-origin"
        />
      </View>
    );
  }

  try {
    const { WebView } = require("react-native-webview");
    return (
      <View style={s.mapWrap}>
        <WebView
          key={coords ? `${coords.latitude.toFixed(4)},${coords.longitude.toFixed(4)}` : "default"}
          source={{ html }}
          style={{ flex: 1 }}
          javaScriptEnabled
          originWhitelist={["*"]}
          scrollEnabled={false}
        />
      </View>
    );
  } catch {
    return (
      <View style={[s.mapWrap, s.mapPlaceholder]}>
        <Text style={s.mapText}>Mapa no disponible</Text>
      </View>
    );
  }
}

export default function HomeScreen() {
  const { profile } = useAuth();
  const router = useRouter();

  return (
    <View style={s.container}>
      <View style={s.header}>
        <View>
          <Text style={s.greeting}>Hola, {profile?.name?.split(" ")[0] ?? "Usuario"} 👋</Text>
          <Text style={s.subtitle}>¿A dónde vamos hoy?</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <NotificationBell />
          <TouchableOpacity onPress={() => router.push("/(tabs)/profile")}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{profile?.name?.[0]?.toUpperCase() ?? "U"}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <MapSection />

      <View style={s.bottomSheet}>
        <Text style={s.sectionTitle}>Servicios</Text>
        <View style={s.grid}>
          {services.map((svc) => {
            const Icon = svc.icon;
            return (
              <TouchableOpacity
                key={svc.label}
                style={[s.card, { borderColor: svc.color + "44" }]}
                onPress={() => router.push(svc.route as any)}
              >
                <View style={[s.iconWrap, { backgroundColor: svc.color + "22" }]}>
                  <Icon size={26} color={svc.color} strokeWidth={1.8} />
                </View>
                <Text style={s.cardLabel}>{svc.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 56, paddingBottom: 12,
    position: "absolute", top: 0, left: 0, right: 0, zIndex: 10,
    backgroundColor: "rgba(10,10,10,0.88)",
  },
  greeting: { fontSize: 20, fontWeight: "700", color: "#fff" },
  subtitle: { fontSize: 13, color: "#888", marginTop: 1 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#000", fontWeight: "700", fontSize: 17 },
  mapWrap: { flex: 1, overflow: "hidden" },
  mapPlaceholder: { backgroundColor: "#141414", alignItems: "center", justifyContent: "center" },
  mapText: { color: "#555", fontSize: 14 },
  bottomSheet: {
    backgroundColor: "#0F0F0F", borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderTopWidth: 1, borderColor: "#222", padding: 20, paddingBottom: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#fff", marginBottom: 14 },
  grid: { flexDirection: "row", gap: 10 },
  card: { flex: 1, backgroundColor: "#141414", borderRadius: 16, padding: 14, alignItems: "center", borderWidth: 1, gap: 8 },
  iconWrap: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  cardLabel: { color: "#ccc", fontSize: 12, textAlign: "center", fontWeight: "600" },
});
