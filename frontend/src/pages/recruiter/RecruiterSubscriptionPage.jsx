import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';
import RecruiterLayout from '../../layouts/RecruiterLayout';
import { billingApi } from '../../api/billingApi';
import { useToast } from '../../context/ToastContext';
import { CURRENCY_META, formatMoney } from '../../utils/currency';

export default function RecruiterSubscriptionPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('overview');
  const [currency, setCurrency] = useState('INR');
  const [billingPeriod, setBillingPeriod] = useState('monthly');
  const [loading, setLoading] = useState(true);

  const [plans, setPlans] = useState([]);
  const [addons, setAddons] = useState([]);
  const [subData, setSubData] = useState(null);
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [billingForm, setBillingForm] = useState({
    billing_name: '',
    billing_email: '',
    billing_address: '',
    tax_id: '',
  });
  const [savingBilling, setSavingBilling] = useState(false);

  // Modals
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [checkoutPreview, setCheckoutPreview] = useState(null);
  const [gatewayChoice, setGatewayChoice] = useState('mock');
  const [processingPayment, setProcessingPayment] = useState(false);

  const [successReceipt, setSuccessReceipt] = useState(null);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [showAddPmModal, setShowAddPmModal] = useState(false);
  const [newPmForm, setNewPmForm] = useState({
    card_brand: 'Visa',
    card_last4: '4242',
    card_exp_month: 12,
    card_exp_year: 2028,
    is_default: true,
  });
  const [showCancelModal, setShowCancelModal] = useState(false);

  const loadAll = useCallback(
    async (curr = currency) => {
      setLoading(true);
      try {
        const [plansRes, subRes, invRes, payRes, pmRes, billRes, addonRes] = await Promise.all([
          billingApi.getPlans(curr),
          billingApi.getSubscription(curr),
          billingApi.getInvoices(),
          billingApi.getPayments(),
          billingApi.getPaymentMethods(),
          billingApi.getBillingSettings(),
          billingApi.getAddOns(curr),
        ]);
        setPlans(plansRes.data.plans || []);
        setSubData(subRes.data);
        setInvoices(invRes.data.invoices || []);
        setPayments(payRes.data.payments || []);
        setPaymentMethods(pmRes.data.payment_methods || []);
        setBillingForm(billRes.data);
        setAddons(addonRes.data.addons || []);
      } catch (err) {
        showToast(err?.response?.data?.message || 'Failed to load subscription details.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [currency, showToast]
  );

  useEffect(() => {
    loadAll(currency);
  }, [currency, loadAll]);

  // Handle Stripe redirect return polling (?payment_id=...&status=success)
  useEffect(() => {
    const pid = searchParams.get('payment_id');
    const st = searchParams.get('status');
    if (pid && st === 'success') {
      billingApi
        .getPaymentDetail(pid)
        .then((res) => {
          if (res.data.payment?.status === 'completed') {
            setSuccessReceipt({
              payment: res.data.payment,
              invoice: res.data.invoice,
            });
            loadAll(currency);
          }
          setSearchParams({});
        })
        .catch(() => {});
    }
  }, [searchParams, setSearchParams, loadAll, currency]);

  const openCheckout = async (plan) => {
    if (plan.is_custom) {
      showToast('Please contact enterprise@talentbridge.io for custom Enterprise pricing.', 'info');
      return;
    }
    setCheckoutPlan(plan);
    try {
      const res = await billingApi.getCheckoutPreview({
        plan_id: plan.id,
        billing_period: billingPeriod,
        currency,
      });
      setCheckoutPreview(res.data);
    } catch (err) {
      showToast('Failed to load checkout preview.', 'error');
      setCheckoutPlan(null);
    }
  };

  const handleCompletePayment = async () => {
    if (!checkoutPlan) return;
    setProcessingPayment(true);
    try {
      const res = await billingApi.checkout({
        plan_id: checkoutPlan.id,
        billing_period: billingPeriod,
        currency,
        gateway: gatewayChoice,
      });
      const data = res.data;
      if (data.requires_redirect && data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }

      if (data.payment?.status === 'completed') {
        setCheckoutPlan(null);
        setSuccessReceipt({ payment: data.payment, invoice: data.invoice });
        await loadAll(currency);
        return;
      }

      // Simulated / Mock confirmation
      const confirmRes = await billingApi.confirmMockPayment(data.payment.id, {});
      setCheckoutPlan(null);
      setSuccessReceipt({
        payment: confirmRes.data.payment,
        invoice: confirmRes.data.invoice,
      });
      await loadAll(currency);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Payment failed. Please try again.', 'error');
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleDowngradeOrChange = async (plan) => {
    const current = subData?.subscription;
    if (!current || current.plan?.is_default_free) {
      openCheckout(plan);
      return;
    }
    const currPrice =
      current.billing_period === 'annual' ? Number(current.plan.annual_price) : Number(current.plan.monthly_price);
    const targetPrice = billingPeriod === 'annual' ? Number(plan.annual_price) : Number(plan.monthly_price);
    if (targetPrice < currPrice) {
      try {
        const res = await billingApi.changePlan({
          plan_id: plan.id,
          billing_period: billingPeriod,
          currency,
        });
        if (res.data.mode === 'scheduled_downgrade') {
          showToast(`Downgrade to ${plan.name} scheduled for the end of your current billing cycle.`, 'success');
          await loadAll(currency);
          return;
        }
      } catch (err) {
        showToast(err?.response?.data?.message || 'Unable to change plan.', 'error');
        return;
      }
    }
    openCheckout(plan);
  };

  const handleSaveBillingInfo = async (e) => {
    e.preventDefault();
    setSavingBilling(true);
    try {
      const res = await billingApi.updateBillingSettings(billingForm);
      setBillingForm(res.data);
      showToast('Billing information saved.', 'success');
    } catch (err) {
      showToast(err?.response?.data?.message || 'Failed to save billing details.', 'error');
    } finally {
      setSavingBilling(false);
    }
  };

  const handleDownloadPdf = async (invoice) => {
    try {
      const res = await billingApi.downloadInvoicePdf(invoice.id);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoice.invoice_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to download invoice PDF.', 'error');
    }
  };

  const handleAddPaymentMethod = async (e) => {
    e.preventDefault();
    try {
      await billingApi.addPaymentMethod({
        ...newPmForm,
        provider: 'mock',
        provider_method_id: `pm_tok_${Date.now()}`,
        type: 'credit_card',
      });
      setShowAddPmModal(false);
      showToast('Payment method added.', 'success');
      await loadAll(currency);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not add payment method.', 'error');
    }
  };

  const handleCancelSubscription = async () => {
    try {
      await billingApi.cancelSubscription(false);
      setShowCancelModal(false);
      showToast('Subscription will cancel at the end of your current billing period.', 'info');
      await loadAll(currency);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not cancel subscription.', 'error');
    }
  };

  const handleResumeSubscription = async () => {
    try {
      await billingApi.resumeSubscription();
      showToast('Auto-renewal resumed.', 'success');
      await loadAll(currency);
    } catch (err) {
      showToast(err?.response?.data?.message || 'Could not resume subscription.', 'error');
    }
  };

  const subscription = subData?.subscription;
  const usage = subData?.usage || { active_jobs: 0, job_postings_in_period: 0 };
  const limits = subData?.limits || {};
  const defaultPm = paymentMethods.find((m) => m.is_default) || paymentMethods[0];

  return (
    <RecruiterLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header + Currency Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0058be]">
              Settings &gt; Billing &amp; Subscription
            </p>
            <h1 className="text-2xl font-bold text-[#191c1e] mt-1">Billing &amp; Subscription</h1>
            <p className="text-sm text-[#595c5e]">
              Manage your plan, payment methods, billing details, and invoices.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-[#595c5e]">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="px-3 py-2 bg-white border border-[#e0e3e5] rounded-lg text-sm font-medium text-[#191c1e] focus:outline-none focus:ring-2 focus:ring-[#0058be]"
            >
              {Object.entries(CURRENCY_META).map(([code, meta]) => (
                <option key={code} value={code}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-[#e0e3e5]">
          {[
            { id: 'overview', label: 'Overview & Settings', icon: Layers },
            { id: 'plans', label: 'Pricing & Plans', icon: Sparkles },
            { id: 'history', label: 'Billing History', icon: Receipt },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-[#0058be] text-[#0058be]'
                    : 'border-transparent text-[#595c5e] hover:text-[#191c1e]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-[#e0e3e5] p-12 text-center text-sm text-[#595c5e]">
            Loading subscription details...
          </div>
        ) : (
          <>
            {/* TAB 1: OVERVIEW & BILLING SETTINGS (Figma Page 7) */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {/* Subscription Overview Card */}
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#595c5e]">
                          Subscription Overview
                        </p>
                        <div className="flex items-center gap-3 mt-2">
                          <h2 className="text-xl font-bold text-[#191c1e]">
                            {subscription?.plan?.name || 'Free'} Plan
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                            {subscription?.status || 'active'}
                          </span>
                        </div>
                        <p className="text-sm text-[#595c5e] mt-1">
                          {subscription?.plan?.is_default_free
                            ? 'Free starter tier'
                            : `${formatMoney(
                                subscription?.billing_period === 'annual'
                                  ? subscription?.plan?.display_annual_price
                                  : subscription?.plan?.display_monthly_price,
                                currency
                              )} / ${subscription?.billing_period === 'annual' ? 'year' : 'month'}`}
                          {subscription?.next_billing_at &&
                            ` • Next billing: ${new Date(subscription.next_billing_at).toLocaleDateString()}`}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setActiveTab('plans')}
                          className="px-4 py-2 bg-[#0058be] text-white text-sm font-semibold rounded-lg hover:bg-[#004ca5] transition-colors"
                        >
                          Change Plan
                        </button>
                        {!subscription?.plan?.is_default_free && !subscription?.cancel_at_period_end && (
                          <button
                            onClick={() => setShowCancelModal(true)}
                            className="px-3 py-2 border border-[#e0e3e5] text-sm font-medium text-[#595c5e] rounded-lg hover:bg-gray-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {(subscription?.cancel_at_period_end || subscription?.scheduled_plan) && (
                      <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-amber-800">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            {subscription?.scheduled_plan
                              ? `Scheduled downgrade to ${subscription.scheduled_plan.name} at period end.`
                              : `Subscription will cancel on ${new Date(
                                  subscription.current_period_end_at
                                ).toLocaleDateString()}.`}
                          </span>
                        </div>
                        <button
                          onClick={handleResumeSubscription}
                          className="px-3 py-1 bg-white border border-amber-300 rounded text-xs font-semibold text-amber-900 hover:bg-amber-100 flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> Resume
                        </button>
                      </div>
                    )}

                    {/* Usage Meters */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-[#e0e3e5]">
                      <div>
                        <div className="flex justify-between text-xs font-medium mb-1.5">
                          <span className="text-[#595c5e]">Active Job Postings</span>
                          <span className="text-[#191c1e] font-semibold">
                            {usage.active_jobs} / {limits.max_active_jobs ?? 'Unlimited'}
                          </span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0058be] rounded-full"
                            style={{
                              width: limits.max_active_jobs
                                ? `${Math.min(100, (usage.active_jobs / limits.max_active_jobs) * 100)}%`
                                : '20%',
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs font-medium mb-1.5">
                          <span className="text-[#595c5e]">Period Job Postings</span>
                          <span className="text-[#191c1e] font-semibold">
                            {usage.job_postings_in_period} / {limits.max_job_postings ?? 'Unlimited'}
                          </span>
                        </div>
                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{
                              width: limits.max_job_postings
                                ? `${Math.min(100, (usage.job_postings_in_period / limits.max_job_postings) * 100)}%`
                                : '20%',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Payment Methods Card */}
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-base font-bold text-[#191c1e]">Payment Methods</h3>
                      <button
                        onClick={() => setShowAddPmModal(true)}
                        className="text-sm font-semibold text-[#0058be] hover:underline flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" /> Add Payment Method
                      </button>
                    </div>
                    {paymentMethods.length === 0 ? (
                      <p className="text-sm text-[#595c5e]">No saved payment methods yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {paymentMethods.map((pm) => (
                          <div
                            key={pm.id}
                            className="flex items-center justify-between p-3.5 rounded-lg border border-[#e0e3e5]"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-7 rounded bg-gray-100 flex items-center justify-center text-xs font-bold text-[#191c1e]">
                                {(pm.card_brand || 'CARD').slice(0, 4).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-[#191c1e]">
                                    {pm.card_brand || pm.type} ending in {pm.card_last4 || '****'}
                                  </span>
                                  {pm.is_default && (
                                    <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-50 text-[#0058be] rounded uppercase">
                                      Primary
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#595c5e]">
                                  Expires {String(pm.card_exp_month || 12).padStart(2, '0')}/{pm.card_exp_year || 2028}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {!pm.is_default && (
                                <button
                                  onClick={() => billingApi.setDefaultPaymentMethod(pm.id).then(() => loadAll(currency))}
                                  className="text-xs font-semibold text-[#0058be] hover:underline"
                                >
                                  Set Default
                                </button>
                              )}
                              <button
                                onClick={() => billingApi.removePaymentMethod(pm.id).then(() => loadAll(currency))}
                                className="p-1.5 text-gray-400 hover:text-red-600"
                                title="Remove"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Billing Information Form */}
                  <form onSubmit={handleSaveBillingInfo} className="bg-white rounded-xl border border-[#e0e3e5] p-6 space-y-4">
                    <h3 className="text-base font-bold text-[#191c1e]">Billing Information</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#595c5e] mb-1">Company / Billing Name</label>
                        <input
                          type="text"
                          value={billingForm.billing_name}
                          onChange={(e) => setBillingForm({ ...billingForm, billing_name: e.target.value })}
                          className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#595c5e] mb-1">Billing Email</label>
                        <input
                          type="email"
                          value={billingForm.billing_email}
                          onChange={(e) => setBillingForm({ ...billingForm, billing_email: e.target.value })}
                          className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#595c5e] mb-1">Business Address</label>
                        <input
                          type="text"
                          value={billingForm.billing_address}
                          onChange={(e) => setBillingForm({ ...billingForm, billing_address: e.target.value })}
                          className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#595c5e] mb-1">GSTIN / Tax ID</label>
                        <input
                          type="text"
                          value={billingForm.tax_id}
                          onChange={(e) => setBillingForm({ ...billingForm, tax_id: e.target.value })}
                          className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingBilling}
                        className="px-4 py-2 bg-[#0058be] text-white text-sm font-semibold rounded-lg hover:bg-[#004ca5] disabled:opacity-50"
                      >
                        {savingBilling ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Right Column: Secure Checkout & Recent Invoices */}
                <div className="space-y-6">
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-6 text-center space-y-2">
                    <div className="w-10 h-10 rounded-full bg-blue-50 text-[#0058be] flex items-center justify-center mx-auto">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <h3 className="text-sm font-bold text-[#191c1e]">Secure Checkout</h3>
                    <p className="text-xs text-[#595c5e]">
                      Your payment information is tokenized and encrypted via Stripe / Gateway. Raw card details never touch our servers.
                    </p>
                  </div>

                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-[#191c1e]">Recent Invoices</h3>
                      <button
                        onClick={() => setActiveTab('history')}
                        className="text-xs font-semibold text-[#0058be] hover:underline"
                      >
                        View All
                      </button>
                    </div>
                    {invoices.length === 0 ? (
                      <p className="text-xs text-[#595c5e]">No invoices yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {invoices.slice(0, 4).map((inv) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0"
                          >
                            <div>
                              <p className="text-xs font-semibold text-[#191c1e]">{inv.invoice_number}</p>
                              <p className="text-[11px] text-[#595c5e]">{inv.issue_date}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#191c1e]">
                                {formatMoney(inv.total_amount, inv.currency)}
                              </span>
                              <button
                                onClick={() => handleDownloadPdf(inv)}
                                className="p-1 text-[#0058be] hover:bg-blue-50 rounded"
                                title="Download PDF"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PRICING & PLANS (Figma Page 2) */}
            {activeTab === 'plans' && (
              <div className="space-y-8">
                <div className="text-center space-y-3">
                  <p className="text-xs font-bold uppercase tracking-widest text-[#0058be]">Upgrade Your Pipeline</p>
                  <h2 className="text-2xl font-bold text-[#191c1e]">Pricing &amp; Plans</h2>
                  <p className="text-sm text-[#595c5e]">
                    Select the plan that best fits your recruitment volume. Upgrade, downgrade, or cancel at any time.
                  </p>
                  <div className="inline-flex items-center bg-white border border-[#e0e3e5] rounded-full p-1 mt-2">
                    <button
                      onClick={() => setBillingPeriod('monthly')}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                        billingPeriod === 'monthly' ? 'bg-[#191c1e] text-white' : 'text-[#595c5e]'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      onClick={() => setBillingPeriod('annual')}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                        billingPeriod === 'annual' ? 'bg-[#191c1e] text-white' : 'text-[#595c5e]'
                      }`}
                    >
                      Annually <span className="text-emerald-500 ml-1">-20%</span>
                    </button>
                  </div>
                </div>

                {/* Plan Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                  {plans.map((plan) => {
                    const isCurrent =
                      subscription?.plan?.id === plan.id && subscription?.billing_period === billingPeriod;
                    const price =
                      billingPeriod === 'annual'
                        ? Number(plan.display_annual_price) / 12
                        : Number(plan.display_monthly_price);
                    const isPopular = plan.is_popular;

                    return (
                      <div
                        key={plan.id}
                        className={`rounded-2xl p-6 flex flex-col justify-between border transition-shadow ${
                          isPopular
                            ? 'bg-[#0058be] text-white border-[#0058be] shadow-lg'
                            : 'bg-white text-[#191c1e] border-[#e0e3e5]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold">{plan.name}</h3>
                            {isPopular && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase">
                                Most Popular
                              </span>
                            )}
                          </div>
                          <p className={`text-xs mt-1.5 ${isPopular ? 'text-blue-100' : 'text-[#595c5e]'}`}>
                            {plan.description}
                          </p>
                          <div className="mt-5">
                            {plan.is_custom ? (
                              <span className="text-3xl font-extrabold">Custom</span>
                            ) : (
                              <>
                                <span className="text-3xl font-extrabold">{formatMoney(price, currency)}</span>
                                <span className={`text-xs ml-1 ${isPopular ? 'text-blue-100' : 'text-[#595c5e]'}`}>
                                  / mo
                                </span>
                              </>
                            )}
                          </div>

                          <ul className="mt-6 space-y-2.5 text-xs">
                            <li className="flex items-center gap-2">
                              <Check className="w-4 h-4 shrink-0" />
                              <span>
                                {plan.max_active_jobs === null ? 'Unlimited' : `Up to ${plan.max_active_jobs}`} active
                                jobs
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-4 h-4 shrink-0" />
                              <span>
                                {plan.max_job_postings === null
                                  ? 'Unlimited'
                                  : `${plan.max_job_postings} job postings / cycle`}
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-4 h-4 shrink-0" />
                              <span>
                                {plan.max_resume_scans === null
                                  ? 'Unlimited resume scans'
                                  : `${plan.max_resume_scans} resume scans / mo`}
                              </span>
                            </li>
                            {plan.interview_scheduling_enabled && (
                              <li className="flex items-center gap-2">
                                <Check className="w-4 h-4 shrink-0" />
                                <span>Interview scheduling &amp; scorecards</span>
                              </li>
                            )}
                            {plan.priority_support && (
                              <li className="flex items-center gap-2">
                                <Check className="w-4 h-4 shrink-0" />
                                <span>Priority support SLA</span>
                              </li>
                            )}
                          </ul>
                        </div>

                        <button
                          disabled={isCurrent}
                          onClick={() => handleDowngradeOrChange(plan)}
                          className={`mt-6 w-full py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                            isCurrent
                              ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                              : isPopular
                              ? 'bg-white text-[#0058be] hover:bg-blue-50'
                              : 'bg-[#191c1e] text-white hover:bg-black'
                          }`}
                        >
                          {isCurrent ? 'Current Plan' : plan.is_custom ? 'Contact Sales' : `Choose ${plan.name}`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Add-ons */}
                {addons.length > 0 && (
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-6">
                    <h3 className="text-base font-bold text-[#191c1e] mb-4">Available Add-Ons</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {addons.map((addon) => (
                        <div
                          key={addon.id}
                          className="p-4 rounded-lg border border-[#e0e3e5] flex items-center justify-between gap-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-[#191c1e]">{addon.name}</p>
                            <p className="text-xs text-[#595c5e] mt-0.5">{addon.description}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-[#191c1e]">
                              {formatMoney(addon.display_price, currency)}
                              <span className="text-xs font-normal text-[#595c5e]">/mo</span>
                            </p>
                            <button
                              onClick={() =>
                                billingApi
                                  .addSubscriptionAddOn(addon.id, 1)
                                  .then(() => {
                                    showToast(`${addon.name} added to your subscription.`, 'success');
                                    loadAll(currency);
                                  })
                                  .catch((e) => showToast(e?.response?.data?.message || 'Failed.', 'error'))
                              }
                              className="mt-1 text-xs font-semibold text-[#0058be] hover:underline"
                            >
                              + Add
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: BILLING HISTORY & INVOICES (Figma Page 6) */}
            {activeTab === 'history' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Next Billing Date</p>
                    <p className="text-lg font-bold text-[#191c1e] mt-1">
                      {subscription?.next_billing_at
                        ? new Date(subscription.next_billing_at).toLocaleDateString()
                        : 'No upcoming charge'}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-[#e0e3e5] p-5">
                    <p className="text-xs font-semibold uppercase text-[#595c5e]">Default Payment Method</p>
                    <p className="text-lg font-bold text-[#191c1e] mt-1">
                      {defaultPm
                        ? `${defaultPm.card_brand || defaultPm.type} ending in ${defaultPm.card_last4}`
                        : 'None saved'}
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-[#e0e3e5] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#e0e3e5] flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#191c1e]">Recent Invoices</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#f7f9fb] text-xs uppercase text-[#595c5e]">
                        <tr>
                          <th className="px-6 py-3">Invoice ID</th>
                          <th className="px-6 py-3">Date</th>
                          <th className="px-6 py-3">Amount</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e0e3e5]">
                        {invoices.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-8 text-center text-[#595c5e]">
                              No invoices generated yet.
                            </td>
                          </tr>
                        ) : (
                          invoices.map((inv) => (
                            <tr key={inv.id} className="hover:bg-gray-50">
                              <td className="px-6 py-3.5 font-semibold text-[#191c1e]">{inv.invoice_number}</td>
                              <td className="px-6 py-3.5 text-[#595c5e]">{inv.issue_date}</td>
                              <td className="px-6 py-3.5 font-semibold text-[#191c1e]">
                                {formatMoney(inv.total_amount, inv.currency)}
                              </td>
                              <td className="px-6 py-3.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                    inv.status === 'paid'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : inv.status === 'overdue'
                                      ? 'bg-red-50 text-red-700'
                                      : 'bg-gray-100 text-gray-700'
                                  }`}
                                >
                                  {inv.status}
                                </span>
                              </td>
                              <td className="px-6 py-3.5 text-right space-x-2">
                                <button
                                  onClick={() => setSelectedInvoice(inv)}
                                  className="text-xs font-semibold text-[#0058be] hover:underline"
                                >
                                  View
                                </button>
                                <button
                                  onClick={() => handleDownloadPdf(inv)}
                                  className="text-xs font-semibold text-[#191c1e] hover:underline"
                                >
                                  PDF
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Payments & Refunds Table */}
                <div className="bg-white rounded-xl border border-[#e0e3e5] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#e0e3e5] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#191c1e]">Payments &amp; Refunds</h3>
                    {(() => {
                      const completedRefunds = payments.filter(
                        (p) => p.transaction_type === 'refund' && p.status === 'completed'
                      );
                      if (completedRefunds.length === 0) return null;
                      const totalRefunded = completedRefunds.reduce(
                        (sum, p) => sum + Number(p.amount || 0),
                        0
                      );
                      return (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          Total Refunded: {formatMoney(totalRefunded, completedRefunds[0].currency || curr)}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#f7f9fb] text-xs uppercase text-[#595c5e]">
                        <tr>
                          <th className="px-6 py-3">Transaction ID</th>
                          <th className="px-6 py-3">Type</th>
                          <th className="px-6 py-3">Plan / Details</th>
                          <th className="px-6 py-3">Date</th>
                          <th className="px-6 py-3">Amount</th>
                          <th className="px-6 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e0e3e5]">
                        {payments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-6 py-8 text-center text-[#595c5e]">
                              No payment or refund transactions yet.
                            </td>
                          </tr>
                        ) : (
                          payments.map((p) => {
                            const isRefund = p.transaction_type === 'refund';
                            return (
                              <tr key={p.id} className="hover:bg-gray-50">
                                <td className="px-6 py-3.5 font-mono text-xs text-[#191c1e]">
                                  {p.gateway_transaction_id || `PAY-${p.id}`}
                                </td>
                                <td className="px-6 py-3.5">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                      isRefund
                                        ? 'bg-rose-50 text-rose-700'
                                        : 'bg-blue-50 text-[#0058be]'
                                    }`}
                                  >
                                    {p.transaction_type || 'charge'}
                                  </span>
                                </td>
                                <td className="px-6 py-3.5 text-[#191c1e]">
                                  <div className="font-medium">
                                    {p.plan_name || 'Subscription'}
                                    {p.invoice_number ? ` • ${p.invoice_number}` : ''}
                                  </div>
                                  {isRefund && p.failure_reason && (
                                    <div className="text-xs text-[#595c5e] mt-0.5">{p.failure_reason}</div>
                                  )}
                                </td>
                                <td className="px-6 py-3.5 text-[#595c5e]">
                                  {new Date(p.paid_at || p.created_at).toLocaleDateString()}
                                </td>
                                <td
                                  className={`px-6 py-3.5 font-semibold ${
                                    isRefund ? 'text-rose-700' : 'text-[#191c1e]'
                                  }`}
                                >
                                  {isRefund ? '-' : ''}
                                  {formatMoney(p.amount, p.currency)}
                                </td>
                                <td className="px-6 py-3.5">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                      p.status === 'completed'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : p.status === 'refunded'
                                        ? 'bg-amber-50 text-amber-700'
                                        : p.status === 'failed'
                                        ? 'bg-red-50 text-red-700'
                                        : 'bg-gray-100 text-gray-700'
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* CHECKOUT MODAL (Figma Page 3) */}
      {checkoutPlan && checkoutPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#191c1e]">Secure Checkout</h3>
              <button onClick={() => setCheckoutPlan(null)} className="p-1 text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#0058be] text-white rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">Selected Plan</p>
                  <h4 className="text-xl font-bold mt-1">{checkoutPlan.name}</h4>
                  <p className="text-2xl font-extrabold mt-3">
                    {formatMoney(checkoutPreview.subtotal, checkoutPreview.currency)}
                    <span className="text-xs font-normal text-blue-100 ml-1">/{billingPeriod}</span>
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-white/20 text-xs text-blue-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>PCI-safe tokenized gateway checkout</span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#595c5e] mb-1.5">Payment Gateway</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGatewayChoice('mock')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        gatewayChoice === 'mock'
                          ? 'border-[#0058be] bg-blue-50 text-[#0058be]'
                          : 'border-[#e0e3e5] text-[#595c5e]'
                      }`}
                    >
                      Simulated Card
                    </button>
                    <button
                      type="button"
                      onClick={() => setGatewayChoice('stripe')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        gatewayChoice === 'stripe'
                          ? 'border-[#0058be] bg-blue-50 text-[#0058be]'
                          : 'border-[#e0e3e5] text-[#595c5e]'
                      }`}
                    >
                      Stripe Checkout
                    </button>
                  </div>
                </div>

                <div className="bg-[#f7f9fb] rounded-xl p-4 space-y-2 text-sm">
                  <div className="flex justify-between text-[#595c5e]">
                    <span>Subtotal</span>
                    <span>{formatMoney(checkoutPreview.subtotal, checkoutPreview.currency)}</span>
                  </div>
                  <div className="flex justify-between text-[#595c5e]">
                    <span>
                      {checkoutPreview.tax_label} ({checkoutPreview.tax_rate}%)
                    </span>
                    <span>{formatMoney(checkoutPreview.tax_amount, checkoutPreview.currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#191c1e] pt-2 border-t border-[#e0e3e5]">
                    <span>Total Due Today</span>
                    <span>{formatMoney(checkoutPreview.total_amount, checkoutPreview.currency)}</span>
                  </div>
                </div>

                <button
                  disabled={processingPayment}
                  onClick={handleCompletePayment}
                  className="w-full py-2.5 bg-[#191c1e] text-white text-sm font-semibold rounded-lg hover:bg-black disabled:opacity-50"
                >
                  {processingPayment ? 'Processing...' : 'Complete Payment →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT SUCCESS MODAL (Figma Page 4) */}
      {successReceipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-xl bg-[#0058be] text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-[#191c1e]">Payment Successful!</h3>
            <p className="text-xs text-[#595c5e]">
              Your subscription is confirmed. All plan features are now unlocked and ready to use.
            </p>
            <div className="bg-[#f7f9fb] rounded-xl p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[#595c5e]">Plan Name</span>
                <span className="font-semibold text-[#191c1e]">{successReceipt.payment?.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#595c5e]">Billing Cycle</span>
                <span className="font-semibold text-[#191c1e] capitalize">
                  {successReceipt.payment?.billing_period}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#595c5e]">Amount Paid</span>
                <span className="font-bold text-[#191c1e]">
                  {formatMoney(successReceipt.payment?.amount, successReceipt.payment?.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#595c5e]">Transaction ID</span>
                <span className="font-mono text-[#191c1e]">{successReceipt.payment?.gateway_transaction_id}</span>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => {
                  setSuccessReceipt(null);
                  navigate('/dashboard');
                }}
                className="flex-1 py-2 bg-[#0058be] text-white text-xs font-semibold rounded-lg"
              >
                Go to Dashboard
              </button>
              {successReceipt.invoice && (
                <button
                  onClick={() => {
                    const inv = successReceipt.invoice;
                    setSuccessReceipt(null);
                    setSelectedInvoice(inv);
                  }}
                  className="flex-1 py-2 border border-[#e0e3e5] text-xs font-semibold rounded-lg text-[#191c1e]"
                >
                  View Receipt
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* INVOICE DETAIL MODAL (Figma Page 5) */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#191c1e]">Invoice Details</h3>
                <p className="text-xs text-[#595c5e]">
                  {selectedInvoice.invoice_number} • Issued {selectedInvoice.issue_date}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 capitalize">
                {selectedInvoice.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-bold uppercase text-[#595c5e] mb-1">Billed From</p>
                <p className="font-semibold text-[#191c1e]">TalentBridge Technologies Pvt. Ltd.</p>
                <p className="text-[#595c5e]">Bengaluru, Karnataka, India</p>
              </div>
              <div>
                <p className="font-bold uppercase text-[#595c5e] mb-1">Billed To</p>
                <p className="font-semibold text-[#191c1e]">
                  {selectedInvoice.billing_name || selectedInvoice.company_name}
                </p>
                <p className="text-[#595c5e]">{selectedInvoice.billing_email}</p>
                <p className="text-[#595c5e]">{selectedInvoice.billing_address}</p>
              </div>
            </div>

            <table className="w-full text-xs border-t border-b border-[#e0e3e5]">
              <thead>
                <tr className="text-[#595c5e] border-b border-[#e0e3e5]">
                  <th className="py-2 text-left">Description</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(selectedInvoice.line_items?.items || []).map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 font-medium text-[#191c1e]">{item.description}</td>
                    <td className="py-2.5 text-right text-[#595c5e]">{item.quantity}</td>
                    <td className="py-2.5 text-right font-semibold text-[#191c1e]">
                      {formatMoney(item.amount, selectedInvoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between text-xs">
              <div className="text-[#595c5e]">
                <p className="font-semibold text-[#191c1e]">Payment Method</p>
                <p>{selectedInvoice.payment_method_summary || 'Gateway Payment'}</p>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-[#595c5e]">
                  Subtotal: {formatMoney(selectedInvoice.subtotal, selectedInvoice.currency)}
                </p>
                <p className="text-[#595c5e]">
                  {selectedInvoice.currency === 'INR' ? 'GST' : 'VAT'} ({selectedInvoice.tax_rate}%):{' '}
                  {formatMoney(selectedInvoice.tax_amount, selectedInvoice.currency)}
                </p>
                <p className="text-sm font-bold text-[#191c1e]">
                  Total: {formatMoney(selectedInvoice.total_amount, selectedInvoice.currency)}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 text-xs font-semibold text-[#595c5e]"
              >
                Close
              </button>
              <button
                onClick={() => handleDownloadPdf(selectedInvoice)}
                className="px-4 py-2 bg-[#191c1e] text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD PAYMENT METHOD MODAL */}
      {showAddPmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddPaymentMethod} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#191c1e]">Add Payment Method (Tokenized)</h3>
            <div>
              <label className="block text-xs font-semibold text-[#595c5e] mb-1">Card Brand</label>
              <select
                value={newPmForm.card_brand}
                onChange={(e) => setNewPmForm({ ...newPmForm, card_brand: e.target.value })}
                className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
              >
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="RuPay">RuPay</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#595c5e] mb-1">Last 4 Digits</label>
              <input
                type="text"
                maxLength={4}
                required
                value={newPmForm.card_last4}
                onChange={(e) => setNewPmForm({ ...newPmForm, card_last4: e.target.value })}
                className="w-full px-3 py-2 border border-[#e0e3e5] rounded-lg text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddPmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#595c5e]"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 bg-[#0058be] text-white text-xs font-semibold rounded-lg">
                Save Method
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CANCEL SUBSCRIPTION MODAL */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#191c1e]">Cancel Subscription?</h3>
            <p className="text-sm text-[#595c5e]">
              Your plan will remain active until the end of your current billing cycle, after which your account will revert to the Free Starter tier.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCancelModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#595c5e]"
              >
                Keep Plan
              </button>
              <button
                onClick={handleCancelSubscription}
                className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </RecruiterLayout>
  );
}
