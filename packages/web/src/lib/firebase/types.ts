import type { Timestamp, GeoPoint } from 'firebase/firestore'

export interface User {
  id: string
  name: string
  email: string
  phone: string
  avatarUrl: string | null
  role: 'user' | 'driver' | 'admin'
  status: 'active' | 'suspended' | 'pending'
  fcmToken: string | null
  totalRides: number
  totalPackages: number
  totalShopping: number
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface DriverProfile {
  userId: string
  vehicleType: 'car' | 'motorcycle' | 'van'
  vehiclePlate: string
  vehicleModel: string
  vehicleColor: string
  licenseNumber: string
  idDocumentUrl: string
  vehiclePhotoUrl: string
  isVerified: boolean
  verificationStatus: 'pending' | 'approved' | 'rejected'
  rejectionReason: string | null
  rating: number
  totalRatings: number
  totalTrips: number
  isOnline: boolean
  isAvailable: boolean
  currentLocation: GeoPoint | null
  lastSeen: Timestamp
  acceptsRides: boolean
  acceptsPackages: boolean
  acceptsShopping: boolean
  earnings: { today: number; week: number; month: number; total: number }
  fcmToken: string | null
  createdAt: Timestamp
}

export type RideStatus = 'pending' | 'searching' | 'accepted' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled'

export interface Ride {
  id: string
  userId: string
  driverId: string | null
  serviceTypeId: string
  status: RideStatus
  origin: { address: string; location: GeoPoint }
  destination: { address: string; location: GeoPoint }
  estimatedDistanceKm: number
  estimatedDurationMin: number
  estimatedFare: number
  finalFare: number | null
  discountApplied: number
  couponCode: string | null
  paymentMethod: 'cash' | 'card' | 'wallet'
  paymentStatus: 'pending' | 'completed' | 'failed'
  cancellationReason: string | null
  cancelledBy: 'user' | 'driver' | 'system' | null
  routePolyline: string | null
  driverAcceptedAt: Timestamp | null
  startedAt: Timestamp | null
  completedAt: Timestamp | null
  createdAt: Timestamp
}

export type PackageStatus = 'pending' | 'driver_assigned' | 'collected' | 'in_transit' | 'delivered' | 'failed'

export interface Package {
  id: string
  rideId: string | null
  userId: string
  driverId: string | null
  packageType: 'send' | 'pickup'
  originAgencyId: string
  destinationAgencyId: string | null
  recipientName: string
  recipientPhone: string
  recipientAddress: string
  description: string
  weightKg: number
  dimensions: string | null
  trackingCode: string
  photosUrls: string[]
  status: PackageStatus
  specialInstructions: string | null
  declaredValue: number
  packageFare: number
  insuranceFee: number
  collectedAt: Timestamp | null
  deliveredAt: Timestamp | null
  createdAt: Timestamp
}

export interface Agency {
  id: string
  name: string
  address: string
  location: GeoPoint
  phone: string
  logoUrl: string | null
  operatingHours: string
  isActive: boolean
  city: string
  createdAt: Timestamp
}

export type ShoppingStatus = 'pending' | 'accepted' | 'shopping' | 'purchased' | 'delivering' | 'completed' | 'cancelled'

export interface ShoppingRequest {
  id: string
  userId: string
  driverId: string | null
  status: ShoppingStatus
  deliveryAddress: string
  deliveryLocation: GeoPoint
  storeName: string
  storeAddress: string
  storeLocation: GeoPoint | null
  budgetLimit: number
  finalTotal: number | null
  serviceFee: number | null
  paymentMethod: 'cash' | 'card' | 'wallet'
  paymentStatus: 'pending' | 'completed' | 'failed'
  specialInstructions: string | null
  receiptPhotoUrl: string | null
  createdAt: Timestamp
  acceptedAt: Timestamp | null
  completedAt: Timestamp | null
}

export interface Transaction {
  id: string
  userId: string
  driverId: string | null
  referenceId: string
  referenceType: 'ride' | 'package' | 'shopping' | 'wallet_topup'
  amount: number
  currency: string
  gateway: 'stripe' | 'mercadopago' | 'wallet' | 'cash'
  gatewayRef: string | null
  status: 'pending' | 'completed' | 'failed' | 'refunded'
  metadata: Record<string, unknown>
  createdAt: Timestamp
}

export interface ServiceType {
  id: string
  name: string
  description: string
  icon: string
  type: 'ride' | 'package' | 'shopping'
  baseFare: number
  perKmRate: number
  perMinuteRate: number
  minFare: number
  surgeMultiplier: number
  isActive: boolean
}

export interface DiscountCampaign {
  id: string
  name: string
  code: string
  discountType: 'percent' | 'fixed'
  discountValue: number
  minOrderValue: number
  maxUses: number | null
  usesCount: number
  validFrom: Timestamp
  validTo: Timestamp
  applicableServices: ('ride' | 'package' | 'shopping')[]
  isActive: boolean
}

export interface Wallet {
  userId: string
  balance: number
  currency: string
  updatedAt: Timestamp
}

export interface AppSettings {
  companyName: string
  companyLogo: string
  supportPhone: string
  supportEmail: string
  platformCommissionPercent: number
  driverSearchRadiusKm: number
  requestTimeoutSeconds: number
  surgeEnabled: boolean
  maintenanceMode: boolean
  updatedAt: Timestamp
}
