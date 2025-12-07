import React, { useState, useEffect, useMemo } from 'react';
import { 
  Download, Trophy, Scissors, Package, Calculator, 
  LayoutGrid, Settings, Calendar, 
  ChevronLeft, ChevronRight, X, Delete, CheckCircle2, 
  Trash2, History, Store, UserPlus, Pencil, Save
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// --- 設定 ---
const STORAGE_KEY = 'ipad_salon_type_shrink_v23';

export default function App() {
  // --- State ---
  const [transactions, setTransactions] = useState([]);
  const [stylists, setStylists] = useState([]); 
  const [shopInfo, setShopInfo] = useState({
    name: 'Initial Hair Salon',
    address: 'Vancouver, BC',
    phone: ''
  });
  
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState('pos'); 
  const [showSettings, setShowSettings] = useState(false);
  const [isAddingFirst, setIsAddingFirst] = useState(false);
  
  // 收銀台 State
  const [selectedStylistId, setSelectedStylistId] = useState('');
  const [amount, setAmount] = useState('');
  const [taxType, setTaxType] = useState<'service' | 'product'>('service'); 

  // 編輯模式 State
  const [editingTx, setEditingTx] = useState(null); 

  // 報表 State
  const [filterType, setFilterType] = useState<'day' | 'month' | 'year' | 'custom'>('day');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [customStart, setCustomStart] = useState(new Date().toISOString().split('T')[0]);
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().split('T')[0]);

  // --- 初始化 ---
  useEffect(() => {
    const savedData = localStorage.getItem(STORAGE_KEY);
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setTransactions(parsed.transactions || []);
        setStylists(parsed.stylists || []);
        if(parsed.shopInfo) setShopInfo(parsed.shopInfo);
      } catch (e) { console.error(e); }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (stylists.length > 0 && !stylists.find(s => s.id === selectedStylistId)) {
      setSelectedStylistId(stylists[0].id);
    }
  }, [stylists, selectedStylistId]);

  // --- 存檔 ---
  const saveData = (newTransactions, newStylists, newShopInfo) => {
    const tx = newTransactions !== undefined ? newTransactions : transactions;
    const st = newStylists !== undefined ? newStylists : stylists;
    const info = newShopInfo !== undefined ? newShopInfo : shopInfo;

    setTransactions(tx);
    setStylists(st);
    setShopInfo(info);
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
      transactions: tx, 
      stylists: st, 
      shopInfo: info 
    }));
  };

  // --- 核心運算 ---
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const tDate = new Date(t.timestamp);
      if (filterType === 'custom') {
        const start = new Date(customStart); start.setHours(0,0,0,0);
        const end = new Date(customEnd); end.setHours(23,59,59,999);
        return tDate.getTime() >= start.getTime() && tDate.getTime() <= end.getTime();
      }
      const cDate = new Date(currentDate);
      if (filterType === 'day') return tDate.getDate() === cDate.getDate() && tDate.getMonth() === cDate.getMonth() && tDate.getFullYear() === cDate.getFullYear();
      if (filterType === 'month') return tDate.getMonth() === cDate.getMonth() && tDate.getFullYear() === cDate.getFullYear();
      if (filterType === 'year') return tDate.getFullYear() === cDate.getFullYear();
      return true;
    });
  }, [transactions, filterType, currentDate, customStart, customEnd]);

  const metrics = useMemo(() => {
    return filteredTransactions.reduce((acc, t) => ({
      sales: acc.sales + t.subtotal,
      tax: acc.tax + t.tax,
      total: acc.total + t.total,
      count: acc.count + 1
    }), { sales: 0, tax: 0, total: 0, count: 0 });
  }, [filteredTransactions]);

  const leaderboard = useMemo(() => {
    const stats = {};
    stylists.forEach(s => stats[s.id] = 0);
    filteredTransactions.forEach(t => {
      if (stats[t.stylistId] === undefined) stats[t.stylistId] = 0;
      stats[t.stylistId] += t.total;
    });
    return Object.entries(stats)
      .map(([id, total]) => ({ id, name: stylists.find(s => s.id === id)?.name || 'Deleted', total }))
      .sort((a, b) => b.total - a.total);
  }, [filteredTransactions, stylists]);

  // --- 鍵盤邏輯 ---
  const handleNumPress = (num: string) => {
    if (num === '.' && amount.includes('.')) return;
    if (num === '0' && amount === '0') return;
    if (amount.length > 7) return; 
    setAmount(prev => prev + num);
  };

  const handleBackspace = () => setAmount(prev => prev.slice(0, -1));
  
  const currentPrice = parseFloat(amount) || 0;
  const currentTaxRate = taxType === 'service' ? 0.05 : 0.12;
  const currentTax = currentPrice * currentTaxRate;
  const currentTotal = currentPrice + currentTax;

  // --- 結帳 ---
  const handleCheckout = () => {
    if (currentPrice <= 0) return;
    if (!selectedStylistId) { alert('請選擇設計師 (Step 2)'); return; }

    const now = new Date();
    const datePrefix = `${(now.getMonth()+1).toString().padStart(2,'0')}${now.getDate().toString().padStart(2,'0')}`;
    const todayTransactions = transactions.filter(t => t.billId && t.billId.startsWith(datePrefix));
    let sequence = 1;
    if (todayTransactions.length > 0) {
      sequence = Math.max(...todayTransactions.map(t => parseInt(t.billId.slice(-3)))) + 1;
    }
    const newBillId = `${datePrefix}${sequence.toString().padStart(3, '0')}`;

    const newTx = {
      id: Date.now(),
      billId: newBillId,
      timestamp: Date.now(),
      stylistId: selectedStylistId,
      type: taxType,
      name: taxType === 'service' ? 'Service' : 'Product',
      subtotal: currentPrice,
      tax: currentTax,
      total: currentTotal
    };
    saveData([newTx, ...transactions], undefined, undefined);
    setAmount('');
  };

  // --- 編輯功能 ---
  const handleSaveEdit = () => {
    if (!editingTx) return;
    const newPrice = parseFloat(editingTx.subtotal);
    const newTaxRate = editingTx.type === 'service' ? 0.05 : 0.12;
    const newTax = newPrice * newTaxRate;
    const newTotal = newPrice + newTax;
    
    const updatedTx = {
      ...editingTx,
      subtotal: newPrice,
      tax: newTax,
      total: newTotal,
      name: editingTx.type === 'service' ? 'Service' : 'Product'
    };

    const updatedTransactions = transactions.map(t => t.id === editingTx.id ? updatedTx : t);
    saveData(updatedTransactions, undefined, undefined);
    setEditingTx(null);
  };

  const handleDeleteTransaction = (id) => {
    if(confirm('確定要刪除這筆交易嗎？')) {
      const updatedTransactions = transactions.filter(t => t.id !== id);
      saveData(updatedTransactions, undefined, undefined);
      setEditingTx(null);
    }
  };

  const handleAddStylist = (name) => {
    if (!name.trim()) return;
    saveData(undefined, [...stylists, { id: `s${Date.now()}`, name: name.trim() }], undefined);
    setIsAddingFirst(false);
  };

  const handleDeleteStylist = (id) => {
    if (confirm('Delete this stylist?')) {
      const updatedStylists = stylists.filter(s => s.id !== id);
      saveData(undefined, updatedStylists, undefined);
    }
  };

  const handleUpdateShopInfo = (field, value) => {
    saveData(undefined, undefined, { ...shopInfo, [field]: value });
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    let dateStr = filterType === 'custom' ? `${customStart} to ${customEnd}` :
                  filterType === 'day' ? currentDate.toLocaleDateString() :
                  filterType === 'month' ? `${currentDate.getFullYear()}-${currentDate.getMonth()+1}` :
                  `${currentDate.getFullYear()}`;

    doc.setFontSize(22); doc.setFont("helvetica", "bold");
    doc.text(shopInfo.name || "Salon Report", 14, 20);
    doc.setFontSize(10); doc.setFont("helvetica", "normal"); doc.setTextColor(100);
    doc.text(shopInfo.address || "", 14, 26);
    doc.text(shopInfo.phone || "", 14, 31);
    doc.setDrawColor(200); doc.line(14, 35, 196, 35);

    doc.setTextColor(0); doc.setFontSize(12);
    doc.text(`Sales Report: ${dateStr}`, 14, 45);

    doc.setFillColor(248, 248, 248); doc.rect(14, 50, 182, 20, 'FD');
    doc.setFontSize(10);
    doc.text(`Total: $${metrics.total.toFixed(2)}`, 20, 62);
    doc.text(`Net: $${metrics.sales.toFixed(2)}`, 80, 62);
    doc.text(`Tax: $${metrics.tax.toFixed(2)}`, 140, 62);

    autoTable(doc, {
      startY: 80,
      head: [['Bill #', 'Time', 'Stylist', 'Type', 'Total']],
      body: filteredTransactions.map(t => [
        `#${t.billId || '-'}`,
        new Date(t.timestamp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),
        stylists.find(s => s.id === t.stylistId)?.name || 'Deleted',
        t.type,
        `$${t.total.toFixed(2)}`
      ]),
      columnStyles: { 0: { fontStyle: 'bold' }, 4: { fontStyle: 'bold', halign: 'right' } }
    });
    doc.save(`Report_${dateStr}.pdf`);
  };

  const handleDateChange = (dir) => {
    const d = new Date(currentDate);
    if(filterType==='day') d.setDate(d.getDate()+(dir==='next'?1:-1));
    if(filterType==='month') d.setMonth(d.getMonth()+(dir==='next'?1:-1));
    if(filterType==='year') d.setFullYear(d.getFullYear()+(dir==='next'?1:-1));
    setCurrentDate(d);
  };

  if (loading) return <div className="p-10 text-center">Loading System...</div>;

  return (
    <div className="min-h-screen bg-gray-50 font-sans pb-4 text-xs select-none overflow-hidden">
      
      {/* 頂部 Tab */}
      <div className="bg-white px-2 py-1 sticky top-0 z-20 shadow-sm flex justify-center border-b border-gray-200">
        <div className="bg-gray-100 p-0.5 rounded-md flex w-full max-w-[150px]">
          <button onClick={() => setCurrentPage('pos')} className={`flex-1 py-1 rounded text-[10px] font-bold flex items-center justify-center transition-all ${currentPage === 'pos' ? 'bg-black text-white shadow' : 'text-gray-500'}`}>
            <Calculator className="w-3 h-3 mr-1" /> POS
          </button>
          <button onClick={() => setCurrentPage('report')} className={`flex-1 py-1 rounded text-[10px] font-bold flex items-center justify-center transition-all ${currentPage === 'report' ? 'bg-black text-white shadow' : 'text-gray-500'}`}>
            <LayoutGrid className="w-3 h-3 mr-1" /> Report
          </button>
        </div>
      </div>

      {/* ============== POS ============== */}
      {currentPage === 'pos' && (
        <div className="p-2 md:p-3 max-w-3xl mx-auto h-[calc(100vh-40px)] flex flex-col">
          <div className="flex flex-col md:flex-row gap-2 h-full">
             
             {/* 左側：Step 1 (Type) + 螢幕 */}
             <div className="flex-1 flex flex-col gap-2">
                
                {/* 1. Type (UI 縮小 10%) */}
                <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-200">
                  <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">1. Type</p>
                  <div className="grid grid-cols-2 gap-2">
                     <button onClick={() => setTaxType('service')} className={`py-2 rounded-md text-[10px] font-bold flex flex-col items-center transition-all ${taxType === 'service' ? 'bg-black text-white shadow' : 'bg-gray-50 text-gray-500'}`}>
                       <Scissors className="w-3 h-3 mb-0.5"/> Service
                     </button>
                     <button onClick={() => setTaxType('product')} className={`py-2 rounded-md text-[10px] font-bold flex flex-col items-center transition-all ${taxType === 'product' ? 'bg-black text-white shadow' : 'bg-gray-50 text-gray-500'}`}>
                       <Package className="w-3 h-3 mb-0.5"/> Product
                     </button>
                  </div>
                </div>

                {/* 螢幕 */}
                <div className="bg-black p-3 rounded-xl shadow-lg flex-1 flex flex-col relative overflow-hidden text-white justify-center">
                   <div className="flex-1 flex flex-col justify-center space-y-0.5">
                      <div className="flex justify-between items-end text-gray-400"><span className="text-[10px] font-medium">Subtotal</span><span className="text-sm font-bold">${currentPrice.toFixed(2)}</span></div>
                      <div className="flex justify-between items-end text-gray-400 border-b border-gray-700 pb-1 mb-1"><span className="text-[10px] font-medium">{taxType === 'service' ? 'Tax 5%' : 'Tax 12%'}</span><span className="text-xs font-bold">+ ${currentTax.toFixed(2)}</span></div>
                      <div className="flex justify-between items-end"><span className="text-xs font-bold text-gray-200">Total</span><span className="text-3xl font-black text-white tracking-tighter">${currentTotal.toFixed(2)}</span></div>
                   </div>
                   <div className="mt-1 pt-1 border-t border-gray-800 text-center"><span className="text-[9px] text-gray-500 uppercase tracking-widest">Stylist: {stylists.find(s=>s.id===selectedStylistId)?.name || '---'}</span></div>
                </div>
             </div>

             {/* 右側：Step 2 -> 3 -> 4 */}
             <div className="w-full md:w-56 flex flex-col gap-2">
                
                {/* 2. Stylist */}
                <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-200 h-24 flex flex-col">
                  <p className="text-gray-400 text-[9px] uppercase font-bold mb-1 flex justify-between items-center">
                    <span>2. Stylist</span><span className="text-[8px] bg-gray-100 px-1 rounded">{stylists.length}</span>
                  </p>
                  <div className="flex-1 overflow-y-auto pr-1">
                    {stylists.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full border-2 border-dashed border-gray-100 rounded">
                         {!isAddingFirst ? (
                           <button onClick={() => setIsAddingFirst(true)} className="flex items-center text-blue-600 font-bold text-[9px] bg-blue-50 px-2 py-1 rounded"><UserPlus className="w-3 h-3 mr-1"/> Add</button>
                         ) : (
                           <div className="flex gap-1"><input id="firstStylistName" placeholder="Name" className="border rounded px-1 w-10 text-[9px]" autoFocus/><button onClick={() => handleAddStylist((document.getElementById('firstStylistName') as HTMLInputElement).value)} className="bg-black text-white px-1 rounded text-[9px]">OK</button></div>
                         )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-1 pb-1">
                        {stylists.map(stylist => (
                          <button key={stylist.id} onClick={() => setSelectedStylistId(stylist.id)} className={`py-1 px-0.5 rounded text-[10px] font-bold truncate transition-all border ${selectedStylistId === stylist.id ? 'border-black bg-black text-white' : 'border-gray-100 bg-gray-50 text-gray-500'}`}>{stylist.name}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Keypad */}
                <div className="flex-1 flex flex-col min-h-0">
                   <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">3. Amount</p>
                   <div className="bg-white p-1.5 rounded-lg shadow-sm border border-gray-200 grid grid-cols-3 gap-1 flex-1">
                      {[1,2,3,4,5,6,7,8,9,'.',0].map(num => (<button key={num} onClick={() => handleNumPress(num.toString())} className="bg-gray-50 hover:bg-gray-200 text-lg font-bold rounded-md transition-colors active:scale-95 flex items-center justify-center">{num}</button>))}
                      <button onClick={handleBackspace} className="bg-red-50 hover:bg-red-100 text-red-500 rounded-md flex items-center justify-center active:scale-95"><Delete className="w-4 h-4"/></button>
                   </div>
                </div>

                {/* 4. Charge */}
                <button onClick={handleCheckout} disabled={currentPrice <= 0 || stylists.length === 0} className={`py-3 rounded-lg font-bold text-sm flex items-center justify-center shadow-lg transition-all active:scale-95 ${currentPrice > 0 && stylists.length > 0 ? 'bg-black text-white hover:bg-gray-800' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> 4. CHARGE</button>
             </div>
          </div>
        </div>
      )}

      {/* ============== Report ============== */}
      {currentPage === 'report' && (
        <div className="p-2 md:p-3 max-w-3xl mx-auto animate-in fade-in slide-in-from-right-2">
          {/* 日期與設定 */}
          <div className="flex flex-col gap-1.5 bg-white p-1.5 rounded-lg border border-gray-200 shadow-sm mb-2.5">
             <div className="flex items-center justify-between">
                <div className="flex bg-gray-100 rounded-lg p-0.5">
                  {['day', 'month', 'year', 'custom'].map(t => (
                    <button key={t} onClick={() => setFilterType(t as any)} className={`px-2 py-0.5 rounded text-[9px] font-bold capitalize ${filterType === t ? 'bg-white text-black shadow' : 'text-gray-500'}`}>{t}</button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                    <button onClick={() => setShowSettings(!showSettings)} className={`p-1 border rounded hover:bg-gray-50 ${showSettings?'bg-black text-white':'text-gray-600'}`}><Settings className="w-3 h-3"/></button>
                    <button onClick={handleExportPDF} className="bg-black text-white px-2 py-0.5 rounded text-[9px] font-bold flex items-center"><Download className="w-3 h-3 mr-1"/> PDF</button>
                </div>
             </div>
             <div className="flex items-center justify-center bg-gray-50 rounded p-1">
                {filterType === 'custom' ? (
                  <div className="flex items-center gap-1.5 text-[9px]"><input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="border rounded px-1"/><span className="text-gray-400">to</span><input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="border rounded px-1"/></div>
                ) : (
                  <div className="flex items-center gap-3"><button onClick={() => handleDateChange('prev')} className="p-0.5 hover:bg-gray-200 rounded-full"><ChevronLeft className="w-3 h-3"/></button><div className="font-bold text-[10px] min-w-[70px] text-center"><Calendar className="w-2.5 h-2.5 inline mr-1 text-gray-400"/>{filterType === 'day' && currentDate.toLocaleDateString()}{filterType === 'month' && `${currentDate.getFullYear()} / ${currentDate.getMonth()+1}`}{filterType === 'year' && currentDate.getFullYear()}</div><button onClick={() => handleDateChange('next')} className="p-0.5 hover:bg-gray-200 rounded-full"><ChevronRight className="w-3 h-3"/></button></div>
                )}
             </div>
          </div>

          {showSettings && (
            <div className="mb-2 bg-white p-2.5 rounded-lg border border-gray-200 shadow-lg">
               <div className="flex justify-between mb-2 pb-1 border-b"><h3 className="font-bold text-[10px]">Settings</h3><button onClick={()=>setShowSettings(false)}><X className="w-3 h-3"/></button></div>
               <div className="mb-2"><div className="space-y-1"><input value={shopInfo.name} onChange={(e)=>handleUpdateShopInfo('name', e.target.value)} placeholder="Shop Name" className="w-full border rounded px-1 py-0.5 text-[9px]"/><input value={shopInfo.address} onChange={(e)=>handleUpdateShopInfo('address', e.target.value)} placeholder="Address" className="w-full border rounded px-1 py-0.5 text-[9px]"/><input value={shopInfo.phone} onChange={(e)=>handleUpdateShopInfo('phone', e.target.value)} placeholder="Phone" className="w-full border rounded px-1 py-0.5 text-[9px]"/></div></div>
               <div><div className="flex gap-1 mb-1.5"><input id="newStylist" placeholder="New name" className="flex-1 border rounded px-1 py-0.5 text-[9px]"/><button onClick={()=>{const el=document.getElementById('newStylist');handleAddStylist(el.value);el.value=''}} className="bg-black text-white px-2 rounded text-[9px] font-bold">Add</button></div><div className="flex flex-wrap gap-1">{stylists.map(s => (<div key={s.id} className="bg-gray-50 px-1 py-0.5 rounded border flex items-center gap-1 text-[8px]"><span>{s.name}</span><button onClick={()=>handleDeleteStylist(s.id)} className="text-red-400"><Trash2 className="w-2 h-2"/></button></div>))}</div></div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 mb-2">
            <div className="bg-white p-2 rounded-lg border border-gray-200"><span className="text-[9px] font-bold text-gray-400 uppercase">Sales</span><div className="text-sm font-black mt-0.5">${metrics.sales.toFixed(0)}</div></div>
            <div className="bg-white p-2 rounded-lg border border-gray-200"><span className="text-[9px] font-bold text-gray-400 uppercase">Tax</span><div className="text-sm font-black mt-0.5">${metrics.tax.toFixed(0)}</div></div>
            <div className="bg-black text-white p-2 rounded-lg"><span className="text-[9px] font-bold text-gray-400 uppercase">Total</span><div className="text-sm font-black mt-0.5">${metrics.total.toFixed(0)}</div></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden h-60">
               <div className="px-2 py-1 border-b bg-gray-50 flex justify-between items-center"><h3 className="font-bold text-[9px] text-gray-700">History</h3><span className="text-[8px] bg-gray-200 px-1 rounded text-gray-600">{filteredTransactions.length}</span></div>
               <div className="h-full overflow-y-auto p-1 pb-6">
                 {filteredTransactions.map(t => (
                   <div key={t.id} className="flex justify-between items-center p-1.5 hover:bg-gray-50 rounded border-b border-gray-50 last:border-0 group">
                      <div className="flex items-center gap-1.5">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px] ${t.type==='service'?'bg-black text-white':'bg-gray-200 text-gray-600'}`}>#{t.billId||'?'}</div>
                        <div><div className="font-bold text-[9px]">{stylists.find(s=>s.id===t.stylistId)?.name || 'Deleted'}</div><div className="text-[8px] text-gray-400">{new Date(t.timestamp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} • {t.type}</div></div>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="font-bold text-[9px]">${t.total.toFixed(2)}</div>
                        <button onClick={() => setEditingTx(t)} className="p-1 rounded hover:bg-gray-200 text-gray-400 hover:text-black opacity-0 group-hover:opacity-100"><Pencil className="w-2.5 h-2.5"/></button>
                      </div>
                   </div>
                 ))}
               </div>
            </div>
            <div className="bg-white p-2 rounded-lg border border-gray-200 h-fit">
              <h3 className="font-bold text-[9px] mb-1.5 flex items-center"><Trophy className="w-2.5 h-2.5 mr-1 text-yellow-500"/> Leaderboard</h3>
              <div className="space-y-1">
                {leaderboard.length === 0 ? <div className="text-[9px] text-gray-400">No data</div> : leaderboard.map((s, i) => (
                  <div key={s.id} className="text-[9px]">
                    <div className="flex justify-between mb-0.5"><span className="font-bold flex items-center"><span className={`w-3 h-3 rounded-full flex items-center justify-center text-[7px] mr-1 ${i===0?'bg-black text-white':'bg-gray-100 text-gray-500'}`}>{i+1}</span>{s.name}</span><span className="font-bold">${s.total.toFixed(0)}</span></div>
                    <div className="w-full bg-gray-100 rounded-full h-0.5 overflow-hidden"><div className="bg-black h-full rounded-full" style={{width: `${(s.total / (leaderboard[0]?.total || 1)) * 100}%`}}></div></div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {editingTx && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-lg w-full max-w-xs p-3 shadow-2xl">
                <div className="flex justify-between items-center mb-2 border-b pb-1"><h3 className="font-bold text-xs">Edit #{editingTx.billId}</h3><button onClick={() => setEditingTx(null)}><X className="w-3 h-3"/></button></div>
                <div className="space-y-2">
                  <div><label className="text-[9px] font-bold text-gray-400 uppercase">Stylist</label><select value={editingTx.stylistId} onChange={(e) => setEditingTx({...editingTx, stylistId: e.target.value})} className="w-full border rounded px-1 py-1 text-[10px] bg-gray-50">{stylists.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                  <div><label className="text-[9px] font-bold text-gray-400 uppercase">Type</label><div className="flex gap-1 mt-0.5"><button onClick={()=>setEditingTx({...editingTx, type: 'service'})} className={`flex-1 py-1 rounded border text-[9px] font-bold ${editingTx.type==='service'?'bg-black text-white':'bg-white text-gray-600'}`}>Service</button><button onClick={()=>setEditingTx({...editingTx, type: 'product'})} className={`flex-1 py-1 rounded border text-[9px] font-bold ${editingTx.type==='product'?'bg-black text-white':'bg-white text-gray-600'}`}>Product</button></div></div>
                  <div><label className="text-[9px] font-bold text-gray-400 uppercase">Subtotal ($)</label><input type="number" value={editingTx.subtotal} onChange={(e) => setEditingTx({...editingTx, subtotal: e.target.value})} className="w-full border rounded px-1 py-1 text-sm font-bold"/></div>
                  <div className="bg-gray-50 p-1.5 rounded text-[9px] text-gray-600 flex justify-between items-center"><span>Tax: ${((parseFloat(editingTx.subtotal)||0) * (editingTx.type==='service'?0.05:0.12)).toFixed(2)}</span><span className="font-bold text-black text-[10px]">Total: ${((parseFloat(editingTx.subtotal)||0) * (editingTx.type==='service'?1.05:1.12)).toFixed(2)}</span></div>
                </div>
                <div className="flex gap-1 mt-3"><button onClick={() => handleDeleteTransaction(editingTx.id)} className="flex-1 bg-red-50 text-red-600 py-1.5 rounded text-[9px] font-bold flex items-center justify-center"><Trash2 className="w-3 h-3 mr-1"/> Del</button><button onClick={handleSaveEdit} className="flex-1 bg-black text-white py-1.5 rounded text-[9px] font-bold flex items-center justify-center"><Save className="w-3 h-3 mr-1"/> Save</button></div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
