interface StatusBadgeProps {
  status: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  // Rides
  pending: { label: "Pendiente", className: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  searching: { label: "Buscando", className: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  accepted: { label: "Aceptado", className: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  driver_arriving: { label: "En camino", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  in_progress: { label: "En curso", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  completed: { label: "Completado", className: "bg-green-500/10 text-green-400 border-green-500/20" },
  cancelled: { label: "Cancelado", className: "bg-red-500/10 text-red-400 border-red-500/20" },
  // Packages
  driver_assigned: { label: "Asignado", className: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  collected: { label: "Recogido", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  in_transit: { label: "En tránsito", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  delivered: { label: "Entregado", className: "bg-green-500/10 text-green-400 border-green-500/20" },
  failed: { label: "Fallido", className: "bg-red-500/10 text-red-400 border-red-500/20" },
  // Users
  active: { label: "Activo", className: "bg-green-500/10 text-green-400 border-green-500/20" },
  suspended: { label: "Suspendido", className: "bg-red-500/10 text-red-400 border-red-500/20" },
  // Shopping
  shopping: { label: "Comprando", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  purchased: { label: "Comprado", className: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  delivering: { label: "Entregando", className: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  // Verification
  approved: { label: "Aprobado", className: "bg-green-500/10 text-green-400 border-green-500/20" },
  rejected: { label: "Rechazado", className: "bg-red-500/10 text-red-400 border-red-500/20" },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status] || { label: status, className: "bg-neutral-500/10 text-neutral-400 border-neutral-500/20" };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${config.className}`}>
      {config.label}
    </span>
  );
}
