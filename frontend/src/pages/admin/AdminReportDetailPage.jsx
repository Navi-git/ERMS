import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldAlert,
  UserCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PauseCircle,
  Ban,
  Trash2,
  Paperclip,
  Send,
  Loader2,
  ExternalLink,
  FileText,
  Clock,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';

const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  in_review: 'bg-blue-50 text-blue-700 border-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function AdminReportDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [report, setReport] = useState(null);
  const [entityNotes, setEntityNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noteInput, setNoteInput] = useState('');
  const [modNoteInput, setModNoteInput] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, notesRes] = await Promise.all([
        moderationApi.getAdminReportDetail(id),
        moderationApi.getEntityNotes('report', id),
      ]);
      setReport(repRes.data);
      setEntityNotes(notesRes.data || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load report detail.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleAssignToMe = async () => {
    setSubmitting(true);
    try {
      await moderationApi.assignReport(id);
      showToast('Report assigned to you.', 'success');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to assign report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddActivityNote = async (e) => {
    e.preventDefault();
    if (!noteInput.trim() && !evidenceFile) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('activity_type', evidenceFile ? 'evidence' : 'note');
      fd.append('content', noteInput.trim());
      if (evidenceFile) fd.append('file', evidenceFile);
      await moderationApi.addReportActivity(id, fd);
      setNoteInput('');
      setEvidenceFile(null);
      showToast('Activity recorded.', 'success');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add activity.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddEntityNote = async (e) => {
    e.preventDefault();
    if (!modNoteInput.trim()) return;
    setSubmitting(true);
    try {
      await moderationApi.addEntityNote('report', id, modNoteInput.trim());
      setModNoteInput('');
      showToast('Internal mod note saved.', 'success');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save mod note.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (action) => {
    setSubmitting(true);
    try {
      await moderationApi.resolveReport(id, { action, note: resolutionNote });
      showToast(`Report resolved with action: ${action.replace('_', ' ')}`, 'success');
      fetchAll();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to resolve report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="py-24 flex items-center justify-center text-[#717680]">
          <Loader2 className="w-6 h-6 animate-spin mr-2" />
          Loading report...
        </div>
      </AdminLayout>
    );
  }

  if (!report) {
    return (
      <AdminLayout>
        <div className="py-24 text-center">
          <p className="text-sm font-medium text-[#191c1e]">Report not found.</p>
          <button
            onClick={() => navigate('/admin/reports')}
            className="mt-3 text-sm text-[#0058be] hover:underline"
          >
            Back to Moderation Queue
          </button>
        </div>
      </AdminLayout>
    );
  }

  const snap = report.target_snapshot || {};
  const isClosed = report.status === 'resolved' || report.status === 'dismissed';
  const evidenceActivities = (report.activities || []).filter((a) => a.file_url);

  const getTargetLink = () => {
    if (report.target_type === 'job') return `/admin/jobs/${report.target_id}`;
    if (report.target_type === 'company') return `/admin/companies/${report.target_id}`;
    if (report.target_type === 'user') return `/admin/users/${report.target_id}`;
    return null;
  };
  const targetLink = getTargetLink();

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <button
              onClick={() => navigate('/admin/reports')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#717680] hover:text-[#191c1e] mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Moderation Queue
            </button>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-[#191c1e]">
                Review: Flagged {report.target_type.charAt(0).toUpperCase() + report.target_type.slice(1)}
              </h1>
              <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                #RPT-{report.id}
              </span>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  STATUS_BADGE[report.status] || STATUS_BADGE.pending
                }`}
              >
                {report.status.replace('_', ' ')}
              </span>
            </div>
          </div>

          {!isClosed && (
            <button
              onClick={handleAssignToMe}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-white border border-slate-200 hover:bg-slate-50 text-[#191c1e] rounded-lg inline-flex items-center gap-2"
            >
              <UserCheck className="w-4 h-4 text-[#0058be]" />
              {report.assignee ? `Assigned: ${report.assignee.name}` : 'Assign to Me'}
            </button>
          )}
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns */}
          <div className="lg:col-span-2 space-y-6">
            {/* Target Snapshot */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#717680]">
                    Reported {report.target_type}
                  </span>
                  <h2 className="text-lg font-bold text-[#191c1e] mt-1">
                    {snap.title || `${report.target_type} #${report.target_id}`}
                  </h2>
                  {snap.subtitle && (
                    <p className="text-sm text-[#717680] mt-0.5">{snap.subtitle}</p>
                  )}
                </div>
                {targetLink && (
                  <button
                    onClick={() => navigate(targetLink)}
                    className="px-3 py-1.5 text-xs font-medium text-[#0058be] bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 shrink-0"
                  >
                    Inspect Entity
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                <span className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 font-medium">
                  {snap.open_flags_count ?? 0} Open Flags
                </span>
                <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 font-medium">
                  {snap.flags_last_30_days ?? 0} Flags in Last 30 Days
                </span>
                {snap.status && (
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium capitalize">
                    Current Status: {String(snap.status).replace('_', ' ')}
                  </span>
                )}
              </div>

              {snap.details?.description && (
                <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-100 text-sm text-slate-700 whitespace-pre-line max-h-56 overflow-y-auto">
                  {snap.details.description}
                </div>
              )}
              {snap.details?.content && (
                <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-100 text-sm text-slate-700">
                  <p className="text-xs font-semibold text-[#717680] mb-1">Reported Message Content:</p>
                  {snap.details.content}
                </div>
              )}
            </div>

            {/* Report Details & Evidence */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-[#191c1e]">Report Summary & Evidence</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#717680]">Reason</span>
                  <p className="font-semibold text-[#191c1e] mt-0.5">{report.reason}</p>
                </div>
                <div>
                  <span className="text-xs text-[#717680]">Submitted By</span>
                  <p className="font-medium text-[#191c1e] mt-0.5">
                    {report.reporter ? `${report.reporter.name} (${report.reporter.email})` : 'System / Deleted User'}
                  </p>
                </div>
              </div>
              {report.description && (
                <div>
                  <span className="text-xs text-[#717680]">Reporter Details</span>
                  <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">{report.description}</p>
                </div>
              )}

              {evidenceActivities.length > 0 && (
                <div>
                  <span className="text-xs font-semibold text-[#717680] uppercase tracking-wider">
                    Evidence Provided
                  </span>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {evidenceActivities.map((act) => (
                      <a
                        key={act.id}
                        href={act.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-[#0058be] transition-colors"
                      >
                        <FileText className="w-5 h-5 text-[#0058be] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#191c1e] truncate">
                            {act.content || 'Attached Evidence'}
                          </p>
                          <p className="text-[11px] text-[#717680]">Click to open file</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Activity Timeline */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-[#191c1e]">Activity Timeline</h3>
              <div className="space-y-3">
                {(report.activities || []).length === 0 ? (
                  <p className="text-xs text-[#717680]">No activity recorded yet.</p>
                ) : (
                  report.activities.map((act) => (
                    <div key={act.id} className="flex items-start gap-3 text-sm">
                      <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#191c1e] capitalize">
                            {act.activity_type.replace('_', ' ')}
                            {act.actor ? ` • ${act.actor.name}` : ''}
                          </span>
                          <span className="text-[11px] text-[#717680]">
                            {new Date(act.created_at).toLocaleString()}
                          </span>
                        </div>
                        {act.content && <p className="text-slate-600 text-xs mt-0.5">{act.content}</p>}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddActivityNote} className="pt-3 border-t border-slate-100 space-y-2">
                <textarea
                  rows={2}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Log an investigation note or attach evidence..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#717680] hover:text-[#191c1e] cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{evidenceFile ? evidenceFile.name : 'Attach evidence (PNG/JPG/WebP/PDF)'}</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      className="hidden"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={submitting || (!noteInput.trim() && !evidenceFile)}
                    className="px-3.5 py-1.5 text-xs font-medium bg-[#191c1e] text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Add Activity
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Column: Resolution Actions + Internal Mod Notes */}
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-base font-bold text-[#191c1e]">Resolution Actions</h3>

              {isClosed ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-semibold text-[#191c1e] capitalize">
                    Action Taken: {(report.resolution_action || report.status).replace('_', ' ')}
                  </p>
                  {report.resolution_note && (
                    <p className="text-slate-600">{report.resolution_note}</p>
                  )}
                  {report.resolved_by && (
                    <p className="text-[#717680]">By {report.resolved_by.name}</p>
                  )}
                </div>
              ) : (
                <>
                  <textarea
                    rows={3}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="Add context or reason for this resolution..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
                  />

                  <div className="space-y-2">
                    {report.target_type === 'job' && (
                      <>
                        <button
                          onClick={() => handleResolve('hold_job')}
                          disabled={submitting}
                          className="w-full px-4 py-2.5 text-sm font-medium bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center justify-center gap-2"
                        >
                          <PauseCircle className="w-4 h-4" />
                          Hold Job (Hide Until Fixed)
                        </button>
                        <button
                          onClick={() => handleResolve('close_job')}
                          disabled={submitting}
                          className="w-full px-4 py-2.5 text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 rounded-lg flex items-center justify-center gap-2"
                        >
                          <XCircle className="w-4 h-4" />
                          Close & Remove Job
                        </button>
                      </>
                    )}

                    {(report.target_type === 'company' || report.target_type === 'job') && (
                      <button
                        onClick={() => handleResolve('suspend_company')}
                        disabled={submitting}
                        className="w-full px-4 py-2.5 text-sm font-medium bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center justify-center gap-2"
                      >
                        <Ban className="w-4 h-4" />
                        Suspend Company Account
                      </button>
                    )}

                    {(report.target_type === 'user' || report.target_type === 'message') && (
                      <button
                        onClick={() => handleResolve('suspend_user')}
                        disabled={submitting}
                        className="w-full px-4 py-2.5 text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 rounded-lg flex items-center justify-center gap-2"
                      >
                        <Ban className="w-4 h-4" />
                        Suspend User Account
                      </button>
                    )}

                    {report.target_type === 'message' && (
                      <button
                        onClick={() => handleResolve('delete_message')}
                        disabled={submitting}
                        className="w-full px-4 py-2.5 text-sm font-medium bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center justify-center gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        Remove Message Content
                      </button>
                    )}

                    <button
                      onClick={() => handleResolve('warn')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 text-sm font-medium bg-[#0058be] text-white hover:bg-[#004699] rounded-lg flex items-center justify-center gap-2"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      Send Official Warning
                    </button>

                    <button
                      onClick={() => handleResolve('dismiss')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Dismiss Report
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Internal Mod Notes (entity_notes) */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#0058be]" />
                <h3 className="text-base font-bold text-[#191c1e]">Mod Notes</h3>
              </div>
              <form onSubmit={handleAddEntityNote} className="space-y-2">
                <textarea
                  rows={3}
                  value={modNoteInput}
                  onChange={(e) => setModNoteInput(e.target.value)}
                  placeholder="Add internal notes (admin-only)..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
                />
                <button
                  type="submit"
                  disabled={submitting || !modNoteInput.trim()}
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#191c1e] text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  Save Note
                </button>
              </form>

              <div className="space-y-2.5 max-h-64 overflow-y-auto pt-2 border-t border-slate-100">
                {entityNotes.length === 0 ? (
                  <p className="text-xs text-[#717680]">No internal mod notes yet.</p>
                ) : (
                  entityNotes.map((n) => (
                    <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 text-xs space-y-1">
                      <p className="text-[#191c1e]">{n.note_text}</p>
                      <p className="text-[11px] text-[#717680]">
                        {n.added_by_name || 'Admin'} • {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
