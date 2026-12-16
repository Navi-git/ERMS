import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CreditCard,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Users,
  AlertTriangle,
  X,
  Eye,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import Pagination from '../../components/common/Pagination';
import { billingApi } from '../../api/billingApi';
import { useToast } from '../../context/ToastContext';
import { CURRENCY_META, formatMoney } from '../../utils/currency';

const EMPTY_PLAN = {
  name: '',
  description: '',
  monthly_price: '0',
  annual_price: '0',
  currency: 'INR',
  discount_percent: '20',
  icon: 'rocket',
  max_job_postings: 10,
  max_active_jobs: 5,
  max_resume_scans: 250,
  max_interviews_per_day: 5,
  chat_enabled: true,
  interview_scheduling_enabled: true,
  company_profile_verification: true,
  priority_support: false,
  advanced_ats_enabled: false,
  analytics_enabled: false,
  display_order: 1,
  is_popular: false,
  is_custom: false,
  is_active: true,
};

export default function AdminSubscriptionsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('plans');
  const [currency, setCurrency] = useState('INR');
  const [loading, setLoading] = useState(true);

  const [plans, setPlans] = useState([]);
  const [subs, setSubs] = useState([]);
  const [kpis, setKpis] = useState({ total_mrr: '0', active_plans: 0, enterprise_count: 0, at_risk_count: 0 });
  const [payments, setPayments] = useState([]);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [paymentsTotalCount, setPaymentsTotalCount] = useState(0);
  const paymentsPageSize = 8;
  const [revSummary, setRevSummary] = useState(null);

  const [search, setSearch] = useState('');
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN);
  const [savingPlan, setSavingPlan] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, subsRes, payRes, revRes] = await Promise.all([
        billingApi.adminGetPlans(currency),
        billingApi.adminGetSubscriptions({ search }),
        billingApi.adminGetPayments({ page: paymentsPage, page_size: paymentsPageSize }),
        billingApi.adminGetRevenueSummary(),
      ]);
      setPlans(plansRes.data.plans || []);
      setSubs(subsRes.data.subscriptions || []);
      setKpis(subsRes.data.kpis || {});
      setPayments(payRes.data.payments || []);
      setPaymentsTotalCount(payRes.data.count ?? (payRes.data.payments || []).length);
      setRevSummary(revRes.data);
    } catch {
      showToast('Failed to load admin subscriptions data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [currency, search, paymentsPage, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreatePlan = () => {
    setEditingPlanId(null);
    setPlanForm({ ...EMPTY_PLAN, currency });
    setPlanModalOpen(true);
  };

  const openEditPlan = (p) => {
    setEditingPlanId(p.id);
    setPlanForm({
      name: p.name,
      description: p.description || '',
      monthly_price: String(p.monthly_price),
      annual_price: String(p.annual_price),
      currency: p.currency,
      discount_percent: String(p.discount_percent || 0),
      icon: p.icon || 'rocket',
      max_job_postings: p.max_job_postings ?? '',
      max_active_jobs: p.max_active_jobs ?? '',
      max_resume_scans: p.max_resume_scans ?? '',
      max_interviews_per_day: p.max_interviews_per_day ?? '',
      chat_enabled: p.chat_enabled,
      interview_scheduling_enabled: p.interview_scheduling_enabled,
      company_profile_verification: p.company_profile_verification,
      priority_support: p.priority_support,
      advanced_ats_enabled: p.advanced_ats_enabled,
      analytics_enabled: p.analytics_enabled,
      display_order: p.display_order,
      is_popular: p.is_popular,
      is_custom: p.is_custom,
      is_active: p.is_active,
    });
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    const payload = {
      ...planForm,
      max_job_postings: planForm.max_job_postings === '' ? null : Number(planForm.max_job_postings),
      max_active_jobs: planForm.max_active_jobs === '' ? null : Number(planForm.max_active_jobs),
      max_resume_scans: planForm.max_resume_scans === '' ? null : Number(planForm.max_resume_scans),
      max_interviews_per_day:
        planForm.max_interviews_per_day === '' ? null : Number(planForm.max_interviews_per_day),
    };
    try {
      if (editingPlanId) {
        await billingApi.adminUpdatePlan(editingPlanId, payload);
        showToast('Subscription plan updated.', 'success');
      } else {
        await billingApi.adminCreatePlan(payload);
        showToast('Subscription plan created.', 'success');
      }
      setPlanModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save plan.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const filteredSubs = subs.filter((s) => {
    if (tab === 'active') return s.status === 'active';
    if (tab === 'expired') return s.status === 'expired' || s.status === 'cancelled' || s.status === 'suspended';
    return true;
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#191c1e]">Subscription Plans &amp; Billing</h1>
            <p className="text-sm text-[#595c5e]">Manage tier limits, pricing, and organization subscriptions.</p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="px-3 py-2 bg-white border border-[#e0e3e5] rounded-lg text-sm font-medium"
            >
              {Object.entries(CURRENCY_META).map(([code, meta]) => (
                <option key={code} value={code}>
                  {meta.label}
                </option>
              ))}
            </select>
            <button
              onClick={openCreatePlan}
              className="px-4 py-2 bg-[#191c1e] text-white text-sm font-semibold rounded-lg hover:bg-black flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Create New Plan
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-[#e0e3e5]">
          {[
            { id: 'plans', label: 'Plans' },
            { id: 'active', label: 'Active Subscriptions' },
            { id: 'expired', label: 'Expired / Cancelled' },
            { id: 'payments', label: 'Subscription Payments' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                tab === t.id ? 'border-[#0058be] text-[#0058be]' : 'border-transparent text-[#595c5e]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-[#e0e3e5] p-10 text-center text-sm text-[#595c5e]">
            Loading...
          </div>
        ) : (
          <>
            {/* TAB: PLANS (Figma Page 9) */}
            {tab === 'plans' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {plans.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-[#e0e3e5] p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-[#191c1e]">{p.name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            p.is_active ? 'bg-blue-50 text-[#0058be]' : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {p.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-2xl font-extrabold text-[#191c1e] mt-3">
                        {p.is_custom ? 'Custom' : formatMoney(p.display_monthly_price, currency)}
                        {!p.is_custom && <span className="text-xs font-normal text-[#595c5e]"> / month</span>}
                      </p>
                      <p className="text-xs text-[#595c5e] mt-1">{p.description}</p>

                      <div className="mt-4 pt-4 border-t border-gray-100 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#595c5e]">Job Postings</span>
                          <span className="font-semibold">{p.max_job_postings ?? 'Unlimited'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#595c5e]">Active Jobs</span>
                          <span className="font-semibold">{p.max_active_jobs ?? 'Unlimited'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#595c5e]">Resume Scans/mo</span>
                          <span className="font-semibold">{p.max_resume_scans ?? 'Unlimited'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#595c5e]">Interviews/day</span>
                          <span className="font-semibold">{p.max_interviews_per_day ?? 'Unlimited'}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => openEditPlan(p)}
                      className="mt-5 w-full py-2 border border-[#e0e3e5] rounded-lg text-xs font-semibold text-[#191c1e] hover:bg-gray-50 flex items-center justify-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Plan
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* TAB: ACTIVE / EXPIRED SUBSCRIPTIONS (Figma Page 13) */}
            {(tab === 'active' || tab === 'expired') && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-4">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Total MRR</p>
                    <p className="text-2xl font-bold text-[#191c1e] mt-1">{formatMoney(kpis.total_mrr, 'INR')}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-4">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Active Plans</p>
                    <p className="text-2xl font-bold text-[#191c1e] mt-1">{kpis.active_plans}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-4">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Enterprise</p>
                    <p className="text-2xl font-bold text-[#191c1e] mt-1">{kpis.enterprise_count}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-4">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">At Risk / Cancelling</p>
                    <p className="text-2xl font-bold text-red-600 mt-1">{kpis.at_risk_count}</p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-[#e0e3e5] overflow-hidden">
                  <div className="p-4 border-b border-[#e0e3e5] flex items-center gap-3">
                    <Search className="w-4 h-4 text-[#595c5e]" />
                    <input
                      type="text"
                      placeholder="Search by company name or email..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="flex-1 text-sm focus:outline-none"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#f7f9fb] text-xs uppercase text-[#595c5e]">
                        <tr>
                          <th className="px-5 py-3">Company</th>
                          <th className="px-5 py-3">Plan &amp; Cycle</th>
                          <th className="px-5 py-3">Period End</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e0e3e5]">
                        {filteredSubs.map((s) => (
                          <tr key={s.id} className="hover:bg-gray-50">
                            <td className="px-5 py-3.5 font-semibold text-[#191c1e]">{s.company_name}</td>
                            <td className="px-5 py-3.5">
                              <span className="font-semibold text-[#191c1e]">{s.plan?.name}</span>{' '}
                              <span className="text-xs uppercase px-1.5 py-0.5 bg-gray-100 rounded text-[#595c5e]">
                                {s.billing_period}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-[#595c5e]">
                              {new Date(s.current_period_end_at).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                  s.status === 'active'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {s.status}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Link
                                to={`/admin/companies/${s.company}/subscription`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0058be] hover:underline"
                              >
                                <Eye className="w-3.5 h-3.5" /> Details
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SUBSCRIPTION PAYMENTS (Figma Page 12) */}
            {tab === 'payments' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Total MRR</p>
                    <p className="text-2xl font-bold text-[#191c1e] mt-1">{formatMoney(kpis.total_mrr, 'INR')}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Outstanding</p>
                    <p className="text-2xl font-bold text-[#191c1e] mt-1">
                      {formatMoney(revSummary?.outstanding_total || 0, 'INR')}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Failed Payments</p>
                    <p className="text-2xl font-bold text-red-600 mt-1">{revSummary?.failed_count || 0}</p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-[#e0e3e5] overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#e0e3e5]">
                    <h3 className="text-sm font-bold text-[#191c1e]">Recent Subscription Transactions</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#f7f9fb] text-xs uppercase text-[#595c5e]">
                        <tr>
                          <th className="px-5 py-3">Transaction ID</th>
                          <th className="px-5 py-3">Company &amp; Plan</th>
                          <th className="px-5 py-3">Amount</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e0e3e5]">
                        {payments.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-5 py-8 text-center text-[#595c5e]">
                              No subscription payments found.
                            </td>
                          </tr>
                        ) : (
                          payments.map((p) => (
                            <tr key={p.id}>
                              <td className="px-5 py-3 font-mono text-xs">{p.gateway_transaction_id || `#${p.id}`}</td>
                              <td className="px-5 py-3">
                                <p className="font-semibold text-[#191c1e]">{p.company_name}</p>
                                <p className="text-xs text-[#595c5e]">{p.plan_name}</p>
                              </td>
                              <td className="px-5 py-3 font-semibold">{formatMoney(p.amount, p.currency)}</td>
                              <td className="px-5 py-3">
                                <span className="px-2 py-0.5 rounded-full text-xs font-semibold capitalize bg-gray-100">
                                  {p.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  {paymentsTotalCount > paymentsPageSize && (
                    <Pagination
                      currentPage={paymentsPage}
                      totalCount={paymentsTotalCount}
                      pageSize={paymentsPageSize}
                      onPageChange={setPaymentsPage}
                      itemName="payments"
                    />
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* CREATE / EDIT PLAN MODAL (Figma Pages 10-11) */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSavePlan}
            className="bg-white rounded-2xl max-w-4xl w-full p-6 space-y-5 shadow-xl my-8"
          >
            <div className="flex items-center justify-between border-b border-[#e0e3e5] pb-3">
              <h3 className="text-lg font-bold text-[#191c1e]">
                {editingPlanId ? `Edit Plan: ${planForm.name}` : 'Create New Plan'}
              </h3>
              <button type="button" onClick={() => setPlanModalOpen(false)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Live Preview */}
              <div className="bg-[#f7f9fb] rounded-xl p-5 border border-[#e0e3e5] space-y-3">
                <p className="text-[11px] font-bold uppercase text-[#595c5e]">Live Preview</p>
                <h4 className="text-lg font-bold text-[#191c1e]">{planForm.name || 'Plan Name'}</h4>
                <p className="text-xs text-[#595c5e]">{planForm.description || 'Plan description'}</p>
                <p className="text-2xl font-extrabold text-[#191c1e]">
                  {planForm.is_custom ? 'Custom' : formatMoney(planForm.monthly_price, planForm.currency)}
                  {!planForm.is_custom && <span className="text-xs font-normal text-[#595c5e]"> /mo</span>}
                </p>
                <ul className="space-y-1.5 text-xs text-[#191c1e] pt-2">
                  <li>• {planForm.max_job_postings || 'Unlimited'} Job Postings</li>
                  <li>• {planForm.max_active_jobs || 'Unlimited'} Active Jobs</li>
                  <li>• {planForm.max_resume_scans || 'Unlimited'} Resume Scans/mo</li>
                </ul>
              </div>

              {/* Fields */}
              <div className="md:col-span-2 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Plan Name</label>
                    <input
                      required
                      type="text"
                      value={planForm.name}
                      onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Currency</label>
                    <select
                      value={planForm.currency}
                      onChange={(e) => setPlanForm({ ...planForm, currency: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    >
                      {Object.keys(CURRENCY_META).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#595c5e] mb-1">Description</label>
                  <input
                    type="text"
                    value={planForm.description}
                    onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Monthly Price</label>
                    <input
                      type="number"
                      step="0.01"
                      value={planForm.monthly_price}
                      onChange={(e) => setPlanForm({ ...planForm, monthly_price: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Annual Price</label>
                    <input
                      type="number"
                      step="0.01"
                      value={planForm.annual_price}
                      onChange={(e) => setPlanForm({ ...planForm, annual_price: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Max Postings</label>
                    <input
                      type="number"
                      placeholder="Unlimited"
                      value={planForm.max_job_postings}
                      onChange={(e) => setPlanForm({ ...planForm, max_job_postings: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Max Active</label>
                    <input
                      type="number"
                      placeholder="Unlimited"
                      value={planForm.max_active_jobs}
                      onChange={(e) => setPlanForm({ ...planForm, max_active_jobs: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Resume Scans</label>
                    <input
                      type="number"
                      placeholder="Unlimited"
                      value={planForm.max_resume_scans}
                      onChange={(e) => setPlanForm({ ...planForm, max_resume_scans: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#595c5e] mb-1">Interviews/day</label>
                    <input
                      type="number"
                      placeholder="Unlimited"
                      value={planForm.max_interviews_per_day}
                      onChange={(e) => setPlanForm({ ...planForm, max_interviews_per_day: e.target.value })}
                      className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-xs">
                  {[
                    ['chat_enabled', 'Chat Enabled'],
                    ['interview_scheduling_enabled', 'Interview Scheduling'],
                    ['advanced_ats_enabled', 'Advanced ATS'],
                    ['analytics_enabled', 'Analytics Dashboard'],
                    ['priority_support', 'Priority Support'],
                    ['is_popular', 'Most Popular Badge'],
                    ['is_custom', 'Custom / Enterprise'],
                    ['is_active', 'Active'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(planForm[key])}
                        onChange={(e) => setPlanForm({ ...planForm, [key]: e.target.checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#e0e3e5]">
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-[#595c5e]"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={savingPlan}
                className="px-5 py-2 bg-[#191c1e] text-white text-sm font-semibold rounded-lg hover:bg-black"
              >
                {savingPlan ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
