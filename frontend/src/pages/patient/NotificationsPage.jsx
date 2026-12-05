import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  ClipboardCheck,
  FileText,
  GitCompareArrows,
  Layers,
  MapPin,
  RefreshCw,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useI18n } from '../../i18n/I18nProvider';
import PageHeader from '../../components/layout/PageHeader';
import { Badge, Button, Card, EmptyState, PageLoader, Tabs } from '../../components/ui';
import { formatDateTime } from '../../utils/format';

const TYPE_CONFIG = {
  allergy: { icon: ShieldAlert, tone: 'bg-rose-50 text-rose-700', label: 'notifications.typeAllergy' },
  interaction: { icon: GitCompareArrows, tone: 'bg-amber-50 text-amber-700', label: 'notifications.typeInteraction' },
  duplication: { icon: Layers, tone: 'bg-violet-50 text-violet-700', label: 'notifications.typeDuplication' },
  review: { icon: ClipboardCheck, tone: 'bg-brand-50 text-brand-700', label: 'notifications.typeReview' },
  report: { icon: FileText, tone: 'bg-teal-50 text-teal-700', label: 'notifications.typeReport' },
  pharmacy: { icon: MapPin, tone: 'bg-sky-50 text-sky-700', label: 'notifications.typePharmacy' },
  sync: { icon: RefreshCw, tone: 'bg-slate-100 text-slate-600', label: 'notifications.typeSync' },
  reminder: { icon: BellRing, tone: 'bg-emerald-50 text-emerald-700', label: 'notifications.typeReminder' },
};

export default function NotificationsPage() {
  const { t, meta } = useI18n();
  const { record, loading, markNotificationRead, markAllNotificationsRead, unreadCount } = useData();
  const [filter, setFilter] = useState('all');

  if (loading && !record) return <PageLoader label={t('common.loading')} />;
  if (!record) return <EmptyState title={t('common.noData')} />;

  const notifications = record.notifications.filter((item) => (filter === 'unread' ? !item.read : true));

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.account')}
        title={t('notifications.title')}
        description={`${unreadCount} ${t('notifications.unread')}`}
        actions={
          <>
            <Link to="/app/settings#notifications">
              <Button variant="secondary" icon={Settings}>
                {t('notifications.preferences')}
              </Button>
            </Link>
            <Button icon={Bell} onClick={markAllNotificationsRead} disabled={unreadCount === 0}>
              {t('notifications.markAllRead')}
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <Tabs
          ariaLabel={t('notifications.title')}
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'all', label: t('notifications.filterAll'), count: record.notifications.length },
            { id: 'unread', label: t('notifications.filterUnread'), count: unreadCount },
          ]}
        />
      </div>

      {notifications.length === 0 ? (
        <Card>
          <EmptyState icon={Bell} title={t('notifications.empty')} description={t('notifications.preferences')} />
        </Card>
      ) : (
        <div className="space-y-2">
          {notifications.map((notification) => {
            const config = TYPE_CONFIG[notification.type] || TYPE_CONFIG.sync;
            const Icon = config.icon;
            return (
              <Card key={notification.id} className={notification.read ? '' : 'border-brand-200 bg-brand-50/30'}>
                <div className="flex flex-wrap items-start gap-3 p-4 sm:p-5">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${config.tone}`}>
                    <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-[13px] ${notification.read ? 'font-medium text-ink-soft' : 'font-semibold text-ink'}`}>
                        {notification.title}
                      </p>
                      <Badge tone="neutral">{t(config.label)}</Badge>
                      {!notification.read && <span className="h-2 w-2 rounded-full bg-brand-600" aria-label={t('notifications.unread')} />}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-mute">{notification.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-ink-mute">
                      <span>{formatDateTime(notification.date, meta.locale)}</span>
                      {notification.link && (
                        <Link to={notification.link} className="font-semibold text-brand-700 hover:underline">
                          {t('notifications.viewRecord')}
                        </Link>
                      )}
                      {!notification.read && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead(notification.id)}
                          className="font-semibold text-brand-700 hover:underline"
                        >
                          {t('common.markAsRead')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="mt-5 text-[11px] leading-relaxed text-ink-mute">{t('settings.notificationHint')}</p>
    </div>
  );
}
