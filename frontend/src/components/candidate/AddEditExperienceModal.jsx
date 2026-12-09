import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import MarkdownEditor from '../common/MarkdownEditor';

export default function AddEditExperienceModal({ initialData, onClose, onSave }) {
  const [formData, setFormData] = useState({
    job_title: initialData?.job_title || '',
    company_name: initialData?.company_name || '',
    employment_type: initialData?.employment_type || 'full_time',
    start_date: initialData?.start_date || '',
    end_date: initialData?.end_date || '',
    is_current: initialData?.is_current || false,
    description: initialData?.description || '',
    location: initialData?.location || '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (name === 'is_current' && checked && fieldErrors.end_date) {
      setFieldErrors((prev) => ({ ...prev, end_date: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const nextErrors = {};
    if (!formData.job_title.trim()) nextErrors.job_title = 'Job title is required.';
    if (!formData.company_name.trim()) nextErrors.company_name = 'Company name is required.';
    if (!formData.start_date) nextErrors.start_date = 'Start date is required.';
    if (!formData.is_current && formData.start_date && formData.end_date && formData.end_date < formData.start_date) {
      nextErrors.end_date = 'End date cannot be prior to start date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const payload = {
      ...formData,
      end_date: formData.is_current ? null : formData.end_date || null,
    };

    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      const fieldErrors = err?.response?.data;
      if (typeof fieldErrors === 'object') {
        const msg = Object.entries(fieldErrors)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
          .join(' | ');
        setError(msg);
      } else {
        setError(err?.response?.data?.detail || 'Failed to save experience.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-[#e0e3e5] flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-[#191c1e]">
              {initialData ? 'Edit Work Experience' : 'Add Work Experience'}
            </h3>
            <p className="text-xs text-[#71787e]">Detail your employment history and key responsibilities.</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#71787e] hover:text-[#191c1e] hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-650 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#191c1e] mb-1">
              Job Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="job_title"
              value={formData.job_title}
              onChange={handleChange}
              placeholder="e.g. Senior Frontend Engineer"
              className="w-full px-3 py-2 border border-[#c3c7cb] rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e]"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#191c1e] mb-1">
                Company Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="company_name"
                value={formData.company_name}
                onChange={handleChange}
                placeholder="e.g. Stripe, Google, Acme Corp"
                className="w-full px-3 py-2 border border-[#c3c7cb] rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e]"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-[#191c1e] mb-1">Employment Type</label>
              <select
                name="employment_type"
                value={formData.employment_type}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-[#c3c7cb] rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e] bg-white"
              >
                <option value="full_time">Full-time</option>
                <option value="part_time">Part-time</option>
                <option value="contract">Contract</option>
                <option value="internship">Internship</option>
                <option value="freelance">Freelance</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#191c1e] mb-1">Location</label>
            <input
              type="text"
              name="location"
              value={formData.location}
              onChange={handleChange}
              placeholder="e.g. New York, NY or Remote"
              className="w-full px-3 py-2 border border-[#c3c7cb] rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#191c1e] mb-1">
                Start Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                name="start_date"
                value={formData.start_date}
                onChange={handleChange}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e] ${
                  fieldErrors.start_date ? 'border-[#ba1a1a]' : 'border-[#c3c7cb]'
                }`}
                required
              />
              {fieldErrors.start_date && (
                <p className="mt-1 text-[11px] font-medium text-[#ba1a1a]">{fieldErrors.start_date}</p>
              )}
            </div>
            <div>
              <label className="block font-semibold text-[#191c1e] mb-1">End Date</label>
              <input
                type="date"
                name="end_date"
                value={formData.end_date}
                onChange={handleChange}
                disabled={formData.is_current}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e] disabled:bg-slate-100 disabled:text-slate-400 ${
                  fieldErrors.end_date ? 'border-[#ba1a1a]' : 'border-[#c3c7cb]'
                }`}
              />
              {fieldErrors.end_date && (
                <p className="mt-1 text-[11px] font-medium text-[#ba1a1a]">{fieldErrors.end_date}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isCurrentExp"
              name="is_current"
              checked={formData.is_current}
              onChange={handleChange}
              className="w-4 h-4 rounded text-[#0058be] focus:ring-[#0058be]"
            />
            <label htmlFor="isCurrentExp" className="text-xs font-medium text-[#191c1e]">
              I currently work here
            </label>
          </div>

          <div>
            <MarkdownEditor
              label="Responsibilities & Impact"
              labelClassName="block font-semibold text-xs text-[#191c1e]"
              name="description"
              rows={4}
              value={formData.description}
              onChange={handleChange}
              placeholder="Describe your achievements, technical stack used, and quantifiable results..."
              textareaClassName="w-full px-3 py-2 border border-[#c3c7cb] rounded-xl focus:outline-none focus:border-[#0058be] text-xs text-[#191c1e]"
            />
          </div>

          <div className="pt-4 border-t border-[#e0e3e5] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-[#c3c7cb] text-[#41474d] hover:bg-slate-100 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#0058be] hover:bg-[#004ca5] text-white font-medium shadow-sm transition-colors"
            >
              {saving ? 'Saving...' : initialData ? 'Update Experience' : 'Add Experience'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

