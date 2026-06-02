#!/bin/bash
# ═══════════════════════════════════════════════════════
#  UBIFLEX — Deploy Firestore Rules
#  Ejecuta: bash deploy-rules.sh
# ═══════════════════════════════════════════════════════
set -e

PROJECT="ubiflex-745a7"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║   UbiFlex — Deploy Firestore Rules   ║"
echo "╚══════════════════════════════════════╝"
echo ""

# Verificar firebase CLI
if ! command -v firebase &>/dev/null; then
  echo "❌ Firebase CLI no encontrado."
  echo "   Instala: npm install -g firebase-tools"
  exit 1
fi

echo "▶ Haciendo login en Firebase..."
firebase login

echo ""
echo "▶ Desplegando reglas de Firestore..."
firebase deploy --only firestore:rules --project $PROJECT

echo ""
echo "✅ ¡Reglas desplegadas exitosamente!"
echo "   Los administradores ahora pueden crear, editar y eliminar"
echo "   usuarios, conductores, rutas y configuración."
echo ""
