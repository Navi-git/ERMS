import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  CreditCard,
  Receipt,
  ShieldAlert,
  BarChart3,
  Database,
  FileText,
  Bell,
  Settings,
  HelpCircle,
  LogOut,
  Search,
  X,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import authApi from '../../api/authApi';
import adminApi from '../../api/adminApi';
import jobApi from '../../api/jobApi';
import { moderationApi } from '../../api/moderationApi';
import { logout } from '../../store/slices/authSlice';
import { resolvePhotoUrl } from '../../utils/imageUrl';
import NotificationDropdown from '../common/NotificationDropdown';

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState({ users: [], companies: [], jobs: [] });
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
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults({ users: [], companies: [], jobs: [] });
      setSearching(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const [usersRes, companiesRes, jobsRes] = await Promise.all([
          adminApi.getUsers({ search: q, page_size: 4 }).catch(() => ({ data: { results: [] } })),
          adminApi.getCompanyQueue({ search: q, page_size: 4 }).catch(() => ({ data: { results: [] } })),
          jobApi.getAdminJobs({ q, page_size: 4 }).catch(() => ({ data: { results: [] } })),
        ]);
        if (seq !== searchSeqRef.current) return;

        const users = (Array.isArray(usersRes.data) ? usersRes.data : usersRes.data?.results || []).slice(0, 4);
        const companies = (Array.isArray(companiesRes.data) ? companiesRes.data : companiesRes.data?.results || []).slice(0, 4);
        const jobs = (Array.isArray(jobsRes.data) ? jobsRes.data : jobsRes.data?.results || []).slice(0, 4);
        setSearchResults({ users, companies, jobs });
      } finally {
        if (seq === searchSeqRef.current) {
          setSearching(false);
        }
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/admin/users?search=${encodeURIComponent(q)}`);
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
      navigate('/admin/login');
    }
  };

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/admin/dashboard' },
    { name: 'Users', icon: Users, path: '/admin/users' },
    { name: 'Companies', icon: Building2, path: '/admin/companies' },
    { name: 'Jobs', icon: Briefcase, path: '/admin/jobs' },
    { name: 'Subscriptions', icon: CreditCard, path: '/admin/subscriptions' },
    { name: 'Payments', icon: Receipt, path: '/admin/payments' },
    { name: 'Reports & Moderation', icon: ShieldAlert, path: '/admin/reports' },
    { name: 'Analytics', icon: BarChart3, path: '/admin/analytics' },
    { name: 'Master Data', icon: Database, path: '/admin/master-data' },
    { name: 'Audit Log', icon: FileText, path: '/admin/audit-log' },
    { name: 'Notifications', icon: Bell, path: '/admin/notifications' },
    { name: 'Settings', icon: Settings, path: '/admin/settings' },
    { name: 'Help center', icon: HelpCircle, path: '/admin/help' },
  ];

  const getIsActive = (itemPath) => {
    if (itemPath === '/admin/dashboard') {
      return location.pathname === '/admin/dashboard';
    }
    return location.pathname.startsWith(itemPath);
  };

  const adminAvatar = resolvePhotoUrl(user?.profile_picture_url);
  const [brandSettings, setBrandSettings] = useState({ platform_name: 'TalentBridge', brand_logo_url: '' });

  useEffect(() => {
    let active = true;
    moderationApi
      .getPublicSettings()
      .then((res) => {
        if (active && res.data) {
          setBrandSettings({
            platform_name: res.data.platform_name || 'TalentBridge',
            brand_logo_url: res.data.brand_logo_url || '',
          });
        }
      })
      .catch(() => {});

    const onBrandUpdated = (e) => {
      if (e.detail) {
        setBrandSettings({
          platform_name: e.detail.platform_name || 'TalentBridge',
          brand_logo_url: e.detail.brand_logo_url || '',
        });
      }
    };
    window.addEventListener('erms:brand_settings.updated', onBrandUpdated);
    return () => {
      active = false;
      window.removeEventListener('erms:brand_settings.updated', onBrandUpdated);
    };
  }, []);

  const brandLogoUrl = resolvePhotoUrl(brandSettings.brand_logo_url);

  return (
    <div className="min-h-screen bg-[#f8f9fb] flex text-[#191c1e]">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-[#e5e8ec] flex flex-col shrink-0 justify-between sticky top-0 h-screen">
        <div>
          {/* Logo Branding */}
          <div className="h-16 flex items-center px-6 border-b border-[#f0f2f5]">
            <Link to="/admin/dashboard" className="flex items-center gap-2.5 min-w-0">
              {brandLogoUrl && (
                <img
                  src={brandLogoUrl}
                  alt={brandSettings.platform_name}
                  className="h-7 w-7 object-contain rounded shrink-0"
                />
              )}
              <span className="font-extrabold text-xl tracking-tight text-[#191c1e] truncate">
                {brandSettings.platform_name === 'TalentBridge' ? (
                  <>
                    Talent<span className="text-[#0058be]">Bridge</span>
                  </>
                ) : (
                  brandSettings.platform_name
                )}
              </span>
            </Link>
          </div>

          {/* Nav Items */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = getIsActive(item.path);
              return (
                <button
                  key={item.name}
                  onClick={() => navigate(item.path)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0058be] text-white shadow-xs font-semibold'
                      : 'text-[#45464d] hover:bg-[#f2f4f7] hover:text-[#191c1e]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#717680]'}`} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Logout Button */}
        <div className="p-4 border-t border-[#f0f2f5]">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-[#e5e8ec] px-8 flex items-center justify-between sticky top-0 z-20">
          {/* Global Search Bar */}
          <div className="w-96 relative" ref={searchContainerRef}>
            <form onSubmit={handleGlobalSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-[#8a8d94] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Global system search..."
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                className="w-full pl-9 pr-8 py-2 text-xs bg-[#f4f6f8] border border-[#e5e8ec] rounded-lg focus:outline-none focus:border-[#0058be] focus:bg-white text-[#191c1e]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults({ users: [], companies: [], jobs: [] });
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8a8d94] hover:text-[#191c1e] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {searchOpen && searchQuery.trim() && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-[#e5e8ec] shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
                {searching ? (
                  <div className="p-4 flex items-center justify-center gap-2 text-xs text-[#717680]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0058be]" />
                    <span>Searching system...</span>
                  </div>
                ) : searchResults.users.length === 0 &&
                  searchResults.companies.length === 0 &&
                  searchResults.jobs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#717680]">
                    No users, companies, or jobs found for &ldquo;{searchQuery.trim()}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-[#f2f4f7]">
                    {searchResults.users.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8a8d94]">
                          Users
                        </div>
                        {searchResults.users.map((u) => (
                          <button
                            key={`au-${u.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/admin/users/${u.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#f7f9fb] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Users className="w-4 h-4 text-[#0058be] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191c1e] truncate">
                                  {u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email}
                                </p>
                                <p className="text-[11px] text-[#717680] truncate">{u.email}</p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                              {u.role}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.companies.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8a8d94]">
                          Companies
                        </div>
                        {searchResults.companies.map((c) => (
                          <button
                            key={`ac-${c.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/admin/companies/${c.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#f7f9fb] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191c1e] truncate">{c.name}</p>
                                <p className="text-[11px] text-[#717680] truncate">
                                  {c.industry || c.verification_status}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 shrink-0">
                              {c.verification_status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.jobs.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8a8d94]">
                          Jobs
                        </div>
                        {searchResults.jobs.map((j) => (
                          <button
                            key={`aj-${j.id}`}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/admin/jobs/${j.id}`);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#f7f9fb] flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Briefcase className="w-4 h-4 text-indigo-600 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#191c1e] truncate">{j.job_title}</p>
                                <p className="text-[11px] text-[#717680] truncate">
                                  {j.company_name || j.company?.name || 'Job'}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#0058be] shrink-0">
                              {j.job_status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleGlobalSearchSubmit}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#0058be] hover:bg-blue-50/60 flex items-center justify-between cursor-pointer"
                    >
                      <span>Search all users for &ldquo;{searchQuery.trim()}&rdquo;</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Header Icons & Profile */}
          <div className="flex items-center gap-4">
            <button className="text-[#717680] hover:text-[#191c1e] p-1.5 rounded-lg hover:bg-[#f2f4f7]">
              <HelpCircle className="w-5 h-5" />
            </button>
            <NotificationDropdown />

            {/* Profile Pill */}
            <Link
              to="/settings"
              title="Account Settings & Profile Photo"
              className="flex items-center gap-3 pl-3 border-l border-[#e5e8ec] hover:opacity-85 transition-opacity"
            >
              <div className="text-right">
                <div className="text-xs font-bold text-[#191c1e]">{user?.full_name || 'Admin Central'}</div>
                <div className="text-[10px] text-[#717680] font-medium uppercase tracking-wider">Super Admin</div>
              </div>
              <div className="w-9 h-9 rounded-full bg-[#0058be] text-white flex items-center justify-center font-bold text-xs ring-2 ring-blue-100 overflow-hidden">
                {adminAvatar ? (
                  <img
                    src={adminAvatar}
                    alt="Admin Avatar"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>
                    {user?.full_name
                      ? user.full_name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)
                      : 'AC'}
                  </span>
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* Child Pages Content */}
        <main className="flex-1 p-8">{children}</main>
      </div>
    </div>
  );
}
