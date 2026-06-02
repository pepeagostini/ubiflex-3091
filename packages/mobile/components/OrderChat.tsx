/**
 * OrderChat.tsx — Chat + Rating reutilizable para usuario (compras y paquetes)
 * Muestra historial de mensajes, input para enviar, y modal de puntuación si status=delivered
 */
import { useState, useEffect, useRef } from "react";
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TextInput, ScrollView, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from "react-native";
import {
  collection, query, orderBy, onSnapshot, addDoc,
  serverTimestamp, doc, updateDoc, getDoc, increment,
} from "firebase/firestore";
import { db, COLLECTIONS } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { createNotification } from "../lib/notifications";
import { X, Send, Star, MessageCircle } from "lucide-react-native";

interface Props {
  orderId: string;
  orderType: "shopping" | "package";
  orderLabel: string;
  driverId?: string;
  status: string;
  onClose: () => void;
  onRated?: () => void;
}

interface ChatMsg {
  id: string;
  senderId: string;
  senderRole: "driver" | "user";
  text: string;
  isSystem?: boolean;
  createdAt: any;
}

const chatCol = (orderId: string) =>
  collection(db, "orders_chat", orderId, "messages");

// ─── Star Rating component ────────────────────────────────────────────────────
function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, justifyContent: "center", marginVertical: 12 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <TouchableOpacity key={n} onPress={() => onChange(n)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Star
            size={36}
            color={n <= value ? "#F97316" : "#333"}
            fill={n <= value ? "#F97316" : "transparent"}
            strokeWidth={1.5}
          />
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ─── Rating Modal ─────────────────────────────────────────────────────────────
function RatingModal({
  orderId,
  orderType,
  driverId,
  onDone,
}: {
  orderId: string;
  orderType: "shopping" | "package";
  driverId: string;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (stars === 0) return;
    setSubmitting(true);
    try {
      // Save rating doc
      await addDoc(collection(db, "ratings"), {
        orderId,
        orderType,
        driverId,
        userId: user!.uid,
        stars,
        comment: comment.trim(),
        createdAt: serverTimestamp(),
      });

      // Update driver_profile: rolling average
      const dpRef = doc(db, COLLECTIONS.DRIVER_PROFILES, driverId);
      const dp = await getDoc(dpRef);
      if (dp.exists()) {
        const data = dp.data();
        const prevTotal = (data.ratingTotal ?? 0) + stars;
        const prevCount = (data.ratingCount ?? 0) + 1;
        const newAvg = prevTotal / prevCount;
        await updateDoc(dpRef, {
          rating: Math.round(newAvg * 10) / 10,
          ratingTotal: prevTotal,
          ratingCount: prevCount,
        });
      }

      // Mark order as rated
      const colName = orderType === "shopping"
        ? COLLECTIONS.SHOPPING_REQUESTS
        : COLLECTIONS.PACKAGES;
      await updateDoc(doc(db, colName, orderId), { rated: true, ratingStars: stars });

      setDone(true);
      setTimeout(onDone, 1500);
    } catch (e) {
      console.error("[rating submit]", e);
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <View style={rs.wrap}>
        <Star size={48} color="#F97316" fill="#F97316" strokeWidth={1.5} />
        <Text style={rs.thanks}>¡Gracias por tu calificación!</Text>
      </View>
    );
  }

  return (
    <View style={rs.wrap}>
      <Text style={rs.title}>Califica al conductor</Text>
      <Text style={rs.sub}>¿Cómo fue tu experiencia?</Text>
      <StarRating value={stars} onChange={setStars} />
      <TextInput
        style={rs.input}
        placeholder="Comentario opcional..."
        placeholderTextColor="#555"
        value={comment}
        onChangeText={setComment}
        multiline
      />
      <TouchableOpacity
        style={[rs.btn, stars === 0 && { opacity: 0.4 }]}
        onPress={submit}
        disabled={submitting || stars === 0}
      >
        {submitting
          ? <ActivityIndicator color="#000" />
          : <Text style={rs.btnText}>Enviar calificación</Text>}
      </TouchableOpacity>
      <TouchableOpacity onPress={onDone} style={{ marginTop: 8 }}>
        <Text style={{ color: "#555", textAlign: "center", fontSize: 13 }}>Calificar después</Text>
      </TouchableOpacity>
    </View>
  );
}

const rs = StyleSheet.create({
  wrap: { alignItems: "center", padding: 24, gap: 8 },
  title: { color: "#fff", fontSize: 20, fontWeight: "700" },
  sub: { color: "#666", fontSize: 14 },
  thanks: { color: "#10B981", fontSize: 18, fontWeight: "700", marginTop: 8 },
  input: { width: "100%", backgroundColor: "#141414", color: "#fff", borderRadius: 10,
    padding: 12, borderWidth: 1, borderColor: "#333", fontSize: 14, minHeight: 70,
    textAlignVertical: "top" },
  btn: { width: "100%", backgroundColor: "#F97316", borderRadius: 10, padding: 14, alignItems: "center" },
  btnText: { color: "#000", fontWeight: "700", fontSize: 15 },
});

// ─── Main export ──────────────────────────────────────────────────────────────
export default function OrderChat({
  orderId, orderType, orderLabel, driverId, status, onClose, onRated,
}: Props) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const isDelivered = status === "delivered";

  useEffect(() => {
    const q = query(chatCol(orderId), orderBy("createdAt", "asc"));
    return onSnapshot(q, snap => {
      setMsgs(snap.docs.map(d => ({ ...d.data(), id: d.id } as ChatMsg)));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }, () => {});
  }, [orderId]);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    const msgText = text.trim();
    try {
      await addDoc(chatCol(orderId), {
        senderId: user!.uid,
        senderRole: "user",
        text: msgText,
        createdAt: serverTimestamp(),
        orderId,
        orderType,
        recipientId: driverId ?? "",
      });
      setText("");
      // Notify driver
      if (driverId) {
        createNotification({
          userId: driverId,
          type: "chat_message",
          title: "Nuevo mensaje del usuario",
          body: msgText.length > 60 ? msgText.slice(0, 60) + "…" : msgText,
          orderId,
          orderType,
        });
      }
    } catch (e) {
      console.error("[chat send user]", e);
    } finally { setSending(false); }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={s.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
            <X size={20} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Chat con conductor</Text>
            <Text style={s.subtitle} numberOfLines={1}>{orderLabel}</Text>
          </View>
          {isDelivered && driverId && (
            <TouchableOpacity style={s.rateBtn} onPress={() => setShowRating(true)}>
              <Star size={14} color="#F97316" fill="#F97316" strokeWidth={1.5} />
              <Text style={s.rateBtnText}>Calificar</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Rating prompt banner */}
        {isDelivered && !showRating && driverId && (
          <TouchableOpacity style={s.ratingBanner} onPress={() => setShowRating(true)}>
            <Star size={16} color="#F97316" fill="#F97316" strokeWidth={1.5} />
            <Text style={s.ratingBannerText}>¡Pedido entregado! Toca para calificar al conductor</Text>
          </TouchableOpacity>
        )}

        {/* Rating modal content */}
        {showRating && driverId ? (
          <ScrollView contentContainerStyle={{ flex: 1, justifyContent: "center" }}>
            <RatingModal
              orderId={orderId}
              orderType={orderType}
              driverId={driverId}
              onDone={() => { setShowRating(false); onRated?.(); }}
            />
          </ScrollView>
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={s.msgs}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            >
              {msgs.length === 0 && (
                <Text style={s.noMsgs}>Sin mensajes aún.</Text>
              )}
              {msgs.map(m => {
                const isMe = m.senderId === user!.uid;
                return (
                  <View key={m.id} style={[s.bubbleWrap, isMe ? s.bubbleWrapMe : s.bubbleWrapThem]}>
                    {m.isSystem ? (
                      <View style={s.systemMsg}>
                        <Text style={s.systemText}>{m.text}</Text>
                      </View>
                    ) : (
                      <>
                        {!isMe && <Text style={s.roleBadge}>Conductor</Text>}
                        <View style={[s.bubble, isMe ? s.bubbleMe : s.bubbleThem]}>
                          <Text style={s.bubbleText}>{m.text}</Text>
                        </View>
                      </>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            {!isDelivered && (
              <View style={s.inputRow}>
                <TextInput
                  style={s.input}
                  value={text}
                  onChangeText={setText}
                  placeholder="Escribe un mensaje..."
                  placeholderTextColor="#555"
                  multiline
                  returnKeyType="send"
                  onSubmitEditing={send}
                />
                <TouchableOpacity
                  style={[s.sendBtn, !text.trim() && { opacity: 0.4 }]}
                  onPress={send}
                  disabled={sending || !text.trim()}
                >
                  {sending
                    ? <ActivityIndicator color="#000" size="small" />
                    : <Send size={18} color="#000" strokeWidth={2.5} />}
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", gap: 12,
    padding: 16, paddingTop: 56, borderBottomWidth: 1, borderBottomColor: "#1a1a1a" },
  title: { color: "#fff", fontWeight: "700", fontSize: 16 },
  subtitle: { color: "#666", fontSize: 12 },
  rateBtn: { flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "#F9731622", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: "#F97316" },
  rateBtnText: { color: "#F97316", fontSize: 12, fontWeight: "700" },
  ratingBanner: { flexDirection: "row", alignItems: "center", gap: 8,
    margin: 12, padding: 12, backgroundColor: "#F9731611",
    borderRadius: 10, borderWidth: 1, borderColor: "#F9731655" },
  ratingBannerText: { color: "#F97316", fontSize: 13, fontWeight: "600", flex: 1 },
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
  systemMsg: { alignSelf: "center", backgroundColor: "#1a1a1a",
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: "#2a2a2a" },
  systemText: { color: "#666", fontSize: 11, textAlign: "center" },
  inputRow: { flexDirection: "row", gap: 8, padding: 12,
    borderTopWidth: 1, borderTopColor: "#1a1a1a", backgroundColor: "#0A0A0A" },
  input: { flex: 1, backgroundColor: "#141414", color: "#fff", borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 14,
    borderWidth: 1, borderColor: "#2a2a2a", maxHeight: 100 },
  sendBtn: { width: 44, height: 44, backgroundColor: "#F97316",
    borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
