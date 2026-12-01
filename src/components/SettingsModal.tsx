import { useEffect, useState } from 'react';
import { X, Bell, Calendar, Globe, CheckCircle2, Loader2 } from 'lucide-react';
import type { UserSettings } from '../types';
import {
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  isGoogleCalendarConfigured,
  isGoogleCalendarConnected,
} from '../lib/googleCalendar';

interface SettingsModalProps {
  open: boolean;
  settings: UserSettings | null;
  onClose: () => void;
  onSaveSettings: (next: UserSettings) => Promise<void>;
  onCalendarStatusChange: () => void;
  onOpenRuntimeConfig: () => void;
}

const COMMON_TIMEZONES = [
  'Asia/Ho_Chi_Minh',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Seoul',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

export function SettingsModal({
  open,
  settings,
  onClose,
  onSaveSettings,
  onCalendarStatusChange,
  onOpenRuntimeConfig,
}: SettingsModalProps) {
  const [notifyEmail, setNotifyEmail] = useState(settings?.notify_email || '');
  const [timezone, setTimezone] = useState(settings?.timezone || 'Asia/Ho_Chi_Minh');
  const [saving, setSaving] = useState(false);
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !settings) return;
    setNotifyEmail(settings.notify_email);
    setTimezone(settings.timezone || 'Asia/Ho_Chi_Minh');
    setMessage(null);
    setError(null);
  }, [open, settings]);

  if (!open || !settings) return null;

  const googleConfigured = isGoogleCalendarConfigured();
  const googleConnected = isGoogleCalendarConnected();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await onSaveSettings({
        user_id: settings.user_id,
        notify_email: notifyEmail.trim(),
        timezone: timezone.trim() || 'Asia/Ho_Chi_Minh',
      });
      setMessage('Đã lưu cài đặt nhận thông báo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cài đặt.');
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setCalendarBusy(true);
    setError(null);
    setMessage(null);
    try {
      await connectGoogleCalendar('consent');
      onCalendarStatusChange();
      setMessage('Đã kết nối Google Calendar thành công!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối Google Calendar.');
    } finally {
      setCalendarBusy(false);
    }
  };

  const handleDisconnectGoogle = () => {
    disconnectGoogleCalendar();
    onCalendarStatusChange();
    setMessage('Đã ngắt kết nối Google Calendar.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Cài đặt thông báo &amp; Calendar</h2>
              <p className="text-xs text-slate-500">Email nhắc trước 24h &amp; 5h, đồng bộ Google Calendar</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Email nhận nhắc nhở deadline
              </label>
              <input
                type="email"
                required
                value={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.value)}
                placeholder="email-cua-ban@gmail.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <p className="mt-1 text-xs text-slate-500">
                GitHub Actions sẽ tự động kiểm tra mỗi 15 phút và gửi mail trước <strong>1 ngày (24h)</strong> và nhắc lại trước <strong>5 tiếng</strong>.
              </p>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Globe className="h-4 w-4 text-slate-400" />
                Múi giờ hiển thị trong Email &amp; Calendar
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              >
                {!COMMON_TIMEZONES.includes(timezone) && (
                  <option value={timezone}>{timezone}</option>
                )}
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Lưu cài đặt Email &amp; Múi giờ
            </button>
          </form>

          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">Google Calendar</h3>
              </div>
              {!googleConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 border border-indigo-200">
                  Mở nhanh (Miễn phí)
                </span>
              ) : googleConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Đã kết nối
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  Chưa kết nối
                </span>
              )}
            </div>

            {!googleConfigured ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-2">
                <p>
                  Đang dùng chế độ <strong>Mở nhanh Google Calendar</strong> (không cần Google Cloud): bấm nút <strong>&quot;Đặt lên Google Calendar&quot;</strong> trên từng task để mở trang tạo lịch điền sẵn tiêu đề và deadline.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRuntimeConfig();
                  }}
                  className="text-slate-500 font-medium hover:text-indigo-600 hover:underline"
                >
                  (Tuỳ chọn) Gắn Google Client ID nếu muốn đồng bộ API →
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {googleConnected ? (
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Ngắt kết nối Google Calendar
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={calendarBusy}
                    onClick={handleConnectGoogle}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {calendarBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Kết nối tài khoản Google Calendar
                  </button>
                )}
              </div>
            )}
          </div>

          {message && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-700">
              {message}
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
