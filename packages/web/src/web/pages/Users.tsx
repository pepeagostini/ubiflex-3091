import { useEffect, useState } from "react";
import {
  collection, query, orderBy, limit, onSnapshot,
  doc, updateDoc, deleteDoc, setDoc, serverTimestamp,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";
import type { User } from "../../lib/firebase/types";

const PAGE_SIZE = 50;

const EMPTY_USER = {
  name: "", email: "", phone: "", role: "user" as const,
  status: "active" as const, totalRides: 0, points: 0,
};

const PROMO_RULES = [
  { rides: 5,  bonus: 50,  label: "5 viajes → 50 pts" },
  { rides: 10, bonus: 150, label: "10 viajes → 150 pts" },
  { rides: 25, bonus: 500, label: "25 viajes → 500 pts" },
];

export function Users() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  // Modals
  const [editUser, setEditUser] = useState<any | null>(null);
  const [editDraft, setEditDraft] = useState<any>(EMPTY_USER);
  const [editMode, setEditMode] = useState<"edit" | "new">("edit");
  const [saving, setSaving] = useState(false);

  const [promoUser, setPromoUser] = useState<any | null>(null);
  const [promoType, setPromoType] = useState<"manual" | "coupon" | "auto">("manual");
  const [manualPoints, setManualPoints] = useState("0");
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState("10");
  const [couponExpiry, setCouponExpiry] = useState("");
  const [promoSaving, setPromoSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.USERS), orderBy("createdAt", "desc"), limit(PAGE_SIZE));
    const unsub = onSnapshot(q, snap => {
      setUsers(snap.docs.map(d => ({ ...d.data(), id: d.id })));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = users.filter(u => {
    const s = search.toLowerCase();
    const matchSearch = !s || u.name?.toLowerCase().includes(s) || u.email?.toLowerCase().includes(s) || u.phone?.includes(s);
    const matchRole = roleFilter === "all" || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  // ── Edit / Create ─────────────────────────────────────────────────────────
  function openNew() {
    setEditDraft({ ...EMPTY_USER });
    setEditMode("new");
    setEditUser({});
  }

  function openEdit(u: any) {
    setEditDraft({ name: u.name || "", email: u.email || "", phone: u.phone || "", role: u.role || "user", status: u.status || "active" });
    setEditMode("edit");
    setEditUser(u);
  }

  async function saveUser() {
    if (!editDraft.name || !editDraft.email) return;
    setSaving(true);
    try {
      if (editMode === "new") {
        const id = crypto.randomUUID();
        await setDoc(doc(db, COLLECTIONS.USERS, id), {
          ...editDraft, uid: id, totalRides: 0, points: 0,
          avatarUrl: null, fcmToken: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, COLLECTIONS.USERS, editUser.id), {
          ...editDraft, updatedAt: serverTimestamp(),
        });
      }
      setEditUser(null);
    } catch (err: any) {
      alert("Error al guardar usuario: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, COLLECTIONS.USERS, deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: any) {
      alert("Error al eliminar usuario: " + (err?.message || err));
    }
  }

  // ── Toggle status ─────────────────────────────────────────────────────────
  async function toggleStatus(u: any) {
    const next = u.status === "active" ? "suspended" : "active";
    try {
      await updateDoc(doc(db, COLLECTIONS.USERS, u.id), { status: next });
    } catch (err: any) {
      alert("Error al cambiar estado: " + (err?.message || err));
    }
  }

  // ── Promo / Points ────────────────────────────────────────────────────────
  async function savePromo() {
    if (!promoUser) return;
    setPromoSaving(true);
    try {
      const ref = doc(db, COLLECTIONS.USERS, promoUser.id);
      if (promoType === "manual") {
        const add = parseInt(manualPoints) || 0;
        await updateDoc(ref, { points: (promoUser.points || 0) + add });
      } else if (promoType === "coupon") {
        const promoRef = doc(db, "promo_codes", couponCode || crypto.randomUUID().slice(0, 8).toUpperCase());
        await setDoc(promoRef, {
          code: couponCode || crypto.randomUUID().slice(0, 8).toUpperCase(),
          discountPercent: parseInt(couponDiscount) || 10,
          userId: promoUser.id,
          expiresAt: couponExpiry || null,
          used: false,
          createdAt: serverTimestamp(),
        });
      } else {
        // auto: apply rule based on totalRides
        const rides = promoUser.totalRides || 0;
        const rule = [...PROMO_RULES].reverse().find(r => rides >= r.rides);
        if (rule) {
          await updateDoc(ref, { points: (promoUser.points || 0) + rule.bonus });
        }
      }
      setPromoUser(null);
    } finally {
      setPromoSaving(false);
    }
  }

  // ── Referral code ─────────────────────────────────────────────────────────
  async function genReferral(u: any) {
    const code = u.name.slice(0, 4).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
    await updateDoc(doc(db, COLLECTIONS.USERS, u.id), { referralCode: code });
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Usuarios</h1>
          <p className="text-neutral-500 text-sm">{users.length} registrados</p>
        </div>
        <button
          onClick={openNew}
          className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
        >
          + Agregar usuario
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5">
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nombre, email o teléfono..."
          className="flex-1 bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500 transition-colors"
        />
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
          className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500 transition-colors">
          <option value="all">Todos</option>
          <option value="user">Usuarios</option>
          <option value="driver">Conductores</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                {["Usuario","Teléfono","Rol","Estado","Viajes","Puntos","Acciones"].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-neutral-500 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Sin resultados</td></tr>
              ) : filtered.map(u => (
                <tr key={u.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-orange-500/20 flex items-center justify-center text-orange-400 font-semibold text-xs shrink-0">
                        {u.name?.[0]?.toUpperCase() || "?"}
                      </div>
                      <div>
                        <p className="text-white font-medium">{u.name || "Sin nombre"}</p>
                        <p className="text-neutral-500 text-xs">{u.email}</p>
                        {u.referralCode && <p className="text-orange-400/60 text-xs">Ref: {u.referralCode}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-neutral-400">{u.phone || "—"}</td>
                  <td className="px-5 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${
                      u.role === "admin" ? "bg-purple-500/10 text-purple-400 border-purple-500/20" :
                      u.role === "driver" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" :
                      "bg-neutral-500/10 text-neutral-400 border-neutral-500/20"
                    }`}>{u.role}</span>
                  </td>
                  <td className="px-5 py-3"><StatusBadge status={u.status || "active"} /></td>
                  <td className="px-5 py-3 text-neutral-400">{u.totalRides || 0}</td>
                  <td className="px-5 py-3">
                    <span className="text-yellow-400 font-semibold">{u.points || 0} pts</span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex gap-1.5 flex-wrap">
                      <button onClick={() => openEdit(u)} className="text-xs px-2 py-1 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 rounded-lg transition-colors">Editar</button>
                      <button onClick={() => { setPromoUser(u); setManualPoints("0"); setCouponCode(""); }} className="text-xs px-2 py-1 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 rounded-lg transition-colors">Promo</button>
                      <button onClick={() => genReferral(u)} className="text-xs px-2 py-1 bg-green-500/10 text-green-400 hover:bg-green-500/20 rounded-lg transition-colors">Referido</button>
                      <button onClick={() => toggleStatus(u)} className={`text-xs px-2 py-1 rounded-lg transition-colors ${u.status === "active" ? "bg-red-500/10 text-red-400 hover:bg-red-500/20" : "bg-green-500/10 text-green-400 hover:bg-green-500/20"}`}>
                        {u.status === "active" ? "Suspender" : "Activar"}
                      </button>
                      <button onClick={() => setDeleteTarget(u)} className="text-xs px-2 py-1 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg transition-colors">Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Edit / New Modal ── */}
      {editUser !== null && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-bold text-white mb-5">{editMode === "new" ? "Agregar usuario" : "Editar usuario"}</h2>
            <div className="space-y-3">
              {[
                { label: "Nombre completo", key: "name", type: "text" },
                { label: "Email", key: "email", type: "email" },
                { label: "Teléfono", key: "phone", type: "tel" },
              ].map(f => (
                <div key={f.key}>
                  <label className="text-xs text-neutral-500 mb-1 block">{f.label}</label>
                  <input type={f.type} value={editDraft[f.key]} onChange={e => setEditDraft((p: any) => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-neutral-500 mb-1 block">Rol</label>
                  <select value={editDraft.role} onChange={e => setEditDraft((p: any) => ({ ...p, role: e.target.value }))}
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
                    <option value="user">Usuario</option>
                    <option value="driver">Conductor</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-neutral-500 mb-1 block">Estado</label>
                  <select value={editDraft.status} onChange={e => setEditDraft((p: any) => ({ ...p, status: e.target.value }))}
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
                    <option value="active">Activo</option>
                    <option value="suspended">Suspendido</option>
                    <option value="pending">Pendiente</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setEditUser(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cancelar</button>
              <button onClick={saveUser} disabled={saving} className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Promo Modal ── */}
      {promoUser && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-bold text-white mb-1">Promoción / Puntos</h2>
            <p className="text-neutral-500 text-sm mb-5">{promoUser.name} · {promoUser.points || 0} pts actuales · {promoUser.totalRides || 0} viajes</p>

            {/* Type tabs */}
            <div className="flex gap-2 mb-5">
              {(["manual","coupon","auto"] as const).map(t => (
                <button key={t} onClick={() => setPromoType(t)}
                  className={`flex-1 text-xs py-2 rounded-lg font-medium transition-colors ${promoType === t ? "bg-orange-500 text-white" : "bg-[#2A2A2A] text-neutral-400 hover:bg-[#333]"}`}>
                  {t === "manual" ? "Puntos" : t === "coupon" ? "Cupón" : "Automático"}
                </button>
              ))}
            </div>

            {promoType === "manual" && (
              <div>
                <label className="text-xs text-neutral-500 mb-1 block">Puntos a agregar</label>
                <input type="number" value={manualPoints} onChange={e => setManualPoints(e.target.value)} min="0"
                  className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                <p className="text-neutral-500 text-xs mt-2">100 puntos = $1 de descuento en el próximo viaje</p>
              </div>
            )}

            {promoType === "coupon" && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-neutral-500 mb-1 block">Código (opcional, se genera si está vacío)</label>
                  <input type="text" value={couponCode} onChange={e => setCouponCode(e.target.value.toUpperCase())} placeholder="PROMO2024"
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div>
                  <label className="text-xs text-neutral-500 mb-1 block">Descuento (%)</label>
                  <input type="number" value={couponDiscount} onChange={e => setCouponDiscount(e.target.value)} min="1" max="100"
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                </div>
                <div>
                  <label className="text-xs text-neutral-500 mb-1 block">Vence el (opcional)</label>
                  <input type="date" value={couponExpiry} onChange={e => setCouponExpiry(e.target.value)}
                    className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
                </div>
              </div>
            )}

            {promoType === "auto" && (
              <div>
                <p className="text-neutral-400 text-sm mb-3">Reglas automáticas por viajes completados:</p>
                {PROMO_RULES.map(r => (
                  <div key={r.rides} className={`flex justify-between items-center py-2 px-3 rounded-xl mb-1.5 ${(promoUser.totalRides || 0) >= r.rides ? "bg-green-500/10 border border-green-500/20" : "bg-[#1F1F1F] border border-[#2A2A2A]"}`}>
                    <span className="text-sm text-white">{r.label}</span>
                    <span className={`text-xs ${(promoUser.totalRides || 0) >= r.rides ? "text-green-400" : "text-neutral-500"}`}>
                      {(promoUser.totalRides || 0) >= r.rides ? "✓ Aplica" : "No aplica"}
                    </span>
                  </div>
                ))}
                {![5,10,25].some(n => (promoUser.totalRides || 0) >= n) && (
                  <p className="text-neutral-500 text-xs mt-2">El usuario no cumple ninguna regla aún.</p>
                )}
              </div>
            )}

            <div className="flex gap-3 mt-5">
              <button onClick={() => setPromoUser(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cancelar</button>
              <button onClick={savePromo} disabled={promoSaving} className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">
                {promoSaving ? "Aplicando..." : "Aplicar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-sm text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <h2 className="text-lg font-bold text-white mb-2">¿Eliminar usuario?</h2>
            <p className="text-neutral-400 text-sm mb-5">{deleteTarget.name} ({deleteTarget.email})<br/>Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cancelar</button>
              <button onClick={confirmDelete} className="flex-1 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">Eliminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
