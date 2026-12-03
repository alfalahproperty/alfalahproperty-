import React from 'react';
import { Bell, CheckCheck, ArrowRight } from 'lucide-react';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { AppRoute } from '../../types/pms';
import { formatDateTime } from '../../utils/format';

interface NotificationsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function NotificationsPage({ onNavigate }: NotificationsPageProps) {
  const { notifications } = usePmsData();
  const { showToast } = useToast();

  const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(unreadIds);
      showToast('All notifications marked as read.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">Notifications</h2>
          <p className="text-sm text-[#718096] mt-0.5">
            In-app alerts for rent updates, maintenance progress, lease activity, and account approvals.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-[#16865B]" />
            Mark All Read ({unreadIds.length})
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Relevant system updates for rent payments, maintenance requests, and rental agreements will appear here."
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.isRead ? 'bg-[#173B69]/[0.03]' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#718096]">
                  <span className="capitalize font-semibold text-[#173B69]">
                    {n.type}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateTime(n.createdAt)}</span>
                  {!n.isRead && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#D99A22]">Unread</span>
                    </>
                  )}
                </div>
                <h3 className="text-sm font-bold text-[#10264A]">{n.title}</h3>
                <p className="text-sm text-[#182235]">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.relatedPath && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.isRead) void handleMarkRead(n.id);
                      onNavigate(n.relatedPath as AppRoute);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#10264A] border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
                  >
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n.id)}
                    className="px-3 py-1.5 text-xs font-medium text-[#16865B] hover:bg-[#16865B]/10 rounded-lg cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
