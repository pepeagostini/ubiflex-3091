import { useEffect, useState } from "react";
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import type { Agency } from "../../lib/firebase/types";

const EMPTY: Partial<Agency> = { name: "", address: "", city: "", phone: "", operatingHours: "", isActive: true, logoUrl: null };

export function Agencies() {
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Agency | null>(null);
  const [form, setForm] = useState<Partial<Agency>>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.AGENCIES), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, snap => {
      setAgencies(snap.docs.map(d => ({ ...d.data(), id: d.id } as Agency)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (a: Agency) => { setEditing(a); setForm(a); setShowModal(true); };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, COLLECTIONS.AGENCIES, editing.id), { ...form });
      } else {
        await addDoc(collection(db, COLLECTIONS.AGENCIES), { ...form, createdAt: serverTimestamp() });
      }
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("¿Eliminar esta agencia?")) return;
    await deleteDoc(doc(db, COLLECTIONS.AGENCIES, id));
  };

  const toggleActive = async (a: Agency) => {
    await updateDoc(doc(db, COLLECTIONS.AGENCIES, a.id), { isActive: !a.isActive });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Agencias</h1>
          <p className="text-neutral-500 text-sm">{agencies.length} registradas</p>
        </div>
        <button onClick={openCreate} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors">
          + Nueva agencia
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-3 text-center py-10 text-neutral-500">Cargando...</div>
        ) : agencies.length === 0 ? (
          <div className="col-span-3 text-center py-10 text-neutral-500">Sin agencias. Crea una arriba.</div>
        ) : agencies.map(a => (
          <div key={a.id} className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-white font-semibold">{a.name}</h3>
                <p className="text-neutral-500 text-xs">{a.city}</p>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${a.isActive ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>
                {a.isActive ? "Activa" : "Inactiva"}
              </span>
            </div>
            <p className="text-neutral-400 text-sm mb-1">📍 {a.address}</p>
            <p className="text-neutral-400 text-sm mb-1">📞 {a.phone}</p>
            <p className="text-neutral-500 text-xs mb-4">🕒 {a.operatingHours}</p>
            <div className="flex gap-2">
              <button onClick={() => openEdit(a)} className="flex-1 text-xs py-2 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-lg transition-colors">Editar</button>
              <button onClick={() => toggleActive(a)} className="flex-1 text-xs py-2 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-lg transition-colors">{a.isActive ? "Desactivar" : "Activar"}</button>
              <button onClick={() => remove(a.id)} className="text-xs py-2 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors">🗑</button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-semibold text-white mb-5">{editing ? "Editar agencia" : "Nueva agencia"}</h2>
            <div className="space-y-3">
              {(["name", "address", "city", "phone", "operatingHours"] as const).map(field => (
                <div key={field}>
                  <label className="block text-xs text-neutral-500 mb-1">{{ name: "Nombre", address: "Dirección", city: "Ciudad", phone: "Teléfono", operatingHours: "Horario" }[field]}</label>
                  <input
                    value={(form as any)[field] || ""}
                    onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))}
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-xl text-sm transition-colors">Cancelar</button>
              <button onClick={save} disabled={saving} className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-semibold rounded-xl text-sm transition-colors">
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
