
import React, { useState, useEffect } from 'react';
import { User, UserRole, LocationPoint } from './types';
import { dbService } from './dbService';
import RepresentativePage from './pages/RepresentativePage';
import DriverPage from './pages/DriverPage';
import ManagerPage from './pages/ManagerPage';
import LoginPage from './pages/LoginPage';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('mahfouga_current_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'pending' | 'error'>('synced');

  useEffect(() => {
    const orders = dbService.getOrders();
    const hasUnsynced = orders.some(o => !o.synced);
    setSyncStatus(hasUnsynced ? 'pending' : 'synced');
  }, []);

  useEffect(() => {
    if (currentUser) {
        localStorage.setItem('mahfouga_current_user', JSON.stringify(currentUser));
        if ("geolocation" in navigator) {
          navigator.geolocation.getCurrentPosition((position) => {
            const loc: LocationPoint = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              timestamp: Date.now()
            };
            dbService.updateUserActivity(currentUser, loc);
          }, undefined, { enableHighAccuracy: true });
        } else {
          dbService.updateUserActivity(currentUser);
        }
    } else {
        localStorage.removeItem('mahfouga_current_user');
    }
  }, [currentUser]);

  useEffect(() => {
    const handleOnline = () => {
        setIsOnline(true);
        dbService.syncWithCloud().then(success => {
            setSyncStatus(success ? 'synced' : 'error');
        });
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    const interval = setInterval(() => {
      if (currentUser) {
        if ("geolocation" in navigator) {
          navigator.geolocation.getCurrentPosition((pos) => {
            dbService.updateUserActivity(currentUser, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              timestamp: Date.now()
            });
          });
        } else {
          dbService.updateUserActivity(currentUser);
        }

        // محاولة المزامنة الدورية
        if (navigator.onLine) {
            dbService.syncWithCloud().then(success => {
                setSyncStatus(success ? 'synced' : 'error');
            });
        }
      }
    }, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [currentUser]);

  if (!currentUser) return <LoginPage onLogin={setCurrentUser} />;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-blue-800 text-white p-3 shadow-md sticky top-0 z-50">
        <div className="container mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="bg-white text-blue-800 w-8 h-8 rounded-lg flex items-center justify-center font-black text-lg">M</div>
            <div>
              <h1 className="text-sm font-bold">محفوغة لغسل السجاد</h1>
              <p className="text-[9px] opacity-70">الموصل - حي الزهور</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-1 text-[8px] px-2 py-0.5 rounded-full ${syncStatus === 'synced' ? 'bg-green-500/20 text-green-300' : syncStatus === 'pending' ? 'bg-yellow-500/20 text-yellow-300' : 'bg-red-500/20 text-red-300'}`}>
              {syncStatus === 'synced' ? '☁️ متزامن' : syncStatus === 'pending' ? '⏳ مزامنة...' : '❌ خطأ مزامنة'}
            </div>
            <div className={`flex items-center gap-1 text-[8px] px-2 py-0.5 rounded-full ${isOnline ? 'bg-blue-500/20 text-blue-300' : 'bg-gray-500/20 text-gray-400'}`}>
              <div className={`w-1 h-1 rounded-full ${isOnline ? 'bg-blue-400' : 'bg-gray-400'}`} />
              {isOnline ? 'أونلاين' : 'أوفلاين'}
            </div>
            <button onClick={() => setCurrentUser(null)} className="text-white/70 text-[10px] bg-white/10 px-2 py-1 rounded-lg">خروج</button>
          </div>
        </div>
      </header>

      <main className="flex-grow container mx-auto p-3 max-w-lg md:max-w-4xl">
        <div className="mb-3 flex justify-between items-center bg-white p-2 rounded-xl shadow-sm">
          <span className="text-xs font-bold text-gray-700">المستخدم: {currentUser.name}</span>
          <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-lg text-[10px] font-bold">{currentUser.role}</span>
        </div>
        {currentUser.role === UserRole.REP && <RepresentativePage user={currentUser} />}
        {currentUser.role === UserRole.DRIVER && <DriverPage user={currentUser} />}
        {currentUser.role === UserRole.MANAGER && <ManagerPage user={currentUser} />}
      </main>
      <footer className="bg-white border-t text-gray-400 text-center py-2 text-[9px]">
        <p>© شركة محفوغة - قاعدة بيانات جوجل شيت متصلة</p>
      </footer>
    </div>
  );
};

export default App;
