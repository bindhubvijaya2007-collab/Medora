import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  BellRing,
  BriefcaseMedical,
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  Database,
  FileText,
  GitCompareArrows,
  Languages,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Pill,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  UserRound,
  WifiOff,
  X,
} from 'lucide-react';
import Logo from './Logo';
import LanguageSelector from './LanguageSelector';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import useOnlineStatus from '../../hooks/useOnlineStatus';
import { Badge } from '../ui/Feedback';
import { VerifiedBadge } from '../shared/Clinical';
import { cx, formatDateTime, initials } from '../../utils/format';

const NAV_CONFIG = {
  patient: [
    {
      label: 'nav.myHealth',
      items: [
        { to: '/app', label: 'nav.dashboard', icon: LayoutDashboard, end: true },
        { to: '/app/profile', label: 'nav.healthProfile', icon: UserRound },
        { to: '/app/allergies', label: 'nav.allergies', icon: ShieldAlert },
      ],
    },
    {
      label: 'nav.clinicalTools',
      items: [
        { to: '/app/medicine-checker', label: 'nav.medicineChecker', icon: Pill },
        { to: '/app/interactions', label: 'nav.interactions', icon: GitCompareArrows },
        { to: '/app/duplication', label: 'nav.duplication', icon: Layers },
        { to: '/app/screening', label: 'nav.screening', icon: Stethoscope },
      ],
    },
    {
      label: 'nav.records',
      items: [
        { to: '/app/reports', label: 'nav.reports', icon: FileText },
        { to: '/app/pharmacy', label: 'nav.pharmacy', icon: MapPin },
        { to: '/app/offline', label: 'nav.offlineRecords', icon: CloudOff },
        { to: '/app/reminders', label: 'nav.reminders', icon: BellRing },
        { to: '/app/reviews', label: 'nav.reviews', icon: ClipboardCheck },
      ],
    },
    {
      label: 'nav.account',
      items: [
        { to: '/app/notifications', label: 'nav.notifications', icon: Bell },
        { to: '/app/settings', label: 'nav.settings', icon: Settings },
      ],
    },
  ],
  doctor: [
    {
      label: 'nav.professional',
      items: [
        { to: '/app/professional', label: 'nav.dashboard', icon: BriefcaseMedical, end: true },
        { to: '/app/professional/patients', label: 'nav.patients', icon: Users },
        { to: '/app/professional/reviews', label: 'nav.reviewQueue', icon: ClipboardCheck },
      ],
    },
    {
      label: 'nav.account',
      items: [{ to: '/app/settings', label: 'nav.settings', icon: Settings }],
    },
  ],
  pharmacist: [
    {
      label: 'nav.professional',
      items: [
        { to: '/app/professional', label: 'nav.dashboard', icon: BriefcaseMedical, end: true },
        { to: '/app/professional/patients', label: 'nav.patients', icon: Users },
        { to: '/app/professional/reviews', label: 'nav.reviewQueue', icon: ClipboardCheck },
      ],
    },
    {
      label: 'nav.account',
      items: [{ to: '/app/settings', label: 'nav.settings', icon: Settings }],
    },
  ],
  admin: [
    {
      label: 'nav.administration',
      items: [
        { to: '/app/admin', label: 'nav.dashboard', icon: LayoutDashboard, end: true, tab: 'overview' },
        { to: '/app/admin?tab=users', label: 'admin.users', icon: Users, tab: 'users' },
        { to: '/app/admin?tab=catalogue', label: 'nav.catalogue', icon: Pill, tab: 'catalogue' },
        { to: '/app/admin?tab=sources', label: 'nav.sources', icon: Database, tab: 'sources' },
        { to: '/app/admin?tab=translations', label: 'nav.translations', icon: Languages, tab: 'translations' },
        { to: '/app/admin?tab=audit', label: 'nav.audit', icon: ScrollText, tab: 'audit' },
        { to: '/app/admin?tab=privacy', label: 'nav.privacy', icon: ShieldCheck, tab: 'privacy' },
      ],
    },
    {
      label: 'nav.account',
      items: [{ to: '/app/settings', label: 'nav.settings', icon: Settings }],
    },
  ],
};

function SidebarContent({ onNavigate }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const { unreadCount } = useData();
  const location = useLocation();
  const groups = NAV_CONFIG[user?.role] || NAV_CONFIG.patient;
  const currentTab = new URLSearchParams(location.search).get('tab') || 'overview';

  const isActive = (item) => {
    if (item.tab) return location.pathname === '/app/admin' && currentTab === item.tab;
    if (item.end) return location.pathname === item.to;
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between px-5 pb-4 pt-5">
        <Logo to={user?.role === 'patient' ? '/app' : user?.role === 'admin' ? '/app/admin' : '/app/professional'} />
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-mute">
              {t(group.label)}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition',
                        active
                          ? 'bg-brand-50 text-brand-900 ring-1 ring-brand-100'
                          : 'text-ink-soft hover:bg-slate-100 hover:text-ink'
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cx('h-[18px] w-[18px] shrink-0', active ? 'text-brand-700' : 'text-ink-mute group-hover:text-ink-soft')}
                      />
                      <span className="truncate">{t(item.label)}</span>
                      {item.to === '/app/notifications' && unreadCount > 0 && (
                        <span className="ml-auto rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
            {initials(user?.name || 'MEDORA')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">{user?.name}</p>
            <p className="truncate text-[11px] text-ink-mute">{t(`roles.${user?.role}`)}</p>
          </div>
        </div>
        {['doctor', 'pharmacist'].includes(user?.role) && (
          <VerifiedBadge verified={user.verified} className="mt-2" />
        )}
        <p className="mt-3 text-[10px] leading-relaxed text-ink-mute">{t('common.thisPhase')}</p>
      </div>
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 text-left transition hover:border-slate-300 hover:shadow-sm focus-visible:ring-2"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
          {initials(user?.name)}
        </span>
        <span className="hidden max-w-[120px] sm:block">
          <span className="block truncate text-[12px] font-semibold text-ink">{user?.name}</span>
          <span className="block truncate text-[10px] text-ink-mute">{t(`roles.${user?.role}`)}</span>
        </span>
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-ink-mute" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
            tabIndex={-1}
          />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-2 w-60 animate-fade-up rounded-xl border border-slate-200 bg-white p-1.5 shadow-lift"
          >
            <div className="border-b border-slate-100 px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
              <p className="truncate text-xs text-ink-mute">{user?.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Badge tone="info">{t(`roles.${user?.role}`)}</Badge>
                {['doctor', 'pharmacist'].includes(user?.role) && (
                  <VerifiedBadge verified={user.verified} />
                )}
              </div>
            </div>
            <Link
              to={user?.role === 'patient' ? '/app/profile' : '/app/settings'}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-slate-100"
            >
              <UserRound aria-hidden="true" className="h-4 w-4" /> {t('common.profile')}
            </Link>
            <Link
              to="/app/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-slate-100"
            >
              <Settings aria-hidden="true" className="h-4 w-4" /> {t('common.settings')}
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-700 hover:bg-rose-50"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" /> {t('common.logout')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  const { t, meta } = useI18n();
  const { lastSync, unreadCount, pending } = useData();
  const { online } = useOnlineStatus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-slate-50">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-slate-200 lg:block">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-ink/45"
            tabIndex={-1}
          />
          <div className="absolute inset-y-0 left-0 w-[290px] animate-fade-up bg-white shadow-lift">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-2 text-ink-mute hover:bg-slate-100"
              aria-label={t('common.close')}
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-ink-soft hover:bg-slate-100 focus-visible:ring-2 lg:hidden"
              aria-label={t('nav.sectionMain') || 'Open navigation'}
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Logo compact to="/app" />
            </div>

            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-semibold text-ink">
                {t('common.welcome') ? t('dashboard.welcome') : t('dashboard.welcome')}, {user?.name?.split(' ')[0]}
              </p>
              <p className="flex items-center gap-1.5 text-[11px] text-ink-mute">
                {online ? (
                  <>
                    <ShieldCheck aria-hidden="true" className="h-3 w-3 text-emerald-600" />
                    {t('common.online')}
                  </>
                ) : (
                  <>
                    <WifiOff aria-hidden="true" className="h-3 w-3 text-amber-600" />
                    {t('common.offline')} · {pending} {t('offline.unsyncedChanges').toLowerCase()}
                  </>
                )}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {!online && (
                <Badge tone="warning" className="hidden sm:inline-flex">
                  <WifiOff aria-hidden="true" className="h-3 w-3" />
                  {t('common.offline')}
                </Badge>
              )}
              <LanguageSelector />
              {user?.role === 'patient' && (
                <Link
                  to="/app/notifications"
                  className="relative rounded-lg p-2 text-ink-soft transition hover:bg-slate-100 focus-visible:ring-2"
                  aria-label={`${t('notifications.title')}${unreadCount ? ` (${unreadCount} ${t('notifications.unread')})` : ''}`}
                >
                  <Bell aria-hidden="true" className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              )}
              <ProfileMenu />
            </div>
          </div>
        </header>

        {!online && (
          <div className="border-b border-amber-200 bg-amber-50">
            <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-xs text-amber-950 sm:px-6 lg:px-8">
              <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="font-medium">{t('offline.offline')}</span>
              {lastSync && (
                <span className="text-amber-800">
                  · {t('offline.lastSync')}: {formatDateTime(lastSync, meta.locale)}
                </span>
              )}
              {pending > 0 && (
                <span>
                  · {pending} {t('offline.unsyncedChanges').toLowerCase()}
                </span>
              )}
              {user?.role === 'patient' && (
                <Link to="/app/offline" className="ml-auto inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  {t('offline.retrySync')}
                </Link>
              )}
            </div>
          </div>
        )}

        <main id="main" className="mx-auto w-full max-w-[1400px] px-4 pb-14 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          {['doctor', 'pharmacist'].includes(user?.role) && !user.verified && (
            <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">{t('roles.pendingVerification')}</p>
                <p className="mt-1 text-[13px] leading-relaxed">{t('errors.unverifiedPro')}</p>
              </div>
            </div>
          )}
          <Outlet />
        </main>

        <footer className="mx-auto max-w-[1400px] px-4 pb-8 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-[11px] text-ink-mute">
            <p>{t('footer.copyright')}</p>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/help" className="hover:text-brand-700">
                {t('common.help')}
              </Link>
              <Link to="/privacy" className="hover:text-brand-700">
                {t('footer.privacy')}
              </Link>
              <Link to="/disclaimer" className="hover:text-brand-700">
                {t('footer.disclaimer')}
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
