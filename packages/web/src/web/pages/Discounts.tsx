import { useEffect, useState } from "react";
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, Timestamp } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import type { DiscountCampaign } from "../../lib/firebase/types";

const EMPTY: Partial<DiscountCampaign> = {
  name: "", code: "", discountType: "percent", discountValue: 10,
  minOrderValue: 0, maxUses: null, usesCount: 0, isActive: true,
  applicableServices: ["ride", "package", "shopping"],
};

export function Discounts() {
  const [campaigns, setCampaigns] = useState<DiscountCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<DiscountCampaign | null>(null);
  const [form, setForm] = useState<Partial<DiscountCampaign>>(EMPTY);
  const [validFrom, setValidFrom] = useState("");
  const [validTo, setValidTo] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, COLLECTIONS.DISCOUNT_CAMPAIGNS), snap => {
      setCampaigns(snap.docs.map(d => ({ ...d.data(), id: d.id } as DiscountCampaign)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setValidFrom(""); setValidTo(""); setShowModal(true); };
  const openEdit = (c: DiscountCampaign) => {
    setEditing(c); setForm(c);
    setValidFrom(c.validFrom?.toDate?.()?.toISOString?.()?.slice(0, 10) || "");
    setValidTo(c.validTo?.toDate?.()?.toISOString?.()?.slice(0, 10) || "");
    setShowModal(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const data = {
        ...form,
        validFrom: validFrom ? Timestamp.fromDate(new Date(validFrom)) : null,
        validTo: validTo ? Timestamp.fromDate(new Date(validTo)) : null,
      };
      if (editing) {
        await updateDoc(doc(db, COLLECTIONS.DISCOUNT_CAMPAIGNS, editing.id), data);
      } else {
        await addDoc(collection(db, COLLECTIONS.DISCOUNT_CAMPAIGNS), { ...data, usesCount: 0 });
      }
      setShowModal(false);
    } finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    if (!confirm("¿Eliminar campaña?")) return;
    await deleteDoc(doc(db, COLLECTIONS.DISCOUNT_CAMPAIGNS, id));
  };

  const toggleActive = async (c: DiscountCampaign) => {
    await updateDoc(doc(db, COLLECTIONS.DISCOUNT_CAMPAIGNS, c.id), { isActive: !c.isActive });
  };

  const formatDate = (ts: any) => {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString("es-VE");
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Cupones y Descuentos</h1>
          <p className="text-neutral-500 text-sm">{campaigns.length} campañas</p>
        </div>
        <button onClick={openCreate} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors">
          + Nueva campaña
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading ? <div className="col-span-3 text-center py-10 text-neutral-500">Cargando...</div>
        : campaigns.length === 0 ? <div className="col-span-3 text-center py-10 text-neutral-500">Sin cupones aún</div>
        : campaigns.map(c => (
          <div key={c.id} className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-white font-semibold">{c.name}</h3>
                <span className="font-mono text-orange-400 text-xs bg-orange-500/10 px-2 py-0.5 rounded-lg">{c.code}</span>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${c.isActive ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>{c.isActive ? "Activo" : "Inactivo"}</span>
            </div>
            <div className="my-3 py-3 border-y border-[#2A2A2A]">
              <p className="text-2xl font-bold text-white">
                {c.discountType === "percent" ? `${c.discountValue}%` : `$${c.discountValue}`}
                <span className="text-neutral-500 text-sm font-normal ml-1">de descuento</span>
              </p>
            </div>
            <div className="space-y-1 text-xs text-neutral-500 mb-4">
              <p>📅 {formatDate(c.validFrom)} → {formatDate(c.validTo)}</p>
              <p>🔢 Usos: {c.usesCount} / {c.maxUses || "∞"}</p>
              <p>💲 Mínimo: ${c.minOrderValue}</p>
              <p>📦 Servicios: {c.applicableServices?.join(", ")}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => openEdit(c)} className="flex-1 text-xs py-2 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-lg transition-colors">Editar</button>
              <button onClick={() => toggleActive(c)} className="flex-1 text-xs py-2 bg-[#1F1F1F] hover:bg-[#2A2A2A] text-neutral-300 rounded-lg transition-colors">{c.isActive ? "Desactivar" : "Activar"}</button>
              <button onClick={() => remove(c.id)} className="text-xs py-2 px-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors">🗑</button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-white mb-5">{editing ? "Editar campaña" : "Nueva campaña"}</h2>
            <div className="space-y-3">
              <div><label className="block text-xs text-neutral-500 mb-1">Nombre</label>
                <input value={form.name || ""} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" /></div>
              <div><label className="block text-xs text-neutral-500 mb-1">Código</label>
                <input value={form.code || ""} onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm font-mono focus:outline-none focus:border-orange-500" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs text-neutral-500 mb-1">Tipo</label>
                  <select value={form.discountType || "percent"} onChange={e => setForm(f => ({ ...f, discountType: e.target.value as any }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
                    <option value="percent">%</option><option value="fixed">$ fijo</option>
                  </select></div>
                <div><label className="block text-xs text-neutral-500 mb-1">Valor</label>
                  <input type="number" value={form.discountValue || 0} onChange={e => setForm(f => ({ ...f, discountValue: parseFloat(e.target.value) }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs text-neutral-500 mb-1">Válido desde</label>
                  <input type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" /></div>
                <div><label className="block text-xs text-neutral-500 mb-1">Válido hasta</label>
                  <input type="date" value={validTo} onChange={e => setValidTo(e.target.value)} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" /></div>
              </div>
              <div><label className="block text-xs text-neutral-500 mb-1">Máx usos (vacío = ilimitado)</label>
                <input type="number" value={form.maxUses || ""} onChange={e => setForm(f => ({ ...f, maxUses: e.target.value ? parseInt(e.target.value) : null }))} className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" /></div>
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
