import { Route, Switch, Redirect, useLocation } from "wouter";
import { RunableBadge } from "@runablehq/website-runtime";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase/config";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { Login } from "./pages/Login";
import { AdminLayout } from "./layouts/AdminLayout";
import { Dashboard } from "./pages/Dashboard";
import { Users } from "./pages/Users";
import { Drivers } from "./pages/Drivers";
import { Rides } from "./pages/Rides";
import { Packages } from "./pages/Packages";
import { Shopping } from "./pages/Shopping";
import { Agencies } from "./pages/Agencies";
import { ServiceTypes } from "./pages/ServiceTypes";
import { Discounts } from "./pages/Discounts";
import { Transactions } from "./pages/Transactions";
import { PushNotifications } from "./pages/PushNotifications";
import { Settings } from "./pages/Settings";
import { Routes } from "./pages/Routes";
import { LiveMap } from "./pages/LiveMap";
import { Appearance } from "./pages/Appearance";
import { Reports } from "./pages/Reports";
import "./styles.css";

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { user, profile, loading } = useAuth();

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-[#0A0A0A]">
      <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!user) return <Redirect to="/login" />;

  // Still loading profile from Firestore
  if (!profile) return (
    <div className="flex items-center justify-center min-h-screen bg-[#0A0A0A]">
      <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  // Only admins can access the panel
  if (profile.role !== "admin") return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0A0A0A] gap-4">
      <div className="text-6xl">🚫</div>
      <p className="text-white text-xl font-semibold">Acceso denegado</p>
      <p className="text-neutral-400 text-sm">Tu cuenta no tiene permisos de administrador.</p>
      <p className="text-neutral-500 text-xs">Rol actual: <span className="text-orange-400">{profile.role}</span></p>
      <button
        onClick={() => { signOut(auth).then(() => { window.location.href = "/login"; }); }}
        className="mt-4 text-orange-500 underline text-sm"
      >
        Cerrar sesión
      </button>
    </div>
  );

  return <Component />;
}

function AppRoutes() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Dashboard /></AdminLayout>
      )} />} />
      <Route path="/usuarios" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Users /></AdminLayout>
      )} />} />
      <Route path="/conductores" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Drivers /></AdminLayout>
      )} />} />
      <Route path="/viajes" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Rides /></AdminLayout>
      )} />} />
      <Route path="/paquetes" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Packages /></AdminLayout>
      )} />} />
      <Route path="/compras" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Shopping /></AdminLayout>
      )} />} />
      <Route path="/agencias" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Agencies /></AdminLayout>
      )} />} />
      <Route path="/tarifas" component={() => <ProtectedRoute component={() => (
        <AdminLayout><ServiceTypes /></AdminLayout>
      )} />} />
      <Route path="/descuentos" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Discounts /></AdminLayout>
      )} />} />
      <Route path="/transacciones" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Transactions /></AdminLayout>
      )} />} />
      <Route path="/notificaciones" component={() => <ProtectedRoute component={() => (
        <AdminLayout><PushNotifications /></AdminLayout>
      )} />} />
      <Route path="/configuracion" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Settings /></AdminLayout>
      )} />} />
      <Route path="/rutas" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Routes /></AdminLayout>
      )} />} />
      <Route path="/mapa-vivo" component={() => <ProtectedRoute component={() => (
        <AdminLayout><LiveMap /></AdminLayout>
      )} />} />
      <Route path="/apariencia" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Appearance /></AdminLayout>
      )} />} />
      <Route path="/reportes" component={() => <ProtectedRoute component={() => (
        <AdminLayout><Reports /></AdminLayout>
      )} />} />
      <Route component={() => <Redirect to="/" />} />
    </Switch>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
      <RunableBadge />
    </AuthProvider>
  );
}
