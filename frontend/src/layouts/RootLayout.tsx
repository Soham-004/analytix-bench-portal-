import React, { useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { 
  BookOpen, Award, ShieldAlert, Settings, LogOut, 
  Menu, X, Sparkles, User, Users, FileText, CheckCircle, Database,
  ChevronDown, Check, ShieldCheck, Compass,
  LayoutGrid, Layers, ClipboardList, BarChart2, Calendar,
  ChevronLeft, ChevronRight,
  Clock, Bell, CheckCheck, TrendingUp, FilePlus, CheckSquare,
  Search, CreditCard, Wallet, Send, MoreVertical, Globe, RefreshCw, Lock,
  Plus, ExternalLink, ArrowRight, CircleDollarSign, GraduationCap, Moon
} from 'lucide-react';
import { UserRole } from '../types';
import { useSession } from '../context/SessionContext';
import { useTheme } from '../context/ThemeContext';
import { CookieBanner } from '../components/CookieBanner';
import { ThemeToggle } from '../components/ThemeToggle';
import { BrandLogo } from '../components/BrandLogo';

const LiveDateTime: React.FC<{ mode: 'full' | 'date' | 'range' }> = ({ mode }) => {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (mode === 'date') {
    return <>Sync Live • {now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</>;
  }
  if (mode === 'range') {
    return <>{now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</>;
  }
  return <>{now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} • {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</>;
};

export const RootLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { effectiveTheme, setTheme } = useTheme();
  const { 
    currentUser, 
    userState, 
    logout, 
    authLoading,
    session,
  } = useSession();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Click outside to close user profile dropdown (Requirement 3)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    if (userDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [userDropdownOpen]);

  if (authLoading || !session || !currentUser) return <Outlet />;

  // Determine the effective portal role strictly from authenticated session (enforcing RBAC)
  const getEffectiveRole = (): UserRole => {
    return currentUser.role || 'student';
  };

  const currentRole = getEffectiveRole();

  const handleLogout = () => {
    void logout().then(() => navigate('/login'));
  };

  const isLinkActive = (to: string) => {
    if (to.includes('?')) {
      const [path, query] = to.split('?');
      if (location.pathname !== path) return false;
      const currentParams = new URLSearchParams(location.search);
      const targetParams = new URLSearchParams(query);
      const targetTab = targetParams.get('tab');
      const defaultTab = location.pathname === '/admin' ? 'quotas' : 'overview';
      const currentTab = currentParams.get('tab') || defaultTab;
      return targetTab === currentTab;
    }
    if (location.pathname === '/admin') {
      const currentParams = new URLSearchParams(location.search);
      const currentTab = currentParams.get('tab') || 'quotas';
      return currentTab === 'quotas' && (to === '/admin' || to === '/admin?tab=quotas');
    }
    if (location.pathname === '/trainer') {
      const currentParams = new URLSearchParams(location.search);
      const currentTab = currentParams.get('tab') || 'overview';
      return currentTab === 'overview' && (to === '/trainer' || to === '/trainer?tab=overview');
    }
    return location.pathname === to && (!location.search || location.search === '?tab=overview');
  };

  const isPendingStudent = currentRole === 'student' && currentUser.approvalStatus !== 'approved';

  // Get Primary Action Button details for Pic 1 Top Bar
  const getPrimaryAction = () => {
    switch (currentRole) {
      case 'admin':
        return { label: '+ Create Course', to: '/admin?tab=courses' };
      case 'trainer':
        return { label: '+ New Question Set', to: '/trainer?tab=create-set' };
      case 'student':
        return isPendingStudent
          ? { label: 'Pending Approval', to: '/student' }
          : { label: '+ Start Assessment', to: '/student?tab=assessments' };
      default:
        return { label: '+ New Report', to: '/admin?tab=reports' };
    }
  };

  const primaryAction = getPrimaryAction();

  // Primary Navigation link definitions (strictly keeping the original tabs intact)
  const getNavLinks = (role: UserRole) => {
    switch (role) {
      case 'student':
        if (isPendingStudent) {
          return [{ to: '/student', label: 'Welcome', icon: LayoutGrid }];
        }
        return [
          { to: '/student', label: 'Dashboard (Overview)', icon: LayoutGrid },
          { to: '/student?tab=courses', label: 'My Courses', icon: BookOpen },
          { to: '/student?tab=subscribe', label: 'Additional Courses', icon: Compass },
          { to: '/student?tab=progress', label: 'My Progress', icon: BarChart2 },
          { to: '/student?tab=assignments', label: 'Assignments', icon: ClipboardList },
          { to: '/student?tab=performance', label: 'Performance & Completion', icon: Award },
          { to: '/student?tab=results', label: 'Results', icon: FileText },
          { to: '/student?tab=assessments', label: 'Assessments', icon: CheckCheck },
          { to: '/student?tab=profile', label: 'Profile', icon: User },
          { to: '/student?tab=settings', label: 'Settings', icon: Settings },
        ];
      case 'trainer':
        return [
          { to: '/trainer?tab=overview', label: 'Overview', icon: LayoutGrid },
          { to: '/trainer?tab=create-set', label: 'Create Question Set', icon: FilePlus },
          { to: '/trainer?tab=submissions', label: 'Submissions', icon: CheckSquare },
          { to: '/trainer?tab=reports', label: 'Reports', icon: FileText },
        ];
      case 'reviewer':
        return [
          { to: '/reviewer', label: 'Reviewer Hub', icon: ShieldAlert },
        ];
      case 'admin':
        return [
          { to: '/admin?tab=quotas', label: 'Quota Monitor', icon: Database },
          { to: '/admin?tab=courses', label: 'Courses', icon: BookOpen },
          { to: '/admin?tab=users', label: 'Active Users', icon: Users },
          { to: '/admin?tab=trainers', label: 'Trainers', icon: GraduationCap },
          { to: '/admin?tab=reports', label: 'Reports', icon: FileText },
        ];
      default:
        return [];
    }
  };

  const navLinks = getNavLinks(currentRole);

  // Grouped Navigation for Pic 1 Dark Mode Sidebar (preserving all original tabs)
  const getCategorizedNav = (role: UserRole) => {
    const rawLinks = getNavLinks(role);
    if (role === 'admin') {
      return [
        {
          category: 'ANALYTICS & QUOTAS',
          items: [rawLinks[0], rawLinks[4]], // Quota Monitor, Reports
        },
        {
          category: 'PLATFORM OPERATIONS',
          items: [rawLinks[1], rawLinks[2], rawLinks[3]], // Courses, Active Users, Trainers
        },
      ];
    }
    if (role === 'trainer') {
      return [
        {
          category: 'ANALYTICS & REPORTS',
          items: [rawLinks[0], rawLinks[3]], // Overview, Reports
        },
        {
          category: 'EXAMINATION OPERATIONS',
          items: [rawLinks[1], rawLinks[2]], // Create Question Set, Submissions
        },
      ];
    }
    if (role === 'student') {
      if (isPendingStudent) {
        return [{ category: 'ACCOUNT STATUS', items: rawLinks }];
      }
      return [
        {
          category: 'ANALYTICS & PROGRESS',
          items: [rawLinks[0], rawLinks[3], rawLinks[5]], // Dashboard, Progress, Performance
        },
        {
          category: 'LEARNING & COURSES',
          items: [rawLinks[1], rawLinks[2], rawLinks[4], rawLinks[6]], // My Courses, Additional Courses, Assignments, Results
        },
        {
          category: 'EXAMINATIONS',
          items: [rawLinks[7]], // Assessments
        },
        {
          category: 'USER SETTINGS',
          items: [rawLinks[8], rawLinks[9]], // Profile, Settings
        },
      ];
    }
    return [{ category: 'GENERAL', items: rawLinks }];
  };

  const categorizedNav = getCategorizedNav(currentRole);

  const getActiveTabTitle = () => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab') || 'overview';
    switch (tab) {
      case 'overview': return 'Dashboard (Overview)';
      case 'courses': return 'My Courses (MS Data Analytics)';
      case 'subscribe': return 'Additional Courses to Subscribe';
      case 'progress': return 'My Progress';
      case 'assignments': return 'Assignments';
      case 'performance': return 'Performance & Completion';
      case 'results': return 'Results';
      case 'assessments': return 'Assessments';
      case 'profile': return 'Profile';
      case 'settings': return 'Settings';
      default: return 'Dashboard (Overview)';
    }
  };

  // ===========================================================================
  // SPECIALIZED LAYOUT FOR STUDENTS: EXACT LEARNSHERE UI (FROM UPLOADED IMAGE)
  // ===========================================================================
  if (currentRole === 'student') {
    const activeTabTitle = getActiveTabTitle();
    return (
      <div className="h-screen clay-container text-[#1e1b4b] flex flex-col md:flex-row relative font-sans selection:bg-[#5b4cf5] selection:text-white p-3 sm:p-5 gap-5 overflow-hidden">
        {/* Left Vertical Sidebar (Desktop Left Claymorphic Sidebar - Fixed & Stuck Position) */}
        <aside className="hidden md:flex flex-col justify-between w-72 clay-card p-5 shrink-0 h-full z-40 select-none">
          <div className="flex flex-col gap-5 overflow-y-auto pr-1">
            {/* Top Brand Logo & Identity */}
            <div className="flex items-center gap-3 px-1">
              <div className="w-11 h-11 clay-icon-tile bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shrink-0">
                <GraduationCap className="w-6 h-6 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-lg tracking-tight leading-none text-[#1e1b4b]">
                  Analytix Bench
                </span>
                <span className="text-xs font-semibold opacity-65 mt-1 text-[#64618c]">Student Portal</span>
              </div>
            </div>

            {/* Navigation Menu (All 9 Student Tabs) */}
            <nav className="flex flex-col gap-1.5 w-full mt-2" aria-label="Student Navigation">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = isLinkActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-item w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm font-bold transition cursor-pointer ${
                      active
                        ? 'clay-btn-primary !text-white'
                        : 'text-[#64618c] hover:text-indigo-600 hover:bg-[#f6f4ff]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-indigo-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Cohort Capsule */}
          <div className="clay-subcard p-3.5 mt-4 flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 clay-icon-tile bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate text-[#1e1b4b]">
                {currentUser.id === 'usr_stu_arjun_001' && !currentUser.isCustomAccount ? 'Cohort Alpha' : 'New Learner'}
              </div>
              <div className="text-[11px] opacity-70 truncate text-[#64618c]">
                {currentUser.id === 'usr_stu_arjun_001' && !currentUser.isCustomAccount ? 'MS Data Analytics Track' : 'Self-Paced Enrollment'}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Application Viewport (Independently Scrollable Right Column) */}
        <div className="flex-1 flex flex-col gap-5 min-w-0 h-full overflow-y-auto pr-1 sm:pr-2 scroll-smooth">
          {/* Top Desktop Header Bar (Sticky at Top of Scrollable Viewport) */}
          <header className="clay-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 shadow-sm backdrop-blur-md">
            {/* Left: Tracker Subtitle & Active Tab Title */}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider opacity-60 text-[#64618c]">
                STUDENT EXPERIENCE
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#1e1b4b]">
                {activeTabTitle}
              </h1>
            </div>

            {/* Right: Date/Clock Pill and Profile Capsule (Dark mode button removed) */}
            <div className="flex items-center gap-3 flex-wrap">
              {/* Live Date & Digital Clock Capsule */}
              <div className="clay-pill px-4 py-2 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#1e1b4b]">
                <Clock className="w-4 h-4 text-indigo-500" />
                <span>
                  <LiveDateTime mode="full" />
                </span>
              </div>

              {/* Profile Capsule with Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="clay-pill pl-2 pr-3.5 py-1.5 flex items-center gap-2.5 hover:scale-[1.02] transition-transform cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 text-white font-bold text-xs flex items-center justify-center shadow-inner">
                    {currentUser.displayName && currentUser.displayName !== 'Student User' && currentUser.displayName !== 'Arjun Sharma' && currentUser.displayName !== 'akash' ? currentUser.displayName.slice(0, 2).toUpperCase() : 'AS'}
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-bold leading-tight text-[#1e1b4b]">
                      {currentUser.isCustomAccount
                        ? (currentUser.displayName || 'Student')
                        : (currentUser.displayName && currentUser.displayName !== 'Student User' && currentUser.displayName !== 'Arjun Sharma' && currentUser.displayName !== 'akash' ? currentUser.displayName : 'Aarav Sharma')}
                    </div>
                    <div className="text-[10px] opacity-65 font-semibold text-[#64618c]">
                      {currentUser.isCustomAccount ? `STU-${currentUser.id.slice(-4).toUpperCase()}` : 'STU-2026-0842'}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 opacity-60 text-[#64618c]" />
                </button>

                {/* Profile Dropdown */}
                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2.5 w-56 clay-card p-2.5 z-50 animate-in fade-in zoom-in-95 space-y-2">
                    <div className="px-3 py-2 border-b border-indigo-200/30 mb-1.5">
                      <p className="text-xs font-bold text-[#1e1b4b]">{currentUser.displayName || 'Aarav Sharma'}</p>
                      <p className="text-[11px] opacity-65 truncate text-[#64618c]">{currentUser.email || 'aarav.sharma@analytixbench.edu'}</p>
                    </div>
                    <div className="space-y-1 text-xs">
                      <Link
                        to="/student?tab=profile"
                        onClick={() => setUserDropdownOpen(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 flex items-center gap-2 text-[#1e1b4b] transition cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Profile & Details</span>
                      </Link>
                      <Link
                        to="/student?tab=settings"
                        onClick={() => setUserDropdownOpen(false)}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 flex items-center gap-2 text-[#1e1b4b] transition cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Account Settings</span>
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-rose-500/10 text-rose-600 flex items-center gap-2 transition cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 text-rose-500" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile Menu Trigger */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2.5 rounded-xl clay-subcard text-[#1e1b4b]"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </header>

          {/* Mobile Navigation Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden border-b border-purple-100 bg-white px-4 py-4 space-y-1 animate-in slide-in-from-top rounded-2xl mx-4 mb-3 shadow-md">
              {navLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-purple-50 hover:text-[#6355F6]"
                >
                  <item.icon className="w-4 h-4 text-[#6355F6]" />
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          )}

          {/* Main Content Viewport */}
          <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4">
            <Outlet context={{ currentRole, currentUser, userState }} />
          </main>
        </div>

        <CookieBanner />
      </div>
    );
  }

  // ===========================================================================
  // SPECIALIZED CLAYMORPHISM DESKTOP STUDIO SHELL FOR TRAINER & REVIEWER
  // Matches provided Claymorphism Desktop UI ("Analytix Bench — Assessment & Proctoring Suite")
  // ===========================================================================
  if (currentRole === 'trainer' || currentRole === 'reviewer') {
    const initials = (currentUser.displayName || (currentRole === 'trainer' ? 'Ananya Rao' : 'Rajesh Kumar'))
      .split(' ')
      .map(s => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="clay-container min-h-screen text-[#1E1B4B] flex flex-col font-sans antialiased selection:bg-indigo-200 selection:text-indigo-950">
        {/* Top Desktop Studio Header */}
        <header className="no-print sticky top-0 z-30 px-4 sm:px-6 pt-4 pb-2 backdrop-blur-md bg-[#EAE8FA]/85">
          <div className="max-w-[1440px] mx-auto clay-card px-5 py-3 flex flex-wrap items-center justify-between gap-4">
            {/* Brand */}
            <div className="flex items-center gap-3.5">
              <div className="clay-icon-tile w-11 h-11 bg-gradient-to-br from-[#6355FF] to-[#4338CA] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-lg tracking-tight text-indigo-950">Analytix Bench</span>
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    {currentRole === 'trainer' ? 'Trainer Studio' : 'Evaluator Hub'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium">Assessment &amp; Proctoring Suite</p>
              </div>
            </div>

            {/* Active Role Pill Capsule */}
            <div className="clay-inset p-1.5 flex items-center gap-1.5">
              <div className="clay-tab-active px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2">
                {currentRole === 'trainer' ? (
                  <>
                    <LayoutGrid className="w-4 h-4" />
                    <span>Teacher / Trainer Dashboard</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>Reviewer / Integrity Hub</span>
                  </>
                )}
              </div>
            </div>

            {/* Right: Live Sync + Instructor/Reviewer Profile Chip */}
            <div className="flex items-center gap-3">
              <div className="hidden lg:flex items-center gap-2 clay-pill px-4 py-2 text-xs font-semibold text-indigo-800">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span><LiveDateTime mode="date" /></span>
              </div>

              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="clay-pill px-3.5 py-1.5 flex items-center gap-2.5 cursor-pointer hover:scale-[1.01] transition-transform"
                >
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-bold text-xs flex items-center justify-center shadow-inner">
                    {initials}
                  </div>
                  <div className="text-left leading-tight pr-1 hidden sm:block">
                    <div className="text-xs font-bold text-indigo-950">{currentUser.displayName || 'Instructor'}</div>
                    <div className="text-[11px] text-indigo-600 font-medium capitalize">
                      {currentRole === 'trainer' ? 'Lead Instructor' : 'Integrity Reviewer'}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-indigo-500" />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2.5 w-56 clay-card p-2.5 z-50 animate-in fade-in zoom-in-95 space-y-2">
                    <div className="px-3 py-2 border-b border-indigo-200/40">
                      <p className="text-xs font-bold text-[#1E1B4B]">{currentUser.displayName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-rose-500/10 text-rose-600 flex items-center gap-2 transition cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-rose-500" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Trainer Exact 4 Primary Navigation Tabs (in order: Overview, Create Question Set, Submissions, Reports) */}
          {currentRole === 'trainer' && (
            <nav className="max-w-[1440px] mx-auto mt-3 flex items-center justify-between gap-4">
              <div className="clay-card px-2.5 py-2 flex items-center gap-2 overflow-x-auto">
                {navLinks.map((item, idx) => {
                  const Icon = item.icon;
                  const active = isLinkActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
                        active ? 'clay-tab-active' : 'clay-tab-idle'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{idx + 1}. {item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          )}
        </header>

        {/* Main Studio Viewport */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 pb-12">
          <Outlet context={{ currentRole, currentUser, userState }} />
        </main>

        <CookieBanner />
      </div>
    );
  }

  // ===========================================================================
  // SPECIALIZED SKEUOMORPHIC DESKTOP STUDIO SHELL FOR ADMIN
  // Matches provided Admin HTML ("Admin Control Studio — Skeuomorphic Desktop UI")
  // ===========================================================================
  if (currentRole === 'admin') {
    const adminInitials = (currentUser.displayName || 'Admin Vikram Seth')
      .split(' ')
      .map(s => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const tabAccentColors = ['text-emerald-600', 'text-rose-500', 'text-amber-600', 'text-fuchsia-600'];

    return (
      <div className="skeuo-canvas min-h-screen p-3 md:p-6 lg:p-8 flex flex-col font-sans antialiased">
        <div className="max-w-[1440px] w-full mx-auto skeuo-shell p-4 md:p-6 lg:p-8 flex-1 flex flex-col">
          {/* Top Application Bar */}
          <header className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-white/70">
            {/* Brand & Greeting */}
            <div className="flex items-center gap-4">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-extrabold text-lg shadow-lg shrink-0"
                style={{ background: 'linear-gradient(135deg, #FF9E44 0%, #FF5E62 52%, #D946EF 100%)' }}
              >
                AD
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl font-extrabold tracking-tight text-slate-800">Admin Control Studio</h1>
                  <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full skeuo-pill text-slate-600">
                    Analytix Bench
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Institutional LMS Infrastructure, Curriculum &amp; Academic Operations
                </p>
              </div>
            </div>

            {/* Exact 4 Primary Navigation Tabs in Order: Quota Monitor, Courses, Active Users, Reports */}
            <nav aria-label="Primary Admin Tabs" className="skeuo-inset p-1.5 flex items-center gap-1 whitespace-nowrap overflow-x-auto">
              {navLinks.map((item, idx) => {
                const Icon = item.icon;
                const active = isLinkActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-3.5 py-2 rounded-xl text-xs xl:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      active ? 'skeuo-tab-active' : 'skeuo-tab-inactive'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${tabAccentColors[idx] || 'text-slate-600'}`} />
                    <span>{idx + 1}. {item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Admin Profile Pill & Sign Out Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="skeuo-card px-3.5 py-2 !rounded-2xl flex items-center gap-3 cursor-pointer"
              >
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shadow shrink-0"
                  style={{ background: 'linear-gradient(135deg, #334155, #0F172A)' }}
                >
                  {adminInitials}
                </div>
                <div className="leading-tight text-left hidden sm:block">
                  <div className="text-xs font-bold text-slate-800">{currentUser.displayName || 'Administrator'}</div>
                  <div className="text-[11px] text-slate-500">Platform Administrator</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {userDropdownOpen && (
                <div className="absolute right-0 mt-2.5 w-56 skeuo-card p-3 z-50 animate-in fade-in zoom-in-95 space-y-2">
                  <div className="px-2 py-1.5 border-b border-white/70">
                    <p className="text-xs font-bold text-slate-800">{currentUser.displayName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{currentUser.email}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-red-500" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </header>

          {/* Main Admin Tab Viewport */}
          <main className="flex-1 pt-6">
            <Outlet context={{ currentRole, currentUser, userState }} />
          </main>
        </div>

        <CookieBanner />
      </div>
    );
  }

  // ===========================================================================
  // LAYOUT 1: PIC 1 (DARK MODE) WITH RICH DARK GLASSMORPHISM (FOR ADMIN & TRAINER)
  // Deep cosmic dark navy with ambient orbs, glass sidebar, search bar, and original tabs
  // ===========================================================================
  if (effectiveTheme === 'dark') {
    return (
      <div 
        className="min-h-screen flex bg-[#0B0E17] text-slate-100 relative selection:bg-indigo-600 selection:text-white font-sans overflow-x-hidden"
        style={{
          backgroundImage: `
            radial-gradient(circle at 85% 15%, rgba(99, 102, 241, 0.15) 0%, transparent 45%),
            radial-gradient(circle at 10% 85%, rgba(139, 92, 246, 0.12) 0%, transparent 45%),
            radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.07) 0%, transparent 60%)
          `,
        }}
      >
        {/* Left Vertical Sidebar with Dark Glassmorphism (Pic 1) */}
        <aside className="hidden md:flex flex-col justify-between w-64 glass-dark-sidebar py-5 px-4 shrink-0 z-40 sticky top-0 h-screen">
          <div className="flex flex-col gap-5 overflow-y-auto scrollbar-none">
            {/* Top Brand Logo & Identity (Pic 1) */}
            <div className="flex items-center gap-2.5 px-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-sky-400 flex items-center justify-center text-white font-black text-sm shadow-lg shadow-indigo-500/30">
                ✦
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-tight text-white flex items-center gap-1">
                  RevenuePulse <span className="text-indigo-400">AI</span>
                </span>
                <span className="text-3xs text-slate-400 font-medium">Analytix Bench Suite</span>
              </div>
            </div>

            {/* Original Tabs Grouped with Pic 1 Categories */}
            <div className="space-y-4">
              {categorizedNav.map((group) => (
                <div key={group.category} className="space-y-1">
                  <span className="text-3xs font-bold uppercase tracking-wider px-3 text-slate-500 block mb-1">
                    {group.category}
                  </span>
                  <nav className="flex flex-col gap-1 w-full" aria-label={group.category}>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isLinkActive(item.to);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          className={`w-full py-2 px-3 rounded-xl flex items-center gap-3 transition-all duration-200 cursor-pointer ${
                            active
                              ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 font-semibold shadow-inner'
                              : 'text-slate-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-medium truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              ))}
            </div>
          </div>

          {/* User Profile Card at Bottom of Sidebar (Pic 1) */}
          <div className="pt-4 border-t border-white/5 relative" ref={dropdownRef}>
            <div className="flex items-center justify-between p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 transition">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-indigo-500/50 shrink-0">
                  {currentUser.avatarUrl ? (
                    <img src={currentUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-indigo-700 flex items-center justify-center font-bold text-xs text-white">
                      {currentUser.displayName.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="truncate">
                  <p className="text-xs font-bold text-white truncate leading-tight">
                    {currentUser.displayName || 'Alex Morgan'}
                  </p>
                  <span className="inline-block px-1.5 py-0.2 rounded-xs bg-indigo-500/20 text-indigo-300 text-3xs font-mono uppercase">
                    {currentUser.role}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
                title="Account Options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </div>

            {/* Profile Dropdown with click outside */}
            {userDropdownOpen && (
              <div className="absolute bottom-16 left-0 w-full rounded-2xl glass-dark-card shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 space-y-2">
                <div className="pb-2 border-b border-white/10">
                  <p className="text-xs font-bold text-white">{currentUser.displayName}</p>
                  <p className="text-3xs text-slate-400 font-mono truncate">{currentUser.email}</p>
                </div>
                <div className="space-y-1 text-xs">
                  <Link
                    to={`/${currentRole}`}
                    onClick={() => setUserDropdownOpen(false)}
                    className="w-full py-1.5 px-2.5 rounded-lg hover:bg-white/5 flex items-center gap-2 text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Manage Profile</span>
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="w-full py-1.5 px-2.5 rounded-lg hover:bg-rose-500/10 text-rose-400 hover:text-rose-300 flex items-center gap-2 transition cursor-pointer text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Application Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Horizontal Bar with Dark Glassmorphism (Pic 1) */}
          <header className="h-16 px-6 glass-dark-header sticky top-0 z-30 flex items-center justify-between gap-4">
            {/* Search Input with ⌘K Shortcut */}
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search..."
                  className="w-full bg-white/[0.04] border border-white/5 hover:border-white/10 focus:border-indigo-500 text-xs text-white placeholder:text-slate-500 rounded-xl pl-9 pr-10 py-2 focus:outline-hidden transition"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-3xs font-mono text-slate-400">
                  ⌘K
                </span>
              </div>
            </div>

            {/* Right Controls: Live Date Capsule, Primary Action, Theme Toggle, Notification Bell */}
            <div className="flex items-center gap-3">
              {/* Date Capsule */}
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/5 text-xs text-slate-300">
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                <span>
                  <LiveDateTime mode="range" />
                </span>
                <ChevronDown className="w-3 h-3 text-slate-500" />
              </div>

              {/* Primary Action Button */}
              <Link
                to={primaryAction.to}
                className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs transition shadow-lg shadow-indigo-600/30 flex items-center gap-1.5 cursor-pointer active:scale-95 shrink-0"
              >
                <span>{primaryAction.label}</span>
              </Link>

              {/* Notification Bell */}
              <button 
                title="Notifications"
                className="relative p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/5 text-slate-400 hover:text-white transition cursor-pointer active:scale-95"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              </button>

              {/* Mobile Drawer Trigger */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-xl bg-white/5 text-slate-300 hover:text-white"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </header>

          {/* Mobile Navigation Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden border-b border-white/10 glass-dark-sidebar px-4 py-4 space-y-2 animate-in slide-in-from-top">
              {navLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 p-2 rounded-xl text-xs text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  <item.icon className="w-4 h-4 text-indigo-400" />
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          )}

          {/* Main Content Area: Renders the active Original Tab directly inside Dark Glassmorphic canvas */}
          <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="glass-dark-card rounded-3xl p-6 shadow-2xl">
              <Outlet context={{ currentRole, currentUser, userState }} />
            </div>
          </main>

          {/* Trust & Legal Footer */}
          <footer className="border-t border-white/5 py-4 px-6 text-3xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 mt-auto">
            <span>© {new Date().getFullYear()} Analytix Bench Portal. All rights reserved.</span>
            <div className="flex items-center gap-3">
              <Link to="/privacy" className="hover:text-slate-400">Privacy</Link>
              <Link to="/terms" className="hover:text-slate-400">Terms</Link>
              <Link to="/cookies" className="hover:text-slate-400">Cookies</Link>
            </div>
          </footer>
        </div>

        <CookieBanner />
      </div>
    );
  }

  // ===========================================================================
  // LAYOUT 2: PIC 2 (LIGHT MODE) WITH WARM SCENIC FROSTED GLASSMORPHISM
  // Scenic room background with plant depth, browser chrome mockup, floating pill dock, and original tabs
  // ===========================================================================
  return (
    <div 
      className="min-h-screen flex flex-col justify-center items-center p-3 sm:p-6 lg:p-8 relative selection:bg-orange-500 selection:text-white font-sans overflow-x-hidden"
      style={{
        backgroundImage: "url('/pic2-light-bg.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        backgroundColor: '#1C1612',
      }}
    >
      {/* Scenic Atmospheric Softening Overlay */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px] pointer-events-none z-0" />

      {/* Floating Browser Chrome Window Container (Pic 2 Layout) */}
      <div className="relative z-10 w-full max-w-[1360px] flex flex-col items-stretch">
        {/* Top Browser Chrome Header Bar (Pic 2) with Glassmorphism */}
        <div className="w-full h-11 bg-black/60 backdrop-blur-2xl rounded-t-3xl border-t border-x border-white/20 px-4 flex items-center justify-between text-white/80 shadow-2xl">
          {/* Left Window Chevrons */}
          <div className="flex items-center gap-2">
            <button className="p-1 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button className="p-1 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Centered Address Bar Capsule (Pic 2) */}
          <div className="flex items-center gap-2 px-4 py-1 rounded-full bg-white/10 border border-white/15 text-2xs text-white/90 max-w-sm sm:max-w-md w-full justify-center shadow-inner">
            <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate font-mono">analytixbench.edu/dashboard-home</span>
            <RefreshCw className="w-3 h-3 text-white/50 hover:text-white cursor-pointer ml-auto shrink-0" />
          </div>

          {/* Right Window Controls */}
          <div className="flex items-center gap-2">
            <button 
              onClick={() => navigate(`/${currentRole}`)}
              className="p-1 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition"
              title="Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Browser Body Area: Detached Floating Left Pill Dock + Main Frosted Card */}
        <div className="flex items-start gap-4 p-4 sm:p-6 bg-black/40 backdrop-blur-2xl border-b border-x border-white/20 rounded-b-3xl shadow-2xl min-h-[85vh]">
          {/* Detached Floating Left Vertical Pill Dock with Original Tabs (Pic 2) */}
          <aside className="hidden md:flex flex-col items-center justify-between py-5 px-2 w-14 rounded-full bg-black/50 border border-white/15 backdrop-blur-2xl shadow-xl shrink-0 self-stretch">
            {/* Top Navigation Glyphs for Original Tabs */}
            <div className="flex flex-col items-center gap-3 w-full">
              {navLinks.map((link) => {
                const Icon = link.icon;
                const active = isLinkActive(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    title={link.label}
                    className={`transition-all duration-200 cursor-pointer shadow-lg active:scale-95 flex items-center justify-center ${
                      active
                        ? 'w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white shadow-orange-500/50'
                        : 'w-9 h-9 rounded-xl text-white/60 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </Link>
                );
              })}
            </div>

            {/* Bottom Actions: Settings & Sign Out */}
            <div className="flex flex-col items-center gap-2 pt-3 border-t border-white/10 w-full">
              <Link
                to={`/${currentRole}`}
                title="Settings"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition active:scale-95 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </Link>

              <button
                onClick={handleLogout}
                title="Sign Out"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white/60 hover:text-rose-400 hover:bg-rose-500/10 transition active:scale-95 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </aside>

          {/* Main Frosted Glass Dashboard Canvas with Original Tabs & Content */}
          <main className="flex-1 w-full min-w-0 flex flex-col gap-5">
            {/* Top Bar: Title & 3 Metric Capsules (Pic 2) */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-md capitalize">
                  {currentRole} Dashboard
                </h1>
                <p className="text-2xs text-white/60 font-mono mt-0.5">
                  Analytix Bench • {currentUser.displayName}
                </p>
              </div>

              {/* 3 Top Pill Capsules (Pic 2) with Glassmorphism */}
              <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-full glass-pill text-white shadow-md">
                  <CircleDollarSign className="w-3.5 h-3.5 text-orange-400" />
                  <div>
                    <p className="text-3xs uppercase tracking-wider text-white/60 font-medium leading-none">Total Progress</p>
                    <p className="text-xs font-bold font-mono mt-0.5">88.5%</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-full glass-pill text-white shadow-md">
                  <Wallet className="w-3.5 h-3.5 text-amber-400" />
                  <div>
                    <p className="text-3xs uppercase tracking-wider text-white/60 font-medium leading-none">Resource Quota</p>
                    <p className="text-xs font-bold font-mono mt-0.5">385 MB / 1 GB</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-full glass-pill text-white shadow-md">
                  <Send className="w-3.5 h-3.5 text-emerald-400" />
                  <div>
                    <p className="text-3xs uppercase tracking-wider text-white/60 font-medium leading-none">Evaluations</p>
                    <p className="text-xs font-bold font-mono mt-0.5">100% Verified</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Render the Active Original Tab Content inside Frosted Glass Card Container */}
            <div className="glass-light-card rounded-3xl p-6 shadow-2xl">
              <Outlet context={{ currentRole, currentUser, userState }} />
            </div>
          </main>
        </div>
      </div>

      <CookieBanner />
    </div>
  );
};
