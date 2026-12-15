import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  LayoutDashboard,
  User,
  FileText,
  Briefcase,
  Bookmark,
  Building2,
  Bell,
  Settings,
  HelpCircle,
  LogOut,
  Search,
  Sparkles,
  ChevronDown,
  CalendarCheck2,
  MessageSquare,
  X,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import authApi from '../api/authApi';
import jobApi from '../api/jobApi';
import companyApi from '../api/companyApi';
import { logout } from '../store/slices/authSlice';
import { resolvePhotoUrl } from '../utils/imageUrl';
import NotificationDropdown from '../components/common/NotificationDropdown';
import { useChat } from '../context/ChatContext';

export default function CandidateLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const { unreadTotal: unreadMessages } = useChat?.() || { unreadTotal: 0 };

  // Header Global Search State
  const [headerQuery, setHeaderQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({ jobs: [], companies: [] });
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
      setSearchResults({ jobs: [], companies: [] });
      setSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const [jobsRes, companiesRes] = await Promise.all([
          jobApi.getJobs({ q, page_size: 5 }).catch(() => ({ data: { results: [] } })),
          companyApi.getPublicCompanies({ search: q, page_size: 4 }).catch(() => ({ data: { results: [] } })),
        ]);
        if (seq !== searchSeqRef.current) return;

        const jobs = (Array.isArray(jobsRes.data) ? jobsRes.data : jobsRes.data?.results || []).slice(0, 5);
        const companies = (Array.isArray(companiesRes.data) ? companiesRes.data : companiesRes.data?.results || []).slice(0, 4);
        setSearchResults({ jobs, companies });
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
    navigate(`/jobs?q=${encodeURIComponent(q)}`);
  };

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

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
    { name: 'Companies', icon: Building2, path: '/companies' },
    { name: 'My Profile', icon: User, path: '/candidate/profile' },
    { name: 'Resumes & ATS', icon: FileText, path: '/candidate/resumes' },
    { name: 'Applications', icon: Briefcase, path: '/candidate/applications' },
    { name: 'Messages', icon: MessageSquare, path: '/candidate/messages', badge: unreadMessages },
    { name: 'Interview Center', icon: CalendarCheck2, path: '/candidate/interviews' },
    { name: 'Saved Jobs', icon: Bookmark, path: '/candidate/saved-jobs' },
    { name: 'Notifications', icon: Bell, path: '/candidate/notifications' },
  ];

  const avatarUrl = resolvePhotoUrl(user?.profile_picture_url);

  return (
    <div className="min-h-screen bg-[#f7f9fb] flex flex-row">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-[#e0e3e5] flex flex-col fixed inset-y-0 z-30">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center border-b border-[#e0e3e5]">
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-[#0058be] text-white flex items-center justify-center font-bold text-sm shadow-sm group-hover:bg-[#004ca5] transition-colors">
              TB
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-base tracking-tight text-[#191c1e] leading-tight">
                Talent<span className="text-[#0058be]">Bridge</span>
              </span>
              <span className="text-[10px] font-medium text-[#71787e] tracking-wider uppercase">
                Candidate Portal
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation */}
        <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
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
                <Icon
                  className={`w-4 h-4 ${isActive ? 'text-[#0058be]' : 'text-[#71787e]'}`}
                />
                <span className="flex-1 truncate">{item.name}</span>
                {item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-[#0058be] rounded-full shrink-0">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Bottom Navigation */}
        <div className="p-3 border-t border-[#e0e3e5] space-y-1">
          <Link
            to="/candidate/help"
            className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              location.pathname === '/candidate/help'
                ? 'bg-[#e8f0fe] text-[#0058be] font-semibold'
                : 'text-[#41474d] hover:bg-[#f1f4f6] hover:text-[#191c1e]'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-[#71787e]" />
            Help Center
          </Link>
          <Link
            to="/settings"
            className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              location.pathname === '/settings'
                ? 'bg-[#e8f0fe] text-[#0058be] font-semibold'
                : 'text-[#41474d] hover:bg-[#f1f4f6] hover:text-[#191c1e]'
            }`}
          >
            <Settings className="w-4 h-4 text-[#71787e]" />
            Settings
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-red-650 hover:bg-red-50 text-red-600 transition-colors"
          >
            <LogOut className="w-4 h-4 text-red-600" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col pl-64 min-w-0">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-[#e0e3e5] flex items-center justify-between px-6 sticky top-0 z-20">
          <div className="flex items-center gap-4 flex-1 max-w-md relative" ref={searchContainerRef}>
            <form onSubmit={handleHeaderSearchSubmit} className="relative w-full">
              <Search className="w-4 h-4 text-[#71787e] absolute left-3 top-1/2 -translate-y-1/2" />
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
                placeholder="Search jobs, skills, companies..."
                className="w-full pl-9 pr-8 py-1.5 text-xs bg-[#f1f4f6] border border-transparent rounded-lg focus:outline-none focus:bg-white focus:border-[#0058be] text-[#191c1e] transition-all"
              />
              {headerQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderQuery('');
                    setSearchResults({ jobs: [], companies: [] });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71787e] hover:text-[#191c1e] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {searchOpen && headerQuery.trim() && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-[#e0e3e5] shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
                {searching ? (
                  <div className="p-4 flex items-center justify-center gap-2 text-xs text-[#71787e]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0058be]" />
                    <span>Searching...</span>
                  </div>
                ) : searchResults.jobs.length === 0 && searchResults.companies.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#71787e]">
                    No jobs or companies found for &ldquo;{headerQuery.trim()}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-[#f1f4f6]">
                    {searchResults.jobs.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#71787e]">
                          Jobs
                        </div>
                        {searchResults.jobs.map((job) => (
                          <button
                            key={`cjob-${job.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/jobs/${job.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#f7f9fb] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Briefcase className="w-4 h-4 text-[#0058be] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191c1e] truncate">
                                  {job.job_title}
                                </p>
                                <p className="text-[11px] text-[#71787e] truncate">
                                  {job.company?.name || job.company_name || 'Company'}
                                  {job.location ? ` • ${job.location}` : ''}
                                </p>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.companies.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#71787e]">
                          Companies
                        </div>
                        {searchResults.companies.map((comp) => (
                          <button
                            key={`ccomp-${comp.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/companies/${comp.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#f7f9fb] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191c1e] truncate">
                                  {comp.name}
                                </p>
                                <p className="text-[11px] text-[#71787e] truncate">
                                  {comp.industry || comp.headquarters_location || 'Company'}
                                </p>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleHeaderSearchSubmit}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#0058be] hover:bg-blue-50/60 flex items-center justify-between cursor-pointer"
                    >
                      <span>Browse all jobs for &ldquo;{headerQuery.trim()}&rdquo;</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <NotificationDropdown />

            {/* Profile Pill */}
            <div className="relative">
              <button
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[#f1f4f6] transition-colors"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={user?.full_name}
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#0058be]/10 text-[#0058be] flex items-center justify-center font-bold text-xs ring-1 ring-slate-200">
                    {user?.full_name?.charAt(0) || 'C'}
                  </div>
                )}
                <div className="text-left hidden sm:block">
                  <p className="text-xs font-semibold text-[#191c1e] leading-tight">
                    {user?.full_name || 'Candidate'}
                  </p>
                  <p className="text-[10px] text-[#71787e] capitalize">
                    {user?.role || 'Candidate'}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#71787e]" />
              </button>

              {profileDropdownOpen && (
                <div
                  className="absolute right-0 mt-2 w-48 bg-white border border-[#e0e3e5] rounded-xl shadow-lg py-1 z-50 animate-in fade-in slide-in-from-top-1"
                  onMouseLeave={() => setProfileDropdownOpen(false)}
                >
                  <Link
                    to="/candidate/profile"
                    className="flex items-center gap-2 px-4 py-2 text-xs text-[#191c1e] hover:bg-[#f1f4f6]"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <User className="w-3.5 h-3.5 text-[#71787e]" />
                    My Profile
                  </Link>
                  <Link
                    to="/candidate/resumes"
                    className="flex items-center gap-2 px-4 py-2 text-xs text-[#191c1e] hover:bg-[#f1f4f6]"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#71787e]" />
                    Resumes & ATS
                  </Link>
                  <Link
                    to="/settings"
                    className="flex items-center gap-2 px-4 py-2 text-xs text-[#191c1e] hover:bg-[#f1f4f6]"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <Settings className="w-3.5 h-3.5 text-[#71787e]" />
                    Account Settings
                  </Link>
                  <div className="border-t border-[#e0e3e5] my-1" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-xs text-red-600 hover:bg-red-50 text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

