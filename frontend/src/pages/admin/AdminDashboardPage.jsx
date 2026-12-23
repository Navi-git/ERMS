import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Building2,
  Briefcase,
  CheckSquare,
  Calendar,
  Award,
  Monitor,
  Eye,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  UserCheck,
  Loader2,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import analyticsApi from '../../api/analyticsApi';
import { formatMoney } from '../../utils/currency';

function TrendBadge({ delta, suffix = 'vs last month' }) {
  if (delta === undefined || delta === null) return null;
  const positive = Number(delta) >= 0;
  return (
    <div className={`flex items-center gap-1 text-xs font-medium mt-1 ${positive ? 'text-emerald-600' : 'text-rose-600'}`}>
      {positive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
      <span>{positive ? `+${delta}%` : `${delta}%`} {suffix}</span>
    </div>
  );
}

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const res = await analyticsApi.getAdminDashboard();
        setData(res.data);
      } catch (err) {
        console.error('Failed to load admin dashboard:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  const kpis = data?.kpis || {};
  const recentUsers = data?.recent_registrations || [];
  const recentJobs = data?.recent_job_postings || [];
  const pendingActions = data?.pending_actions || {};

  const getInitials = (name) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.substring(0, 2).toUpperCase();
  };

  const [nowTs] = useState(() => Date.now());
  const formatRelativeTime = (isoString) => {
    if (!isoString) return 'Recently';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return 'Recently';
    const diffSec = Math.floor((nowTs - date.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">TOTAL USERS</span>
              <Users className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.total_users ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.total_users_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">ACTIVE CANDIDATES</span>
              <UserCheck className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.active_candidates ?? 0).toLocaleString()}</p>
            <p className="text-xs text-[#717680] mt-1">Signed in within 30 days</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">ACTIVE RECRUITERS</span>
              <Users className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.active_recruiters ?? 0).toLocaleString()}</p>
            <p className="text-xs text-[#717680] mt-1">Signed in within 30 days</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">REGISTERED COMPANIES</span>
              <Building2 className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.registered_companies ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.registered_companies_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">PENDING VERIFICATIONS</span>
              <CheckSquare className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.pending_verifications ?? 0).toLocaleString()}</p>
            <p className="text-xs text-rose-600 font-medium mt-1">
              {kpis.pending_verifications > 0 ? `${kpis.pending_verifications} needs review` : 'Queue clear'}
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">ACTIVE JOBS</span>
              <Briefcase className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.active_jobs ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.active_jobs_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">TOTAL APPLICATIONS</span>
              <Award className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.total_applications ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.total_applications_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">INTERVIEWS SCHEDULED</span>
              <Calendar className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.interviews_scheduled ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.interviews_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">HIRED CANDIDATES</span>
              <Award className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.hired_candidates ?? 0).toLocaleString()}</p>
            <p className="text-xs text-emerald-600 font-medium mt-1">Year-to-date hires</p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">ACTIVE SUBSCRIPTIONS</span>
              <Monitor className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">{loading ? '—' : (kpis.active_subscriptions ?? 0).toLocaleString()}</p>
            <TrendBadge delta={kpis.active_subscriptions_delta_pct} />
          </div>

          <div className="bg-white p-5 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between text-[#717680] mb-2">
              <span className="text-[11px] font-bold tracking-wider uppercase">PLATFORM MRR</span>
              <Eye className="w-4 h-4 text-[#0058be]" />
            </div>
            <p className="text-2xl font-bold text-[#191c1e]">
              {loading ? '—' : formatMoney(kpis.platform_mrr || 0, 'INR')}
            </p>
            <p className="text-xs text-[#717680] mt-1">Active monthly recurring</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm text-[#191c1e]">Recent Registrations</h3>
              <button
                onClick={() => navigate('/admin/users')}
                className="text-xs font-semibold text-[#0058be] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {loading ? (
              <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#0058be]" /></div>
            ) : recentUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#717680]">No recent registrations found.</div>
            ) : (
              <div className="space-y-4">
                {recentUsers.map((u) => (
                  <div
                    key={u.id}
                    onClick={() => navigate(`/admin/users/${u.id}`)}
                    className="flex items-center justify-between text-xs hover:bg-slate-50 p-1.5 -mx-1.5 rounded-lg cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#d8e2ff] text-[#0058be] font-bold flex items-center justify-center text-xs shrink-0">
                        {getInitials(u.full_name || u.email)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#191c1e] truncate">{u.full_name || u.email}</p>
                        <p className="text-[11px] text-[#717680] truncate">{u.role} • {u.email}</p>
                      </div>
                    </div>
                    <span className="text-[11px] text-[#8a8d94] shrink-0 ml-2">{formatRelativeTime(u.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm text-[#191c1e]">Recent Job Postings</h3>
              <button
                onClick={() => navigate('/admin/jobs')}
                className="text-xs font-semibold text-[#0058be] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {loading ? (
              <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#0058be]" /></div>
            ) : recentJobs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#717680]">No recent job postings available.</div>
            ) : (
              <div className="space-y-4">
                {recentJobs.map((job) => (
                  <div
                    key={job.id}
                    onClick={() => navigate(`/admin/jobs/${job.id}`)}
                    className="flex items-center justify-between text-xs hover:bg-slate-50 p-1.5 -mx-1.5 rounded-lg cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#f2f4f7] text-[#717680] flex items-center justify-center shrink-0">
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#191c1e] truncate">{job.job_title}</p>
                        <p className="text-[11px] text-[#717680] truncate">
                          {[job.company_name, job.location].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] text-[#8a8d94] shrink-0 ml-2">{formatRelativeTime(job.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-xl border border-[#e5e8ec] shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm text-[#191c1e]">Pending Actions</h3>
              <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-rose-50 text-rose-600 border border-rose-200">
                {pendingActions.total_attention ?? 0} Attention
              </span>
            </div>
            <div className="space-y-3">
              {(pendingActions.items || []).length === 0 ? (
                <div className="py-6 text-center text-xs text-[#717680]">All moderation and verification queues are clear.</div>
              ) : (
                pendingActions.items.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => navigate(item.link)}
                    className="flex items-center gap-3 text-xs hover:bg-slate-50 p-1.5 -mx-1.5 rounded-lg cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        item.kind === 'verification' ? 'text-amber-600 bg-amber-50' : 'text-rose-600 bg-rose-50'
                      }`}
                    >
                      {item.kind === 'verification' ? <CheckSquare className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#191c1e] truncate">{item.title}</p>
                      <p className="text-[11px] text-[#717680] truncate">{item.subtitle}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
