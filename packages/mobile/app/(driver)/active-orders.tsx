/**
 * active-orders.tsx — Pedidos activos del conductor (paquetes + compras)
 * Chat con usuario + avance de estados + entrega
 */
import { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, Modal, TextInput, ScrollView, KeyboardAvoidingView, Platform,
} from "react-native";
import {
  collection, query, where, onSnapshot, doc,
  updateDoc, serverTimestamp, orderBy, addDoc,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { createNotification } from "../../lib/notifications";
import {
  Package, ShoppingBag, Truck, CheckCircle,
  ChevronRight, MessageCircle, X, Send,
} from "lucide-react-native";

type OrderType = "package" | "shopping";

interface ActiveOrder {
  id: string;
  type: OrderType;
  status: string;
  mode?: string;
  packageDescription?: string;
  description?: string;
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
  senderName?: string;
  storeAddress?: string;
  items?: string;
  userId?: string;
  senderId?: string;
  fare?: number;
  originName?: string;
  destinationName?: string;
  createdAt: any;
  acceptedAt?: any;
}

interface ChatMsg {
  id: string;
  senderId: string;
  senderRole: "driver" | "user";
  text: string;
  createdAt: any;
}

const PKG_NEXT: Record<string, { status: string; label: string; color: string }> = {
  accepted:   { status: "in_transit", label: "Marcar en tránsito", color: "#8B5CF6" },
  in_transit: { status: "delivered",  label: "Confirmar entrega",  color: "#10B981" },
  authorized: { status: "picked_up",  label: "Confirmar recogida", color: "#3B82F6" },
  picked_up:  { status: "in_transit", label: "Marcar en tránsito", color: "#8B5CF6" },
};

const SHOP_NEXT: Record<string, { status: string; label: string; color: string }> = {
  accepted:   { status: "shopping",   label: "Estoy comprando",   color: "#3B82F6" },
  shopping:   { status: "on_the_way", label: "En camino",         color: "#8B5CF6" },
  on_the_way: { status: "delivered",  label: "Confirmar entrega", color: "#10B981" },
};

const STATUS_LABELS: Record<string, string> = {
  accepted: "Aceptado", authorized: "Autorizado",
  picked_up: "Recogido", in_transit: "En tránsito",
  shopping: "Comprando", on_the_way: "En camino",
  delivered: "Entregado", cancelled: "Cancelado",
};
const STATUS_COLORS: Record<string, string> = {
  accepted: "#F59E0B", authorized: "#3B82F6", picked_up: "#8B5CF6",
  in_transit: "#8B5CF6", shopping: "#3B82F6", on_the_way: "#8B5CF6",
  delivered: "#10B981", cancelled: "#EF4444",
};

// ─── Chat subcollection path: orders_chat/{orderId}/messages
const chatCol = (orderId: string) =>
  collection(db, "orders_chat", orderId, "messages");

// ─── ChatModal ────────────────────────────────────────────────────────────────
function ChatModal({
  order,
  onClose,
}: {
  order: ActiveOrder;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const clientId = order.userId ?? order.senderId ?? "";

  useEffect(() => {
    const q = query(chatCol(order.id), orderBy("createdAt", "asc"));
    return onSnapshot(q, snap => {
      setMsgs(snap.docs.map(d => ({ ...d.data(), id: d.id } as ChatMsg)));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }, () => {});
  }, [order.id]);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    const msgText = text.trim();
    try {
      await addDoc(chatCol(order.id), {
        senderId: user!.uid,
        senderRole: "driver",
        text: msgText,
        createdAt: serverTimestamp(),
        orderId: order.id,
        orderType: order.type,
        recipientId: clientId,
      });
      setText("");
      // Notify user
      if (clientId) {
        createNotification({
          userId: clientId,
          type: "chat_message",
          title: "Mensaje del conductor",
          body: msgText.length > 60 ? msgText.slice(0, 60) + "…" : msgText,
          orderId: order.id,
          orderType: order.type,
        });
      }
    } catch (e) {
      console.error("[chat send]", e);
    } finally { setSending(false); }
  };

  const orderLabel = order.type === "shopping"
    ? `Compra · ${order.storeAddress ?? ""}`
    : `Paquete · ${order.packageDescription ?? order.description ?? ""}`;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={cs.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={cs.header}>
          <TouchableOpacity onPress={onClose} style={cs.closeBtn}>
            <X size={20} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={cs.title}>Chat con cliente</Text>
            <Text style={cs.subtitle} numberOfLines={1}>{orderLabel}</Text>
          </View>
        </View>

        {/* Messages */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={cs.msgs}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          {msgs.length === 0 && (
            <Text style={cs.noMsgs}>Sin mensajes aún. Inicia la conversación.</Text>
          )}
          {msgs.map(m => {
            const isMe = m.senderId === user!.uid;
            return (
              <View key={m.id} style={[cs.bubbleWrap, isMe ? cs.bubbleWrapMe : cs.bubbleWrapThem]}>
                {!isMe && <Text style={cs.roleBadge}>Cliente</Text>}
                <View style={[cs.bubble, isMe ? cs.bubbleMe : cs.bubbleThem]}>
                  <Text style={cs.bubbleText}>{m.text}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>

        {/* Input */}
        <View style={cs.inputRow}>
          <TextInput
            style={cs.input}
            value={text}
            onChangeText={setText}
            placeholder="Escribe un mensaje..."
            placeholderTextColor="#555"
            multiline
            onSubmitEditing={send}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[cs.sendBtn, !text.trim() && { opacity: 0.4 }]}
            onPress={send}
            disabled={sending || !text.trim()}
          >
            {sending
              ? <ActivityIndicator color="#000" size="small" />
              : <Send size={18} color="#000" strokeWidth={2.5} />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function ActiveOrdersScreen() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<ActiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatOrder, setChatOrder] = useState<ActiveOrder | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  const ACTIVE_STATUSES = ["accepted", "authorized", "picked_up", "in_transit", "shopping", "on_the_way"];

  useEffect(() => {
    if (!user) return;
    let pkgs: ActiveOrder[] = [];
    let shops: ActiveOrder[] = [];

    const merge = () => {
      const all = [...pkgs, ...shops].sort((a, b) => {
        const ta = a.acceptedAt?.toDate?.() ?? a.createdAt?.toDate?.() ?? new Date(0);
        const tb = b.acceptedAt?.toDate?.() ?? b.createdAt?.toDate?.() ?? new Date(0);
        return tb.getTime() - ta.getTime();
      });
      setOrders(all);
      setLoading(false);
    };

    const qPkg = query(
      collection(db, COLLECTIONS.PACKAGES),
      where("driverId", "==", user.uid),
      where("status", "in", ACTIVE_STATUSES),
      orderBy("createdAt", "desc")
    );
    const unsubPkg = onSnapshot(qPkg, snap => {
      pkgs = snap.docs.map(d => ({ ...d.data(), id: d.id, type: "package" as OrderType } as ActiveOrder));
      merge();
    }, e => { console.error("[active-orders pkg]", e?.code); setLoading(false); });

    const qShop = query(
      collection(db, COLLECTIONS.SHOPPING_REQUESTS),
      where("driverId", "==", user.uid),
      where("status", "in", ACTIVE_STATUSES),
      orderBy("createdAt", "desc")
    );
    const unsubShop = onSnapshot(qShop, snap => {
      shops = snap.docs.map(d => ({ ...d.data(), id: d.id, type: "shopping" as OrderType } as ActiveOrder));
      merge();
    }, e => { console.error("[active-orders shop]", e?.code); setLoading(false); });

    return () => { unsubPkg(); unsubShop(); };
  }, [user]);

  // Track unread messages per order
  useEffect(() => {
    if (!orders.length || !user) return;
    const unsubs = orders.map(o => {
      const q = query(chatCol(o.id), orderBy("createdAt", "desc"));
      return onSnapshot(q, snap => {
        const unread = snap.docs.filter(d => {
          const data = d.data();
          return data.senderId !== user.uid && !data.readBy?.includes(user.uid);
        }).length;
        setUnreadCounts(p => ({ ...p, [o.id]: unread }));
      }, () => {});
    });
    return () => unsubs.forEach(u => u());
  }, [orders.map(o => o.id).join(",")]);

  const advanceStatus = async (order: ActiveOrder) => {
    const map = order.type === "package" ? PKG_NEXT : SHOP_NEXT;
    const next = map[order.status];
    if (!next) return;
    setUpdating(order.id);
    setError(null);
    try {
      const col = order.type === "package" ? COLLECTIONS.PACKAGES : COLLECTIONS.SHOPPING_REQUESTS;
      await updateDoc(doc(db, col, order.id), {
        status: next.status,
        [`${next.status}At`]: serverTimestamp(),
      });
      // System message in chat
      await addDoc(chatCol(order.id), {
        senderId: user!.uid,
        senderRole: "driver",
        text: `Estado actualizado: ${STATUS_LABELS[next.status]}`,
        isSystem: true,
        createdAt: serverTimestamp(),
        orderId: order.id,
        orderType: order.type,
        recipientId: order.userId ?? order.senderId ?? "",
      });
      // Notify user about status change
      const clientId = order.userId ?? order.senderId ?? "";
      if (clientId) {
        const typeLabel = order.type === "package" ? "Paquete" : "Compra";
        createNotification({
          userId: clientId,
          type: "order_update",
          title: `${typeLabel}: ${STATUS_LABELS[next.status]}`,
          body: next.status === "delivered"
            ? "¡Tu pedido fue entregado! Puedes calificar al conductor."
            : `Tu ${typeLabel.toLowerCase()} está ahora en estado: ${STATUS_LABELS[next.status]}`,
          orderId: order.id,
          orderType: order.type,
        });
      }
    } catch (e: any) {
      setError(`Error: ${e?.message ?? e?.code ?? "desconocido"}`);
    } finally { setUpdating(null); }
  };

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", {
      dateStyle: "short", timeStyle: "short",
    });
  };

  const renderCard = ({ item }: { item: ActiveOrder }) => {
    const map = item.type === "package" ? PKG_NEXT : SHOP_NEXT;
    const next = map[item.status];
    const isUpdating = updating === item.id;
    const unread = unreadCounts[item.id] ?? 0;

    return (
      <View style={s.card}>
        {/* Top row */}
        <View style={s.cardTop}>
          <View style={s.typeTag}>
            {item.type === "package"
              ? <Package size={14} color="#3B82F6" strokeWidth={2} />
              : <ShoppingBag size={14} color="#10B981" strokeWidth={2} />}
            <Text style={[s.typeLabel, { color: item.type === "package" ? "#3B82F6" : "#10B981" }]}>
              {item.type === "package"
                ? (item.mode === "pickup" ? "Recogida" : "Envío")
                : "Compra"}
            </Text>
          </View>
          <View style={[s.badge, { backgroundColor: STATUS_COLORS[item.status] ?? "#555" }]}>
            <Text style={s.badgeText}>{STATUS_LABELS[item.status] ?? item.status}</Text>
          </View>
        </View>

        {/* Details */}
        <View style={s.details}>
          {item.type === "package" ? (
            <>
              {(item.packageDescription || item.description) && (
                <Text style={s.detailMain}>{item.packageDescription ?? item.description}</Text>
              )}
              {item.recipientName && <Text style={s.detailSub}>Para: {item.recipientName} · {item.recipientPhone}</Text>}
              {item.deliveryAddress && <Text style={s.detailSub}>📍 {item.deliveryAddress}</Text>}
              {item.senderName && <Text style={s.detailSub}>Remitente: {item.senderName}</Text>}
            </>
          ) : (
            <>
              {item.storeAddress && <Text style={s.detailMain}>🏪 {item.storeAddress}</Text>}
              {item.items && <Text style={s.detailSub}>{item.items}</Text>}
              {item.deliveryAddress && <Text style={s.detailSub}>📍 {item.deliveryAddress}</Text>}
            </>
          )}
          {/* Ruta y tarifa */}
          {item.originName && item.destinationName && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
              <Text style={{ color: "#F97316", fontSize: 11 }}>📍</Text>
              <Text style={{ color: "#999", fontSize: 11 }}>
                {item.originName} → {item.destinationName}
              </Text>
            </View>
          )}
          {item.fare != null && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
              <Text style={{ color: "#10B981", fontSize: 13, fontWeight: "700" }}>
                💵 Tarifa: ${item.fare.toFixed(2)}
              </Text>
            </View>
          )}
          <Text style={s.time}>Aceptado: {formatTime(item.acceptedAt ?? item.createdAt)}</Text>
        </View>

        {/* Action row: Chat + Advance */}
        <View style={s.actionRow}>
          <TouchableOpacity
            style={s.chatBtn}
            onPress={() => setChatOrder(item)}
          >
            <MessageCircle size={16} color="#F97316" strokeWidth={2} />
            <Text style={s.chatBtnText}>Chat</Text>
            {unread > 0 && (
              <View style={s.unreadBadge}>
                <Text style={s.unreadText}>{unread}</Text>
              </View>
            )}
          </TouchableOpacity>

          {next && (
            <TouchableOpacity
              style={[s.nextBtn, { backgroundColor: next.color }]}
              onPress={() => advanceStatus(item)}
              disabled={isUpdating}
            >
              {isUpdating
                ? <ActivityIndicator color="#fff" size="small" />
                : <>
                    <Text style={s.nextBtnText}>{next.label}</Text>
                    <ChevronRight size={15} color="#fff" strokeWidth={2.5} />
                  </>}
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Truck size={20} color="#F97316" strokeWidth={2} />
        <Text style={s.title}>Pedidos activos</Text>
        {orders.length > 0 && (
          <View style={s.countBadge}><Text style={s.countText}>{orders.length}</Text></View>
        )}
      </View>

      {error && (
        <View style={s.errorBanner}>
          <Text style={s.errorText}>{error}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={renderCard}
          ListEmptyComponent={
            <View style={s.empty}>
              <CheckCircle size={48} color="#222" strokeWidth={1.5} />
              <Text style={s.emptyText}>No tienes pedidos activos</Text>
              <Text style={s.emptySub}>Acepta paquetes o compras en "Solicitudes"</Text>
            </View>
          }
        />
      )}

      {chatOrder && (
        <ChatModal order={chatOrder} onClose={() => setChatOrder(null)} />
      )}
    </View>
  );
}

// ─── Chat styles ───────────────────────────────────────────────────────────────
const cs = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", gap: 12,
    padding: 16, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#1a1a1a" },
  closeBtn: { padding: 4 },
  title: { color: "#fff", fontWeight: "700", fontSize: 16 },
  subtitle: { color: "#666", fontSize: 12, marginTop: 1 },
  msgs: { padding: 16, gap: 8, paddingBottom: 24 },
  noMsgs: { color: "#333", textAlign: "center", marginTop: 40, fontSize: 13 },
  bubbleWrap: { gap: 2 },
  bubbleWrapMe: { alignItems: "flex-end" },
  bubbleWrapThem: { alignItems: "flex-start" },
  roleBadge: { color: "#555", fontSize: 10, marginLeft: 4, marginBottom: 2 },
  bubble: { maxWidth: "78%", borderRadius: 14, padding: 10, paddingHorizontal: 14 },
  bubbleMe: { backgroundColor: "#F97316", borderBottomRightRadius: 2 },
  bubbleThem: { backgroundColor: "#1a1a1a", borderBottomLeftRadius: 2, borderWidth: 1, borderColor: "#2a2a2a" },
  bubbleText: { color: "#fff", fontSize: 14, lineHeight: 20 },
  inputRow: { flexDirection: "row", gap: 8, padding: 12,
    borderTopWidth: 1, borderTopColor: "#1a1a1a", backgroundColor: "#0A0A0A" },
  input: { flex: 1, backgroundColor: "#141414", color: "#fff", borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 14,
    borderWidth: 1, borderColor: "#2a2a2a", maxHeight: 100 },
  sendBtn: { width: 44, height: 44, backgroundColor: "#F97316",
    borderRadius: 22, alignItems: "center", justifyContent: "center" },
});

// ─── Screen styles ─────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", gap: 10, padding: 20, paddingTop: 56 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff", flex: 1 },
  countBadge: { backgroundColor: "#F97316", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { color: "#000", fontWeight: "700", fontSize: 13 },
  errorBanner: { marginHorizontal: 16, marginBottom: 4, backgroundColor: "#EF444422",
    borderRadius: 10, padding: 10, borderWidth: 1, borderColor: "#EF4444" },
  errorText: { color: "#EF4444", fontSize: 13, fontWeight: "600", textAlign: "center" },
  card: { backgroundColor: "#141414", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "#222", gap: 10 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  typeTag: { flexDirection: "row", alignItems: "center", gap: 5 },
  typeLabel: { fontSize: 12, fontWeight: "700" },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  details: { gap: 3 },
  detailMain: { color: "#ddd", fontSize: 14, fontWeight: "600" },
  detailSub: { color: "#666", fontSize: 12 },
  time: { color: "#444", fontSize: 11, marginTop: 2 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  chatBtn: { flexDirection: "row", alignItems: "center", gap: 6,
    borderWidth: 1, borderColor: "#F97316", borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 9 },
  chatBtnText: { color: "#F97316", fontWeight: "700", fontSize: 13 },
  unreadBadge: { backgroundColor: "#F97316", borderRadius: 8,
    minWidth: 16, height: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  unreadText: { color: "#000", fontSize: 10, fontWeight: "800" },
  nextBtn: { flex: 1, flexDirection: "row", alignItems: "center",
    justifyContent: "center", gap: 6, borderRadius: 10, paddingVertical: 10 },
  nextBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  empty: { alignItems: "center", marginTop: 60, gap: 12 },
  emptyText: { color: "#555", textAlign: "center", fontSize: 15 },
  emptySub: { color: "#333", textAlign: "center", fontSize: 12 },
});
