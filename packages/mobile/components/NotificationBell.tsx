/**
 * NotificationBell.tsx — Campana de notificaciones con badge
 * Muestra las notificaciones del usuario y las marca como leídas
 */
import { useState, useEffect, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, FlatList,
  ScrollView, Pressable,
} from "react-native";
import {
  collection, query, where, orderBy, onSnapshot,
  updateDoc, doc, writeBatch, limit,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { Bell, X, Package, ShoppingBag, Car, MessageCircle, Star, Check, AlertCircle } from "lucide-react-native";

export interface AppNotification {
  id: string;
  userId: string;
  type: "order_update" | "chat_message" | "rating_request" | "driver_assigned" | "general";
  title: string;
  body: string;
  orderId?: string;
  orderType?: "package" | "shopping" | "ride";
  read: boolean;
  createdAt: any;
}

const NOTIF_ICONS: Record<string, any> = {
  order_update: Package,
  chat_message: MessageCircle,
  rating_request: Star,
  driver_assigned: Car,
  general: AlertCircle,
};

const NOTIF_COLORS: Record<string, string> = {
  order_update: "#F97316",
  chat_message: "#3B82F6",
  rating_request: "#F59E0B",
  driver_assigned: "#10B981",
  general: "#8B5CF6",
};

interface Props {
  iconColor?: string;
  iconSize?: number;
}

export default function NotificationBell({ iconColor = "#fff", iconSize = 22 }: Props) {
  const { user } = useAuth();
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "notifications", user.uid, "items"),
      orderBy("createdAt", "desc"),
      limit(50)
    );
    return onSnapshot(q, snap => {
      setNotifs(snap.docs.map(d => ({ ...d.data(), id: d.id } as AppNotification)));
    });
  }, [user]);

  const unreadCount = notifs.filter(n => !n.read).length;

  const markAllRead = useCallback(async () => {
    if (!user) return;
    const unread = notifs.filter(n => !n.read);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.forEach(n => {
      batch.update(doc(db, "notifications", user.uid, "items", n.id), { read: true });
    });
    await batch.commit();
  }, [user, notifs]);

  const markRead = useCallback(async (notifId: string) => {
    if (!user) return;
    await updateDoc(doc(db, "notifications", user.uid, "items", notifId), { read: true });
  }, [user]);

  const formatTime = (ts: any) => {
    if (!ts) return "";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return "ahora";
    if (diff < 3600000) return `${Math.floor(diff/60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff/3600000)}h`;
    return d.toLocaleDateString("es-VE", { day: "2-digit", month: "short" });
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => { setOpen(true); if (unreadCount > 0) markAllRead(); }}
        style={styles.bellBtn}
        accessibilityLabel="Notificaciones"
      >
        <Bell size={iconSize} color={iconColor} strokeWidth={1.8} />
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Notificaciones</Text>
            <View style={styles.sheetActions}>
              {unreadCount > 0 && (
                <TouchableOpacity onPress={markAllRead} style={styles.markAllBtn}>
                  <Check size={14} color="#F97316" strokeWidth={2.5} />
                  <Text style={styles.markAllText}>Todo leído</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeBtn}>
                <X size={20} color="#888" strokeWidth={2} />
              </TouchableOpacity>
            </View>
          </View>

          {notifs.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Bell size={40} color="#333" strokeWidth={1.5} />
              <Text style={styles.emptyText}>Sin notificaciones</Text>
            </View>
          ) : (
            <FlatList
              data={notifs}
              keyExtractor={i => i.id}
              contentContainerStyle={{ paddingBottom: 24 }}
              renderItem={({ item }) => {
                const IconComp = NOTIF_ICONS[item.type] ?? AlertCircle;
                const color = NOTIF_COLORS[item.type] ?? "#888";
                return (
                  <TouchableOpacity
                    style={[styles.notifRow, !item.read && styles.notifRowUnread]}
                    onPress={() => markRead(item.id)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.notifIcon, { backgroundColor: color + "22" }]}>
                      <IconComp size={18} color={color} strokeWidth={2} />
                    </View>
                    <View style={styles.notifContent}>
                      <Text style={styles.notifTitle} numberOfLines={1}>{item.title}</Text>
                      <Text style={styles.notifBody} numberOfLines={2}>{item.body}</Text>
                      <Text style={styles.notifTime}>{formatTime(item.createdAt)}</Text>
                    </View>
                    {!item.read && <View style={styles.unreadDot} />}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bellBtn: { position: "relative", padding: 4 },
  badge: {
    position: "absolute", top: 0, right: 0,
    backgroundColor: "#EF4444", borderRadius: 10,
    minWidth: 18, height: 18, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  overlay: { flex: 1, backgroundColor: "#00000066" },
  sheet: {
    backgroundColor: "#141414", borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderWidth: 1, borderColor: "#222", maxHeight: "80%", minHeight: 200,
  },
  sheetHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 18, borderBottomWidth: 1, borderBottomColor: "#1e1e1e",
  },
  sheetTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  sheetActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  markAllBtn: { flexDirection: "row", alignItems: "center", gap: 5 },
  markAllText: { color: "#F97316", fontSize: 12, fontWeight: "600" },
  closeBtn: { padding: 2 },
  emptyWrap: { alignItems: "center", paddingVertical: 60, gap: 12 },
  emptyText: { color: "#444", fontSize: 15 },
  notifRow: {
    flexDirection: "row", alignItems: "flex-start", gap: 12,
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: "#1a1a1a",
  },
  notifRowUnread: { backgroundColor: "#F9731606" },
  notifIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  notifContent: { flex: 1, gap: 2 },
  notifTitle: { color: "#fff", fontSize: 14, fontWeight: "600" },
  notifBody: { color: "#888", fontSize: 13, lineHeight: 18 },
  notifTime: { color: "#444", fontSize: 11, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#F97316", marginTop: 6, flexShrink: 0 },
});
