import { useEffect, useState } from "react";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { COLLECTIONS } from "../../lib/firebase/collections";
import type { AppSettings } from "../../lib/firebase/types";

const DEFAULTS: Partial<AppSettings> = {
  companyName: "UbiFlex",
  companyLogo: "",
  supportPhone: "",
  supportEmail: "",
  platformCommissionPercent: 20,
  driverSearchRadiusKm: 5,
  requestTimeoutSeconds: 20,
  surgeEnabled: false,
  maintenanceMode: false,
  minFare: 1,
  maxFare: 100,
  referralBonusPoints: 100,
  pointsPerRide: 10,
  pointsToMoneyRate: 100,
};

export function Settings() {
  const [settings, setSettings] = useState<Partial<AppSettings>>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDoc(doc(db, COLLECTIONS.APP_SETTINGS, "config"))
      .then(snap => {
        if (snap.exists()) setSettings({ ...DEFAULTS, ...snap.data() } as AppSettings);
        setLoading(false);
      })
      .catch(e => {
        console.error("Settings load error:", e);
        setLoading(false);
      });
  }, []);

  const save = async () => {
    setSaving(true);
    setSuccess(false);
    setError(null);
    try {
      await setDoc(doc(db, COLLECTIONS.APP_SETTINGS, "config"), {
        ...settings,
        updatedAt: serverTimestamp(),
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (e: any) {
      console.error("Settings save error:", e);
      if (e?.code === "permission-denied") {
        setError("Sin permisos: las reglas de Firestore no están actualizadas. Despliega firestore.rules desde el proyecto.");
      } else {
        setError(e?.message ?? "Error al guardar");
      }
    } finally {
      setSaving(false);
    }
  };

  const Field = ({
    label,
    field,
    type = "text",
    placeholder = "",
  }: {
    label: string;
    field: keyof AppSettings;
    type?: string;
    placeholder?: string;
  }) => (
    <div>
      <label className="block text-sm text-neutral-400 mb-1.5">{label}</label>
      <input
        type={type}
        value={String((settings as any)[field] ?? "")}
        onChange={e =>
          setSettings(s => ({
            ...s,
            [field]: type === "number" ? parseFloat(e.target.value) || 0 : e.target.value,
          }))
        }
        placeholder={placeholder || label}
        className="w-full bg-[#1F1F1F] border border-[#2A2A2A] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-orange-500 transition-colors"
      />
    </div>
  );

  const Toggle = ({
    label,
    field,
    description,
  }: {
    label: string;
    field: keyof AppSettings;
    description?: string;
  }) => (
    <div className="flex items-center justify-between py-3 border-b border-[#2A2A2A] last:border-0">
      <div>
        <p className="text-white text-sm font-medium">{label}</p>
        {description && <p className="text-neutral-500 text-xs mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => setSettings(s => ({ ...s, [field]: !(s as any)[field] }))}
        className={`relative w-12 h-6 rounded-full transition-colors focus:outline-none ${
          (settings as any)[field] ? "bg-orange-500" : "bg-[#2A2A2A]"
        }`}
      >
        <div
          className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
            (settings as any)[field] ? "translate-x-6" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );

  if (loading)
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Configuración</h1>
          <p className="text-neutral-500 text-sm">Ajustes globales de la plataforma</p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-black font-bold text-sm px-6 py-2.5 rounded-xl transition-colors"
        >
          {saving ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>

      {/* Feedback */}
      {success && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 text-green-400 text-sm mb-5 flex items-center gap-2">
          <span>✓</span> Configuración guardada correctamente
        </div>
      )}
      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm mb-5">
          <span className="font-semibold">Error: </span>{error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Empresa */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6">
          <h2 className="font-semibold text-white mb-4">🏢 Empresa</h2>
          <div className="space-y-4">
            <Field label="Nombre de la empresa" field="companyName" placeholder="UbiFlex" />
            <Field label="Teléfono de soporte" field="supportPhone" placeholder="+58..." />
            <Field label="Email de soporte" field="supportEmail" placeholder="soporte@ubiflex.com" />
          </div>
        </div>

        {/* Operaciones */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6">
          <h2 className="font-semibold text-white mb-4">⚙️ Operaciones</h2>
          <div className="space-y-4">
            <Field label="Comisión plataforma (%)" field="platformCommissionPercent" type="number" placeholder="20" />
            <Field label="Radio búsqueda conductores (km)" field="driverSearchRadiusKm" type="number" placeholder="5" />
            <Field label="Timeout solicitud (s)" field="requestTimeoutSeconds" type="number" placeholder="20" />
            <Field label="Tarifa mínima (USD)" field="minFare" type="number" placeholder="1" />
            <Field label="Tarifa máxima (USD)" field="maxFare" type="number" placeholder="100" />
          </div>
        </div>

        {/* Puntos y Referidos */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6">
          <h2 className="font-semibold text-white mb-4">⭐ Puntos y Referidos</h2>
          <div className="space-y-4">
            <Field label="Puntos por viaje completado" field="pointsPerRide" type="number" placeholder="10" />
            <Field label="Puntos bono por referido" field="referralBonusPoints" type="number" placeholder="100" />
            <Field label="Puntos para $1 de descuento" field="pointsToMoneyRate" type="number" placeholder="100" />
          </div>
        </div>

        {/* Funcionalidades */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-6">
          <h2 className="font-semibold text-white mb-4">🔧 Funcionalidades</h2>
          <Toggle
            label="Surge pricing"
            field="surgeEnabled"
            description="Aumento de tarifas en hora pico"
          />
          <Toggle
            label="Modo mantenimiento"
            field="maintenanceMode"
            description="Bloquea nuevas solicitudes en la app"
          />
        </div>
      </div>
    </div>
  );
}
