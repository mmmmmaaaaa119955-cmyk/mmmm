
import { Order, User, LocationPoint } from './types';

const STORAGE_KEY = 'mahfouga_orders';
const REPS_KEY = 'mahfouga_reps';
const DRIVERS_KEY = 'mahfouga_drivers';
const MANAGERS_KEY = 'mahfouga_managers';
const ACTIVE_USERS_KEY = 'mahfouga_active_users';
const SETTINGS_KEY = 'mahfouga_settings';

// استبدل هذا الرابط برابط الـ Web App الخاص بك من Google Apps Script
const GOOGLE_SHEET_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbz_REPLACE_WITH_YOUR_ID/exec';

interface AppSettings {
  repStatsVisible: boolean;
  showAllDriversOrders: boolean;
  lastSyncTime?: number;
}

export const dbService = {
  getOrders: (): Order[] => {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  },

  saveOrder: (order: Order) => {
    const orders = dbService.getOrders();
    const index = orders.findIndex(o => o.id === order.id);
    const updatedOrder = { ...order, synced: false, updatedAt: Date.now() };
    
    if (index > -1) orders[index] = updatedOrder;
    else orders.push(updatedOrder);
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    window.dispatchEvent(new Event('storage'));
    
    // محاولة المزامنة الفورية إذا كان متاحاً
    if (navigator.onLine) {
        dbService.syncWithCloud();
    }
  },

  saveAllOrders: (orders: Order[]) => {
    const markedOrders = orders.map(o => ({ ...o, synced: false }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(markedOrders));
    window.dispatchEvent(new Event('storage'));
    if (navigator.onLine) dbService.syncWithCloud();
  },

  // مزامنة البيانات مع Google Sheets
  syncWithCloud: async () => {
    const orders = dbService.getOrders();
    const unSyncedOrders = orders.filter(o => !o.synced);
    
    if (unSyncedOrders.length === 0) return true;

    try {
      const response = await fetch(GOOGLE_SHEET_WEBAPP_URL, {
        method: 'POST',
        mode: 'no-cors', // لضمان العمل مع Apps Script
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'sync_orders',
          orders: unSyncedOrders
        })
      });

      // بما أننا نستخدم no-cors لا يمكننا قراءة الاستجابة مباشرة، 
      // سنعتبر النجاح إذا لم يحدث خطأ في الـ fetch
      const syncedOrders = orders.map(o => ({ ...o, synced: true }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(syncedOrders));
      
      const settings = dbService.getSettings();
      dbService.saveSettings({ ...settings, lastSyncTime: Date.now() });
      
      window.dispatchEvent(new Event('storage'));
      return true;
    } catch (error) {
      console.error('فشلت المزامنة:', error);
      return false;
    }
  },

  getUsersByRole: (key: string): User[] => {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  },

  saveUsersByRole: (key: string, users: User[]) => {
    localStorage.setItem(key, JSON.stringify(users));
    window.dispatchEvent(new Event('storage'));
  },

  getReps: () => dbService.getUsersByRole(REPS_KEY),
  saveReps: (reps: User[]) => dbService.saveUsersByRole(REPS_KEY, reps),
  getDrivers: () => dbService.getUsersByRole(DRIVERS_KEY),
  saveDrivers: (drivers: User[]) => dbService.saveUsersByRole(DRIVERS_KEY, drivers),
  getManagers: () => dbService.getUsersByRole(MANAGERS_KEY),
  saveManagers: (managers: User[]) => dbService.saveUsersByRole(MANAGERS_KEY, managers),

  getSettings: (): AppSettings => {
    const data = localStorage.getItem(SETTINGS_KEY);
    return data ? JSON.parse(data) : { repStatsVisible: true, showAllDriversOrders: false };
  },

  saveSettings: (settings: AppSettings) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event('storage'));
  },

  getRepStatsVisibility: () => dbService.getSettings().repStatsVisible,
  setRepStatsVisibility: (v: boolean) => dbService.saveSettings({ ...dbService.getSettings(), repStatsVisible: v }),

  updateUserActivity: (user: User, location?: LocationPoint) => {
    const activeUsers = JSON.parse(localStorage.getItem(ACTIVE_USERS_KEY) || '{}');
    const existing = activeUsers[user.id] || { ...user, locationHistory: [] };
    
    const history = existing.locationHistory || [];
    if (location) {
      history.push(location);
      if (history.length > 50) history.shift();
    }

    activeUsers[user.id] = {
      ...existing,
      ...user,
      lastActive: Date.now(),
      isOnline: navigator.onLine,
      currentLocation: location || existing.currentLocation,
      locationHistory: history
    };
    localStorage.setItem(ACTIVE_USERS_KEY, JSON.stringify(activeUsers));
  },

  getActiveUsers: (): Record<string, User> => {
    return JSON.parse(localStorage.getItem(ACTIVE_USERS_KEY) || '{}');
  }
};
