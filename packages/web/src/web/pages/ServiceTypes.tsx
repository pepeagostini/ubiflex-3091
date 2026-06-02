import { useEffect, useState } from "react";
import { collection, query, onSnapshot, addDoc, updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import type { ServiceType } from "../../lib/firebase/types";

const EMPTY: Partial<ServiceType> = { name: "", description: "", icon: "🚗", type: "ride", baseFare: 2, perKmRate: 0.5, perMinuteRate: 0.1, minFare: 3, surgeMultiplier: 1, isActive: true };

export function ServiceTypes() {
  const [types, setTypes] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ServiceType | null>(null);
  const [form, setForm] = useState<Partial<ServiceType>>(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, COLLECTIONS.SERVICE_TYPES), snap => {
      setTypes(snap.docs.map(d => ({ ...d.data(), id: d.id } as ServiceType)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setShowModal(true); };
  const openEdit = (t: ServiceType) => { setEditing(t); setForm(t); setShowModal(true); };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, COLLECTIONS.SERVICE_TYPES, editing.id), { ...form });
      } else {
        await addDoc(collection(db, COLLECTIONS.SERVICE_TYPES), { ...form });
      }
      setShowModal(false);
    } finally { setSaving(false); }
  };

  const toggleActive = async (t: ServiceType) => {
    await updateDoc(doc(db, COLLECTIONS.SERVICE_TYPES, t.id), { isActive: !t.isActive });
  };

  const typeColor = (type: string) => type === "ride" ? "text-blue-400 bg-blue-500/10 border-blue-500/20" : type === "package" ? "text-purple-400 bg-purple-500/10 border-purple-500/20" : "text-orange-400 bg-orange-500/10 border-orange-500/20";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Tarifas y Servicios</h1>
          <p className="text-neutral-500 text-sm">{types.length} tipos de servicio</p>
        </div>
        <button onClick={openCreate} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors">
          + Nuevo servicio
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-3 text-center py-10 text-neutral-500">Cargando...</div>
        ) : types.map(t => (
          <div key={t.id} className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{t.icon}</span>
                <div>
                  <h3 className="text-white font-semibold">{t.name}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${typeColor(t.type)}`}>{t.type}</span>
                </div>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${t.isActive ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>{t.isActive ? "Activo" : "Inactivo"}</span>
            </div>
            <p className="text-neutral-500 text-xs mb-3">{t.description}</p>
            <div className="grid grid-cols-2 gap-2 text-xs mb-4">
              <div className="bg-[#1F1F1F] rounded-lg p-2">
                <p className="text-neutral-500">Tarifa base</p>
                <p className="text-white font-semibold">${t.baseFare}</p>
              </div>
              <div className="bg-[#1F1F1F] rounded-lg p-2">
                <p className="text-neutral-500">Por km</p>
                <p className="text-white font-semibold">${t.perKmRate}</p>
              </div>
              <div className="bg-[#1F1F1F] rounded-lg p-2">
                <p className="text-neutral-500">Por minuto</p>
                <p className="text-white font-semibold">${t.perMinuteRate}</p>
              </div>
              <div className="bg-[#1F1F1F] rounded-lg p-2">
                <p className="text-neutral-500">Mínimo</p>
                <p className="text-white font-semibold">${t.minFare}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => openEdit(t)} className="flex-1 text-xs py-2 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-lg transition-colors">Editar</button>
              <button onClick={() => toggleActive(t)} className={`flex-1 text-xs py-2 rounded-lg transition-colors ${t.isActive ? "bg-red-500/10 text-red-400 hover:bg-red-500/20" : "bg-green-500/10 text-green-400 hover:bg-green-500/20"}`}>{t.isActive ? "Desactivar" : "Activar"}</button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-white mb-5">{editing ? "Editar servicio" : "Nuevo servicio"}</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Nombre</label>
                <input value={form.name || ""} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Descripción</label>
                <input value={form.description || ""} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Tipo</label>
                <select value={form.type || "ride"} onChange={e => setForm(f => ({ ...f, type: e.target.value as any }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
                  <option value="ride">Viaje</option>
                  <option value="package">Paquete</option>
                  <option value="shopping">Compras</option>
                </select>
              </div>
              {([
                { key: "baseFare", label: "Tarifa Base ($)" },
                { key: "perKmRate", label: "Por Km ($)" },
                { key: "perMinuteRate", label: "Por Minuto ($)" },
                { key: "minFare", label: "Tarifa Mínima ($)" },
                { key: "surgeMultiplier", label: "Multiplicador Pico (x)" },
              ] as const).map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-xs text-neutral-500 mb-1">{label}</label>
                  <input type="number" step="0.01" value={(form as any)[key] || 0} onChange={e => setForm(f => ({ ...f, [key]: parseFloat(e.target.value) }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="flex-1 py-2.5 bg-[#1F1F1F] text-neutral-300 rounded-xl text-sm">Cancelar</button>
              <button onClick={save} disabled={saving} className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl text-sm">{saving ? "..." : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
