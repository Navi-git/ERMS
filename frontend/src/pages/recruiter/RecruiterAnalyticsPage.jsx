import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Clock,
  CheckCircle2,
  Briefcase,
  Download,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import RecruiterLayout from '../../layouts/RecruiterLayout';
import analyticsApi from '../../api/analyticsApi';
import { DualLineAreaChart, DonutChart } from '../../components/analytics/SimpleCharts';

const SOURCE_COLORS = ['#0f172a', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6'];

export default function RecruiterAnalyticsPage() {
  const [range, setRange] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = { range };
      if (departmentId) params.department_id = departmentId;
      if (range === 'custom' && customStart && customEnd) {
        params.start = customStart;
        params.end = customEnd;
      }
      const res = await analyticsApi.getCompanyAnalytics(params);
      setData(res.data);
    } catch (err) {
      console.error('Failed to load company analytics:', err);
    } finally {
      setLoading(false);
    }
  }, [range, departmentId, customStart, customEnd]);

  useEffect(() => {
    if (range !== 'custom' || (customStart && customEnd)) {
      loadAnalytics();
    }
  }, [loadAnalytics, range, customStart, customEnd]);

  const kpis = data?.kpis || {};
  const velocityChart = (data?.inbound_velocity || []).map((d) => ({
    label: d.date.slice(5),
    applications: d.applications,
    screened: d.screened,
  }));
  const funnel = data?.pipeline_conversion || [];
  const bottleneck = data?.bottleneck_insight;
  const channels = data?.channel_attribution || [];
  const requisitions = data?.requisition_performance || [];
  const departments = data?.departments || [];

  const handleExportCsv = () => {
    const headers = ['Requisition', 'Department', 'Applications', 'In Pipeline', 'Hired', 'Avg Days', 'Conversion %', 'Velocity'];
    const rows = requisitions.map((r) => [
      `"${r.job_title.replace(/"/g, '""')}"`,
      `"${r.department.replace(/"/g, '""')}"`,
      r.applications,
      r.in_pipeline,
      r.hired,
      r.avg_time_days,
      r.conversion_pct,
      r.velocity,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `company_analytics_${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const donutSegments = channels.map((ch, idx) => ({
    label: ch.source,
    value: ch.count,
    color: SOURCE_COLORS[idx % SOURCE_COLORS.length],
  }));

  return (
    <RecruiterLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#191c1e] tracking-tight">
              Company Analytics
            </h1>
            <p className="text-xs text-[#71787e] mt-0.5">
              Real-time recruitment metrics, pipeline health, source attribution, and conversion efficiency.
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
                    : 'bg-white border border-[#e0e3e5] text-[#41474d] hover:bg-slate-50'
                }`}
              >
                {r}
              </button>
            ))}
            {range === 'custom' && (
              <>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1 border border-[#e0e3e5] rounded-lg text-xs bg-white"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1 border border-[#e0e3e5] rounded-lg text-xs bg-white"
                />
              </>
            )}
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="px-3 py-1.5 border border-[#e0e3e5] rounded-lg text-xs bg-white font-semibold text-[#191c1e]"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-semibold rounded-lg"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Applications</span>
              <Users className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">
                {loading ? '—' : kpis.total_applications ?? 0}
              </span>
              <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-0.5">
                <TrendingUp className="w-3 h-3" />
                {kpis.total_applications_delta_pct >= 0 ? `+${kpis.total_applications_delta_pct ?? 0}%` : `${kpis.total_applications_delta_pct}%`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Across selected period</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Avg. Time to Hire</span>
              <Clock className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">
                {loading ? '—' : `${kpis.avg_time_to_hire_days ?? 0}d`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Apply to offer acceptance</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Offer Acceptance</span>
              <CheckCircle2 className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">
                {loading ? '—' : `${kpis.offer_acceptance_rate ?? 0}%`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">
              {kpis.offers_extended ?? 0} extended • {kpis.offers_accepted ?? 0} accepted • {kpis.offers_declined ?? 0} declined
            </p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Active Postings</span>
              <Briefcase className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">
                {loading ? '—' : kpis.active_postings ?? 0}
              </span>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                {kpis.draft_postings ?? 0} drafts
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Live open requisitions</p>
          </div>
        </div>

        {/* Inbound Velocity & Pipeline Conversion */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#191c1e]">Applications Inbound Velocity</h2>
              <p className="text-xs text-[#71787e]">Daily candidate inflow vs screened &amp; reviewed</p>
            </div>
            <DualLineAreaChart
              data={velocityChart}
              primaryKey="applications"
              secondaryKey="screened"
              primaryLabel="Total Applications"
              secondaryLabel="Screened / Reviewed"
              primaryColor="#0f172a"
              secondaryColor="#2563eb"
            />
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#191c1e]">Pipeline Conversion</h2>
              <p className="text-xs text-[#71787e]">End-to-end stage distribution &amp; drop-off</p>
            </div>
            <div className="space-y-3">
              {funnel.map((step, idx) => (
                <div key={step.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#191c1e]">
                      {idx + 1}. {step.label}
                    </span>
                    <span className="text-[#41474d] font-bold">
                      {step.count} <span className="text-[#71787e] font-normal">({step.pct_of_total}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#f1f4f6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0f172a] rounded-full transition-all"
                      style={{ width: `${Math.max(4, step.pct_of_total)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {bottleneck && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Drop-off is sharpest between <strong>{bottleneck.from_stage}</strong> and{' '}
                  <strong>{bottleneck.to_stage}</strong> ({bottleneck.drop_pct}%).
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Channel Attribution & Requisition Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-[#191c1e]">Channel Attribution</h2>
            <DonutChart
              segments={donutSegments}
              centerValue={String(kpis.total_applications ?? 0)}
              centerLabel="SOURCES"
            />
            <div className="space-y-2.5 pt-2">
              {channels.length === 0 ? (
                <p className="text-xs text-[#71787e] text-center">No source data in this period.</p>
              ) : (
                channels.map((ch, idx) => (
                  <div key={ch.source} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: SOURCE_COLORS[idx % SOURCE_COLORS.length] }}
                      />
                      <span className="font-semibold capitalize text-[#191c1e]">{ch.source.replace('_', ' ')}</span>
                    </div>
                    <span className="text-[#41474d]">
                      <strong>{ch.percentage}%</strong> ({ch.count}) • {ch.hire_rate_pct}% hired
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#191c1e]">Requisition Performance</h2>
              <Link to="/recruiter/jobs" className="text-xs font-semibold text-[#0058be] hover:underline">
                View All Roles &rarr;
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#f7f9fb] text-[11px] uppercase text-[#71787e]">
                  <tr>
                    <th className="px-4 py-2.5">Requisition</th>
                    <th className="px-4 py-2.5">Applications</th>
                    <th className="px-4 py-2.5">Pipeline</th>
                    <th className="px-4 py-2.5">Avg Time</th>
                    <th className="px-4 py-2.5">Conversion</th>
                    <th className="px-4 py-2.5">Velocity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f4f6]">
                  {requisitions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#71787e]">
                        No requisitions found.
                      </td>
                    </tr>
                  ) : (
                    requisitions.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <Link to={`/recruiter/jobs/${r.id}/overview`} className="font-bold text-[#191c1e] hover:text-[#0058be]">
                            {r.job_title}
                          </Link>
                          <p className="text-[11px] text-[#71787e]">{r.department}</p>
                        </td>
                        <td className="px-4 py-3 font-semibold">{r.applications}</td>
                        <td className="px-4 py-3">{r.in_pipeline}</td>
                        <td className="px-4 py-3">{r.avg_time_days}d</td>
                        <td className="px-4 py-3 font-semibold">{r.conversion_pct}%</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.velocity === 'High Velocity'
                                ? 'bg-blue-50 text-blue-700'
                                : r.velocity === 'Needs Attention'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {r.velocity}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </RecruiterLayout>
  );
}
