"use client";

import { AlertTriangle, ArrowRight, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";

export interface TemplateCategoryWarning {
  message?: string;
  reason?: string;
  category?: string;
  suggested_category?: string;
}

interface TemplateCategoryWarningModalProps {
  warning: TemplateCategoryWarning;
  action: "submit" | "resubmit";
  isDarkMode: boolean;
  onCancel: () => void;
  onContinue: () => void;
}

export const TemplateCategoryWarningModal = ({ warning, action, isDarkMode, onCancel, onContinue }: TemplateCategoryWarningModalProps) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-in fade-in duration-200" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="template-category-warning-title" className={`w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl animate-in zoom-in-95 duration-200 ${isDarkMode ? "border-white/10 bg-[#111315] text-white" : "border-slate-200 bg-white text-slate-900"}`}>
        <div className={`flex items-start gap-4 border-b p-6 ${isDarkMode ? "border-white/10" : "border-slate-100"}`}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500"><AlertTriangle size={22} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-500">Category review</p>
            <h2 id="template-category-warning-title" className="mt-1 text-lg font-semibold">Check the selected category</h2>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close warning" className={`rounded-lg p-2 ${isDarkMode ? "text-white/50 hover:bg-white/10 hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}><X size={18} /></button>
        </div>

        <div className="space-y-4 p-6">
          <p className={`text-sm leading-6 ${isDarkMode ? "text-white/75" : "text-slate-600"}`}>{warning.message || "This template may not match its selected category."}</p>
          {warning.reason && <div className={`rounded-xl border p-4 text-sm leading-6 ${isDarkMode ? "border-amber-400/20 bg-amber-400/5 text-white/70" : "border-amber-200 bg-amber-50 text-slate-700"}`}>{warning.reason}</div>}
          <p className={`text-xs leading-5 ${isDarkMode ? "text-white/45" : "text-slate-500"}`}>This is a WhatsNexus advisory. Meta checks the content and makes the final category decision.</p>
        </div>

        <div className={`flex flex-col-reverse gap-3 border-t p-5 sm:flex-row sm:justify-end ${isDarkMode ? "border-white/10 bg-white/[0.02]" : "border-slate-100 bg-slate-50/70"}`}>
          <button type="button" onClick={onCancel} className={`rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${isDarkMode ? "border border-white/10 text-white/75 hover:bg-white/5" : "border border-slate-200 text-slate-700 hover:bg-white"}`}>Review template</button>
          <button type="button" onClick={onContinue} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-500">Continue to {action}<ArrowRight size={16} /></button>
        </div>
      </section>
    </div>,
    document.body,
  );
};
