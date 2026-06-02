/**
 * Pantalla de documentos del conductor
 * Sube: licencia de conducir, carnet de circulación, certificado médico, póliza RCV, documento del vehículo
 * Al completar todos envía notificación al admin para revisión
 */
import { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, Image, Platform,
} from "react-native";
import {
  doc, onSnapshot, updateDoc, serverTimestamp,
  collection, addDoc,
} from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { db, storage, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { useRouter } from "expo-router";
import {
  FileText, Upload, Check, Clock, AlertCircle,
  ChevronLeft, Camera,
} from "lucide-react-native";
// expo-image-picker loaded dynamically to avoid web crash (createPermissionHook missing in web bundle)

const DOCS = [
  {
    key: "licenseUrl",
    label: "Licencia de conducir",
    desc: "Foto legible del frente y reverso",
    icon: "🪪",
  },
  {
    key: "vehicleRegistrationUrl",
    label: "Carnet de circulación",
    desc: "Documento de registro del vehículo",
    icon: "📄",
  },
  {
    key: "medicalCertificateUrl",
    label: "Certificado médico",
    desc: "Certificado médico vigente del conductor",
    icon: "🏥",
  },
  {
    key: "rcvPolicyUrl",
    label: "Póliza de RCV",
    desc: "Responsabilidad Civil Vehicular vigente",
    icon: "🛡️",
  },
  {
    key: "vehicleDocumentUrl",
    label: "Documento del vehículo",
    desc: "Título de propiedad o contrato de arrendamiento",
    icon: "🚗",
  },
];

export default function DocumentsScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [driverDoc, setDriverDoc] = useState<any>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, COLLECTIONS.DRIVER_PROFILES, user.uid),
      snap => { if (snap.exists()) setDriverDoc({ id: snap.id, ...snap.data() }); },
      () => {}
    );
    return unsub;
  }, [user]);

  const pickAndUpload = async (docKey: string) => {
    try {
      let uri: string;

      if (Platform.OS === "web") {
        // Web: use hidden file input
        uri = await new Promise<string>((resolve, reject) => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          input.onchange = (e: any) => {
            const file: File = e.target.files[0];
            if (!file) { reject(new Error("No file selected")); return; }
            const url = URL.createObjectURL(file);
            resolve(url);
          };
          input.oncancel = () => reject(new Error("cancelled"));
          input.click();
        }).catch(() => "");
        if (!uri) return;
      } else {
        // Native: dynamic require to avoid web crash
        const IP = require("expo-image-picker");
        const perm = await IP.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Permiso requerido", "Necesitamos acceso a tu galería para subir documentos.");
          return;
        }
        const result = await IP.launchImageLibraryAsync({
          mediaTypes: IP.MediaTypeOptions.Images,
          quality: 0.8,
          allowsEditing: true,
        });
        if (result.canceled || !result.assets?.[0]) return;
        uri = result.assets[0].uri;
      }

      setUploading(docKey);
      setProgress(0);

      const response = await fetch(uri);
      const blob = await response.blob();
      const ext = Platform.OS === "web" ? "jpg" : (uri.split(".").pop() ?? "jpg");
      const storageRef = ref(storage, `driver_docs/${user!.uid}/${docKey}.${ext}`);
      const task = uploadBytesResumable(storageRef, blob);

      task.on("state_changed",
        snap => setProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
        err => {
          Alert.alert("Error al subir", err.message);
          setUploading(null);
        },
        async () => {
          const url = await getDownloadURL(task.snapshot.ref);
          const updates: any = {
            [`documents.${docKey}`]: url,
            updatedAt: serverTimestamp(),
          };

          // Check if all 3 docs are now present after this upload
          const newDocs = {
            ...(driverDoc?.documents ?? {}),
            [docKey]: url,
          };
          const allUploaded =
            newDocs.licenseUrl &&
            newDocs.vehicleRegistrationUrl &&
            newDocs.medicalCertificateUrl &&
            newDocs.rcvPolicyUrl &&
            newDocs.vehicleDocumentUrl;

          if (allUploaded && driverDoc?.verificationStatus !== "approved") {
            updates.verificationStatus = "pending";
            // Notify admin
            await addDoc(collection(db, "notifications"), {
              type: "driver_verification",
              title: "Conductor listo para verificar",
              body: `${profile?.name ?? "Un conductor"} ha subido todos sus documentos y está listo para revisión.`,
              driverId: user!.uid,
              driverName: profile?.name ?? "",
              userId: "admin",
              isRead: false,
              createdAt: serverTimestamp(),
            });
          }

          await updateDoc(doc(db, COLLECTIONS.DRIVER_PROFILES, user!.uid), updates);
          setUploading(null);
        }
      );
    } catch (e: any) {
      Alert.alert("Error", e.message);
      setUploading(null);
    }
  };

  const getDocStatus = (docKey: string) => {
    const url = driverDoc?.documents?.[docKey];
    if (!url) return "missing";
    return "uploaded";
  };

  const allUploaded = DOCS.every(d => driverDoc?.documents?.[d.key]);
  const verStatus = driverDoc?.verificationStatus ?? "pending";

  const statusInfo = {
    pending:  { label: "En revisión por el administrador", color: "#F59E0B", bg: "#1A1500" },
    approved: { label: "Cuenta verificada y activa",       color: "#10B981", bg: "#052E16" },
    rejected: { label: "Documentos rechazados — vuelve a subir", color: "#EF4444", bg: "#1A0000" },
  } as any;

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <ChevronLeft size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Mis documentos</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
        {/* Status banner */}
        {allUploaded && (
          <View style={[s.statusBanner, { backgroundColor: statusInfo[verStatus]?.bg ?? "#1A1500", borderColor: statusInfo[verStatus]?.color ?? "#F59E0B" }]}>
            {verStatus === "approved" ? <Check size={18} color="#10B981" /> :
             verStatus === "rejected" ? <AlertCircle size={18} color="#EF4444" /> :
             <Clock size={18} color="#F59E0B" />}
            <Text style={[s.statusText, { color: statusInfo[verStatus]?.color ?? "#F59E0B" }]}>
              {statusInfo[verStatus]?.label}
            </Text>
          </View>
        )}

        {!allUploaded && (
          <View style={s.infoBanner}>
            <AlertCircle size={16} color="#F97316" />
            <Text style={s.infoBannerText}>
              Sube los 3 documentos para enviar tu perfil a revisión. El administrador activará tu cuenta.
            </Text>
          </View>
        )}

        {/* Document cards */}
        {DOCS.map(docDef => {
          const status = getDocStatus(docDef.key);
          const isUploading = uploading === docDef.key;
          const imgUrl = driverDoc?.documents?.[docDef.key];

          return (
            <View key={docDef.key} style={s.docCard}>
              <View style={s.docCardHeader}>
                <Text style={s.docIcon}>{docDef.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.docLabel}>{docDef.label}</Text>
                  <Text style={s.docDesc}>{docDef.desc}</Text>
                </View>
                {status === "uploaded" && !isUploading && (
                  <View style={s.checkBadge}>
                    <Check size={12} color="#000" />
                  </View>
                )}
              </View>

              {/* Preview if uploaded */}
              {imgUrl && (
                <Image source={{ uri: imgUrl }} style={s.docPreview} resizeMode="cover" />
              )}

              {/* Upload button */}
              <TouchableOpacity
                style={[s.uploadBtn, isUploading && s.uploadBtnDisabled]}
                onPress={() => pickAndUpload(docDef.key)}
                disabled={!!uploading}
              >
                {isUploading ? (
                  <View style={s.uploadProgress}>
                    <ActivityIndicator color="#F97316" size="small" />
                    <Text style={s.uploadProgressText}>Subiendo {progress}%</Text>
                  </View>
                ) : (
                  <>
                    <Upload size={15} color={status === "uploaded" ? "#888" : "#F97316"} />
                    <Text style={[s.uploadBtnText, status === "uploaded" && { color: "#666" }]}>
                      {status === "uploaded" ? "Cambiar documento" : "Subir documento"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          );
        })}

        {/* All uploaded CTA */}
        {allUploaded && verStatus !== "approved" && (
          <View style={s.successCard}>
            <Check size={24} color="#10B981" />
            <Text style={s.successTitle}>Documentos completos</Text>
            <Text style={s.successSub}>
              El administrador revisará tu perfil y activará tu cuenta. Recibirás una notificación cuando esté listo.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, paddingTop: 56 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#141414", alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#fff" },
  statusBanner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, padding: 14, borderWidth: 1 },
  statusText: { fontWeight: "600", fontSize: 13, flex: 1 },
  infoBanner: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: "#1A0F00", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#F97316" },
  infoBannerText: { color: "#F97316", fontSize: 13, flex: 1, lineHeight: 18 },
  docCard: { backgroundColor: "#141414", borderRadius: 16, borderWidth: 1, borderColor: "#222", overflow: "hidden" },
  docCardHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  docIcon: { fontSize: 28 },
  docLabel: { color: "#fff", fontWeight: "700", fontSize: 15 },
  docDesc: { color: "#666", fontSize: 12, marginTop: 2 },
  checkBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#10B981", alignItems: "center", justifyContent: "center" },
  docPreview: { width: "100%", height: 160, backgroundColor: "#0A0A0A" },
  uploadBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, margin: 12, borderRadius: 10, borderWidth: 1, borderColor: "#333", padding: 12 },
  uploadBtnDisabled: { opacity: 0.5 },
  uploadBtnText: { color: "#F97316", fontWeight: "600", fontSize: 13 },
  uploadProgress: { flexDirection: "row", alignItems: "center", gap: 10 },
  uploadProgressText: { color: "#F97316", fontSize: 13 },
  successCard: { backgroundColor: "#052E16", borderRadius: 16, padding: 20, alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#10B981" },
  successTitle: { color: "#10B981", fontWeight: "700", fontSize: 16 },
  successSub: { color: "#888", fontSize: 13, textAlign: "center", lineHeight: 18 },
});
