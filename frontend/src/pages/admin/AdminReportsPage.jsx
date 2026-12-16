import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  Search,
  AlertTriangle,
  Eye,
  Loader2,
  UserCheck,
  Briefcase,
  Building2,
  User as UserIcon,
  MessageSquare,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import Pagination from '../../components/common/Pagination';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';

const STATUS_TABS = [
  { key: 'all', label: 'All Reports' },
  { key: 'pending', label: 'Pending' },
  { key: 'in_review', label: 'Investigating' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'dismissed', label: 'Rejected' },
];

const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  in_review: 'bg-blue-50 text-blue-700 border-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const STATUS_LABEL = {
  pending: 'Pending',
  in_review: 'Investigating',
  resolved: 'Resolved',
  dismissed: 'Rejected',
};

const TARGET_ICONS = {
  job: Briefcase,
  company: Building2,
  user: UserIcon,
  message: MessageSquare,
};

export default function AdminReportsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [reports, setReports] = useState([]);
  const [metrics, setMetrics] = useState({
    total: 0,
    pending: 0,
    in_review: 0,
    resolved: 0,
    dismissed: 0,
    resolved_24h: 0,
    avg_response_hours: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [targetType, setTargetType] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 5;

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await moderationApi.getAdminReports({
        status: statusFilter,
        target_type: targetType,
        search: search || undefined,
        page,
        page_size: pageSize,
      });
      setReports(res.data.results || []);
      setTotalCount(res.data.count || 0);
      if (res.data.metrics) {
        setMetrics(res.data.metrics);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, targetType, search, page, showToast]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleAssignToMe = async (e, reportId) => {
    e.stopPropagation();
    try {
      await moderationApi.assignReport(reportId);
      showToast('Report assigned to you and moved to Investigating.', 'success');
      fetchReports();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to assign report.', 'error');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#191c1e]">Reports & Moderation</h1>
            <p className="text-sm text-[#717680] mt-1">
              Review flagged jobs, companies, user profiles, and chat messages.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#717680] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search reports..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20 focus:border-[#0058be]"
            />
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
                Total Pending
              </span>
              <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </span>
            </div>
            <p className="text-3xl font-bold text-[#191c1e] mt-3">{metrics.pending}</p>
            <p className="text-xs text-[#717680] mt-1">Awaiting initial triage</p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
                Investigating
              </span>
              <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0058be] flex items-center justify-center">
                <ShieldAlert className="w-4 h-4" />
              </span>
            </div>
            <p className="text-3xl font-bold text-[#191c1e] mt-3">{metrics.in_review}</p>
            <p className="text-xs text-[#717680] mt-1">Assigned to moderators</p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
                Avg Response Time
              </span>
              <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <p className="text-3xl font-bold text-[#191c1e] mt-3">{metrics.avg_response_hours}h</p>
            <p className="text-xs text-[#717680] mt-1">Mean time to resolution</p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
                Resolved (24h)
              </span>
              <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <p className="text-3xl font-bold text-[#191c1e] mt-3">{metrics.resolved_24h}</p>
            <p className="text-xs text-[#717680] mt-1">{metrics.resolved} total resolved</p>
          </div>
        </div>

        {/* Tabs & Target Filter */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 pt-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto">
              {STATUS_TABS.map((tab) => {
                const count =
                  tab.key === 'all'
                    ? metrics.total
                    : metrics[tab.key] ?? 0;
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    onClick={() => {
                      setStatusFilter(tab.key);
                      setPage(1);
                    }}
                    className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                      active
                        ? 'border-[#0058be] text-[#0058be]'
                        : 'border-transparent text-[#717680] hover:text-[#191c1e]'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full ${
                        active ? 'bg-blue-50 text-[#0058be]' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pb-2">
              <select
                value={targetType}
                onChange={(e) => {
                  setTargetType(e.target.value);
                  setPage(1);
                }}
                className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-[#191c1e] focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
              >
                <option value="all">All Entities</option>
                <option value="job">Job Postings</option>
                <option value="company">Companies</option>
                <option value="user">Users</option>
                <option value="message">Chat Messages</option>
              </select>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="py-16 flex items-center justify-center text-[#717680]">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              Loading reports...
            </div>
          ) : reports.length === 0 ? (
            <div className="py-16 text-center">
              <ShieldAlert className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#191c1e]">No reports found</p>
              <p className="text-xs text-[#717680] mt-1">Try adjusting your status tab or search query.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-[#717680]">
                    <th className="py-3 px-4">Report ID</th>
                    <th className="py-3 px-4">Entity</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Assignee</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {reports.map((report) => {
                    const TargetIcon = TARGET_ICONS[report.target_type] || ShieldAlert;
                    return (
                      <tr
                        key={report.id}
                        onClick={() => navigate(`/admin/reports/${report.id}`)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#191c1e]">
                          #RPT-{report.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                              <TargetIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#191c1e] truncate max-w-[220px]">
                                {report.target_summary?.title || `${report.target_type} #${report.target_id}`}
                              </p>
                              <p className="text-xs text-[#717680] capitalize">
                                {report.target_type} • {report.target_summary?.subtitle || 'ID ' + report.target_id}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#191c1e] max-w-[200px] truncate">
                          {report.reason}
                        </td>
                        <td className="py-3.5 px-4">
                          {report.assignee ? (
                            <span className="text-xs font-medium text-[#191c1e]">
                              {report.assignee.name}
                            </span>
                          ) : (
                            <span className="text-xs text-[#717680] italic">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                              STATUS_BADGE[report.status] || STATUS_BADGE.pending
                            }`}
                          >
                            {STATUS_LABEL[report.status] || report.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#717680] whitespace-nowrap">
                          {new Date(report.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {!report.assignee && (report.status === 'pending' || report.status === 'in_review') && (
                              <button
                                onClick={(e) => handleAssignToMe(e, report.id)}
                                title="Assign to me"
                                className="px-2.5 py-1 text-xs font-medium text-[#0058be] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors inline-flex items-center gap-1"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Claim
                              </button>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/admin/reports/${report.id}`);
                              }}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Review
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalCount > pageSize && (
            <div className="px-4 py-3 border-t border-slate-200">
              <Pagination
                currentPage={page}
                totalCount={totalCount}
                pageSize={pageSize}
                onPageChange={setPage}
                itemName="reports"
              />
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
