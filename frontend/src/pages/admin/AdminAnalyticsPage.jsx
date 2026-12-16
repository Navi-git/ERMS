import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Briefcase,
  FileText,
  Award,
  Building2,
  TrendingUp,
  TrendingDown,
  Eye,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import analyticsApi from '../../api/analyticsApi';
import { DualLineAreaChart, Sparkline } from '../../components/analytics/SimpleCharts';
import { formatMoney } from '../../utils/currency';

export default function AdminAnalyticsPage() {
  const [range, setRange] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = { range };
      if (range === 'custom' && customStart && customEnd) {
        params.start = customStart;
        params.end = customEnd;
      }
      const res = await analyticsApi.getAdminAnalytics(params);
      setData(res.data);
    } catch (err) {
      console.error('Failed to load platform analytics:', err);
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd]);

  useEffect(() => {
    if (range !== 'custom' || (customStart && customEnd)) {
      loadAnalytics();
    }
  }, [loadAnalytics, range, customStart, customEnd]);

  const kpis = data?.kpis || {};
  const viewsSummary = data?.views_summary || {};
  const viewsSeries = (viewsSummary.series || []).map((v) => ({
    label: v.date.slice(5),
    job_views: v.job_views,
    company_views: v.company_views + v.profile_views,
  }));
  const revTrends = (data?.revenue_trends || []).map((r) => ({
    label: r.month,
    revenue: r.revenue,
    prev: 0,
  }));
  const topCategories = data?.top_categories || [];
  const activeCompanies = data?.active_companies || [];
  const maxCatJobs = Math.max(...topCategories.map((c) => c.jobs_count), 1);

  const kpiCards = [
    {
      label: 'TOTAL USERS',
      value: (kpis.total_users ?? 0).toLocaleString(),
      delta: kpis.users_delta_pct,
      icon: Users,
      spark: [40, 48, 52, 60, 68, 75],
    },
    {
      label: 'JOB POSTINGS',
      value: (kpis.job_postings ?? 0).toLocaleString(),
      delta: kpis.jobs_delta_pct,
      icon: Briefcase,
      spark: [30, 35, 34, 42, 46, 52],
    },
    {
      label: 'APPLICATIONS',
      value: (kpis.applications ?? 0).toLocaleString(),
      delta: kpis.applications_delta_pct,
      icon: FileText,
      spark: [20, 28, 35, 44, 58, 70],
    },
    {
      label: 'HIRING RATE',
      value: `${kpis.hiring_rate ?? 0}%`,
      delta: kpis.hiring_rate_delta_pct,
      icon: Award,
      spark: [10, 12, 11, 14, 15, 16],
    },
    {
      label: 'COMPANIES',
      value: (kpis.companies ?? 0).toLocaleString(),
      delta: kpis.companies_delta_pct,
      icon: Building2,
      spark: [15, 18, 22, 26, 30, 35],
    },
    {
      label: 'VIEW → APPLY CONV.',
      value: `${kpis.conversion_rate ?? 0}%`,
      delta: null,
      icon: Eye,
      spark: [3, 3.2, 3.5, 3.4, 3.8, 4.0],
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#191c1e]">Platform Analytics</h1>
            <p className="text-xs text-[#717680]">
              Overview of platform performance, revenue trends, and engagement views.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['7d', '30d', '90d', 'custom'].map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase ${
                  range === r
                    ? 'bg-[#0f172a] text-white'
                    : 'bg-white border border-[#e5e8ec] text-[#41474d] hover:bg-slate-50'
                }`}
              >
                {r}
              </button>
            ))}
            {range === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1 border border-[#e5e8ec] rounded-lg text-xs bg-white"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1 border border-[#e5e8ec] rounded-lg text-xs bg-white"
                />
              </div>
            )}
          </div>
        </div>

        {/* 6 KPI Sparkline Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {kpiCards.map((card) => {
            const positive = card.delta === null || Number(card.delta) >= 0;
            return (
              <div key={card.label} className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs space-y-3">
                <div className="flex items-center justify-between text-[#717680]">
                  <span className="text-[11px] font-bold tracking-wider uppercase">{card.label}</span>
                  <card.icon className="w-4 h-4 text-[#0058be]" />
                </div>
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-extrabold text-[#191c1e]">{loading ? '—' : card.value}</p>
                  {card.delta !== null && card.delta !== undefined && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        positive ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {positive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                      {positive ? `+${card.delta}%` : `${card.delta}%`}
                    </span>
                  )}
                </div>
                <Sparkline data={card.spark} color={positive ? '#10b981' : '#e11d48'} />
              </div>
            );
          })}
        </div>

        {/* Revenue Trends + View Events */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#191c1e]">Revenue Trends (6 Months)</h2>
                <p className="text-xs text-[#717680]">
                  Active MRR: <strong className="text-[#191c1e]">{formatMoney(kpis.mrr || 0, 'INR')}</strong>
                </p>
              </div>
            </div>
            <DualLineAreaChart
              data={revTrends}
              primaryKey="revenue"
              secondaryKey=""
              primaryLabel="Monthly Revenue"
              primaryColor="#0f172a"
            />
          </div>

          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#191c1e]">Platform Views Breakdown</h2>
                <p className="text-xs text-[#717680]">
                  Jobs: <strong>{viewsSummary.job_views ?? 0}</strong> • Companies:{' '}
                  <strong>{viewsSummary.company_views ?? 0}</strong> • Profiles:{' '}
                  <strong>{viewsSummary.profile_views ?? 0}</strong>
                </p>
              </div>
            </div>
            <DualLineAreaChart
              data={viewsSeries}
              primaryKey="job_views"
              secondaryKey="company_views"
              primaryLabel="Job Views"
              secondaryLabel="Company & Profile Views"
              primaryColor="#0058be"
              secondaryColor="#94a3b8"
            />
          </div>
        </div>

        {/* Top Categories + Active Companies */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-[#191c1e]">Top Categories</h2>
            {topCategories.length === 0 ? (
              <p className="text-xs text-[#717680] py-6 text-center">No published job categories yet.</p>
            ) : (
              <div className="space-y-3">
                {topCategories.map((cat) => (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[#191c1e]">{cat.name}</span>
                      <span className="text-[#717680]">{cat.jobs_count} jobs</span>
                    </div>
                    <div className="h-2 bg-[#f1f4f6] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0f172a] rounded-full"
                        style={{ width: `${Math.max(8, Math.round((cat.jobs_count / maxCatJobs) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-[#191c1e]">Active Companies</h2>
            {activeCompanies.length === 0 ? (
              <p className="text-xs text-[#717680] py-6 text-center">No active companies with live postings.</p>
            ) : (
              <div className="divide-y divide-[#f1f4f6]">
                {activeCompanies.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#191c1e]">{c.name}</p>
                      <p className="text-[11px] text-[#717680]">{c.active_posts} active posts</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#191c1e]">{c.applications_count}</p>
                      <p className="text-[10px] text-[#717680] uppercase">APPS</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
