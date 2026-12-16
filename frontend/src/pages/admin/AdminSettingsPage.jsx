import React, { useState, useEffect } from 'react';
import { UploadCloud, Save, RotateCcw, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';
import { resolvePhotoUrl } from '../../utils/imageUrl';

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Kolkata',
  'Asia/Singapore',
];

const LANGUAGES = [
  { code: 'en-US', label: 'English (United States)' },
  { code: 'en-GB', label: 'English (United Kingdom)' },
];

export default function AdminSettingsPage() {
  const { showToast } = useToast();

  const [initialState, setInitialState] = useState(null);
  const [form, setForm] = useState({
    platform_name: 'TalentBridge',
    contact_email: 'admin@talentbridge.com',
    brand_logo_url: '',
    default_timezone: 'UTC',
    system_language: 'en-US',
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await moderationApi.getAdminGeneralSettings();
        setForm(res.data);
        setInitialState(res.data);
        setLogoPreview(resolvePhotoUrl(res.data.brand_logo_url) || '');
      } catch (err) {
        showToast(err.response?.data?.message || 'Failed to load settings.', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [showToast]);

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'svg' || file.type === 'image/svg+xml') {
      showToast('SVG logos are disabled for security. Please upload PNG, JPG, or WebP.', 'error');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Only PNG, JPG, and WebP images are allowed.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Logo must be 2MB or smaller.', 'error');
      return;
    }
    setLogoFile(file);
    setRemoveLogo(false);
    setLogoPreview(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleDiscard = () => {
    if (!initialState) return;
    setForm(initialState);
    setLogoFile(null);
    setRemoveLogo(false);
    setLogoPreview(resolvePhotoUrl(initialState.brand_logo_url) || '');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('platform_name', form.platform_name);
      fd.append('contact_email', form.contact_email);
      fd.append('default_timezone', form.default_timezone);
      fd.append('system_language', form.system_language);
      if (logoFile) {
        fd.append('logo', logoFile);
      } else if (removeLogo) {
        fd.append('remove_logo', 'true');
      }

      const res = await moderationApi.updateAdminGeneralSettings(fd);
      setForm(res.data);
      setInitialState(res.data);
      setLogoFile(null);
      setRemoveLogo(false);
      setLogoPreview(resolvePhotoUrl(res.data.brand_logo_url) || '');
      window.dispatchEvent(new CustomEvent('erms:brand_settings.updated', { detail: res.data }));
      showToast('General settings saved.', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="py-24 flex items-center justify-center text-[#717680]">
          <Loader2 className="w-6 h-6 animate-spin mr-2" />
          Loading settings...
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <form onSubmit={handleSave} className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#191c1e]">General Settings</h1>
          <p className="text-sm text-[#717680] mt-1">
            Manage core platform identity and regional preferences. Security secrets and infrastructure keys are managed via environment configuration.
          </p>
        </div>

        {/* Platform Identity */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <h2 className="text-base font-bold text-[#191c1e]">Platform Identity</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
                Platform Name
              </label>
              <input
                type="text"
                required
                value={form.platform_name}
                onChange={(e) => setForm({ ...form, platform_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
                Primary Contact Email
              </label>
              <input
                type="email"
                required
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
              Brand Logo
            </label>
            <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center bg-slate-50/50">
              {logoPreview ? (
                <div className="flex flex-col items-center gap-3">
                  <img
                    src={logoPreview}
                    alt="Brand Logo"
                    className="h-14 object-contain rounded"
                  />
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-medium text-[#0058be] hover:underline cursor-pointer">
                      Replace image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleLogoChange}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoPreview('');
                        setRemoveLogo(true);
                      }}
                      className="text-xs font-medium text-rose-600 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer flex flex-col items-center gap-2">
                  <UploadCloud className="w-7 h-7 text-[#717680]" />
                  <span className="text-sm font-medium text-[#191c1e]">
                    Click to upload brand logo
                  </span>
                  <span className="text-xs text-[#717680]">
                    PNG, JPG, or WebP only (max. 2MB)
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleLogoChange}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Localization */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-[#191c1e]">Localization</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
                Default Timezone
              </label>
              <select
                value={form.default_timezone}
                onChange={(e) => setForm({ ...form, default_timezone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
                System Language
              </label>
              <select
                value={form.system_language}
                onChange={(e) => setForm({ ...form, system_language: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Security note */}
        <div className="flex items-center gap-2.5 text-xs text-[#717680] px-1">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Changes are logged to the immutable Audit Trail automatically.</span>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleDiscard}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Discard Changes
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold bg-[#0058be] text-white hover:bg-[#004699] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save General Settings
          </button>
        </div>
      </form>
    </AdminLayout>
  );
}
