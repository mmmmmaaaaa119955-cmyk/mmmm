
import React, { useState, useEffect, useMemo } from 'react';
import { User, Order, OrderStatus, STATUS_COLORS, toEnglishDigits, UserRole, formatDateEn } from '../types';
import { dbService } from '../dbService';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell, PieChart, Pie, Legend } from 'recharts';

interface ManagerPageProps { user: User; }

const ManagerPage: React.FC<ManagerPageProps> = ({ user }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [reps, setReps] = useState<User[]>([]);
  const [drivers, setDrivers] = useState<User[]>([]);
  const [managers, setManagers] = useState<User[]>([]);
  const [activeTab, setActiveTab] = useState<'stats' | 'analytics' | 'tracking' | 'users' | 'settings'>('stats');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: 'createdAt', direction: 'desc' });
  const [settings, setSettings] = useState(dbService.getSettings());
  
  const [analyticsFilter, setAnalyticsFilter] = useState<'day' | 'week' | 'month' | 'custom'>('week');

  useEffect(() => {
    const load = () => {
        setOrders(dbService.getOrders());
        setReps(dbService.getReps());
        setDrivers(dbService.getDrivers());
        setManagers(dbService.getManagers());
        setSettings(dbService.getSettings());
    };
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, []);

  const sortedAndFilteredOrders = useMemo(() => {
    let filtered = orders.filter(o => {
        const q = toEnglishDigits(searchQuery).toLowerCase();
        const matchesSearch = o.customerName.toLowerCase().includes(q) || o.address.toLowerCase().includes(q) || o.phone.includes(q);
        
        let matchesDate = true;
        if (dateRange.start || dateRange.end) {
          const oDate = new Date(o.createdAt).toLocaleDateString('en-CA');
          if (dateRange.start && oDate < dateRange.start) matchesDate = false;
          if (dateRange.end && oDate > dateRange.end) matchesDate = false;
        }
        return matchesSearch && matchesDate;
    });

    return filtered.sort((a, b) => {
      let valA: any = '';
      let valB: any = '';
      
      if (sortConfig.key === 'address') {
          valA = a.address.toLowerCase();
          valB = b.address.toLowerCase();
      } else if (sortConfig.key === 'brand') {
          valA = a.brand;
          valB = b.brand;
      } else if (sortConfig.key === 'staff') {
          valA = (a.representativeName + a.driverName).toLowerCase();
          valB = (b.representativeName + b.driverName).toLowerCase();
      } else if (sortConfig.key === 'status') {
          valA = a.status;
          valB = b.status;
      } else {
          valA = a[sortConfig.key as keyof Order] || 0;
          valB = b[sortConfig.key as keyof Order] || 0;
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [orders, searchQuery, dateRange, sortConfig]);

  const analytics = useMemo(() => {
    const now = new Date();
    let filterStart = new Date(0).getTime();
    if (analyticsFilter === 'day') filterStart = new Date(now.setHours(0,0,0,0)).getTime();
    else if (analyticsFilter === 'week') filterStart = new Date(now.setDate(now.getDate() - now.getDay())).setHours(0,0,0,0);
    else if (analyticsFilter === 'month') filterStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const filtered = analyticsFilter === 'custom' ? sortedAndFilteredOrders : orders.filter(o => o.createdAt >= filterStart);

    // 1. التوزيع حسب المناطق
    const regions: Record<string, number> = {};
    filtered.forEach(o => {
        const reg = o.address.split(' ').slice(0, 2).join(' ') || 'أخرى';
        regions[reg] = (regions[reg] || 0) + 1;
    });
    const regionData = Object.entries(regions).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);

    // 2. إحصائيات الموظفين
    const staffStats = [...reps, ...drivers].map(u => {
        const added = orders.filter(o => o.representativeId === u.id).length;
        const received = orders.filter(o => o.driverId === u.id && o.status === OrderStatus.RECEIVED).length;
        
        // حساب متوسط زمن الإنجاز بالساعات
        const finishedOrders = orders.filter(o => o.driverId === u.id && o.receptionDate);
        let avgTime = 0;
        if (finishedOrders.length > 0) {
            const sum = finishedOrders.reduce((acc, o) => acc + (o.receptionDate! - o.createdAt), 0);
            avgTime = Math.round(sum / finishedOrders.length / (1000 * 60 * 60));
        }

        return { name: u.name, added, received, avgTime, role: u.role };
    }).sort((a, b) => (b.added + b.received) - (a.added + a.received));

    // 3. كيرفات أيام الأسبوع
    const daysMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weeklyAdded = daysMap.map(day => ({ day, count: 0 }));
    const weeklyReceived = daysMap.map(day => ({ day, count: 0 }));
    filtered.forEach(o => weeklyAdded[new Date(o.createdAt).getDay()].count++);
    filtered.filter(o => o.receptionDate).forEach(o => weeklyReceived[new Date(o.receptionDate!).getDay()].count++);

    // 4. نسبة الإنجاز
    const c = {
        received: filtered.filter(o => o.status === OrderStatus.RECEIVED).length,
        rejected: filtered.filter(o => o.status === OrderStatus.REJECTED).length,
        postponed: filtered.filter(o => o.status === OrderStatus.POSTPONED).length,
        pending: filtered.filter(o => o.status === OrderStatus.PENDING).length
    };
    const statusPie = [
        { name: 'مستلم', value: c.received, color: '#10B981' },
        { name: 'مرفوض', value: c.rejected, color: '#ef4444' },
        { name: 'تأجيل', value: c.postponed, color: '#eab308' },
        { name: 'قيد الانتظار', value: c.pending, color: '#94a3b8' }
    ];

    return { regionData, staffStats, weeklyAdded, weeklyReceived, statusPie };
  }, [orders, sortedAndFilteredOrders, analyticsFilter, reps, drivers]);

  const getStatusCount = (history: any[], status: OrderStatus) => history?.filter(h => h.status === status).length || 0;

  return (
    <div className="space-y-4 pb-12">
      <div className="flex bg-white p-1 rounded-2xl shadow-sm gap-1 overflow-x-auto scrollbar-hide sticky top-0 z-40 border border-gray-100">
          {[
              {id:'stats', label:'الجداول', i:'📋'},
              {id:'analytics', label:'التحليلات', i:'📈'},
              {id:'tracking', label:'التتبع', i:'📍'},
              {id:'users', label:'الموظفين', i:'👥'},
              {id:'settings', label:'الإعدادات', i:'⚙️'}
          ].map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id as any)} className={`flex-1 py-2 rounded-xl text-[10px] font-black transition-all whitespace-nowrap px-4 ${activeTab === t.id ? 'bg-blue-800 text-white shadow-md' : 'text-gray-400'}`}>
                  {t.i} {t.label}
              </button>
          ))}
      </div>

      {activeTab === 'stats' && (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="p-3 rounded-xl border-none shadow-sm text-xs focus:ring-2 focus:ring-blue-500" placeholder="بحث بالاسم / الهاتف / المنطقة..." />
                <div className="flex gap-1">
                    <input type="date" value={dateRange.start} onChange={e => setDateRange({...dateRange, start: e.target.value})} className="flex-1 p-2 text-[8px] rounded-xl border-none shadow-sm font-bold" />
                    <input type="date" value={dateRange.end} onChange={e => setDateRange({...dateRange, end: e.target.value})} className="flex-1 p-2 text-[8px] rounded-xl border-none shadow-sm font-bold" />
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
                <div className="overflow-x-auto">
                    <table className="w-full text-right text-[8px] min-w-[900px]">
                        <thead className="bg-gray-100 text-gray-600 font-bold border-b">
                            <tr>
                                <th className="p-3 cursor-pointer hover:bg-gray-200" onClick={() => setSortConfig({key:'address', direction: sortConfig.direction==='asc'?'desc':'asc'})}>📍 العنوان / الزبون / الهاتف</th>
                                <th className="p-3 cursor-pointer hover:bg-gray-200" onClick={() => setSortConfig({key:'brand', direction: sortConfig.direction==='asc'?'desc':'asc'})}>🏢 الشركة</th>
                                <th className="p-3 cursor-pointer hover:bg-gray-200" onClick={() => setSortConfig({key:'status', direction: sortConfig.direction==='asc'?'desc':'asc'})}>✅ الحالة النهائية</th>
                                <th className="p-3 cursor-pointer hover:bg-gray-200" onClick={() => setSortConfig({key:'staff', direction: sortConfig.direction==='asc'?'desc':'asc'})}>👥 الموظفين (م/س)</th>
                                <th className="p-3">📜 سجل الإجراءات والمواعيد</th>
                                <th className="p-3">🧺 سجاد / بطانية</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedAndFilteredOrders.map(o => (
                                <tr key={o.id} className="border-t border-gray-50 hover:bg-blue-50/30 transition-colors">
                                    <td className="p-3">
                                        <p className="font-black text-[10px] text-blue-900">{o.address}</p>
                                        <p className="text-[9px] font-bold text-gray-700">{o.customerName}</p>
                                        <p className="text-gray-400 font-black tracking-widest">{o.phone}</p>
                                    </td>
                                    <td className="p-3">
                                        <span className={`px-2 py-1 rounded text-[9px] font-black ${o.brand === 'بداعة' ? 'bg-orange-50 text-orange-600 border border-orange-100' : 'bg-blue-50 text-blue-600 border border-blue-100'}`}>{o.brand}</span>
                                    </td>
                                    <td className="p-3">
                                        <span className="font-black px-2 py-0.5 rounded-full text-[8px]" style={{backgroundColor: STATUS_COLORS[o.status]+'20', color: STATUS_COLORS[o.status]}}>{o.status}</span>
                                    </td>
                                    <td className="p-3 font-bold">
                                        <p className="text-blue-900">م: {o.representativeName}</p>
                                        <p className="text-orange-600">س: {o.driverName || '---'}</p>
                                    </td>
                                    <td className="p-3">
                                        <div className="space-y-1">
                                            <p className="text-[7px] text-gray-400 font-bold">إضافة: {formatDateEn(o.createdAt)}</p>
                                            {o.statusHistory?.slice(-3).map((h, i) => (
                                                <p key={i} className="text-[7px] font-bold" style={{color: STATUS_COLORS[h.status]}}>{h.status} - {new Date(h.timestamp).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'})}</p>
                                            ))}
                                        </div>
                                    </td>
                                    <td className="p-3 text-center">
                                        <div className="flex flex-col items-center">
                                            <span className="text-blue-700 font-black">🧺 {o.carpetCount}</span>
                                            <span className="text-purple-600 font-bold">🛋️ {o.blanketCount || 0}</span>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
      )}

      {activeTab === 'analytics' && (
          <div className="space-y-6 animate-fadeIn pb-10">
              <div className="flex bg-white p-2 rounded-2xl shadow-sm gap-2">
                {['day', 'week', 'month', 'custom'].map(f => (
                  <button key={f} onClick={() => setAnalyticsFilter(f as any)} className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${analyticsFilter === f ? 'bg-blue-800 text-white shadow-md' : 'bg-gray-50 text-gray-400'}`}>
                    {f === 'day' ? 'اليوم' : f === 'week' ? 'الأسبوع' : f === 'month' ? 'الشهر' : 'مخصص'}
                  </button>
                ))}
              </div>

              {/* إنجازات الموظفين */}
              <div className="bg-white p-5 rounded-3xl border shadow-sm border-gray-100">
                  <h3 className="text-xs font-black text-blue-900 mb-4 border-b pb-2 uppercase tracking-widest">إنجازات الكادر (فردي وكلي)</h3>
                  <div className="space-y-3">
                    {analytics.staffStats.map(s => (
                        <div key={s.name} className="flex items-center justify-between p-3 bg-gray-50 rounded-2xl border border-gray-100">
                            <div>
                                <p className="text-[11px] font-black text-blue-900">{s.name}</p>
                                <p className="text-[7px] text-gray-400 font-bold uppercase">{s.role}</p>
                            </div>
                            <div className="flex gap-4 text-center">
                                <div><p className="text-[8px] text-blue-400">مضافة</p><p className="text-sm font-black text-blue-800">{s.added}</p></div>
                                <div><p className="text-[8px] text-green-400">مستلمة</p><p className="text-sm font-black text-green-800">{s.received}</p></div>
                                <div><p className="text-[8px] text-orange-400">ساعة/طلب</p><p className="text-sm font-black text-orange-800">{s.avgTime}h</p></div>
                            </div>
                        </div>
                    ))}
                  </div>
              </div>

              {/* كيرفات أيام الأسبوع */}
              <div className="bg-white p-5 rounded-3xl border shadow-sm border-gray-100">
                  <h3 className="text-xs font-black text-blue-900 mb-4 border-b pb-2 uppercase tracking-widest">مخطط التسجيل والاستلام الأسبوعي</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.weeklyAdded}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="day" fontSize={9} fontStyle="bold" />
                        <YAxis fontSize={9} />
                        <Tooltip contentStyle={{borderRadius:'12px', border:'none', boxShadow:'0 10px 15px -3px rgb(0 0 0 / 0.1)'}} />
                        <Area type="monotone" dataKey="count" name="مضافة" stroke="#1e3a8a" fill="#1e3a8a33" />
                        <Area type="monotone" data={analytics.weeklyReceived} dataKey="count" name="مستلمة" stroke="#10b981" fill="#10b98133" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-5 rounded-3xl border shadow-sm border-gray-100">
                      <h3 className="text-[10px] font-black text-blue-900 mb-4 border-b pb-2 uppercase">نسبة الإنجاز</h3>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={analytics.statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={5}>
                              {analytics.statusPie.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                            </Pie>
                            <Tooltip />
                            <Legend wrapperStyle={{fontSize:'8px', fontWeight:'bold'}} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                  </div>
                  <div className="bg-white p-5 rounded-3xl border shadow-sm border-gray-100">
                      <h3 className="text-[10px] font-black text-blue-900 mb-4 border-b pb-2 uppercase">أعلى 10 مناطق</h3>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analytics.regionData} layout="vertical">
                            <XAxis type="number" hide />
                            <YAxis dataKey="name" type="category" width={70} fontSize={8} fontWeight="bold" />
                            <Tooltip />
                            <Bar dataKey="value" fill="#1e3a8a" radius={[0, 4, 4, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {activeTab === 'tracking' && (
        <div className="space-y-4 pb-10">
          <div className="bg-white p-5 rounded-3xl border shadow-sm border-gray-100">
            <h3 className="text-xs font-black text-blue-900 mb-6 border-b pb-2 flex items-center gap-2">📍 تتبع المسارات الحية للموظفين <span className="bg-green-100 text-green-600 text-[8px] px-2 py-0.5 rounded-full">Live</span></h3>
            
            {/* تمثيل رسومي مبسط للمسارات (Map Visualization) */}
            <div className="relative w-full aspect-video bg-blue-50/50 rounded-2xl border-2 border-dashed border-blue-100 mb-6 overflow-hidden flex items-center justify-center">
                <p className="text-[9px] text-blue-400 font-bold z-10 italic">تخيل للموقع الجغرافي (Grid View)</p>
                <div className="absolute inset-0 grid grid-cols-10 grid-rows-10 opacity-20">
                    {Array.from({length:100}).map((_,i) => <div key={i} className="border border-blue-200" />)}
                </div>
                {Object.values(dbService.getActiveUsers()).map((u, ui) => {
                    const activity = dbService.getActiveUsers()[u.id];
                    const isOnline = activity?.isOnline && (Date.now() - (activity?.lastActive || 0) < 60000);
                    if (!u.currentLocation) return null;
                    return (
                        <div key={u.id} className="absolute transition-all duration-1000 group cursor-help" 
                            style={{
                                left: `${50 + (u.currentLocation.lng - 43.12) * 500}%`,
                                top: `${50 - (u.currentLocation.lat - 36.34) * 500}%`
                            }}>
                            <div className={`w-3 h-3 rounded-full shadow-lg ${isOnline ? 'bg-green-500 animate-bounce' : 'bg-gray-400'} border-2 border-white`}></div>
                            <span className="absolute -bottom-4 right-0 text-[7px] font-black bg-white px-1.5 rounded shadow whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">{u.name}</span>
                        </div>
                    );
                })}
            </div>

            <div className="space-y-3">
              {Object.values(dbService.getActiveUsers()).map(u => (
                <div key={u.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                        <p className="text-[11px] font-black text-blue-900">{u.name}</p>
                        <p className="text-[7px] text-gray-400 font-bold uppercase">{u.role}</p>
                    </div>
                    <span className={`text-[8px] font-bold px-2 py-1 rounded-full ${Date.now() - (u.lastActive || 0) < 60000 ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
                      آخر نشاط: {new Date(u.lastActive || 0).toLocaleTimeString('en-GB')}
                    </span>
                  </div>
                  {u.currentLocation ? (
                    <div className="space-y-3">
                      <p className="text-[8px] text-blue-600 font-bold flex items-center gap-1">📍 إحداثيات: {u.currentLocation.lat.toFixed(5)}, {u.currentLocation.lng.toFixed(5)}</p>
                      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide py-1">
                        {u.locationHistory?.slice(-15).reverse().map((loc, i) => (
                          <div key={i} className="min-w-[85px] p-2 bg-white rounded-xl border border-gray-100 text-[7px] text-center shadow-sm">
                            <p className="font-black text-blue-900">{new Date(loc.timestamp).toLocaleTimeString('en-US', {hour12:false, hour:'2-digit', minute:'2-digit', second:'2-digit'})}</p>
                            <p className="text-gray-400 text-[6px] mt-0.5">{loc.lat.toFixed(4)},{loc.lng.toFixed(4)}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[9px] text-red-400 font-bold italic text-center py-2 bg-red-50 rounded-lg">الموقع غير متاح (الرجاء تفعيل GPS)</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
          <div className="space-y-5 pb-8 animate-fadeIn">
              <div className="bg-white p-6 rounded-3xl border shadow-sm border-blue-100 space-y-4">
                  <h3 className="text-sm font-black text-blue-900 flex items-center gap-2">👤 إضافة موظف جديد</h3>
                  <form onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.target as any;
                      const brands: any[] = [];
                      if (form.badaa.checked) brands.push('بداعة');
                      if (form.mahf.checked) brands.push('محفوغة');
                      
                      const newUser: User = { 
                        id: Math.random().toString(36).substr(2, 6), 
                        name: form.uname.value, 
                        code: toEnglishDigits(form.ucode.value), 
                        role: form.urole.value as UserRole, 
                        allowedBrands: brands.length > 0 ? brands : ['بداعة', 'محفوغة']
                      };
                      if (newUser.role === UserRole.REP) dbService.saveReps([...reps, newUser]);
                      else if (newUser.role === UserRole.DRIVER) dbService.saveDrivers([...drivers, newUser]);
                      else dbService.saveManagers([...managers, newUser]);
                      form.reset();
                  }} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input name="uname" type="text" placeholder="الاسم الكامل" className="p-3 text-xs bg-gray-50 border rounded-xl font-bold focus:ring-2 focus:ring-blue-500" required />
                        <input name="ucode" type="text" placeholder="كود الدخول" className="p-3 text-xs bg-gray-50 border rounded-xl font-black text-center" required />
                        <select name="urole" className="p-3 text-xs bg-gray-50 border rounded-xl font-bold">
                          <option value={UserRole.REP}>مندوب</option>
                          <option value={UserRole.DRIVER}>سائق</option>
                          <option value={UserRole.MANAGER}>مدير مساعد</option>
                        </select>
                      </div>
                      <div className="p-3 bg-gray-50 rounded-xl flex items-center justify-between border border-gray-100">
                        <span className="text-[10px] font-black text-gray-500">العلامات المسموحة:</span>
                        <div className="flex gap-4">
                            <label className="flex items-center gap-2 text-[10px] font-black text-orange-600"><input name="badaa" type="checkbox" defaultChecked /> بداعة</label>
                            <label className="flex items-center gap-2 text-[10px] font-black text-blue-600"><input name="mahf" type="checkbox" defaultChecked /> محفوغة</label>
                        </div>
                      </div>
                      <button type="submit" className="w-full bg-blue-800 text-white py-3 rounded-xl font-black text-xs shadow-lg active:scale-95 transition-all">تثبيت بيانات الموظف</button>
                  </form>
              </div>
              
              <div className="space-y-6">
                  {[{l:'الإدارة', d:managers, c:'bg-red-50', r:UserRole.MANAGER, s:dbService.saveManagers}, 
                    {l:'المناديب', d:reps, c:'bg-blue-50', r:UserRole.REP, s:dbService.saveReps}, 
                    {l:'السائقين', d:drivers, c:'bg-orange-50', r:UserRole.DRIVER, s:dbService.saveDrivers}
                  ].map(g => (
                      <div key={g.l} className={`${g.c} p-5 rounded-3xl border border-gray-100`}>
                          <p className="text-[10px] font-black mb-4 text-gray-500 uppercase tracking-widest">{g.l} ({g.d.length})</p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {g.d.map((u, i) => (
                                  <div key={u.id} className="bg-white p-4 rounded-2xl flex flex-col gap-3 border border-gray-100 shadow-sm">
                                      <div className="flex gap-3 items-center">
                                        <div className="flex-1">
                                          <p className="text-[11px] font-black text-gray-800">{u.name}</p>
                                          <p className="text-[8px] text-gray-400 font-bold uppercase">{u.role}</p>
                                        </div>
                                        <div className="text-center bg-gray-50 px-3 py-1 rounded-xl border border-gray-100">
                                            <p className="text-[7px] text-gray-400 font-bold">كود</p>
                                            <p className="text-[10px] font-black text-blue-800">{u.code}</p>
                                        </div>
                                        <button onClick={() => { if(confirm(`هل تريد حذف ${u.name} نهائياً؟`)) g.s(g.d.filter(x => x.id !== u.id)); }} className="text-red-400 hover:text-red-600 p-2 transition-colors">🗑️</button>
                                      </div>
                                      <div className="flex gap-2 border-t pt-2 mt-1">
                                          {(u.allowedBrands || ['بداعة', 'محفوغة']).map(b => (
                                              <span key={b} className={`text-[7px] px-2 py-0.5 rounded-full font-black border ${b === 'بداعة' ? 'bg-orange-50 text-orange-600 border-orange-100' : 'bg-blue-50 text-blue-600 border-blue-100'}`}>{b}</span>
                                          ))}
                                      </div>
                                  </div>
                              ))}
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      )}

      {activeTab === 'settings' && (
        <div className="bg-white p-8 rounded-3xl shadow-sm space-y-8 border border-gray-100 animate-fadeIn">
            <h3 className="text-sm font-black text-blue-900 border-b pb-4 uppercase tracking-wider flex items-center gap-2">⚙️ إعدادات النظام</h3>
            
            <div className="flex items-center justify-between p-5 bg-blue-50/50 rounded-2xl border border-blue-100">
              <div className="grow">
                <p className="text-xs font-black text-blue-900">إحصائيات المندوب</p>
                <p className="text-[9px] text-blue-400 font-bold mt-1">عرض الأداء المالي والعدد للمندوب في صفحته</p>
              </div>
              <button onClick={() => dbService.setRepStatsVisibility(!settings.repStatsVisible)} className={`w-14 h-7 rounded-full transition-all flex items-center px-1 shadow-inner ${settings.repStatsVisible ? 'bg-green-500' : 'bg-gray-300'}`}>
                <div className={`w-5 h-5 bg-white rounded-full transition-all shadow-md ${settings.repStatsVisible ? 'translate-x-7' : 'translate-x-0'}`} />
              </button>
            </div>

            <div className="flex items-center justify-between p-5 bg-orange-50/50 rounded-2xl border border-orange-100">
              <div className="grow">
                <p className="text-xs font-black text-orange-900">تعاون السائقين</p>
                <p className="text-[9px] text-orange-400 font-bold mt-1">عرض جميع الطلبات الميدانية لجميع السائقين</p>
              </div>
              <button onClick={() => dbService.saveSettings({ ...settings, showAllDriversOrders: !settings.showAllDriversOrders })} className={`w-14 h-7 rounded-full transition-all flex items-center px-1 shadow-inner ${settings.showAllDriversOrders ? 'bg-orange-500' : 'bg-gray-300'}`}>
                <div className={`w-5 h-5 bg-white rounded-full transition-all shadow-md ${settings.showAllDriversOrders ? 'translate-x-7' : 'translate-x-0'}`} />
              </button>
            </div>
            
            <div className="p-5 bg-gray-50 rounded-3xl border border-gray-100 space-y-3">
              <p className="text-[10px] font-black text-gray-600 uppercase">دليل فني سريع</p>
              <p className="text-[9px] text-gray-400 font-bold leading-relaxed">• التتبع الجغرافي يتم تحديثه كل 30 ثانية لكل موظف نشط.<br/>• البيانات تُحفظ محلياً وتتم المزامنة تلقائياً عند استقرار الشبكة.<br/>• يمكن تعديل صلاحيات "العلامة التجارية" من قائمة الموظفين.</p>
            </div>
        </div>
      )}
    </div>
  );
};

export default ManagerPage;
