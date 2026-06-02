import { useState, useEffect, useRef } from "react";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { db, storage } from "../../lib/firebase/config";

interface AppTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  bgCardColor: string;
  textColor: string;
  textMutedColor: string;
  borderColor: string;
  dangerColor: string;
  successColor: string;
  fontFamily: string;
  borderRadius: number;
  logoUrl: string | null;
  appName: string;
}

const DEFAULT_THEME: AppTheme = {
  primaryColor: "#F97316",
  secondaryColor: "#F59E0B",
  accentColor: "#3B82F6",
  bgColor: "#0A0A0A",
  bgCardColor: "#141414",
  textColor: "#FFFFFF",
  textMutedColor: "#666666",
  borderColor: "#222222",
  dangerColor: "#EF4444",
  successColor: "#10B981",
  fontFamily: "Inter, system-ui, sans-serif",
  borderRadius: 14,
  logoUrl: null,
  appName: "UbiFlex",
};

const COLOR_FIELDS: { key: keyof AppTheme; label: string; desc: string }[] = [
  { key: "primaryColor",   label: "Color primario",    desc: "Botones, acentos principales" },
  { key: "secondaryColor", label: "Color secundario",  desc: "Elementos secundarios" },
  { key: "accentColor",    label: "Color acento",      desc: "Links, destacados" },
  { key: "bgColor",        label: "Fondo principal",   desc: "Fondo de pantallas y layout" },
  { key: "bgCardColor",    label: "Fondo de tarjetas", desc: "Cards, tablas y modales" },
  { key: "textColor",      label: "Texto principal",   desc: "Texto en pantalla" },
  { key: "textMutedColor", label: "Texto secundario",  desc: "Subtítulos y labels" },
  { key: "borderColor",    label: "Bordes",            desc: "Bordes de tarjetas" },
  { key: "dangerColor",    label: "Color de error",    desc: "Botones destructivos, errores" },
  { key: "successColor",   label: "Color de éxito",    desc: "Confirmaciones, success" },
];

const FONT_OPTIONS = [
  { value: "Inter, system-ui, sans-serif", label: "Inter (por defecto)" },
  { value: "system-ui, sans-serif",        label: "System UI" },
  { value: "'Roboto', sans-serif",         label: "Roboto" },
  { value: "'Poppins', sans-serif",        label: "Poppins" },
  { value: "'Nunito', sans-serif",         label: "Nunito" },
  { value: "'DM Sans', sans-serif",        label: "DM Sans" },
  { value: "Georgia, serif",               label: "Georgia (Serif)" },
  { value: "'Courier New', monospace",     label: "Courier (Mono)" },
];

export function Appearance() {
  const [theme, setTheme] = useState<AppTheme>(DEFAULT_THEME);
  const [draft, setDraft] = useState<AppTheme>(DEFAULT_THEME);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const logoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "app_settings", "theme"), snap => {
      if (snap.exists()) {
        const t = { ...DEFAULT_THEME, ...snap.data() } as AppTheme;
        setTheme(t);
        setDraft(t);
      }
    });
    return unsub;
  }, []);

  const set = (key: keyof AppTheme, value: any) => {
    setDraft(d => ({ ...d, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, "app_settings", "theme"), { ...draft, updatedAt: serverTimestamp() }, { merge: true });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e: any) {
      alert("Error al guardar: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (confirm("¿Restablecer todos los valores al tema por defecto?")) {
      setDraft(DEFAULT_THEME);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setUploadProgress(0);
    try {
      const storageRef = ref(storage, "app_assets/logo.png");
      const task = uploadBytesResumable(storageRef, file);
      await new Promise<void>((resolve, reject) => {
        task.on("state_changed",
          snap => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
          reject,
          resolve
        );
      });
      const url = await getDownloadURL(task.snapshot.ref);
      set("logoUrl", url);
    } catch (e: any) {
      alert("Error al subir logo: " + e.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const p = draft; // preview alias

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Apariencia</h1>
          <p className="text-sm text-gray-500 mt-1">Personaliza colores, tipografía, logo y más. Los cambios se aplican a toda la app.</p>
        </div>
        <div className="flex gap-3">
          <button onClick={handleReset} className="px-4 py-2 text-sm text-gray-400 bg-[#141414] hover:bg-[#1a1a1a] border border-[#222] rounded-xl transition-colors">
            ↺ Restablecer
          </button>
          <button onClick={handleSave} disabled={saving}
            className="px-5 py-2 text-sm font-semibold bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-black rounded-xl transition-colors flex items-center gap-2">
            {saving ? "Guardando..." : saved ? "✓ Guardado" : "Aplicar cambios"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: Controls */}
        <div className="xl:col-span-2 space-y-6">

          {/* Identity */}
          <Section title="Identidad de la app">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5">Nombre de la app</label>
                <input className="w-full bg-[#0A0A0A] border border-[#333] text-white text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                  value={draft.appName} onChange={e => set("appName", e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5">Logo</label>
                <div className="flex items-center gap-3">
                  {draft.logoUrl ? (
                    <img src={draft.logoUrl} alt="Logo" className="w-10 h-10 rounded-lg object-cover border border-[#333]" />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400 text-lg">
                      {draft.appName.charAt(0)}
                    </div>
                  )}
                  <button onClick={() => logoRef.current?.click()} disabled={uploadingLogo}
                    className="px-3 py-2 text-xs font-semibold text-orange-400 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 rounded-xl transition-colors">
                    {uploadingLogo ? `${uploadProgress}%` : "Subir logo"}
                  </button>
                  <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1.5">Tipografía</label>
              <select className="w-full bg-[#0A0A0A] border border-[#333] text-white text-sm rounded-xl px-3 py-2.5 focus:outline-none focus:border-orange-500"
                value={draft.fontFamily} onChange={e => set("fontFamily", e.target.value)}>
                {FONT_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
          </Section>

          {/* Colors */}
          <Section title="Colores">
            <div className="grid grid-cols-1 gap-3">
              {COLOR_FIELDS.map(cf => (
                <div key={cf.key} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg border border-[#333] flex-shrink-0 cursor-pointer relative overflow-hidden"
                    style={{ backgroundColor: draft[cf.key] as string }}>
                    <input type="color" value={draft[cf.key] as string}
                      onChange={e => set(cf.key, e.target.value)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-white">{cf.label}</div>
                    <div className="text-xs text-gray-500">{cf.desc}</div>
                  </div>
                  <input className="w-28 bg-[#0A0A0A] border border-[#333] text-white text-xs rounded-lg px-2 py-1.5 font-mono focus:outline-none focus:border-orange-500 text-center"
                    value={draft[cf.key] as string}
                    onChange={e => set(cf.key, e.target.value)}
                    maxLength={7} />
                </div>
              ))}
            </div>
          </Section>

          {/* Border radius */}
          <Section title="Forma de elementos">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <div className="text-sm font-semibold text-white">Radio de bordes</div>
                <div className="text-xs text-gray-500 mt-0.5">Afecta tarjetas, botones y modales</div>
              </div>
              <div className="flex gap-2">
                {[4, 8, 12, 16, 20, 28].map(r => (
                  <button key={r}
                    className={`w-10 h-10 text-xs font-semibold rounded-xl border transition-colors ${draft.borderRadius === r ? "bg-orange-500 border-orange-500 text-black" : "bg-[#0A0A0A] border-[#333] text-gray-400 hover:border-[#555]"}`}
                    onClick={() => set("borderRadius", r)}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </Section>
        </div>

        {/* Right: Live Preview */}
        <div className="xl:col-span-1">
          <div className="sticky top-6">
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">Vista previa</div>

            {/* Mock app screen */}
            <div className="rounded-2xl overflow-hidden border border-[#222]"
              style={{ backgroundColor: p.bgColor, fontFamily: p.fontFamily }}>

              {/* Mock header */}
              <div className="px-4 py-3 flex items-center gap-2 border-b" style={{ borderColor: p.borderColor, backgroundColor: p.bgCardColor }}>
                {p.logoUrl ? (
                  <img src={p.logoUrl} alt="Logo" className="w-6 h-6 rounded object-cover" />
                ) : (
                  <div className="w-6 h-6 rounded flex items-center justify-center text-xs font-bold"
                    style={{ backgroundColor: p.primaryColor, color: "#000", borderRadius: p.borderRadius / 3 }}>
                    {p.appName.charAt(0)}
                  </div>
                )}
                <span className="font-bold text-sm" style={{ color: p.textColor }}>{p.appName}</span>
              </div>

              <div className="p-4 space-y-3">
                {/* Card */}
                <div className="p-3 border" style={{ backgroundColor: p.bgCardColor, borderColor: p.borderColor, borderRadius: p.borderRadius / 2 }}>
                  <div className="text-xs mb-1" style={{ color: p.textMutedColor }}>Bienvenido</div>
                  <div className="text-sm font-semibold" style={{ color: p.textColor }}>Juan Pérez</div>
                  <div className="mt-2 flex gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.successColor }} />
                    <span className="text-xs" style={{ color: p.successColor }}>En línea</span>
                  </div>
                </div>

                {/* Buttons */}
                <div className="flex gap-2">
                  <button className="flex-1 py-2 text-xs font-bold" style={{ backgroundColor: p.primaryColor, borderRadius: p.borderRadius / 3, color: "#000" }}>
                    Solicitar
                  </button>
                  <button className="flex-1 py-2 text-xs font-semibold border" style={{ borderColor: p.borderColor, borderRadius: p.borderRadius / 3, color: p.textColor, backgroundColor: p.bgCardColor }}>
                    Ver mapa
                  </button>
                </div>

                {/* Alert */}
                <div className="p-2 border" style={{ backgroundColor: p.dangerColor + "20", borderColor: p.dangerColor + "50", borderRadius: p.borderRadius / 3 }}>
                  <span className="text-xs font-semibold" style={{ color: p.dangerColor }}>Error de conexión</span>
                </div>

                {/* Accent */}
                <div className="p-2 border" style={{ backgroundColor: p.accentColor + "20", borderColor: p.accentColor + "50", borderRadius: p.borderRadius / 3 }}>
                  <span className="text-xs" style={{ color: p.accentColor }}>ℹ️ Información del sistema</span>
                </div>
              </div>
            </div>

            {/* Color palette summary */}
            <div className="mt-4 grid grid-cols-5 gap-1.5">
              {[p.primaryColor, p.secondaryColor, p.accentColor, p.successColor, p.dangerColor,
                p.bgColor, p.bgCardColor, p.textColor, p.textMutedColor, p.borderColor].map((c, i) => (
                <div key={i} className="h-6 rounded" style={{ backgroundColor: c, border: "1px solid #333" }} title={c} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">{title}</div>
      <div className="bg-[#141414] border border-[#222] rounded-2xl p-5 space-y-4">
        {children}
      </div>
    </div>
  );
}
