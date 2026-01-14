
import React, { useState, useEffect, useMemo } from 'react';
import { User, Order, OrderStatus, toEnglishDigits, formatDateEn, STATUS_COLORS } from '../types';
import { dbService } from '../dbService';

interface RepresentativePageProps {
  user: User;
}

const RepresentativePage: React.FC<RepresentativePageProps> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<'add' | 'edit' | 'stats'>('add');
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [isStatsVisible, setIsStatsVisible] = useState(true);
  
  const allowedBrands = user.allowedBrands || ['بداعة', 'محفوغة'];

  const [formData, setFormData] = useState({
    customerName: '',
    address: '',
    phone: '',
    carpetCount: 1,
    representativeNotes: '',
    howDidYouHear: '',
    howDidYouHearOther: '',
    brand: allowedBrands[0] || 'محفوغة'
  });

  useEffect(() => {
    const load = () => {
      setOrders(dbService.getOrders());
      setIsStatsVisible(dbService.getRepStatsVisibility());
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const cleanedPhone = toEnglishDigits(formData.phone);
    
    const orderToSave: Order = editingOrder ? {
        ...editingOrder,
        ...formData,
        phone: cleanedPhone,
        updatedAt: now,
        synced: false
    } : {
        id: Math.random().toString(36).substr(2, 6).toUpperCase(),
        ...formData,
        phone: cleanedPhone,
        status: OrderStatus.PENDING,
        statusHistory: [{ status: OrderStatus.PENDING, timestamp: now }],
        representativeId: user.id,
        representativeName: user.name,
        createdAt: now,
        updatedAt: now,
        synced: false,
        priority: now
    };

    dbService.saveOrder(orderToSave);
    setFormData({ customerName: '', address: '', phone: '', carpetCount: 1, representativeNotes: '', howDidYouHear: '', howDidYouHearOther: '', brand: allowedBrands[0] || 'محفوغة' });
    setEditingOrder(null);
    setActiveTab('add');
    alert('تم الحفظ بنجاح');
  };

  const myOrders = useMemo(() => orders.filter(o => o.representativeId === user.id), [orders, user.id]);

  const filteredMyOrders = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return myOrders.filter(o => o.customerName.toLowerCase().includes(q) || o.phone.includes(q) || o.address.toLowerCase().includes(q));
  }, [myOrders, searchQuery]);

  const stats = useMemo(() => {
    const startOfDay = new Date(new Date().setHours(0,0,0,0)).getTime();
    const now = new Date();
    const startOfWeek = new Date(new Date().setDate(now.getDate() - now.getDay())).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const getPeriodStats = (since: number) => {
      const period = myOrders.filter(o => o.createdAt >= since);
      return {
        count: period.length,
        received: period.filter(o => o.status === OrderStatus.RECEIVED).length,
        rejected: period.filter(o => o.status === OrderStatus.REJECTED).length,
        pending: period.filter(o => o.status === OrderStatus.PENDING).length
      };
    };

    return {
      day: getPeriodStats(startOfDay),
      week: getPeriodStats(startOfWeek),
      month: getPeriodStats(startOfMonth)
    };
  }, [myOrders]);

  const getStatusCount = (history: any[], status: OrderStatus) => history?.filter(h => h.status === status).length || 0;

  return (
    <div className="space-y-4">
      <div className="flex bg-white p-1 rounded-xl shadow-sm border border-gray-100">
          <button onClick={() => setActiveTab('add')} className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all ${activeTab === 'add' ? 'bg-blue-800 text-white shadow-md' : 'text-gray-400'}`}>+ إضافة طلب</button>
          <button onClick={() => setActiveTab('edit')} className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all ${activeTab === 'edit' ? 'bg-blue-800 text-white shadow-md' : 'text-gray-400'}`}>🔍 بحث وتعديل</button>
          <button onClick={() => setActiveTab('stats')} className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all ${activeTab === 'stats' ? 'bg-blue-800 text-white shadow-md' : 'text-gray-400'}`}>📊 إحصائياتي</button>
      </div>

      {activeTab === 'add' || editingOrder ? (
        <form onSubmit={handleSubmit} className="bg-white p-5 rounded-3xl shadow-lg space-y-4 border border-blue-50">
          <h3 className="text-sm font-black text-blue-900 border-b pb-2 flex justify-between">
            {editingOrder ? 'تعديل البيانات' : 'طلب غسيل جديد'}
            <span className="text-[10px] text-blue-400">#{editingOrder?.id || 'NEW'}</span>
          </h3>
          
          <div className="flex gap-2 p-1 bg-gray-50 rounded-2xl">
            {allowedBrands.map(b => (
              <button key={b} type="button" onClick={() => setFormData({...formData, brand: b})} className={`flex-1 py-2 rounded-xl text-xs font-black transition-all ${formData.brand === b ? 'bg-blue-800 text-white shadow-md scale-105' : 'text-gray-400'}`}>{b}</button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3">
              <input type="text" value={formData.customerName} onChange={e => setFormData({...formData, customerName: e.target.value})} className="w-full p-3 text-xs bg-gray-50 border rounded-xl font-bold" placeholder="اسم الزبون الكامل" required />
              <input type="text" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} className="w-full p-3 text-xs bg-gray-50 border rounded-xl font-bold" placeholder="العنوان / الحي / نقطة دالة" required />
          </div>
          
          <div className="flex gap-2">
            <input 
              type="tel" 
              value={formData.phone} 
              onChange={e => setFormData({...formData, phone: toEnglishDigits(e.target.value)})} 
              className="flex-[3] p-4 text-xl bg-gray-50 border rounded-2xl font-black text-center text-blue-900 focus:ring-2 focus:ring-blue-500 outline-none" 
              placeholder="0770..." 
              required 
            />
            <div className="flex-1">
                <p className="text-[9px] text-gray-400 text-center font-bold mb-1">عدد السجاد</p>
                <input type="number" min="1" value={formData.carpetCount} onChange={e => setFormData({...formData, carpetCount: parseInt(e.target.value)})} className="w-full p-3 text-xs bg-gray-50 border rounded-xl text-center font-black" />
            </div>
          </div>

          <textarea value={formData.representativeNotes} onChange={e => setFormData({...formData, representativeNotes: e.target.value})} className="w-full p-3 text-xs bg-gray-50 border rounded-xl" placeholder="ملاحظات إضافية للمندوب..." rows={2}/>
          
          <button type="submit" className="w-full bg-blue-800 text-white py-4 rounded-2xl font-black text-sm shadow-xl active:scale-95 transition-all">
            {editingOrder ? 'تحديث البيانات' : 'تثبيت الطلب الآن'}
          </button>
          {editingOrder && <button type="button" onClick={() => {setEditingOrder(null); setActiveTab('edit');}} className="w-full text-gray-400 py-2 text-[10px] font-bold">إلغاء التعديل</button>}
        </form>
      ) : activeTab === 'edit' ? (
        <div className="space-y-3">
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full p-4 rounded-2xl border-none shadow-sm text-xs focus:ring-2 focus:ring-blue-500" placeholder="بحث بالاسم أو الهاتف أو الحي..." />
            <div className="space-y-3">
                {filteredMyOrders.map(o => {
                    const busy = getStatusCount(o.statusHistory, OrderStatus.BUSY);
                    const noAns = getStatusCount(o.statusHistory, OrderStatus.NO_ANSWER);
                    const post = getStatusCount(o.statusHistory, OrderStatus.POSTPONED);
                    return (
                        <div key={o.id} className="bg-white p-4 rounded-2xl flex flex-col shadow-sm border-r-8" style={{borderColor: STATUS_COLORS[o.status]}}>
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="text-[10px] font-black text-blue-800 mb-1">{o.brand}</p>
                                <p className="text-xs font-black text-gray-900">{o.customerName}</p>
                                <p className="text-[10px] text-gray-500 font-bold">📍 {o.address}</p>
                                <p className="text-[10px] text-blue-600 font-black mt-1">📞 {o.phone}</p>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <span className="text-[8px] font-bold text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{formatDateEn(o.createdAt)}</span>
                                <button onClick={() => {setEditingOrder(o); setFormData({customerName: o.customerName, address: o.address, phone: o.phone, carpetCount: o.carpetCount, representativeNotes: o.representativeNotes||'', howDidYouHear: o.howDidYouHear||'', howDidYouHearOther: o.howDidYouHearOther||'', brand: o.brand});}} className="bg-orange-50 text-orange-600 px-3 py-1.5 rounded-xl text-[10px] font-black border border-orange-100 shadow-sm active:scale-90 transition-all">تعديل</button>
                              </div>
                            </div>
                            <div className="mt-3 pt-3 border-t border-gray-50 flex flex-wrap gap-2">
                                <span className={`text-[8px] font-black px-2 py-0.5 rounded-full`} style={{backgroundColor: STATUS_COLORS[o.status]+'20', color: STATUS_COLORS[o.status]}}>{o.status}</span>
                                {busy > 0 && <span className="text-[8px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-bold">مشغول: {busy}</span>}
                                {noAns > 0 && <span className="text-[8px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-bold">لا رد: {noAns}</span>}
                                {post > 0 && <span className="text-[8px] bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded-full font-bold">تأجيل: {post}</span>}
                            </div>
                            {o.statusHistory?.length > 1 && (
                                <div className="mt-2 text-[7px] text-gray-400 space-y-0.5 font-bold italic">
                                    آخر تحديث: {formatDateEn(o.updatedAt)}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
      ) : (
        <div className="space-y-4">
            {isStatsVisible ? (
                <div className="space-y-3">
                    {['يومي', 'أسبوعي', 'شهري'].map((label, idx) => {
                        const period = idx === 0 ? stats.day : idx === 1 ? stats.week : stats.month;
                        return (
                            <div key={label} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
                                <h3 className="text-xs font-black text-blue-900 border-b pb-2 mb-4">أداءك الـ {label}</h3>
                                <div className="grid grid-cols-4 gap-2 text-center">
                                    <div className="p-2 bg-gray-50 rounded-2xl"><p className="text-[8px] text-gray-400 font-bold">الكل</p><p className="text-xl font-black text-gray-900">{period.count}</p></div>
                                    <div className="p-2 bg-green-50 rounded-2xl"><p className="text-[8px] text-green-500 font-bold">استلام</p><p className="text-xl font-black text-green-600">{period.received}</p></div>
                                    <div className="p-2 bg-red-50 rounded-2xl"><p className="text-[8px] text-red-400 font-bold">مرفوض</p><p className="text-xl font-black text-red-600">{period.rejected}</p></div>
                                    <div className="p-2 bg-orange-50 rounded-2xl"><p className="text-[8px] text-orange-400 font-bold">معلق</p><p className="text-xl font-black text-orange-600">{period.pending}</p></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="bg-gray-100 p-12 rounded-3xl text-center text-gray-400 text-xs italic font-bold">إحصائيات الأداء مخفية بأمر المدير</div>
            )}
        </div>
      )}
    </div>
  );
};

export default RepresentativePage;
