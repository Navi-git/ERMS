import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, CreditCard, ShieldAlert, CheckCircle2 } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { billingApi } from '../../api/billingApi';
import { useToast } from '../../context/ToastContext';
import { formatMoney } from '../../utils/currency';

export default function AdminCompanySubscriptionDetailPage() {
  const { id } = useParams();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await billingApi.adminGetCompanySubscription(id);
      setData(res.data);
    } catch {
      showToast('Failed to load company subscription details.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (action) => {
    try {
      await billingApi.adminUpdateCompanySubscription(id, action);
      showToast(`Subscription ${action}ed.`, 'success');
      await load();
    } catch {
      showToast('Action failed.', 'error');
    }
  };

  const handleDownloadPdf = async (inv) => {
    try {
      const res = await billingApi.adminDownloadInvoicePdf(inv.id);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${inv.invoice_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to download PDF.', 'error');
    }
  };

  const sub = data?.subscription;
  const usage = data?.usage || {};
  const limits = data?.limits || {};

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link to="/admin/subscriptions" className="text-xs font-semibold text-[#0058be] flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Subscriptions
            </Link>
            <h1 className="text-2xl font-bold text-[#191c1e] mt-1">
              {data?.company?.name || 'Company'} — Subscription
            </h1>
          </div>
          {sub && (
            <div className="flex gap-2">
              {sub.status === 'active' ? (
                <button
                  onClick={() => handleAction('suspend')}
                  className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4" /> Suspend Subscription
                </button>
              ) : (
                <button
                  onClick={() => handleAction('reactivate')}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Reactivate
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-[#e0e3e5] p-10 text-center text-sm text-[#595c5e]">
            Loading...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-[#191c1e]">{sub?.plan?.name} Plan</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 uppercase">
                        {sub?.status}
                      </span>
                    </div>
                    <p className="text-sm text-[#595c5e] mt-1">{sub?.plan?.description}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#595c5e] uppercase font-semibold">Billing Cycle</p>
                    <p className="text-lg font-bold text-[#191c1e] capitalize">{sub?.billing_period}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-[#e0e3e5]">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Active Job Posts</span>
                      <span>
                        {usage.active_jobs ?? 0} / {limits.max_active_jobs ?? 'Unlimited'}
                      </span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0058be] w-1/3" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Period Postings</span>
                      <span>
                        {usage.job_postings_in_period ?? 0} / {limits.max_job_postings ?? 'Unlimited'}
                      </span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 w-1/3" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                <h3 className="text-base font-bold text-[#191c1e] mb-3">Active Add-ons</h3>
                {sub?.active_addons?.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sub.active_addons.map((a) => (
                      <div key={a.id} className="p-3 rounded-lg border border-[#e0e3e5]">
                        <p className="text-sm font-semibold text-[#191c1e]">{a.addon_name}</p>
                        <p className="text-xs text-[#595c5e]">Qty: {a.quantity}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#595c5e]">No active add-ons.</p>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                <h3 className="text-sm font-bold text-[#191c1e] mb-3">Payment Method</h3>
                {data?.default_payment_method ? (
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-[#0058be]" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#191c1e]">
                        {data.default_payment_method.card_brand} ending in {data.default_payment_method.card_last4}
                      </p>
                      <p className="text-[#595c5e]">
                        Expires {data.default_payment_method.card_exp_month}/{data.default_payment_method.card_exp_year}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#595c5e]">No payment method on file.</p>
                )}
              </div>

              <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                <h3 className="text-sm font-bold text-[#191c1e] mb-3">Recent Invoices</h3>
                {data?.recent_invoices?.length ? (
                  <div className="space-y-2.5">
                    {data.recent_invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-[#191c1e]">{inv.invoice_number}</p>
                          <p className="text-[#595c5e]">{inv.issue_date}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">{formatMoney(inv.total_amount, inv.currency)}</span>
                          <button onClick={() => handleDownloadPdf(inv)} className="text-[#0058be]">
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#595c5e]">No invoices yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
