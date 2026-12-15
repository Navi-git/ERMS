import React, { useEffect, useState, useCallback } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { billingApi } from '../../api/billingApi';
import { useToast } from '../../context/ToastContext';
import { formatMoney } from '../../utils/currency';

export default function AdminPaymentsPage() {
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [payments, setPayments] = useState([]);
  const [filterTab, setFilterTab] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('Customer requested refund');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { search };
      if (filterTab === 'completed') params.status = 'completed';
      if (filterTab === 'failed') params.status = 'failed';
      if (filterTab === 'refunds') params.transaction_type = 'refund';

      const [sumRes, payRes] = await Promise.all([
        billingApi.adminGetRevenueSummary(),
        billingApi.adminGetPayments(params),
      ]);
      setSummary(sumRes.data);
      setPayments(payRes.data.payments || []);
    } catch {
      showToast('Failed to load payments & revenue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterTab, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    try {
      await billingApi.adminRefundPayment(refundTarget.id, refundReason);
      showToast('Refund issued successfully.', 'success');
      setRefundTarget(null);
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Refund failed.', 'error');
    }
  };

  const curr = summary?.currency || 'INR';

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#191c1e]">Payments &amp; Revenue</h1>
          <p className="text-sm text-[#595c5e]">Overview of system-wide financial transactions and revenue streams.</p>
        </div>

        {/* KPI Cards (Figma Page 14) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Today', value: formatMoney(summary?.today_revenue || 0, curr) },
            { label: 'Monthly', value: formatMoney(summary?.monthly_revenue || 0, curr) },
            { label: 'Total', value: formatMoney(summary?.total_revenue || 0, curr) },
            { label: 'Success', value: summary?.success_count ?? 0 },
            { label: 'Failed', value: summary?.failed_count ?? 0, danger: true },
            { label: 'Refunds', value: formatMoney(summary?.refunds_total || 0, curr) },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-[#e0e3e5] p-4">
              <p className="text-[11px] font-bold uppercase text-[#595c5e]">{k.label}</p>
              <p className={`text-xl font-extrabold mt-1 ${k.danger ? 'text-red-600' : 'text-[#191c1e]'}`}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Transactions Table */}
        <div className="bg-white rounded-xl border border-[#e0e3e5] overflow-hidden">
          <div className="p-4 border-b border-[#e0e3e5] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex gap-2">
              {[
                { id: 'all', label: 'All Transactions' },
                { id: 'completed', label: 'Successful' },
                { id: 'failed', label: 'Failed' },
                { id: 'refunds', label: 'Refunds' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setFilterTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    filterTab === t.id ? 'bg-[#191c1e] text-white' : 'text-[#595c5e] hover:bg-gray-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 border border-[#e0e3e5] rounded-lg px-3 py-1.5">
              <Search className="w-4 h-4 text-[#595c5e]" />
              <input
                type="text"
                placeholder="Search company or TX ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-xs focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#f7f9fb] text-xs uppercase text-[#595c5e]">
                <tr>
                  <th className="px-5 py-3">Transaction ID</th>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Date / Time</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0e3e5]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-[#595c5e]">
                      Loading transactions...
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-[#595c5e]">
                      No transactions found.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3.5 font-mono text-xs">{p.gateway_transaction_id || `PAY-${p.id}`}</td>
                      <td className="px-5 py-3.5 font-semibold text-[#191c1e]">{p.company_name}</td>
                      <td className="px-5 py-3.5 text-xs text-[#595c5e]">
                        {new Date(p.created_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 font-semibold">{formatMoney(p.amount, p.currency)}</td>
                      <td className="px-5 py-3.5 text-xs text-[#595c5e]">{p.payment_method_summary}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                            p.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : p.status === 'failed'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {p.transaction_type === 'charge' && p.status === 'completed' && (
                          <button
                            onClick={() => setRefundTarget(p)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleRefund} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#191c1e]">Issue Refund</h3>
            <p className="text-sm text-[#595c5e]">
              Refund <strong>{formatMoney(refundTarget.amount, refundTarget.currency)}</strong> to{' '}
              <strong>{refundTarget.company_name}</strong>?
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#595c5e] mb-1">Reason</label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-[#595c5e]"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg">
                Confirm Refund
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
