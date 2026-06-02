import { initializeApp, getApps } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
}

export const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]
export const auth = getAuth(firebaseApp)
export const db = getFirestore(firebaseApp)
export const storage = getStorage(firebaseApp)

export const COLLECTIONS = {
  USERS: 'users',
  DRIVER_PROFILES: 'driver_profiles',
  RIDES: 'rides',
  PACKAGES: 'packages',
  AGENCIES: 'agencies',
  SHOPPING_REQUESTS: 'shopping_requests',
  CONVERSATIONS: 'conversations',
  MESSAGES: 'messages',
  TRANSACTIONS: 'transactions',
  WALLETS: 'wallets',
  SERVICE_TYPES: 'service_types',
  DISCOUNT_CAMPAIGNS: 'discount_campaigns',
  APP_SETTINGS: 'app_settings',
  ROUTES: 'routes',            // admin-defined routes (origin→destination)
  PACKAGE_PICKUPS: 'package_pickups', // recogida de paquetes con cedula
} as const
