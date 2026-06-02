import { useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useAuth } from "../contexts/AuthContext";

const navItems = [
  { href: "/", icon: "⬛", label: "Dashboard" },
  { href: "/usuarios", icon: "👥", label: "Usuarios" },
  { href: "/conductores", icon: "🚗", label: "Conductores" },
  { href: "/viajes", icon: "🗺️", label: "Viajes" },
  { href: "/paquetes", icon: "📦", label: "Paquetes" },
  { href: "/compras", icon: "🛒", label: "Compras" },
  { href: "/agencias", icon: "🏢", label: "Agencias" },
  { href: "/tarifas", icon: "💲", label: "Tarifas" },
  { href: "/descuentos", icon: "🏷️", label: "Cupones" },
  { href: "/transacciones", icon: "💳", label: "Finanzas" },
  { href: "/rutas", icon: "🛣️", label: "Rutas" },
  { href: "/mapa-vivo", icon: "📡", label: "Mapa en vivo" },
  { href: "/notificaciones", icon: "🔔", label: "Notificaciones" },
  { href: "/configuracion", icon: "⚙️", label: "Configuración" },
  { href: "/apariencia", icon: "🎨", label: "Apariencia" },
  { href: "/reportes", icon: "📊", label: "Reportes" },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { logout, profile } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#0A0A0A] text-white">
      {/* Sidebar */}
      <aside className={`flex flex-col bg-[#141414] border-r border-[#2A2A2A] transition-all duration-300 ${collapsed ? "w-16" : "w-60"} shrink-0`}>
        {/* Logo */}
        <div className={`flex items-center gap-2.5 px-4 py-5 border-b border-[#2A2A2A] ${collapsed ? "justify-center" : ""}`}>
          <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-white fill-current">
              <path d="M12 2L4 6v6c0 5.5 3.8 10.7 8 12 4.2-1.3 8-6.5 8-12V6l-8-4z"/>
            </svg>
          </div>
          {!collapsed && <span className="font-bold text-white text-lg">Ubi<span className="text-orange-500">Flex</span></span>}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 overflow-y-auto">
          {navItems.map(item => {
            const active = item.href === "/" ? location === "/" : location.startsWith(item.href);
            return (
              <button
                key={item.href}
                onClick={() => setLocation(item.href)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
                  active
                    ? "bg-orange-500/10 text-orange-400 border-r-2 border-orange-500"
                    : "text-neutral-400 hover:text-white hover:bg-[#1F1F1F]"
                } ${collapsed ? "justify-center" : ""}`}
              >
                <span className="text-base">{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={`border-t border-[#2A2A2A] p-4 ${collapsed ? "flex justify-center" : ""}`}>
          {!collapsed && (
            <div className="mb-3">
              <p className="text-xs text-neutral-400 truncate">{profile?.name || "Admin"}</p>
              <p className="text-xs text-neutral-600 truncate">{profile?.email || ""}</p>
            </div>
          )}
          <button
            onClick={() => logout()}
            title={collapsed ? "Cerrar sesión" : undefined}
            className={`text-xs text-neutral-500 hover:text-red-400 transition-colors flex items-center gap-2 ${collapsed ? "justify-center" : ""}`}
          >
            <span>🚪</span>
            {!collapsed && "Cerrar sesión"}
          </button>
        </div>

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="absolute left-0 top-1/2 -translate-y-1/2 translate-x-[calc(var(--sidebar-w)-12px)] hidden"
        />
      </aside>

      {/* Collapse button */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="fixed top-4 z-50 bg-[#1F1F1F] border border-[#2A2A2A] rounded-full w-6 h-6 flex items-center justify-center text-neutral-400 hover:text-white transition-colors text-xs"
        style={{ left: collapsed ? "52px" : "228px" }}
      >
        {collapsed ? "›" : "‹"}
      </button>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <div className="p-6 max-w-screen-2xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
