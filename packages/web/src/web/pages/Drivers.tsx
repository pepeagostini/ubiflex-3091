import { useEffect, useState } from "react";
import {
  collection, query, orderBy, limit, onSnapshot,
  doc, updateDoc, deleteDoc, setDoc, serverTimestamp, getDoc,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import { StatusBadge } from "../components/StatusBadge";

// ── Membership plans ────────────────────────────────────────────────────────
const PLANS = [
  {
    id: "basic",
    name: "Básico",
    color: "#6B7280",
    badge: null,
    commissionPct: 12,
    rideLimit: 100,
    premiumRoutes: false,
    graceDays: 3,
    prices: { monthly: 20, quarterly: 55, annual: 200 },
  },
  {
    id: "standard",
    name: "Estándar",
    color: "#3B82F6",
    badge: "⭐ Estándar",
    commissionPct: 10,
    rideLimit: 300,
    premiumRoutes: false,
    graceDays: 5,
    prices: { monthly: 35, quarterly: 95, annual: 340 },
  },
  {
    id: "premium",
    name: "Premium",
    color: "#F97316",
    badge: "🏆 Premium",
    commissionPct: 7,
    rideLimit: null,
    premiumRoutes: true,
    graceDays: 7,
    prices: { monthly: 60, quarterly: 165, annual: 600 },
  },
];

const EMPTY_DRIVER = {
  name: "", email: "", phone: "",
  vehicleModel: "", vehiclePlate: "", vehicleColor: "", vehicleType: "car",
  licenseNumber: "", verificationStatus: "pending", isVerified: false,
};

export function Drivers() {
  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modals
  const [editDriver, setEditDriver] = useState<any | null>(null);
  const [editDraft, setEditDraft] = useState<any>(EMPTY_DRIVER);
  const [editMode, setEditMode] = useState<"edit" | "new">("edit");
  const [saving, setSaving] = useState(false);

  const [memberDriver, setMemberDriver] = useState<any | null>(null);
  const [selPlan, setSelPlan] = useState("standard");
  const [selPeriod, setSelPeriod] = useState<"monthly" | "quarterly" | "annual">("monthly");
  const [memberSaving, setMemberSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [docsDriver, setDocsDriver] = useState<any | null>(null);

  useEffect(() => {
    const q = query(collection(db, COLLECTIONS.DRIVER_PROFILES), orderBy("createdAt", "desc"), limit(100));
    const unsub = onSnapshot(q, snap => {
      setDrivers(snap.docs.map(d => ({ ...d.data(), id: d.id || d.data().userId })));
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = drivers.filter(d => {
    const s = search.toLowerCase();
    const matchFilter = filter === "all" || d.verificationStatus === filter || (filter === "online" && d.isOnline) || (filter === "member" && d.membership?.planId);
    const matchSearch = !s || d.vehiclePlate?.toLowerCase().includes(s) || d.vehicleModel?.toLowerCase().includes(s) || d.name?.toLowerCase().includes(s);
    return matchFilter && matchSearch;
  });

  // ── Approve / Reject ──────────────────────────────────────────────────────
  const approve = async (id: string) => {
    await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id), {
      isVerified: true, verificationStatus: "approved", rejectionReason: null,
    });
  };
  const reject = async (id: string) => {
    const reason = window.prompt("Motivo de rechazo:");
    if (!reason) return;
    await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id), {
      isVerified: false, verificationStatus: "rejected", rejectionReason: reason,
    });
  };

  // ── Edit / New ────────────────────────────────────────────────────────────
  function openNew() {
    setEditDraft({ ...EMPTY_DRIVER });
    setEditMode("new");
    setEditDriver({});
  }
  function openEdit(d: any) {
    setEditDraft({
      name: d.name || "", email: d.email || "", phone: d.phone || "",
      vehicleModel: d.vehicleModel || "", vehiclePlate: d.vehiclePlate || "",
      vehicleColor: d.vehicleColor || "", vehicleType: d.vehicleType || "car",
      licenseNumber: d.licenseNumber || "",
      verificationStatus: d.verificationStatus || "pending",
      isVerified: d.isVerified || false,
    });
    setEditMode("edit");
    setEditDriver(d);
  }

  async function saveDriver() {
    if (!editDraft.vehiclePlate) return;
    setSaving(true);
    try {
      if (editMode === "new") {
        const id = crypto.randomUUID();
        await setDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id), {
          ...editDraft, uid: id, userId: id,
          isOnline: false, isAvailable: false, rating: 0,
          totalRatings: 0, totalTrips: 0,
          earnings: { today: 0, week: 0, month: 0, total: 0 },
          createdAt: serverTimestamp(),
        });
        // Also create users doc
        await setDoc(doc(db, COLLECTIONS.USERS, id), {
          uid: id, name: editDraft.name, email: editDraft.email,
          phone: editDraft.phone, role: "driver", status: "active",
          totalRides: 0, points: 0, avatarUrl: null, fcmToken: null,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      } else {
        const driverId = editDriver.userId || editDriver.id;
        await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, driverId), {
          ...editDraft, updatedAt: serverTimestamp(),
        });
      }
      setEditDriver(null);
    } catch (err: any) {
      alert("Error al guardar conductor: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  async function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.userId || deleteTarget.id;
    try {
      await deleteDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id));
      setDeleteTarget(null);
    } catch (err: any) {
      alert("Error al eliminar conductor: " + (err?.message || err));
    }
  }

  // ── Membership ────────────────────────────────────────────────────────────
  function openMembership(d: any) {
    setMemberDriver(d);
    setSelPlan(d.membership?.planId || "standard");
    setSelPeriod(d.membership?.period || "monthly");
  }

  async function saveMembership() {
    if (!memberDriver) return;
    setMemberSaving(true);
    try {
      const plan = PLANS.find(p => p.id === selPlan)!;
      const now = new Date();
      const expiry = new Date(now);
      if (selPeriod === "monthly") expiry.setMonth(expiry.getMonth() + 1);
      else if (selPeriod === "quarterly") expiry.setMonth(expiry.getMonth() + 3);
      else expiry.setFullYear(expiry.getFullYear() + 1);

      const driverId = memberDriver.userId || memberDriver.id;
      await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, driverId), {
        membership: {
          planId: plan.id,
          planName: plan.name,
          period: selPeriod,
          price: plan.prices[selPeriod],
          commissionPct: plan.commissionPct,
          rideLimit: plan.rideLimit,
          premiumRoutes: plan.premiumRoutes,
          badge: plan.badge,
          graceDays: plan.graceDays,
          startedAt: now.toISOString(),
          expiresAt: expiry.toISOString(),
          active: true,
        },
      });
      setMemberDriver(null);
    } finally {
      setMemberSaving(false);
    }
  }

  async function revokeMembership(d: any) {
    const id = d.userId || d.id;
    await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, id), {
      "membership.active": false,
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  function membershipStatus(d: any) {
    if (!d.membership?.planId) return null;
    const exp = new Date(d.membership.expiresAt);
    const now = new Date();
    const daysLeft = Math.ceil((exp.getTime() - now.getTime()) / 86400000);
    if (!d.membership.active) return { label: "Revocada", color: "text-red-400" };
    if (daysLeft < 0) return { label: `Vencida hace ${Math.abs(daysLeft)}d`, color: "text-red-400" };
    if (daysLeft <= d.membership.graceDays) return { label: `Gracia: ${daysLeft}d`, color: "text-yellow-400" };
    return { label: `${daysLeft}d restantes`, color: "text-green-400" };
  }

  const InputField = ({ label, k, type = "text", options }: any) => (
    <div>
      <label className="text-xs text-neutral-500 mb-1 block">{label}</label>
      {options ? (
        <select value={editDraft[k]} onChange={e => setEditDraft((p: any) => ({ ...p, [k]: e.target.value }))}
          className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          {options.map((o: any) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      ) : (
        <input type={type} value={editDraft[k]} onChange={e => setEditDraft((p: any) => ({ ...p, [k]: e.target.value }))}
          className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500" />
      )}
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Conductores</h1>
          <p className="text-neutral-500 text-sm">{drivers.length} registrados · {drivers.filter(d => d.isOnline).length} online</p>
        </div>
        <button onClick={openNew} className="bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
          + Agregar conductor
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre, placa o modelo..."
          className="flex-1 bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-orange-500" />
        <select value={filter} onChange={e => setFilter(e.target.value)}
          className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-orange-500">
          <option value="all">Todos</option>
          <option value="pending">Pendientes</option>
          <option value="approved">Aprobados</option>
          <option value="rejected">Rechazados</option>
          <option value="online">Online ahora</option>
          <option value="member">Con membresía</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#2A2A2A]">
                {["Conductor","Vehículo","Membresía","Verificación","Rating","Ganancias","Acciones"].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-neutral-500 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Cargando...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-10 text-neutral-500">Sin conductores</td></tr>
              ) : filtered.map(d => {
                const ms = membershipStatus(d);
                const plan = PLANS.find(p => p.id === d.membership?.planId);
                return (
                  <tr key={d.userId || d.id} className="border-b border-[#2A2A2A] last:border-0 hover:bg-[#1A1A1A] transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full shrink-0 ${d.isOnline ? "bg-green-400" : "bg-neutral-600"}`} />
                        <div>
                          <p className="text-white font-medium">{d.name || <span className="text-neutral-500 text-xs font-mono">{(d.userId || d.id)?.slice(0, 8)}</span>}</p>
                          {d.phone && <p className="text-neutral-500 text-xs">{d.phone}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <p className="text-white">{d.vehicleModel || "—"}</p>
                      <p className="text-neutral-500 text-xs">{[d.vehiclePlate, d.vehicleColor].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="px-5 py-3">
                      {plan ? (
                        <div>
                          <span className="text-xs font-semibold" style={{ color: plan.color }}>{plan.badge || plan.name}</span>
                          {ms && <p className={`text-xs ${ms.color}`}>{ms.label}</p>}
                          <p className="text-neutral-500 text-xs">Comisión: {d.membership?.commissionPct}%</p>
                        </div>
                      ) : (
                        <span className="text-neutral-500 text-xs">Sin membresía</span>
                      )}
                    </td>
                    <td className="px-5 py-3"><StatusBadge status={d.verificationStatus || "pending"} /></td>
                    <td className="px-5 py-3">
                      <span className="text-yellow-400 font-medium">★ {(d.rating || 0).toFixed(1)}</span>
                      <p className="text-neutral-500 text-xs">{d.ratingCount ?? d.totalRatings ?? 0} calificaciones</p>
                    </td>
                    <td className="px-5 py-3 text-white font-medium">${(d.earnings?.total || 0).toFixed(2)}</td>
                    <td className="px-5 py-3">
                      <div className="flex gap-1.5 flex-wrap">
                        <button onClick={() => openEdit(d)} className="text-xs px-2 py-1 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 rounded-lg transition-colors">Editar</button>
                        <button onClick={() => openMembership(d)} className="text-xs px-2 py-1 bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 rounded-lg transition-colors">Membresía</button>
                        {d.documents && <button onClick={() => setDocsDriver(d)} className="text-xs px-2 py-1 bg-purple-500/10 text-purple-400 hover:bg-purple-500/20 rounded-lg transition-colors">📄 Docs</button>}
                        {d.verificationStatus === "pending" && <>
                          <button onClick={() => approve(d.userId || d.id)} className="text-xs px-2 py-1 bg-green-500/10 text-green-400 hover:bg-green-500/20 rounded-lg transition-colors">Aprobar</button>
                          <button onClick={() => reject(d.userId || d.id)} className="text-xs px-2 py-1 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors">Rechazar</button>
                        </>}
                        {d.verificationStatus === "approved" && <button onClick={() => reject(d.userId || d.id)} className="text-xs px-2 py-1 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors">Revocar</button>}
                        <button onClick={() => setDeleteTarget(d)} className="text-xs px-2 py-1 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg transition-colors">Eliminar</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Edit / New Modal ── */}
      {editDriver !== null && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-lg my-4">
            <h2 className="text-lg font-bold text-white mb-5">{editMode === "new" ? "Agregar conductor" : "Editar conductor"}</h2>
            <div className="grid grid-cols-2 gap-3">
              <InputField label="Nombre completo" k="name" />
              <InputField label="Teléfono" k="phone" type="tel" />
              <InputField label="Email" k="email" type="email" />
              <InputField label="Licencia" k="licenseNumber" />
              <InputField label="Modelo vehículo" k="vehicleModel" />
              <InputField label="Placa" k="vehiclePlate" />
              <InputField label="Color" k="vehicleColor" />
              <InputField label="Tipo" k="vehicleType" options={[{v:"car",l:"Carro"},{v:"motorcycle",l:"Moto"},{v:"van",l:"Van"}]} />
              <InputField label="Verificación" k="verificationStatus" options={[{v:"pending",l:"Pendiente"},{v:"approved",l:"Aprobado"},{v:"rejected",l:"Rechazado"}]} />
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setEditDriver(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cancelar</button>
              <button onClick={saveDriver} disabled={saving} className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Membership Modal ── */}
      {memberDriver && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-lg my-4">
            <h2 className="text-lg font-bold text-white mb-1">Membresía del conductor</h2>
            <p className="text-neutral-500 text-sm mb-5">{memberDriver.name || memberDriver.userId?.slice(0,8)}</p>

            {/* Plan cards */}
            <div className="grid grid-cols-3 gap-3 mb-5">
              {PLANS.map(p => (
                <button key={p.id} onClick={() => setSelPlan(p.id)}
                  className={`rounded-xl p-3 border text-left transition-all ${selPlan === p.id ? "border-orange-500 bg-orange-500/10" : "border-[#2A2A2A] bg-[#1F1F1F] hover:border-[#444]"}`}>
                  <p className="text-sm font-bold text-white mb-1">{p.name}</p>
                  <p className="text-xs text-neutral-400">Comisión: {p.commissionPct}%</p>
                  <p className="text-xs text-neutral-400">{p.rideLimit ? `${p.rideLimit} viajes/mes` : "Ilimitados"}</p>
                  {p.premiumRoutes && <p className="text-xs text-orange-400 mt-1">Rutas premium ✓</p>}
                  {p.badge && <p className="text-xs mt-1" style={{ color: p.color }}>{p.badge}</p>}
                </button>
              ))}
            </div>

            {/* Period */}
            <div className="mb-5">
              <label className="text-xs text-neutral-500 mb-2 block">Período de suscripción</label>
              <div className="grid grid-cols-3 gap-2">
                {(["monthly","quarterly","annual"] as const).map(per => {
                  const plan = PLANS.find(p => p.id === selPlan)!;
                  const labels = { monthly: "Mensual", quarterly: "Trimestral", annual: "Anual" };
                  return (
                    <button key={per} onClick={() => setSelPeriod(per)}
                      className={`rounded-xl p-3 border text-center transition-all ${selPeriod === per ? "border-orange-500 bg-orange-500/10" : "border-[#2A2A2A] bg-[#1F1F1F] hover:border-[#444]"}`}>
                      <p className="text-xs text-neutral-400">{labels[per]}</p>
                      <p className="text-white font-bold text-sm mt-0.5">${plan.prices[per]}</p>
                      {per === "annual" && <p className="text-green-400 text-xs">Ahorra 17%</p>}
                      {per === "quarterly" && <p className="text-blue-400 text-xs">Ahorra 8%</p>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Current membership info */}
            {memberDriver.membership?.planId && (
              <div className="bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl p-3 mb-4 text-xs text-neutral-400">
                <p>Membresía actual: <span className="text-white">{memberDriver.membership.planName}</span> · {membershipStatus(memberDriver)?.label}</p>
                <p>Vence: {new Date(memberDriver.membership.expiresAt).toLocaleDateString()}</p>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => setMemberDriver(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cancelar</button>
              {memberDriver.membership?.active && (
                <button onClick={() => { revokeMembership(memberDriver); setMemberDriver(null); }} className="px-4 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-sm font-medium py-2.5 rounded-xl transition-colors">Revocar</button>
              )}
              <button onClick={saveMembership} disabled={memberSaving} className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">
                {memberSaving ? "Guardando..." : "Asignar membresía"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Documents Modal ── */}
      {docsDriver && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-2xl my-4">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-bold text-white">Documentos del conductor</h2>
                <p className="text-neutral-500 text-sm">{docsDriver.name || docsDriver.userId?.slice(0, 8)}</p>
              </div>
              <button onClick={() => setDocsDriver(null)} className="text-neutral-500 hover:text-white transition-colors text-xl">✕</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {[
                { key: "license", label: "🪪 Licencia de conducir" },
                { key: "registration", label: "📋 Carnet de circulación" },
                { key: "medicalCert", label: "🏥 Certificado médico" },
              ].map(({ key, label }) => {
                const url = docsDriver.documents?.[key];
                return (
                  <div key={key} className="bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl overflow-hidden">
                    <div className="p-3 border-b border-[#2A2A2A]">
                      <p className="text-xs text-neutral-400 font-medium">{label}</p>
                    </div>
                    {url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="block">
                        <img
                          src={url}
                          alt={label}
                          className="w-full h-40 object-cover hover:opacity-80 transition-opacity"
                          onError={e => {
                            (e.target as HTMLImageElement).style.display = "none";
                            (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                          }}
                        />
                        <div className="hidden p-4 text-center">
                          <p className="text-xs text-blue-400 underline">Ver documento ↗</p>
                        </div>
                      </a>
                    ) : (
                      <div className="h-40 flex items-center justify-center">
                        <p className="text-neutral-600 text-xs">No subido</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Status info */}
            <div className="bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl p-3 mb-5 text-xs text-neutral-400">
              <p>Estado actual: <StatusBadge status={docsDriver.verificationStatus || "pending"} /></p>
              {docsDriver.rejectionReason && <p className="mt-1 text-red-400">Motivo de rechazo: {docsDriver.rejectionReason}</p>}
            </div>

            <div className="flex gap-3">
              <button onClick={() => setDocsDriver(null)} className="flex-1 bg-[#2A2A2A] hover:bg-[#333] text-white text-sm font-medium py-2.5 rounded-xl transition-colors">Cerrar</button>
              {docsDriver.verificationStatus !== "approved" && (
                <button
                  onClick={async () => {
                    await approve(docsDriver.userId || docsDriver.id);
                    setDocsDriver(null);
                  }}
                  className="flex-1 bg-green-500 hover:bg-green-600 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors"
                >
                  ✓ Aprobar conductor
                </button>
              )}
              {docsDriver.verificationStatus !== "rejected" && (
                <button
                  onClick={async () => {
                    await reject(docsDriver.userId || docsDriver.id);
                    setDocsDriver(null);
                  }}
                  className="flex-1 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors"
                >
                  ✗ Rechazar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm ── */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6 w-full max-w-sm text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <h2 className="text-lg font-bold text-white mb-2">¿Eliminar conductor?</h2>
            <p className="text-neutral-400 text-sm mb-5">{deleteTarget.name || deleteTarget.vehiclePlate || deleteTarget.userId?.slice(0,8)}<br/>Esta acción no se puede deshacer.</p>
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
