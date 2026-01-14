
import React, { useState, useEffect } from 'react';
import { User, UserRole, toEnglishDigits } from '../types';
import { dbService } from '../dbService';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [role, setRole] = useState<UserRole>(UserRole.REP);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    const reps = dbService.getReps();
    const drivers = dbService.getDrivers();
    const managers = dbService.getManagers();
    
    if (role === UserRole.REP) setUsers(reps);
    else if (role === UserRole.DRIVER) setUsers(drivers);
    else setUsers([{ id: 'M_MAIN', name: 'المدير العام (1995)', role: UserRole.MANAGER, code: '1995', permission: 'full' }, ...managers]);
  }, [role]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const engCode = toEnglishDigits(code);

    const user = users.find(u => (role === UserRole.MANAGER && u.code === engCode) || (u.id === selectedUserId));

    if (!user) {
      setError(role === UserRole.MANAGER ? 'كود المدير غير صحيح' : 'يرجى اختيار الاسم');
      return;
    }

    if (user.code !== engCode) {
      setError('الكود غير صحيح');
      return;
    }

    onLogin(user);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-blue-900 p-4">
      <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-md border-t-8 border-orange-500">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-black text-blue-900">محفوغة</h1>
          <p className="text-gray-400 text-xs mt-1 italic">لغسل السجاد والمفروشات - الموصل</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="flex bg-gray-100 p-1 rounded-xl">
            {[UserRole.REP, UserRole.DRIVER, UserRole.MANAGER].map(r => (
              <button key={r} type="button" onClick={() => {setRole(r); setSelectedUserId(''); setCode('');}} className={`flex-1 py-2 text-[10px] font-bold rounded-lg transition-all ${role === r ? 'bg-white text-blue-800 shadow-sm' : 'text-gray-400'}`}>{r}</button>
            ))}
          </div>

          {role !== UserRole.MANAGER && (
            <select value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)} className="w-full p-3 bg-gray-50 border rounded-xl text-xs font-bold">
              <option value="">-- اختر اسمك من القائمة --</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}

          <input type="password" inputMode="numeric" value={code} onChange={e => setCode(toEnglishDigits(e.target.value))} className="w-full p-4 border rounded-2xl text-center tracking-[0.5em] font-black text-xl bg-gray-50" placeholder="كود الدخول"/>
          
          {error && <p className="text-red-500 text-[10px] text-center font-bold animate-shake">{error}</p>}
          
          <button type="submit" className="w-full bg-orange-500 text-white py-4 rounded-2xl font-black text-lg shadow-lg hover:bg-orange-600 active:scale-95 transition-all">دخول للنظام</button>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
