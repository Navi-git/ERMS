import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  LayoutDashboard,
  MessageSquare,
  Building2,
  Users2,
  Briefcase,
  GitCommit,
  CalendarCheck2,
  Bell,
  BarChart3,
  CreditCard,
  Settings,
  HelpCircle,
  LogOut,
  Lock,
  ChevronDown,
  ShieldAlert,
  ArrowRight,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Search,
  X,
  Loader2,
  FileText,
} from 'lucide-react';
import authApi from '../api/authApi';
import companyApi from '../api/companyApi';
import applicationApi from '../api/applicationApi';
import jobApi from '../api/jobApi';
import { logout } from '../store/slices/authSlice';
import { resolvePhotoUrl } from '../utils/imageUrl';
import NotificationDropdown from '../components/common/NotificationDropdown';
import { useChat } from '../context/ChatContext';

export default function RecruiterLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { unreadTotal: unreadMessages } = useChat() || { unreadTotal: 0 };

  const [company, setCompany] = useState(null);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  // Header Global Search State
  const [headerQuery, setHeaderQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({ candidates: [], jobs: [], drafts: [] });
  const searchContainerRef = useRef(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = headerQuery.trim();
    if (!q) {
      setSearchResults({ candidates: [], jobs: [], drafts: [] });
      setSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const [appsRes, jobsRes] = await Promise.all([
          applicationApi.getRecruiterApplications({ search: q }).catch(() => ({ data: { results: [] } })),
          jobApi.getRecruiterJobs({ q, limit: 10 }).catch(() => ({ data: { results: [] } })),
        ]);
        if (seq !== searchSeqRef.current) return;

        const candidates = (appsRes.data?.results || []).slice(0, 4);
        const allJobs = jobsRes.data?.results || [];
        const drafts = allJobs.filter((j) => j.job_status === 'DRAFT' || j.job_status === 'draft').slice(0, 3);
        const jobs = allJobs.filter((j) => j.job_status !== 'DRAFT' && j.job_status !== 'draft').slice(0, 4);

        setSearchResults({ candidates, jobs, drafts });
      } finally {
        if (seq === searchSeqRef.current) {
          setSearching(false);
        }
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [headerQuery]);

  const handleHeaderSearchSubmit = (e) => {
    e.preventDefault();
    const q = headerQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    if (isVerified) {
      navigate(`/recruiter/applicants?search=${encodeURIComponent(q)}`);
    }
  };

  useEffect(() => {
    async function loadCompanyStatus() {
      try {
        const res = await companyApi.getRecruiterCompany();
        setCompany(res.data);
      } catch (err) {
        // If unauthenticated or network error, silently handle
      }
    }
    loadCompanyStatus();
  }, []);

  const handleLogout = async () => {
    try {
      const refreshToken = localStorage.getItem('erms_refresh_token');
      if (refreshToken) {
        await authApi.logout({ refresh: refreshToken });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      dispatch(logout());
      navigate('/login');
    }
  };

  const isVerified =
    company?.verification_status === 'APPROVED' ||
    company?.verification_status === 'REVERIFICATION';
  const isPending = company?.verification_status === 'PENDING' || company?.verification_status === 'UNDER_REVIEW';

  // Exact navigation from Figma Page 4
  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard', requiresVerification: false },
    { name: 'Messages', icon: MessageSquare, path: '/recruiter/messages', requiresVerification: true },
    { name: 'Company Profile', icon: Building2, path: '/recruiter/company/profile', requiresVerification: false },
    { name: 'All Applicants', icon: Users2, path: '/recruiter/applicants', requiresVerification: true },
    { name: 'Job Postings', icon: Briefcase, path: '/recruiter/jobs', requiresVerification: true },
    { name: 'Hiring Timeline', icon: GitCommit, path: '/recruiter/timeline', requiresVerification: true },
    { name: 'Interviews', icon: CalendarCheck2, path: '/recruiter/interviews', requiresVerification: true },
    { name: 'Notifications', icon: Bell, path: '/recruiter/notifications', requiresVerification: false },
    { name: 'Company Analytics', icon: BarChart3, path: '/recruiter/analytics', requiresVerification: true },
  ];

  const accountItems = [
    { name: 'Subscription', icon: CreditCard, path: '/recruiter/subscription' },
    { name: 'Settings', icon: Settings, path: '/settings' },
    { name: 'Help Center', icon: HelpCircle, path: '/recruiter/help' },
  ];

  const avatarUrl = resolvePhotoUrl(user?.profile_picture_url);

  return (
    <div className="min-h-screen bg-[#f7f9fb] flex flex-row">
      {/* Sidebar (Figma Page 4) */}
      <aside className="w-64 bg-white border-r border-[#e0e3e5] flex flex-col fixed inset-y-0 z-30">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center border-b border-[#e0e3e5]">
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-[#0058be] text-white flex items-center justify-center font-bold text-sm shadow-xs group-hover:bg-[#004ca5] transition-colors">
              TB
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-[#191c1e] leading-tight">
                Talent<span className="text-[#0058be]">Bridge</span>
              </span>
              <span className="text-[10px] font-medium text-[#71787e] tracking-wider uppercase">
                Recruiter Portal
              </span>
            </div>
          </Link>
        </div>

        {/* Main Navigation */}
        <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-[#71787e]">
            Main Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            const isLocked = item.requiresVerification && !isVerified;

            if (isLocked) {
              return (
                <div
                  key={item.name}
                  title="Verification required to access this feature"
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-[#71787e]/60 cursor-not-allowed select-none"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-[#71787e]/40" />
                    <span>{item.name}</span>
                  </div>
                  <Lock className="w-3.5 h-3.5 text-[#71787e]/50" />
                </div>
              );
            }

            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-[#e8f0fe] text-[#0058be] font-semibold'
                    : 'text-[#41474d] hover:bg-[#f1f4f6] hover:text-[#191c1e]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#0058be]' : 'text-[#71787e]'}`} />
                <span className="flex-1 truncate">{item.name}</span>
                {item.name === 'Messages' && unreadMessages > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-[#0058be] rounded-full shrink-0">
                    {unreadMessages}
                  </span>
                )}
              </Link>
            );
          })}

          <div className="pt-4 px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-[#71787e]">
            Account
          </div>
          {accountItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-[#e8f0fe] text-[#0058be] font-semibold'
                    : 'text-[#41474d] hover:bg-[#f1f4f6] hover:text-[#191c1e]'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#0058be]' : 'text-[#71787e]'}`} />
                <span className="flex-1 truncate">{item.name}</span>
                {item.name === 'Messages' && unreadMessages > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-[#0058be] rounded-full shrink-0">
                    {unreadMessages}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Bottom User Profile Card */}
        <div className="p-3 border-t border-[#e0e3e5]">
          <div className="p-2 rounded-xl bg-[#f7f9fb] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#e8f0fe] text-[#0058be] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={user?.full_name} className="w-full h-full object-cover" />
                ) : (
                  user?.full_name?.slice(0, 2).toUpperCase() || 'RC'
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#191c1e] truncate">
                  {user?.full_name || 'Lead Recruiter'}
                </p>
                <p className="text-[10px] text-[#71787e] truncate">
                  {company?.name || 'Recruiting Team'}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="p-1.5 text-[#71787e] hover:text-red-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col pl-64 min-w-0">
        {/* Topbar matching Figma Screen 2 */}
        <header className="h-16 px-8 bg-white border-b border-slate-200/80 flex items-center justify-between sticky top-0 z-20">
          <div className="flex-1 max-w-md relative" ref={searchContainerRef}>
            <form onSubmit={handleHeaderSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={headerQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setHeaderQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder="Search candidates, jobs, drafts..."
                className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-100/70 border border-transparent rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 text-slate-900 transition-all"
              />
              {headerQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderQuery('');
                    setSearchResults({ candidates: [], jobs: [], drafts: [] });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {searchOpen && headerQuery.trim() && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
                {searching ? (
                  <div className="p-4 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0058be]" />
                    <span>Searching...</span>
                  </div>
                ) : searchResults.candidates.length === 0 &&
                  searchResults.jobs.length === 0 &&
                  searchResults.drafts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No candidates, jobs, or drafts found for &ldquo;{headerQuery.trim()}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {searchResults.candidates.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Candidates
                        </div>
                        {searchResults.candidates.map((app) => (
                          <button
                            key={`cand-${app.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/recruiter/applications/${app.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Users2 className="w-4 h-4 text-[#0058be] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {app.candidate?.full_name || 'Candidate'}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {app.job?.job_title || app.candidate?.email}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#0058be] shrink-0">
                              {app.application_status?.replace('_', ' ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.jobs.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Jobs
                        </div>
                        {searchResults.jobs.map((job) => (
                          <button
                            key={`job-${job.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/recruiter/jobs/${job.id}/overview`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Briefcase className="w-4 h-4 text-emerald-600 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {job.job_title}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {job.department_name || job.category_name || 'Job Posting'}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 shrink-0">
                              {job.job_status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.drafts.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Drafts
                        </div>
                        {searchResults.drafts.map((job) => (
                          <button
                            key={`draft-${job.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/recruiter/jobs/${job.id}/edit`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {job.job_title}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  Draft • {job.completion_score ?? 0}% complete
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 shrink-0">
                              Draft
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {isVerified && (
                      <button
                        type="button"
                        onClick={handleHeaderSearchSubmit}
                        className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#0058be] hover:bg-blue-50/60 flex items-center justify-between cursor-pointer"
                      >
                        <span>View all applicants matching &ldquo;{headerQuery.trim()}&rdquo;</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <NotificationDropdown />
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs ring-1 ring-slate-200 overflow-hidden">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={user?.full_name} className="w-full h-full object-cover" />
                ) : (
                  user?.full_name?.slice(0, 2).toUpperCase() || 'RC'
                )}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {user?.full_name || 'Senior Recruiter'}
                </p>
                <p className="text-[10px] text-slate-500">{company?.name || 'Recruiter'}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Verification Alert Banner (Figma Page 8 & Page 9) */}
        {!isVerified && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center justify-between text-xs text-amber-900 sticky top-0 z-20">
            <div className="flex items-center gap-2.5">
              {isPending ? (
                <>
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>Verification Under Review:</strong> Your compliance documents are being audited
                    by our team. Estimated turnaround: 24-48 hours.
                  </span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>Account in Limited Mode:</strong> Complete your company profile and submit verification
                    to unlock job posting and candidate messaging.
                  </span>
                </>
              )}
            </div>

            <Link
              to="/recruiter/company/verify"
              className="inline-flex items-center gap-1 font-bold text-[#0058be] hover:underline shrink-0 ml-4"
            >
              <span>{isPending ? 'View Status' : 'Complete Verification'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* Content body */}
        <main className="flex-1 pb-16">{children}</main>
      </div>
    </div>
  );
}

