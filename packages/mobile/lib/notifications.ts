/**
 * notifications.ts — Utilidades para crear notificaciones in-app en Firestore
 * Se llama desde cualquier lugar (al cambiar estado, al recibir mensajes, etc.)
 */
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

export type NotifType =
  | "order_update"
  | "chat_message"
  | "rating_request"
  | "driver_assigned"
  | "general";

export async function createNotification(params: {
  userId: string;
  type: NotifType;
  title: string;
  body: string;
  orderId?: string;
  orderType?: "package" | "shopping" | "ride";
}) {
  try {
    await addDoc(collection(db, "notifications", params.userId, "items"), {
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      orderId: params.orderId ?? null,
      orderType: params.orderType ?? null,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn("[createNotification] error:", e);
  }
}
