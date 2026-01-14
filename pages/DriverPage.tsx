
import React, { useState, useEffect, useMemo } from 'react';
import { User, Order, OrderStatus, STATUS_COLORS, toEnglishDigits, formatDateEn, getDaysSince } from '../types';
import { dbService } from '../dbService';

interface DriverPageProps { user: User; }

const DriverPage: React.FC<DriverPageProps> = ({ user }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [receiptNo, setReceiptNo] = useState('');
  const [carpetCount, setCarpetCount] = useState<number>(0);
  const [blanketCount, setBlanketCount] = useState<string>('');
  const [driverNote, setDriverNote] = useState('');
  const [showFinished, setShowFinished] = useState(false);
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'priority' | 'assigned' | 'address' | 'date'>('priority');
  const [settings, setSettings] = useState(dbService.getSettings());

  useEffect(() => {
    const load = () => {
      setOrders(dbService.getOrders());
      setSettings(dbService.getSettings());
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  const { activeOrders, finishedOrders } = useMemo(() => {
    const q = toEnglishDigits(searchQuery).toLowerCase();
    let filtered = orders.filter(o => 
      o.customerName.toLowerCase().includes(q) || 
      o.address.toLowerCase().includes(q) || 
      o.phone.includes(q)
    );

    let active = filtered.filter(o => o.status !== OrderStatus.RECEIVED && o.status !== OrderStatus.REJECTED);
    
    if (!settings.showAllDriversOrders) {
      active = active.filter(o => !o.assignedDriverId || o.assignedDriverId === user.id);
    }
    
    if (sortBy === 'assigned') active.sort((a, b) => (a.assignedDriverName || '').localeCompare(b.assignedDriverName || ''));
    else if (sortBy === 'address') active.sort((a, b) => a.address.localeCompare(b.address));
    else if (sortBy === 'date') active.sort((a, b) => b.createdAt - a.createdAt);
    else active.sort((a, b) => a.priority - b.priority);

    return { activeOrders: active, finishedOrders: filtered.filter(o => o.status === OrderStatus.RECEIVED || o.status === OrderStatus.REJECTED) };
  }, [orders, searchQuery, sortBy, settings.showAllDriversOrders, user.id]);

  const onDragStart = (id: string) => setDraggedOrderId(id);
  const onDragOver = (e: React.DragEvent) => e.preventDefault();
  const onDrop = (targetId: string) => {
    if (!draggedOrderId || draggedOrderId === targetId) return;
    const items = [...activeOrders];
    const dragIdx = items.findIndex(i => i.id === draggedOrderId);
    const targetIdx = items.findIndex(i => i.id === targetId);
    const [draggedItem] = items.splice(dragIdx, 1);
    items.splice(targetIdx, 0, draggedItem);
    const updated = items.map((item, idx) => ({ ...item, priority: idx }));
    const allOrders = orders.map(o => updated.find(u => u.id === o.id) || o);
    dbService.saveAllOrders(allOrders);
    setDraggedOrderId(null);
  };

  const updateStatus = (order: Order, newStatus: OrderStatus) => {
    if (newStatus === OrderStatus.RECEIVED) {
      if (!receiptNo || !/^\d+$/.test(receiptNo)) { alert('يرجى كتابة رقم الوصل (أرقام فقط)'); return; }
      if (carpetCount <= 0) { alert('يجب تحديد عدد السجاد المستلم'); return; }
    }

    const now = Date.now();
    const updated: Order = {
        ...order,
        status: newStatus,
        statusHistory: [...(order.statusHistory || []), { status: newStatus, timestamp: now, note: driverNote }],
        receiptNumber: newStatus === OrderStatus.RECEIVED ? toEnglishDigits(receiptNo) : order.receiptNumber,
        carpetCount: newStatus === OrderStatus.RECEIVED ? carpetCount : order.carpetCount,
        blanketCount: newStatus === OrderStatus.RECEIVED ? (blanketCount ? parseInt(toEnglishDigits(blanketCount)) : 0) : order.blanketCount,
        driverNotes: driverNote || order.driverNotes,
        receptionDate: newStatus === OrderStatus.RECEIVED ? now : order.receptionDate,
        driverId: user.id,
        driverName: user.name,
        updatedAt: now, synced: false
    };
    dbService.saveOrder(updated);
    setSelectedOrder(null); setReceiptNo(''); setCarpetCount(0); setBlanketCount(''); setDriverNote('');
  };

  const getStatusCount = (history: any[], status: OrderStatus) => history?.filter(h => h.status === status).length || 0;

  return (
    <div className="space-y-3 pb-10">
      <div className="bg-blue-900 p-3 rounded-xl flex justify-between items-center text-white shadow-xl">
        <div className="text-right">
            <p className="text-[10px] font-bold">{user.name} - المهام 🧺</p>
            <p className="text-[8px] opacity-60">الألوان توضح حالة الإجراءات الأخيرة</p>
        </div>
        <p className="text-xl font-black">{activeOrders.length}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="p-2.5 rounded-xl text-xs bg-white border-none shadow-sm" placeholder="بحث..." />
        <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="p-2.5 rounded-xl text-[10px] bg-white border-none shadow-sm font-bold">
            <option value="priority">الترتيب اليدوي</option>
            <option value="assigned">السائق المتوقع</option>
            <option value="address">العنوان</option>
            <option value="date">تاريخ الإضافة</option>
        </select>
      </div>
      
      <div className="space-y-2">
        {activeOrders.map((o) => {
          const days = getDaysSince(o.createdAt);
          const busy = getStatusCount(o.statusHistory, OrderStatus.BUSY);
          const noAns = getStatusCount(o.statusHistory, OrderStatus.NO_ANSWER);
          const post = getStatusCount(o.statusHistory, OrderStatus.POSTPONED);
          const wrong = getStatusCount(o.statusHistory, OrderStatus.WRONG_NUMBER);

          return (
            <div 
              key={o.id} draggable onDragStart={() => onDragStart(o.id)} onDragOver={onDragOver} onDrop={() => onDrop(o.id)}
              className={`bg-white p-2 rounded-xl shadow-sm border-r-8 cursor-move transition-all ${draggedOrderId === o.id ? 'opacity-30' : ''}`}
              style={{borderColor: STATUS_COLORS[o.status]}}
            >
                <div className="flex justify-between items-start gap-2">
                    <div className="flex-grow">
                        <div className="flex items-center gap-1 mb-0.5">
                            <span className="text-gray-300 text-[10px]">⠿</span>
                            <p className="text-[11px] text-blue-900 font-black truncate max-w-[150px]">📍 {o.address}</p>
                            <span className={`text-[7px] px-1 rounded-full font-bold whitespace-nowrap ${days > 3 ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-400'}`}>{days} يوم</span>
                        </div>
                        <h4 className="font-bold text-[10px] text-gray-700 mb-0.5">{o.customerName}</h4>
                        <div className="flex items-center gap-2">
                            <a href={`tel:${o.phone}`} className="flex items-center gap-1 bg-green-50 text-green-700 px-2 py-0.5 rounded-lg text-[9px] font-black border border-green-200">📞 {o.phone}</a>
                            <span className={`text-[8px] font-black px-1.5 py-0.5 rounded ${o.brand === 'بداعة' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>{o.brand}</span>
                        </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 min-w-[50px]">
                        <span className="bg-blue-800 text-white px-1.5 py-0.5 rounded text-[10px] font-black">{o.carpetCount}</span>
                        <button onClick={() => {setSelectedOrder(o); setCarpetCount(o.carpetCount); setBlanketCount(o.blanketCount?.toString() || ''); setReceiptNo(o.receiptNumber || '');}} className="bg-blue-100 text-blue-800 px-2 py-1 rounded-lg text-[9px] font-black shadow-sm active:scale-95 transition-all">إجراء</button>
                    </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-gray-50">
                    <span className="text-[7px] font-black uppercase text-gray-400">المحاولات:</span>
                    {busy > 0 && <span className="text-[7px] bg-red-100 text-red-700 px-1.5 rounded font-black">مشغول: {busy}</span>}
                    {noAns > 0 && <span className="text-[7px] bg-red-100 text-red-700 px-1.5 rounded font-black">لا رد: {noAns}</span>}
                    {post > 0 && <span className="text-[7px] bg-yellow-100 text-yellow-700 px-1.5 rounded font-black">تأجيل: {post}</span>}
                    {wrong > 0 && <span className="text-[7px] bg-gray-100 text-gray-600 px-1.5 rounded font-black">خطأ: {wrong}</span>}
                </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8">
        <button onClick={() => setShowFinished(!showFinished)} className="w-full flex justify-between items-center p-3 bg-gray-200 rounded-xl text-[10px] font-black text-gray-700 shadow-sm active:bg-gray-300">
            <span>المنتهية ({finishedOrders.length})</span>
            <span>{showFinished ? '▲' : '▼'}</span>
        </button>
        {showFinished && (
            <div className="mt-2 space-y-2 animate-fadeIn">
                {finishedOrders.map(o => (
                    <div key={o.id} className="bg-white p-2 rounded-lg border-r-4 border-gray-400 flex justify-between items-center shadow-sm opacity-80">
                        <div className="text-[8px] grow">
                            <p className="font-black">📍 {o.address} - {o.customerName}</p>
                            <p className="text-gray-500">{o.brand} | {o.status} | وصل: {o.receiptNumber}</p>
                            <p className="text-blue-600 font-bold">سجاد: {o.carpetCount} | بطانيات: {o.blanketCount || 0}</p>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[200] flex items-end sm:items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl relative">
                <div className="flex justify-between items-center border-b pb-3 mb-4">
                    <h3 className="font-black text-blue-900 text-xs">تحديث حالة الطلب</h3>
                    <div className={`px-4 py-1 rounded-lg text-lg font-black border-2 ${selectedOrder.brand === 'بداعة' ? 'border-orange-500 text-orange-600 bg-orange-50' : 'border-blue-500 text-blue-600 bg-blue-50'}`}>
                        {selectedOrder.brand}
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="bg-orange-50 p-3 rounded-xl border border-orange-100 space-y-3">
                        <div>
                            <label className="text-[10px] font-black text-orange-800 mb-1 block">رقم الوصل اليدوي (مطلوب للاستلام)</label>
                            <input type="text" inputMode="numeric" value={receiptNo} onChange={e => setReceiptNo(toEnglishDigits(e.target.value))} className="w-full p-2 border rounded-xl bg-white text-center font-black text-lg text-orange-600 focus:ring-2 focus:ring-orange-500 outline-none" placeholder="0000"/>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[9px] font-black text-gray-500 mb-1 block">عدد السجاد (إجباري)</label>
                                <input type="number" min="0" value={carpetCount} onChange={e => setCarpetCount(parseInt(e.target.value) || 0)} className="w-full p-2 border rounded-xl text-center font-black text-blue-800" />
                            </div>
                            <div>
                                <label className="text-[9px] font-black text-gray-500 mb-1 block">عدد البطانيات (اختياري)</label>
                                <input type="text" inputMode="numeric" value={blanketCount} onChange={e => setBlanketCount(toEnglishDigits(e.target.value))} className="w-full p-2 border rounded-xl text-center font-black text-purple-700" placeholder="0" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => updateStatus(selectedOrder, OrderStatus.RECEIVED)} className={`p-4 rounded-xl font-black text-sm col-span-2 shadow-lg transition-all ${(!receiptNo || carpetCount <= 0) ? 'bg-gray-300 opacity-50 cursor-not-allowed' : 'bg-green-600 text-white active:scale-95'}`}>تم الاستلام ✅</button>
                        {Object.values(OrderStatus).filter(s => s !== OrderStatus.RECEIVED && s !== OrderStatus.PENDING).map(s => (
                            <button key={s} onClick={() => updateStatus(selectedOrder, s)} className="p-2.5 rounded-xl font-bold text-[9px] border shadow-sm active:scale-95 transition-all" style={{color: STATUS_COLORS[s], borderColor: STATUS_COLORS[s] + '40', backgroundColor: STATUS_COLORS[s] + '08'}}>{s}</button>
                        ))}
                    </div>
                    
                    <div className="pt-2 border-t">
                        <textarea value={driverNote} onChange={e => setDriverNote(e.target.value)} className="w-full p-2 border rounded-xl text-[11px]" placeholder="ملاحظة التحديث..." rows={2}/>
                    </div>
                </div>
                <button onClick={() => setSelectedOrder(null)} className="w-full bg-gray-100 text-gray-500 py-3 rounded-xl font-black text-[10px] mt-4 shadow-inner">إغلاق</button>
            </div>
        </div>
      )}
    </div>
  );
};

export default DriverPage;
