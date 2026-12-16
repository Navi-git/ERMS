import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  AlertTriangle,
  Clock,
  FileWarning,
  GitCommit,
  Video,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import RecruiterLayout from '../../layouts/RecruiterLayout';
import analyticsApi from '../../api/analyticsApi';

export default function RecruiterTimelinePage() {
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [feedPage, setFeedPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    try {
      const res = await analyticsApi.getCompanyTimeline(selectedDate, feedPage, 6);
      setData(res.data);
    } catch (err) {
      console.error('Failed to load hiring timeline:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, feedPage]);

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  const todaysInterviews = data?.todays_interviews || [];
  const overdue = data?.overdue_work || {};
  const pendingFeedback = overdue.pending_feedback || [];
  const unmarkedInterviews = overdue.unmarked_interviews || [];
  const unreviewedApps = overdue.unreviewed_applications || [];
  const feed = data?.chronological_feed || [];
  const feedPagination = data?.chronological_feed_pagination || {
    page: 1,
    total_pages: 1,
    total_count: feed.length,
    has_prev: false,
    has_next: false,
  };

  return (
    <RecruiterLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#191c1e] tracking-tight">
              Hiring Timeline
            </h1>
            <p className="text-xs text-[#71787e] mt-0.5">
              Daily interview schedule, overdue evaluations, and chronological hiring milestones.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0058be]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setFeedPage(1);
              }}
              className="px-3 py-2 border border-[#e0e3e5] rounded-xl text-xs font-semibold bg-white"
            />
          </div>
        </div>

        {/* Overdue Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#71787e]">Pending Feedback</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-extrabold text-[#191c1e]">{pendingFeedback.length}</p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {pendingFeedback.length === 0 ? (
                <p className="text-xs text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> All scorecards submitted
                </p>
              ) : (
                pendingFeedback.map((iv) => (
                  <Link
                    key={iv.id}
                    to={`/recruiter/interviews/${iv.id}/scorecard`}
                    className="block p-2.5 rounded-lg bg-amber-50/70 border border-amber-100 text-xs hover:bg-amber-50"
                  >
                    <p className="font-bold text-[#191c1e]">{iv.candidate_name}</p>
                    <p className="text-[11px] text-[#71787e]">{iv.job_title} • {iv.round_name}</p>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#71787e]">Unmarked Interviews</span>
              <Clock className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-2xl font-extrabold text-[#191c1e]">{unmarkedInterviews.length}</p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {unmarkedInterviews.length === 0 ? (
                <p className="text-xs text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> No unmarked past interviews
                </p>
              ) : (
                unmarkedInterviews.map((iv) => (
                  <Link
                    key={iv.id}
                    to="/recruiter/interviews"
                    className="block p-2.5 rounded-lg bg-rose-50/70 border border-rose-100 text-xs hover:bg-rose-50"
                  >
                    <p className="font-bold text-[#191c1e]">{iv.candidate_name}</p>
                    <p className="text-[11px] text-[#71787e]">{iv.job_title} • {new Date(iv.scheduled_at).toLocaleString()}</p>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#71787e]">Unreviewed (&gt;48h)</span>
              <FileWarning className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-extrabold text-[#191c1e]">{unreviewedApps.length}</p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {unreviewedApps.length === 0 ? (
                <p className="text-xs text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Inbox caught up
                </p>
              ) : (
                unreviewedApps.map((app) => (
                  <Link
                    key={app.id}
                    to={`/recruiter/applications/${app.id}`}
                    className="block p-2.5 rounded-lg bg-blue-50/70 border border-blue-100 text-xs hover:bg-blue-50"
                  >
                    <p className="font-bold text-[#191c1e]">{app.candidate_name}</p>
                    <p className="text-[11px] text-[#71787e]">{app.job_title}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Schedule + Chronological Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#191c1e]">Schedule for {selectedDate}</h2>
              <Link to="/recruiter/interviews" className="text-xs font-semibold text-[#0058be] hover:underline">
                Interviews Hub &rarr;
              </Link>
            </div>
            {loading ? (
              <p className="text-xs text-[#71787e] py-6 text-center">Loading schedule...</p>
            ) : todaysInterviews.length === 0 ? (
              <p className="text-xs text-[#71787e] py-8 text-center bg-[#f7f9fb] rounded-xl">
                No interviews scheduled for this date.
              </p>
            ) : (
              <div className="space-y-3">
                {todaysInterviews.map((iv) => (
                  <div key={iv.id} className="p-4 rounded-xl border border-[#e0e3e5] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#191c1e]">{iv.candidate_name}</p>
                      <p className="text-xs text-[#71787e]">
                        {iv.job_title} • {iv.round_name} ({iv.duration_minutes}m)
                      </p>
                      <p className="text-[11px] font-semibold text-[#0058be] mt-1">
                        {new Date(iv.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {iv.meeting_link && (
                        <a
                          href={iv.meeting_link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold"
                        >
                          <Video className="w-3.5 h-3.5" /> Join
                        </a>
                      )}
                      <Link
                        to={`/recruiter/interviews/${iv.id}/scorecard`}
                        className="px-2.5 py-1.5 rounded-lg border border-[#c1c7ce] text-xs font-semibold hover:bg-slate-50"
                      >
                        Scorecard
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#191c1e]">Chronological Hiring Milestones</h2>
              {feedPagination.total_count > 0 && (
                <span className="text-[11px] font-semibold text-[#71787e]">
                  {feedPagination.total_count} total
                </span>
              )}
            </div>
            {feed.length === 0 ? (
              <p className="text-xs text-[#71787e] py-8 text-center bg-[#f7f9fb] rounded-xl">
                No hiring activity recorded yet.
              </p>
            ) : (
              <>
                <div className="space-y-3">
                  {feed.map((ev, idx) => (
                    <Link
                      key={idx}
                      to={`/recruiter/applications/${ev.application_id}`}
                      className="flex items-start gap-3 p-3 rounded-xl border border-[#f1f4f6] hover:border-[#0058be]/40 transition-colors"
                    >
                      <div className="w-7 h-7 rounded-full bg-blue-50 text-[#0058be] flex items-center justify-center shrink-0 mt-0.5">
                        <GitCommit className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#191c1e]">{ev.title}</p>
                        <p className="text-[11px] text-[#71787e]">{ev.subtitle}</p>
                      </div>
                      <span className="text-[11px] text-[#71787e] shrink-0">
                        {new Date(ev.timestamp).toLocaleDateString()}
                      </span>
                    </Link>
                  ))}
                </div>
                {feedPagination.total_pages > 1 && (
                  <div className="flex items-center justify-between pt-3 border-t border-[#f1f4f6]">
                    <span className="text-[11px] text-[#71787e]">
                      Page {feedPagination.page} of {feedPagination.total_pages}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!feedPagination.has_prev || loading}
                        onClick={() => setFeedPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#e0e3e5] text-xs font-semibold text-[#191c1e] hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={!feedPagination.has_next || loading}
                        onClick={() => setFeedPage((p) => p + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#e0e3e5] text-xs font-semibold text-[#191c1e] hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Next <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </RecruiterLayout>
  );
}
