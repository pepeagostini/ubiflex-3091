import { useState, useEffect } from "react";
import { Platform } from "react-native";

export interface Coords {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export function useLocation() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let watchId: any = null;

    async function start() {
      try {
        if (Platform.OS === "web") {
          if (!navigator.geolocation) {
            setError("Geolocalización no soportada");
            setLoading(false);
            return;
          }
          watchId = navigator.geolocation.watchPosition(
            (pos) => {
              if (!cancelled) {
                setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
                setLoading(false);
              }
            },
            (err) => {
              if (!cancelled) {
                // Geolocation blocked (iframe permissions policy) — fail silently,
                // the app will still work without location (no distance filtering)
                setError(null);
                setLoading(false);
              }
            },
            { enableHighAccuracy: false, maximumAge: 30000, timeout: 10000 }
          );
        } else {
          const Location = require("expo-location");
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== "granted") {
            if (!cancelled) { setError("Permiso de ubicación denegado"); setLoading(false); }
            return;
          }
          // Get immediate position
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          if (!cancelled) {
            setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
            setLoading(false);
          }
          // Then watch
          watchId = await Location.watchPositionAsync(
            { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
            (pos: any) => {
              if (!cancelled) setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy });
            }
          );
        }
      } catch (e: any) {
        if (!cancelled) { setError(e.message); setLoading(false); }
      }
    }

    start();

    return () => {
      cancelled = true;
      if (Platform.OS === "web" && watchId != null) {
        navigator.geolocation.clearWatch(watchId);
      } else if (watchId?.remove) {
        watchId.remove();
      }
    };
  }, []);

  return { coords, error, loading };
}
