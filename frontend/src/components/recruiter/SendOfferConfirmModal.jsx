import React from 'react';
import { X, Send, ShieldCheck, Loader2 } from 'lucide-react';

export default function SendOfferConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  loading = false,
  candidateName = 'Candidate',
  candidateEmail = '',
  jobTitle = 'Position',
  companyName = 'Company',
  salaryFormatted = '',
  startDateFormatted = '',
  expirationDateFormatted = '',
  workArrangementLabel = '',
  employmentTypeLabel = '',
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative space-y-6 animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-offer-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="Close confirmation modal"
          className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#0058be] flex items-center justify-center border border-blue-200/80 shadow-xs">
            <Send className="w-7 h-7" />
          </div>
          <div>
            <h3 id="send-offer-modal-title" className="text-lg font-bold text-slate-900">
              Send Formal Offer Letter?
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
              You are about to dispatch an official offer for{' '}
              <span className="font-semibold text-slate-800">{jobTitle}</span> at{' '}
              <span className="font-semibold text-slate-800">{companyName}</span>.
            </p>
          </div>
        </div>

        {/* Offer Summary Capsule */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
          <div className="flex justify-between items-center gap-3 text-slate-600">
            <span className="font-medium shrink-0">Recipient:</span>
            <span className="font-bold text-slate-900 text-right truncate">
              {candidateName}
              {candidateEmail ? ` (${candidateEmail})` : ''}
            </span>
          </div>
          <div className="flex justify-between items-center gap-3 text-slate-600">
            <span className="font-medium shrink-0">Base Salary:</span>
            <span className="font-bold text-slate-900 text-right">{salaryFormatted}</span>
          </div>
          <div className="flex justify-between items-center gap-3 text-slate-600">
            <span className="font-medium shrink-0">Start Date:</span>
            <span className="font-semibold text-slate-800 text-right">{startDateFormatted}</span>
          </div>
          {expirationDateFormatted && (
            <div className="flex justify-between items-center gap-3 text-slate-600">
              <span className="font-medium shrink-0">Offer Expires:</span>
              <span className="font-semibold text-slate-800 text-right">{expirationDateFormatted}</span>
            </div>
          )}
          {(employmentTypeLabel || workArrangementLabel) && (
            <div className="flex justify-between items-center gap-3 text-slate-600">
              <span className="font-medium shrink-0">Engagement:</span>
              <span className="font-semibold text-slate-800 text-right capitalize">
                {[employmentTypeLabel, workArrangementLabel].filter(Boolean).join(' • ')}
              </span>
            </div>
          )}
        </div>

        {/* Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-900 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#0058be] shrink-0 mt-0.5" />
          <span>
            Once sent, the offer terms will be finalized and delivered immediately to the candidate&apos;s portal and email.
          </span>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="w-full py-3 rounded-xl bg-[#0058be] hover:bg-[#004ca5] text-white text-xs font-bold transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{loading ? 'Dispatching Offer...' : 'Confirm & Send Offer'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-full py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            Go Back &amp; Review
          </button>
        </div>
      </div>
    </div>
  );
}
