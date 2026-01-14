
export enum OrderStatus {
  PENDING = 'قيد الانتظار',
  RECEIVED = 'تم الاستلام',
  REJECTED = 'مرفوض',
  BUSY = 'الهاتف مشغول',
  NO_ANSWER = 'لا يوجد رد',
  BLOCKED = 'الرقم محظور',
  POSTPONED = 'تأجيل',
  WRONG_NUMBER = 'الرقم خطأ'
}

export enum UserRole {
  REP = 'مندوب',
  DRIVER = 'سائق',
  MANAGER = 'مدير'
}

export type AdminPermission = 'full' | 'view_only' | 'staff_only';

export interface LocationPoint {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface StatusUpdate {
  status: OrderStatus;
  timestamp: number;
  note?: string;
}

export interface Order {
  id: string;
  customerName: string;
  address: string;
  phone: string;
  carpetCount: number;
  blanketCount?: number;
  status: OrderStatus;
  statusHistory: StatusUpdate[];
  receiptNumber?: string;
  representativeId: string;
  representativeName: string;
  representativeNotes?: string;
  howDidYouHear?: string;
  howDidYouHearOther?: string;
  assignedDriverId?: string;
  assignedDriverName?: string;
  receptionDate?: number;
  driverId?: string;
  driverName?: string;
  driverNotes?: string;
  createdAt: number;
  updatedAt: number;
  synced: boolean;
  priority: number; 
  brand: 'بداعة' | 'محفوغة';
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  code: string;
  lastActive?: number;
  isOnline?: boolean;
  permission?: AdminPermission;
  canSeeStats?: boolean;
  currentLocation?: LocationPoint;
  locationHistory?: LocationPoint[];
  allowedBrands?: ('بداعة' | 'محفوغة')[];
}

export const STATUS_COLORS: Record<OrderStatus, string> = {
  [OrderStatus.PENDING]: '#94a3b8',   // رصاصي فاتح
  [OrderStatus.RECEIVED]: '#10B981',  // أخضر
  [OrderStatus.REJECTED]: '#991b1b',  // أحمر غامق
  [OrderStatus.BUSY]: '#ef4444',      // أحمر
  [OrderStatus.NO_ANSWER]: '#ef4444', // أحمر
  [OrderStatus.BLOCKED]: '#1f2937',   // أسود
  [OrderStatus.POSTPONED]: '#eab308', // أصفر
  [OrderStatus.WRONG_NUMBER]: '#6b7280' // رصاصي
};

export const toEnglishDigits = (str: string) => {
  if (!str) return '';
  return str.toString().replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString()).replace(/[^\d]/g, '');
};

export const formatDateEn = (timestamp: number) => {
  if (!timestamp) return '---';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date(timestamp));
};

export const getDaysSince = (timestamp: number) => {
  const diffTime = Math.abs(Date.now() - timestamp);
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
};
