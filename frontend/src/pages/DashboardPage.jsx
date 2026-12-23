import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Briefcase,
  Users,
  Calendar,
  Clock,
  Eye,
  Bookmark,
  MessageSquare,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Send,
  RefreshCw,
} from 'lucide-react';
import authApi from '../api/authApi';
import { candidateApi } from '../api/candidateApi';
import companyApi from '../api/companyApi';
import analyticsApi from '../api/analyticsApi';
import { useToast } from '../context/ToastContext';
import { setUser } from '../store/slices/authSlice';
import { resolvePhotoUrl } from '../utils/imageUrl';
import { formatSalaryRange } from '../utils/currency';
import CandidateLayout from '../layouts/CandidateLayout';
import RecruiterLayout from '../layouts/RecruiterLayout';

export default function DashboardPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const { user } = useSelector((state) => state.auth);

  const [candidateProfile, setCandidateProfile] = useState(null);
  const [candidateDash, setCandidateDash] = useState(null);
  const [companyDash, setCompanyDash] = useState(null);
  const [company, setCompany] = useState(user?.company || null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const response = await authApi.getMe();
      dispatch(setUser(response.data));

      if (response.data?.role === 'candidate') {
        const [profRes, dashRes] = await Promise.allSettled([
          candidateApi.getProfile(),
          analyticsApi.getCandidateDashboard(),
        ]);
        if (profRes.status === 'fulfilled') {
          setCandidateProfile(profRes.value.data);
        }
        if (dashRes.status === 'fulfilled') {
          setCandidateDash(dashRes.value.data);
        }
      } else if (response.data?.role === 'recruiter') {
        const [dashRes, compRes] = await Promise.allSettled([
          analyticsApi.getCompanyDashboard(),
          companyApi.getRecruiterCompany(),
        ]);
        if (dashRes.status === 'fulfilled') {
          setCompanyDash(dashRes.value.data);
        }
        if (compRes.status === 'fulfilled') {
          setCompany(compRes.value.data || null);
        }
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [dispatch]);

  const isCandidate = user?.role === 'candidate';
  const avatarUrl = resolvePhotoUrl(user?.profile_picture_url);
  const completeness = candidateProfile?.completeness || { percentage: 0, missing_sections: [] };

  const [nowTs] = useState(() => Date.now());
  const formatRelTime = (iso) => {
    if (!iso) return 'Recently';
    const diff = Math.floor((nowTs - new Date(iso).getTime()) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  if (isCandidate) {
    const kpis = candidateDash?.kpis || {};
    const recentApps = candidateDash?.recent_applications || [];
    const weeklyActivity = candidateDash?.weekly_activity || [];
    const recommendedJobs = candidateDash?.recommended_jobs || [];
    const maxWeek = Math.max(...weeklyActivity.map((w) => w.count), 1);

    const statusBadge = (st) => {
      const map = {
        interview_scheduled: 'bg-blue-50 text-blue-700',
        shortlisted: 'bg-emerald-50 text-emerald-700',
        reviewing: 'bg-amber-50 text-amber-700',
        offer_sent: 'bg-purple-50 text-purple-700',
        accepted: 'bg-emerald-100 text-emerald-800',
        rejected: 'bg-rose-50 text-rose-700',
      };
      return map[st] || 'bg-slate-100 text-slate-700';
    };

    return (
      <CandidateLayout>
        <div className="space-y-6">
          <div className="bg-white border border-[#e0e3e5] rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#0058be] text-white flex items-center justify-center font-bold text-xl shrink-0 overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="User Avatar" className="w-full h-full object-cover" />
                ) : (
                  <span>{user?.full_name?.charAt(0) || 'C'}</span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-[#191c1e]">
                    Welcome back, {user?.full_name?.split(' ')[0] || 'Candidate'}!
                  </h1>
                  {user?.is_email_verified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" /> Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#71787e] mt-0.5">
                  Here is an overview of your current application status and recommended opportunities.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {completeness.percentage < 100 && (
                <Link
                  to="/candidate/profile"
                  className="px-3.5 py-2 rounded-xl border border-[#c1c7ce] text-xs font-semibold text-[#191c1e] hover:bg-slate-50"
                >
                  Profile {completeness.percentage}%
                </Link>
              )}
              <Link
                to="/jobs"
                className="px-4 py-2.5 bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-semibold rounded-xl transition-colors"
              >
                Explore New Roles
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#71787e]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Total Applied</span>
                <Send className="w-4 h-4 text-[#0058be]" />
              </div>
              <p className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.total_applied ?? 0}</p>
              <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" /> +{kpis.applied_this_week ?? 0} this week
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#71787e]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Interviewing</span>
                <MessageSquare className="w-4 h-4 text-[#0058be]" />
              </div>
              <p className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.interviewing ?? 0}</p>
              <p className="text-[11px] text-[#71787e] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {kpis.interviews_scheduled ?? 0} scheduled
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#71787e]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Shortlisted</span>
                <Bookmark className="w-4 h-4 text-[#0058be]" />
              </div>
              <p className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.shortlisted ?? 0}</p>
              <p className="text-[11px] text-[#71787e]">
                Across {kpis.shortlisted_companies ?? 0} companies
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
              <div className="flex items-center justify-between text-[#71787e]">
                <span className="text-[11px] font-bold uppercase tracking-wider">Profile Views</span>
                <Eye className="w-4 h-4 text-[#0058be]" />
              </div>
              <p className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.profile_views ?? 0}</p>
              <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                {kpis.profile_views_delta_pct >= 0 ? `+${kpis.profile_views_delta_pct ?? 0}%` : `${kpis.profile_views_delta_pct}%`} vs last month
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#191c1e]">Recent Applications</h2>
                  <Link to="/candidate/applications" className="text-xs font-semibold text-[#0058be] hover:underline">
                    View All &rarr;
                  </Link>
                </div>
                {recentApps.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#71787e] bg-[#f7f9fb] rounded-xl">
                    No applications submitted yet. <Link to="/jobs" className="text-[#0058be] font-semibold underline">Browse open jobs</Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentApps.map((app) => (
                      <Link
                        key={app.id}
                        to={`/candidate/applications/${app.id}`}
                        className="flex items-center justify-between p-3.5 rounded-xl border border-[#e0e3e5] hover:border-[#0058be]/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#191c1e] truncate">{app.job_title}</p>
                          <p className="text-xs text-[#71787e] truncate">
                            {app.company_name} {app.location ? `• ${app.location}` : ''} {app.work_mode ? `(${app.work_mode})` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 ml-3 space-y-1">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${statusBadge(app.application_status)}`}>
                            {app.application_status.replace('_', ' ')}
                          </span>
                          <p className="text-[11px] text-[#71787e]">Applied {formatRelTime(app.applied_at)}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Application Activity (6 Weeks)
                  </h2>
                </div>
                <div className="grid grid-cols-6 gap-3 items-end h-36 pt-4">
                  {(weeklyActivity.length ? weeklyActivity : [1, 2, 3, 4, 5, 6].map((n) => ({ label: `W${n}`, count: 0 }))).map((w) => {
                    const hPct = Math.max(8, Math.round((w.count / maxWeek) * 100));
                    return (
                      <div key={w.label} className="flex flex-col items-center gap-2 h-full justify-end">
                        <span className="text-[11px] font-bold text-[#191c1e]">{w.count}</span>
                        <div
                          className="w-full rounded-t-lg bg-[#0058be]/80 hover:bg-[#0058be] transition-all"
                          style={{ height: `${hPct}%` }}
                          title={`${w.label}: ${w.count} applications`}
                        />
                        <span className="text-[11px] font-medium text-[#71787e]">{w.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#191c1e]">Recommended for You</h2>
                <button
                  onClick={loadDashboard}
                  className="p-1.5 rounded-lg text-[#71787e] hover:bg-slate-100"
                  title="Refresh recommendations"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              {recommendedJobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#71787e] bg-[#f7f9fb] rounded-xl">
                  Add skills to your profile to unlock personalized job matches.
                </div>
              ) : (
                <div className="space-y-3">
                  {recommendedJobs.map((job) => (
                    <Link
                      key={job.id}
                      to={`/jobs/${job.id}`}
                      className="block p-4 rounded-xl border border-[#e0e3e5] hover:border-[#0058be]/40 transition-colors space-y-2 relative overflow-hidden"
                    >
                      {job.match_percentage > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0058be] text-white">
                          <Sparkles className="w-3 h-3" /> {job.match_percentage}% MATCH
                        </span>
                      )}
                      <div>
                        <p className="text-sm font-bold text-[#191c1e]">{job.job_title}</p>
                        <p className="text-xs text-[#71787e]">{job.company_name}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-[#41474d]">
                        {job.location && <span className="px-2 py-0.5 bg-[#f4f6f8] rounded">{job.location}</span>}
                        {job.work_mode && <span className="px-2 py-0.5 bg-[#f4f6f8] rounded">{job.work_mode}</span>}
                      </div>
                      {(job.salary_min || job.salary_max) && (
                        <p className="text-xs font-bold text-[#137333]">
                          {formatSalaryRange(job.salary_min, job.salary_max, job.currency)}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </CandidateLayout>
    );
  }

  const isApproved = company?.verification_status === 'APPROVED' || company?.verification_status === 'REVERIFICATION';
  const isProfileComplete = company?.is_profile_completed ?? Boolean(
    company?.name &&
    company?.description &&
    company?.industry &&
    company?.company_size &&
    (company?.city || company?.headquarters_address)
  );
  const canPostJob = Boolean(isApproved && isProfileComplete);

  const handlePostJobClick = (e) => {
    if (!canPostJob) {
      e.preventDefault();
      if (!isProfileComplete) {
        showToast('Please complete your company profile before posting a new job.', 'info');
      } else {
        showToast('Company verification must be approved by admin before posting new jobs.', 'info');
      }
      navigate('/recruiter/company/profile');
    }
  };

  const kpis = companyDash?.kpis || {};
  const funnel = companyDash?.funnel || {};
  const activeRoles = companyDash?.active_job_roles || [];
  const recentActivity = companyDash?.recent_activity || [];

  return (
    <RecruiterLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#191c1e] tracking-tight">
              Company Overview
            </h1>
            <p className="text-xs text-[#71787e] mt-0.5">
              Monitor your recruiting performance and pipeline health.
            </p>
          </div>

          <Link
            to={canPostJob ? '/recruiter/jobs/new' : '/recruiter/company/profile'}
            onClick={handlePostJobClick}
            className="px-5 py-2.5 bg-[#0058be] hover:bg-[#004ca5] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors self-start sm:self-auto"
          >
            + Post a New Job
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Active Jobs</span>
              <Briefcase className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.active_jobs ?? 0}</span>
              <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                {kpis.active_jobs_delta_pct >= 0 ? `+${kpis.active_jobs_delta_pct ?? 0}%` : `${kpis.active_jobs_delta_pct}%`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Published live listings</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Applications</span>
              <Users className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.total_applications ?? 0}</span>
              <span className="text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                {kpis.total_applications_delta_pct >= 0 ? `+${kpis.total_applications_delta_pct ?? 0}%` : `${kpis.total_applications_delta_pct}%`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Candidate submissions received</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Interviews Scheduled</span>
              <Calendar className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">{loading ? '—' : kpis.interviews_scheduled ?? 0}</span>
              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                {kpis.interviews_delta_pct >= 0 ? `+${kpis.interviews_delta_pct ?? 0}%` : `${kpis.interviews_delta_pct}%`}
              </span>
            </div>
            <p className="text-[11px] text-[#71787e]">Upcoming interview rounds</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[#71787e]">
              <span className="text-[11px] font-bold uppercase tracking-wider">Avg Time to Hire</span>
              <Clock className="w-4 h-4 text-[#0058be]" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#191c1e]">
                {loading ? '—' : kpis.avg_time_to_hire_days ?? 0}
              </span>
              <span className="text-xs text-[#71787e]">days</span>
            </div>
            <p className="text-[11px] text-[#71787e]">Apply to hire cycle</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#191c1e] uppercase tracking-wider">Hiring Pipeline</h2>
            <Link to="/recruiter/analytics" className="text-xs text-[#0058be] font-semibold hover:underline">
              View Details &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            {[
              { step: '1', title: 'Applied', count: funnel.applied ?? 0 },
              { step: '2', title: 'Screened', count: funnel.screened ?? 0 },
              { step: '3', title: 'Interview', count: funnel.interview ?? 0 },
              { step: '4', title: 'Offer', count: funnel.offer ?? 0 },
              { step: '5', title: 'Hired', count: funnel.hired ?? 0 },
            ].map((p) => (
              <div key={p.step} className="p-3.5 bg-[#f7f9fb] border border-[#e0e3e5] rounded-xl text-center space-y-1">
                <span className="w-5 h-5 rounded-full bg-[#0058be] text-white text-[10px] font-bold inline-flex items-center justify-center mx-auto">
                  {p.step}
                </span>
                <p className="text-xs font-semibold text-[#41474d]">{p.title}</p>
                <p className="text-lg font-extrabold text-[#191c1e]">{p.count}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#f1f4f6] pb-3">
              <h2 className="text-sm font-bold text-[#191c1e] uppercase tracking-wider">Active Job Roles</h2>
              <Link to="/recruiter/jobs" className="text-xs text-[#0058be] font-semibold hover:underline">
                View All Jobs &rarr;
              </Link>
            </div>
            {activeRoles.length > 0 ? (
              <div className="divide-y divide-[#f1f4f6]">
                {activeRoles.slice(0, 5).map((job) => (
                  <div key={job.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/recruiter/jobs/${job.id}/overview`}
                        className="text-sm font-bold text-[#191c1e] hover:text-[#0058be] truncate block"
                      >
                        {job.job_title}
                      </Link>
                      <p className="text-xs text-[#71787e]">
                        {job.department} {job.location ? `• ${job.location}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          job.job_status === 'published'
                            ? 'bg-emerald-50 text-emerald-700'
                            : job.job_status === 'draft'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {job.job_status === 'published' ? 'Live' : job.job_status.replace('_', ' ')}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#191c1e]">
                        <span>{job.applicants_count}</span>
                        {job.new_applicants_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-[10px] font-bold">
                            +{job.new_applicants_count} new
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/recruiter/jobs/${job.id}/pipeline`}
                        className="px-2.5 py-1 rounded-lg border border-[#c1c7ce] text-xs font-semibold hover:bg-slate-50"
                      >
                        Pipeline
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-[#71787e] bg-[#f7f9fb] rounded-xl">
                No job postings yet.
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#e0e3e5] shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#f1f4f6] pb-3">
              <h2 className="text-sm font-bold text-[#191c1e] uppercase tracking-wider">Recent Activity</h2>
              <Link to="/recruiter/timeline" className="text-xs text-[#0058be] font-semibold hover:underline">
                Timeline &rarr;
              </Link>
            </div>
            {recentActivity.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#71787e] bg-[#f7f9fb] rounded-xl">
                No recent notifications yet.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {recentActivity.slice(0, 5).map((act) => (
                  <div
                    key={act.id}
                    onClick={() => act.link_url && navigate(act.link_url)}
                    className={`p-3 bg-[#f7f9fb] border border-[#e0e3e5] rounded-xl space-y-1 ${
                      act.link_url ? 'cursor-pointer hover:border-[#0058be]/40' : ''
                    }`}
                  >
                    <p className="font-bold text-[#191c1e]">{act.title}</p>
                    <p className="text-[#71787e] text-[11px] line-clamp-2">{act.message}</p>
                    <span className="text-[10px] text-[#71787e] block">{formatRelTime(act.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </RecruiterLayout>
  );
}
