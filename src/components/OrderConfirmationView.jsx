import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  Receipt,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { formatOrderTimestamp } from '../utils/whatsapp';
import { roundCurrency, toSafeNumber } from '../utils/pricing';

export function OrderConfirmationView({
  confirmedOrder,
  currency = 'DHS',
  syncWarning = '',
  onClose,
  onOpenOrders,
}) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(copyTimerRef.current), []);

  if (!confirmedOrder) return null;

  const handleCopy = async () => {
    if (!confirmedOrder.message) return;
    try {
      await navigator.clipboard.writeText(confirmedOrder.message);
      setCopied(true);
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restrictions.
    }
  };

  return (
    <div className="space-y-4">
      <div className="app-card p-5 text-center space-y-2">
        <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-extrabold text-white">Order Complete!</h3>
        <p className="text-xs text-[#B3B3BD]">
          Order <span className="font-bold text-[#FF8A00]">#{confirmedOrder.orderId}</span> ({confirmedOrder.total} {currency}) is saved to your device Orders tab and sent to the kitchen.
        </p>
        {syncWarning && (
          <p className="text-[11px] font-bold text-[#FF8A00] bg-[#E4002B]/15 border border-[#E4002B]/30 px-3 py-1.5 rounded-xl">
            Cloud notice: {syncWarning} Tap Open WhatsApp Message below to send directly.
          </p>
        )}
      </div>

      {/* Digital Bill Summary */}
      <div className="app-card p-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-[#2A2A32] pb-2">
          <span className="font-extrabold uppercase tracking-wider text-[#B3B3BD] flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-[#FF8A00]" />
            Digital Bill
          </span>
          <span className="text-[11px] text-[#B3B3BD]">
            {formatOrderTimestamp(confirmedOrder.bill.createdAt)}
          </span>
        </div>
        <div className="space-y-1.5">
          {confirmedOrder.bill.items.map((it, idx) => {
            const lineQty = it.qty ?? it.quantity ?? 1;
            const price = roundCurrency(toSafeNumber(it.price ?? it.unitPrice, 0));
            return (
              <div key={idx} className="flex justify-between gap-2">
                <span className="text-white">
                  {lineQty}x <span className="text-[#FF8A00] font-bold">[{it.itemNumber}]</span>{' '}
                  {it.nameEn}
                  {it.variant ? ` (${it.variant})` : ''}
                </span>
                <span className="font-bold text-[#FF8A00] shrink-0">
                  {roundCurrency(price * lineQty)} {currency}
                </span>
              </div>
            );
          })}
        </div>
        <div className="border-t border-[#2A2A32] pt-2 space-y-1">
          <div className="flex justify-between text-[#B3B3BD]">
            <span>Subtotal</span>
            <span>{confirmedOrder.bill.subtotal} {currency}</span>
          </div>
          {confirmedOrder.bill.deliveryFee > 0 && (
            <div className="flex justify-between text-[#B3B3BD]">
              <span>Delivery Fee</span>
              <span>{confirmedOrder.bill.deliveryFee} {currency}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-extrabold text-white pt-1">
            <span>Total</span>
            <span className="text-[#FF8A00]">{confirmedOrder.bill.total} {currency}</span>
          </div>
        </div>
      </div>

      <div className="app-card p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#B3B3BD]">
            WhatsApp Message
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-white cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
        </div>
        <pre className="text-xs bg-[#0B0B0D] p-3.5 rounded-xl whitespace-pre-wrap font-sans text-white leading-relaxed border border-[#2A2A32]">
          {confirmedOrder.message}
        </pre>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <a
          href={confirmedOrder.waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-3.5 px-5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors"
        >
          <MessageCircle className="w-5 h-5" />
          <span>Open WhatsApp Message</span>
          <ExternalLink className="w-4 h-4" />
        </a>
        <button
          type="button"
          onClick={onClose}
          className="py-3.5 px-6 rounded-full bg-[#16161A] text-white font-bold text-sm border border-[#2A2A32] cursor-pointer"
        >
          Back to Menu
        </button>
      </div>

      {onOpenOrders && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenOrders();
          }}
          className="w-full py-2.5 rounded-full bg-[#0B0B0D] border border-[#2A2A32] text-xs font-bold text-[#FF8A00] hover:border-[#FF6B00] cursor-pointer"
        >
          View Saved Order History
        </button>
      )}
    </div>
  );
}
