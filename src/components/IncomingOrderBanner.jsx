import React, { useState } from 'react';
import { BellRing, CheckCircle2, Printer } from 'lucide-react';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

export function IncomingOrderBanner({
  pendingOrders = [],
  currency = 'DHS',
  onAcceptOrder,
  onViewOrder,
}) {
  const [acceptingId, setAcceptingId] = useState('');

  if (!pendingOrders || pendingOrders.length === 0) return null;

  const handleAccept = async (order) => {
    const id = order.firestoreId || order.orderId;
    if (acceptingId) return;
    setAcceptingId(id);
    try {
      await onAcceptOrder(order);
    } finally {
      setAcceptingId('');
    }
  };

  return (
    <div
      role="alert"
      className="no-print rounded-2xl border-2 border-[#FF6B00] bg-gradient-to-r from-[#E4002B]/30 via-[#FF6B00]/20 to-[#E4002B]/30 p-3.5 sm:p-4 shadow-[0_0_24px_rgba(255,107,0,0.3)] space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-[#FF6B00] text-white flex items-center justify-center shrink-0 shadow-md animate-pulse">
            <BellRing className="w-4 h-4" />
          </span>
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-white tracking-wide uppercase">
              🔔 NEW ONLINE ORDER RECEIVED
            </p>
            <p className="text-[11px] text-[#FFD166] font-bold">
              Accept to stop alarm and move order to Preparing
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#E4002B] text-white text-xs font-extrabold animate-pulse">
          {pendingOrders.length} Pending
        </span>
      </div>

      <div className="space-y-2">
        {pendingOrders.map((ord) => {
          const key = ord.firestoreId || ord.orderId;
          const isAccepting = acceptingId === key;
          const totalDisplay = roundCurrency(toSafeNumber(ord.total, 0)).toFixed(2);
          return (
            <div
              key={key}
              className="rounded-xl bg-[#0B0B0D]/90 border border-[#FF6B00]/50 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-[#FF8A00]">
                    #{ord.orderId}
                  </span>
                  <span className="text-xs font-extrabold text-white truncate">
                    {ord.customerName || 'Customer'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#16161A] border border-[#2A2A32] text-[10px] font-bold text-[#B3B3BD]">
                    {ord.orderType || 'Delivery'}
                  </span>
                  <span className="text-xs font-extrabold text-emerald-400">
                    {totalDisplay} {currency}
                  </span>
                </div>
                {ord.customerPhone && (
                  <p className="text-[11px] text-[#B3B3BD]">Tel: {ord.customerPhone}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onViewOrder(ord)}
                  className="px-3 py-2 rounded-full bg-[#16161A] border border-[#2A2A32] hover:border-[#FF6B00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#FF8A00]" />
                  <span>View / Print</span>
                </button>
                <button
                  type="button"
                  disabled={isAccepting}
                  onClick={() => handleAccept(ord)}
                  className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#0B0B0D] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isAccepting ? 'Accepting...' : 'Accept & Start Preparing'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
