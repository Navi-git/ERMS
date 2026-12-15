import React, { useState } from 'react';
import { X, Flag, ShieldCheck, Paperclip, Loader2, Lock } from 'lucide-react';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';

const DEFAULT_REASONS = {
  job: [
    'Scam or Fraudulent Listing',
    'Misleading Salary or Job Details',
    'Discriminatory or Offensive Content',
    'Duplicate or Spam Posting',
    'Other Violation',
  ],
  company: [
    'Impersonation or Fake Company',
    'Scam or Unethical Practices',
    'Inappropriate Content',
    'Other Violation',
  ],
  user: [
    'Harassment or Abusive Behavior',
    'Fake Profile or Impersonation',
    'Spam or Unsolicited Solicitation',
    'Other Violation',
  ],
  message: [
    'Harassment or Threats',
    'Scam / Phishing Attempt',
    'Inappropriate or Discriminatory Language',
    'Spam',
    'Other Violation',
  ],
};

export default function ReportModal({
  isOpen,
  onClose,
  targetType = 'job',
  targetId,
  targetLabel = '',
}) {
  const { showToast } = useToast();
  const reasons = DEFAULT_REASONS[targetType] || DEFAULT_REASONS.job;

  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Evidence file must be 5MB or smaller.', 'error');
      return;
    }
    setEvidenceFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason) {
      showToast('Please select a reason for reporting.', 'error');
      return;
    }
    if (!description.trim()) {
      showToast('Please provide details for your report.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('target_type', targetType);
      fd.append('target_id', String(targetId));
      fd.append('reason', reason);
      if (targetLabel) fd.append('title', `Report: ${targetLabel}`);
      fd.append('description', description.trim());
      if (evidenceFile) fd.append('evidence', evidenceFile);

      await moderationApi.submitReport(fd);
      showToast('Report submitted. Our Trust & Safety team will review it within 24-48 hours.', 'success');
      setReason('');
      setDescription('');
      setEvidenceFile(null);
      onClose();
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.detail ||
        'Failed to submit report. Please try again.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#191c1e]">Report</h3>
              {targetLabel && (
                <p className="text-xs text-[#717680] mt-0.5">
                  Target context:{' '}
                  <span className="font-medium text-[#191c1e] bg-slate-100 px-2 py-0.5 rounded">
                    {targetLabel}
                  </span>
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#717680] hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Confidential Banner */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/70 flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              <span className="font-semibold">Confidential Trust & Safety Review:</span> Reports are
              strictly confidential and reviewed by our moderation team within 24-48 hours. The accused
              user will not see who filed this report.
            </p>
          </div>

          {/* Reason */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#191c1e] mb-1.5">
              Reason for Reporting *
            </label>
            <select
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            >
              <option value="">Select a violation reason...</option>
              {reasons.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Details */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#191c1e]">
                Details & Evidence *
              </label>
              <span className="text-[11px] text-[#717680]">{description.length} / 1000 characters</span>
            </div>
            <textarea
              rows={4}
              maxLength={1000}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Please describe the behavior, include quotes, or specify what violates platform policies..."
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </div>

          {/* Attachment */}
          <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 cursor-pointer text-xs text-[#717680]">
            <span className="inline-flex items-center gap-2 truncate">
              <Paperclip className="w-3.5 h-3.5 shrink-0" />
              {evidenceFile ? evidenceFile.name : 'Attach screenshot or document (optional)'}
            </span>
            <span className="font-semibold text-[#191c1e] shrink-0 ml-2">Upload file</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>

          {/* Footer */}
          <div className="pt-2 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1 text-[11px] text-[#717680]">
              <Lock className="w-3 h-3" />
              Encrypted submission
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
                Submit Report
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
