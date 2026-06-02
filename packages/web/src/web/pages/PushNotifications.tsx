import { useState } from "react";
import { collection, query, where, getDocs, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";

export function PushNotifications() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState<"all" | "user" | "driver">("all");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const send = async () => {
    if (!title || !body) { setError("Completa título y mensaje"); return; }
    setSending(true); setError(""); setSuccess("");
    try {
      // Guardar notificación en Firestore (Cloud Function haría el push real vía FCM)
      // Aquí simulamos guardando en colección para que la Cloud Function la procese
      await addDoc(collection(db, "broadcast_notifications"), {
        title, body,
        targetRole: target,
        sentAt: serverTimestamp(),
        status: "queued"
      });
      setSuccess(`Notificación enviada a ${target === "all" ? "todos" : target === "user" ? "usuarios" : "conductores"}`);
      setTitle(""); setBody("");
    } catch {
      setError("Error al enviar. Verifica los permisos de Firestore.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Notificaciones Push</h1>
        <p className="text-neutral-500 text-sm">Envía notificaciones masivas via FCM</p>
      </div>

      <div className="max-w-lg">
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-sm text-neutral-400 mb-1.5">Destinatarios</label>
            <div className="flex gap-2">
              {(["all", "user", "driver"] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTarget(t)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                    target === t
                      ? "bg-orange-500/10 text-orange-400 border-orange-500/40"
                      : "bg-[#1F1F1F] text-neutral-400 border-[#2A2A2A] hover:border-[#3A3A3A]"
                  }`}
                >
                  {t === "all" ? "Todos" : t === "user" ? "Usuarios" : "Conductores"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm text-neutral-400 mb-1.5">Título</label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="ej: ¡Nueva oferta disponible!"
              maxLength={100}
              className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-3 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm text-neutral-400 mb-1.5">Mensaje</label>
            <textarea
              value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="Escribe tu mensaje aquí..."
              rows={4}
              maxLength={500}
              className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-3 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500 resize-none"
            />
            <p className="text-neutral-600 text-xs mt-1">{body.length}/500</p>
          </div>

          {error && <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm">{error}</div>}
          {success && <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 text-green-400 text-sm">✓ {success}</div>}

          <button
            onClick={send}
            disabled={sending}
            className="w-full bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition-colors text-sm"
          >
            {sending ? "Enviando..." : "🔔 Enviar notificación"}
          </button>

          <p className="text-neutral-600 text-xs text-center">
            La notificación es procesada por Firebase Cloud Functions y enviada via FCM
          </p>
        </div>
      </div>
    </div>
  );
}
