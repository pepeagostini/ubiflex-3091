/**
 * Driver home — mapa + selector de ruta + toggle online/offline
 * El conductor selecciona su ruta (origen→destino) definida por admin
 * La ubicación se sincroniza con Firestore en tiempo real cuando está online
 */
import { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, Modal, ScrollView, Alert,
} from "react-native";
import {
  doc, updateDoc, onSnapshot, collection, query,
  where, getDoc, serverTimestamp,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { MapPin, ChevronDown, X, ArrowRight, Power } from "lucide-react-native";
import NotificationBell from "../../components/NotificationBell";
import { useLocation } from "../../hooks/useLocation";

let WebView: any = null;
try { WebView = require("react-native-webview").WebView; } catch { }

interface Route {
  id: string;
  originName: string;
  destinationName: string;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  isActive: boolean;
}

function buildMapHtml(lat: number, lng: number, destLat?: number, destLng?: number) {
  const dest = destLat && destLng ? `[${destLat},${destLng}]` : "null";
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{margin:0;padding:0;height:100%;background:#0A0A0A}</style>
</head><body>
<div id="map"></div>
<script>
const map = L.map('map',{zoomControl:false}).setView([${lat},${lng}],13);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{
  maxZoom:19,attribution:'CartoDB'
}).addTo(map);
const driverIcon = L.divIcon({html:'<div style="background:#F97316;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 8px #F97316aa"></div>',iconSize:[16,16],className:''});
L.marker([${lat},${lng}],{icon:driverIcon}).addTo(map).bindPopup('Tu posición').openPopup();
const dest = ${dest};
if(dest){
  const destIcon = L.divIcon({html:'<div style="background:#3B82F6;width:14px;height:14px;border-radius:50%;border:3px solid #fff"></div>',iconSize:[14,14],className:''});
  L.marker(dest,{icon:destIcon}).addTo(map).bindPopup('Destino');
  const line = L.polyline([[${lat},${lng}],dest],{color:'#F97316',weight:3,opacity:0.7,dashArray:'6,6'}).addTo(map);
  map.fitBounds(line.getBounds(),{padding:[40,40]});
}
</script></body></html>`;
}

export default function DriverHomeScreen() {
  const { user } = useAuth();
  const { coords: location } = useLocation();
  const [isOnline, setIsOnline] = useState(false);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const lastUpdate = useRef<{ lat: number; lng: number } | null>(null);

  // Load admin routes
  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.ROUTES), where("isActive", "==", true));
    return onSnapshot(q, snap => {
      setRoutes(snap.docs.map(d => ({ ...d.data(), id: d.id } as Route)));
      setLoading(false);
    }, () => setLoading(false));
  }, []);

  // Load driver profile
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), snap => {
      if (snap.exists()) {
        const data = snap.data();
        setIsOnline(data.isOnline ?? false);
        if (data.currentRoute) {
          setSelectedRoute(data.currentRoute);
        }
      }
    }, () => {});
    return unsub;
  }, [user]);

  // Sync location to Firestore when online
  useEffect(() => {
    if (!isOnline || !location || !user) return;
    const { latitude: lat, longitude: lng } = location;
    const prev = lastUpdate.current;
    if (prev && Math.abs(prev.lat - lat) < 0.0001 && Math.abs(prev.lng - lng) < 0.0001) return;
    lastUpdate.current = { lat, lng };
    updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), {
      location: { lat, lng, updatedAt: serverTimestamp() },
      isOnline: true,
    }).catch(() => {});
  }, [location, isOnline, user]);

  const toggleOnline = async () => {
    if (!user) return;
    if (!isOnline && !selectedRoute) {
      return Alert.alert("Selecciona una ruta", "Debes seleccionar tu ruta antes de ponerte en línea.");
    }
    const next = !isOnline;
    setIsOnline(next);
    try {
      await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), {
        isOnline: next,
        ...(next ? {} : { location: null }),
      });
    } catch (e: any) { Alert.alert("Error", e.message); setIsOnline(!next); }
  };

  const selectRoute = async (route: Route) => {
    setSelectedRoute(route);
    setShowRoutePicker(false);
    if (!user) return;
    try {
      await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid), {
        currentRoute: {
          routeId: route.id,
          origin: route.originName,
          destination: route.destinationName,
          originLat: route.originLat ?? null,
          originLng: route.originLng ?? null,
          destinationLat: route.destinationLat ?? null,
          destinationLng: route.destinationLng ?? null,
        },
      });
    } catch { }
  };

  const lat = location?.latitude ?? 10.06;
  const lng = location?.longitude ?? -64.69;
  const mapHtml = buildMapHtml(lat, lng, selectedRoute?.destinationLat, selectedRoute?.destinationLng);

  return (
    <View style={s.container}>
      {/* Map */}
      <View style={s.mapContainer}>
        {WebView ? (
          <WebView
            source={{ html: mapHtml }}
            style={s.map}
            scrollEnabled={false}
            javaScriptEnabled
          />
        ) : (
          <View style={[s.map, s.mapFallback]}>
            <MapPin size={40} color="#F97316" />
            <Text style={s.mapFallbackText}>
              {location ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : "Cargando ubicación..."}
            </Text>
          </View>
        )}
      </View>

      {/* Controls overlay */}
      <View style={s.overlay}>
        {/* Notification bell top-right */}
        <View style={{ alignSelf: "flex-end", marginBottom: 8 }}>
          <NotificationBell />
        </View>

        {/* Route selector */}
        <TouchableOpacity style={s.routeCard} onPress={() => setShowRoutePicker(true)}>
          <MapPin size={16} color="#F97316" />
          {selectedRoute ? (
            <View style={{ flex: 1 }}>
              <Text style={s.routeCardTitle}>{selectedRoute.originName}</Text>
              <Text style={s.routeCardSub}>→ {selectedRoute.destinationName}</Text>
            </View>
          ) : (
            <Text style={s.routeCardPlaceholder}>Seleccionar mi ruta</Text>
          )}
          <ChevronDown size={16} color="#555" />
        </TouchableOpacity>

        {/* Online toggle */}
        <TouchableOpacity
          style={[s.onlineBtn, isOnline ? s.onlineBtnActive : s.onlineBtnInactive]}
          onPress={toggleOnline}
        >
          <Power size={18} color={isOnline ? "#000" : "#F97316"} strokeWidth={2.5} />
          <Text style={[s.onlineBtnText, isOnline ? s.onlineBtnTextActive : s.onlineBtnTextInactive]}>
            {isOnline ? "En línea — Toca para desconectar" : "Fuera de línea — Toca para conectar"}
          </Text>
          {isOnline && (
            <View style={s.onlinePulse} />
          )}
        </TouchableOpacity>
      </View>

      {/* Route Picker Modal */}
      <Modal visible={showRoutePicker} transparent animationType="slide" onRequestClose={() => setShowRoutePicker(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalSheet}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Seleccionar ruta</Text>
              <TouchableOpacity onPress={() => setShowRoutePicker(false)}>
                <X size={20} color="#888" />
              </TouchableOpacity>
            </View>
            {loading ? (
              <ActivityIndicator color="#F97316" style={{ margin: 32 }} />
            ) : routes.length === 0 ? (
              <Text style={s.emptyRoutes}>El administrador no ha configurado rutas aún</Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 8, padding: 16 }}>
                {routes.map(r => (
                  <TouchableOpacity
                    key={r.id}
                    style={[s.routeItem, selectedRoute?.id === r.id && s.routeItemActive]}
                    onPress={() => selectRoute(r)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.routeOrigin}>{r.originName}</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <ArrowRight size={11} color="#555" />
                        <Text style={s.routeDest}>{r.destinationName}</Text>
                      </View>
                    </View>
                    {selectedRoute?.id === r.id && (
                      <View style={s.selectedBadge}>
                        <Text style={s.selectedBadgeText}>Activa</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  mapContainer: { flex: 1 },
  map: { flex: 1 },
  mapFallback: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0D0D0D", gap: 12 },
  mapFallbackText: { color: "#555", fontSize: 13 },

  overlay: { position: "absolute", bottom: 0, left: 0, right: 0,
    padding: 16, gap: 10, paddingBottom: 32 },

  routeCard: { flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: "#141414EE", borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: "#222" },
  routeCardTitle: { color: "#fff", fontWeight: "700", fontSize: 14 },
  routeCardSub: { color: "#888", fontSize: 12 },
  routeCardPlaceholder: { color: "#555", fontSize: 14, flex: 1 },

  onlineBtn: { flexDirection: "row", alignItems: "center", gap: 10,
    borderRadius: 14, padding: 16, borderWidth: 1 },
  onlineBtnActive: { backgroundColor: "#F97316", borderColor: "#F97316" },
  onlineBtnInactive: { backgroundColor: "#141414EE", borderColor: "#222" },
  onlineBtnText: { flex: 1, fontWeight: "700", fontSize: 14 },
  onlineBtnTextActive: { color: "#000" },
  onlineBtnTextInactive: { color: "#888" },
  onlinePulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#000",
    shadowColor: "#000", shadowRadius: 4, shadowOpacity: 0.3 },

  modalOverlay: { flex: 1, backgroundColor: "#000000aa", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#141414", borderTopLeftRadius: 20,
    borderTopRightRadius: 20, maxHeight: "65%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 16, borderBottomWidth: 1, borderBottomColor: "#222" },
  modalTitle: { color: "#fff", fontWeight: "700", fontSize: 16 },
  emptyRoutes: { color: "#555", textAlign: "center", padding: 32 },
  routeItem: { backgroundColor: "#0A0A0A", borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: "#222" },
  routeItemActive: { borderColor: "#F97316", backgroundColor: "#1A0F00" },
  routeOrigin: { color: "#fff", fontWeight: "600", fontSize: 14 },
  routeDest: { color: "#aaa", fontSize: 13 },
  selectedBadge: { backgroundColor: "#F97316", borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 3 },
  selectedBadgeText: { color: "#000", fontWeight: "700", fontSize: 11 },
});
