import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Search,
  Download,
  Loader2,
  X,
  Eye,
  Shield,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import Pagination from '../../components/common/Pagination';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';

export default function AdminAuditLogsPage() {
  const { showToast } = useToast();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [selectedLog, setSelectedLog] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await moderationApi.getAuditLogs({
        search: search || undefined,
        entity_type: entityType !== 'all' ? entityType : undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
        page,
      });
      setLogs(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load audit logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, entityType, dateFrom, dateTo, page, showToast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await moderationApi.exportAuditLogsCsv({
        search: search || undefined,
        entity_type: entityType !== 'all' ? entityType : undefined,
        from: dateFrom || undefined,
        to: dateTo || undefined,
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to export CSV.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleOpenDetail = async (logId) => {
    setLoadingDetail(true);
    try {
      const res = await moderationApi.getAuditLogDetail(logId);
      setSelectedLog(res.data);
    } catch {
      showToast('Failed to load audit entry details.', 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#717680]">
              <Shield className="w-3.5 h-3.5 text-[#0058be]" />
              <span>Super Admin • Immutable System Logs</span>
            </div>
            <h1 className="text-2xl font-bold text-[#191c1e] mt-1">Audit Trail</h1>
            <p className="text-sm text-[#717680] mt-0.5">
              Append-only log of administrative actions, moderation decisions, and system events.
            </p>
          </div>
          <button
            onClick={handleExportCsv}
            disabled={exporting}
            className="px-4 py-2 text-sm font-medium bg-white border border-slate-200 hover:bg-slate-50 text-[#191c1e] rounded-lg inline-flex items-center gap-2 self-start"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Export CSV
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#717680] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by actor, action, or entity..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
            />
          </div>

          <select
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-[#191c1e]"
          >
            <option value="all">All Entities</option>
            <option value="user">User</option>
            <option value="company">Company</option>
            <option value="job">Job</option>
            <option value="report">Report</option>
            <option value="system_setting">System Setting</option>
            <option value="help_faq">Help FAQ</option>
            <option value="help_question">Help Question</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-200 rounded-lg px-3 py-2 text-[#191c1e]"
            title="From date"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-200 rounded-lg px-3 py-2 text-[#191c1e]"
            title="To date"
          />
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="py-16 flex items-center justify-center text-[#717680]">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              Loading audit trail...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-16 text-center">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#191c1e]">No audit log entries match your filters</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-[#717680]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target Record</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {logs.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={() => handleOpenDetail(entry.id)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 text-xs text-[#717680] whitespace-nowrap">
                        {new Date(entry.created_at).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#191c1e] text-xs">{entry.actor_name}</p>
                        <p className="text-[11px] text-[#717680] capitalize">
                          {entry.actor_type?.replace('_', ' ')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-blue-50 text-[#0058be]">
                          {entry.action}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#191c1e]">
                        {entry.entity_type ? (
                          <span className="font-mono">
                            {entry.entity_type}
                            {entry.entity_id ? ` #${entry.entity_id}` : ''}
                          </span>
                        ) : (
                          <span className="text-[#717680]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#717680]">
                        {entry.ip_address || 'Internal'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(entry.id);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalCount > 15 && (
            <div className="px-4 py-3 border-t border-slate-200">
              <Pagination
                currentPage={page}
                totalCount={totalCount}
                pageSize={15}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      </div>

      {/* Audit Detail Drawer / Modal */}
      {(selectedLog || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#191c1e]">
                  Audit Entry #{selectedLog?.id}
                </h3>
                <p className="text-xs text-[#717680]">{selectedLog?.action}</p>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-[#717680] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#0058be]" />
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl">
                  <div>
                    <span className="text-[#717680]">Actor</span>
                    <p className="font-semibold text-[#191c1e] mt-0.5">
                      {selectedLog.actor_name} ({selectedLog.actor_email || 'System'})
                    </p>
                  </div>
                  <div>
                    <span className="text-[#717680]">Timestamp</span>
                    <p className="font-semibold text-[#191c1e] mt-0.5">
                      {new Date(selectedLog.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#717680]">IP Address</span>
                    <p className="font-mono text-[#191c1e] mt-0.5">
                      {selectedLog.ip_address || 'Internal'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#717680]">Request ID</span>
                    <p className="font-mono text-[#191c1e] mt-0.5">
                      {selectedLog.request_id || 'N/A'}
                    </p>
                  </div>
                </div>

                {selectedLog.old_values && (
                  <div>
                    <span className="font-semibold text-[#717680] uppercase">Old Values</span>
                    <pre className="mt-1 p-3 rounded-lg bg-rose-50/60 border border-rose-100 text-rose-900 overflow-x-auto">
                      {JSON.stringify(selectedLog.old_values, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedLog.new_values && (
                  <div>
                    <span className="font-semibold text-[#717680] uppercase">New Values</span>
                    <pre className="mt-1 p-3 rounded-lg bg-emerald-50/60 border border-emerald-100 text-emerald-900 overflow-x-auto">
                      {JSON.stringify(selectedLog.new_values, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                  <div>
                    <span className="font-semibold text-[#717680] uppercase">Details</span>
                    <pre className="mt-1 p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 overflow-x-auto">
                      {JSON.stringify(selectedLog.details, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
