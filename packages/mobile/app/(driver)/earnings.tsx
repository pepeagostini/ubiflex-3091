import { useState, useEffect } from "react";
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from "react-native";
import { collection, query, where, orderBy, onSnapshot } from "firebase/firestore";
import { db, COLLECTIONS } from "../../lib/firebase";
import { useAuth } from "../../contexts/AuthContext";
import { DollarSign, Wallet } from "lucide-react-native";

interface Transaction {
  id: string;
  amount: number;
  type: string;
  description?: string;
  createdAt: any;
}

export default function EarningsScreen() {
  const { user } = useAuth();
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, COLLECTIONS.TRANSACTIONS),
      where("driverId", "==", user.uid),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      setTxns(snap.docs.map(d => ({ ...d.data(), id: d.id } as Transaction)));
      setLoading(false);
    });
  }, [user]);

  const total = txns.reduce((acc, t) => acc + (t.amount || 0), 0);

  const formatTime = (ts: any) => {
    if (!ts) return "—";
    return (ts.toDate ? ts.toDate() : new Date(ts)).toLocaleString("es-VE", { dateStyle: "short", timeStyle: "short" });
  };

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Ganancias</Text>
      </View>

      {/* Balance card */}
      <View style={s.balanceCard}>
        <Text style={s.balanceLabel}>Total acumulado</Text>
        <Text style={s.balanceAmount}>${total.toFixed(2)}</Text>
        <Text style={s.balanceSub}>{txns.length} transacciones</Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#F97316" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={txns}
          keyExtractor={i => i.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => (
            <View style={s.card}>
              <View style={s.cardLeft}>
                <DollarSign size={20} color="#10B981" strokeWidth={1.8} />
                <View>
                  <Text style={s.desc}>{item.description ?? item.type}</Text>
                  <Text style={s.time}>{formatTime(item.createdAt)}</Text>
                </View>
              </View>
              <Text style={s.amount}>+${item.amount?.toFixed(2)}</Text>
            </View>
          )}
          ListEmptyComponent={
            <View style={s.empty}>
              <Wallet size={48} color="#222" strokeWidth={1.5} />
              <Text style={s.emptyText}>Sin transacciones aún</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0A0A0A" },
  header: { padding: 20, paddingTop: 56 },
  title: { fontSize: 24, fontWeight: "700", color: "#fff" },
  balanceCard: { margin: 16, backgroundColor: "#141414", borderRadius: 16, padding: 24, alignItems: "center", borderWidth: 1, borderColor: "#F97316" },
  balanceLabel: { color: "#888", fontSize: 13 },
  balanceAmount: { color: "#F97316", fontSize: 40, fontWeight: "800", marginVertical: 8 },
  balanceSub: { color: "#555", fontSize: 13 },
  card: { backgroundColor: "#141414", borderRadius: 12, padding: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1, borderColor: "#222" },
  cardLeft: { flexDirection: "row", gap: 12, alignItems: "center" },
  desc: { color: "#fff", fontWeight: "600" },
  time: { color: "#555", fontSize: 12, marginTop: 2 },
  amount: { color: "#10B981", fontWeight: "700", fontSize: 16 },
  empty: { alignItems: "center", marginTop: 40, gap: 12 },
  emptyText: { color: "#555" },
});
