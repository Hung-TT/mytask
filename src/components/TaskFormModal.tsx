import { useEffect, useState } from 'react';
import { X, CalendarPlus, Loader2 } from 'lucide-react';
import type { Task, TaskPriority } from '../types';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../lib/domain';
import { isGoogleCalendarConfigured, isGoogleCalendarConnected } from '../lib/googleCalendar';

interface TaskFormModalProps {
  open: boolean;
  projectName: string;
  initialTask: Task | null;
  onClose: () => void;
  onSave: (input: {
    title: string;
    notes: string;
    priority: TaskPriority;
    deadline: string | null;
    syncGoogleCalendar: boolean;
  }) => Promise<void>;
}

export function TaskFormModal({
  open,
  projectName,
  initialTask,
  onClose,
  onSave,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const googleReady = isGoogleCalendarConfigured();
  const googleConnected = isGoogleCalendarConnected();

  useEffect(() => {
    if (!open) return;
    if (initialTask) {
      setTitle(initialTask.title);
      setNotes(initialTask.notes);
      setPriority(initialTask.priority);
      setDeadlineLocal(toDateTimeLocalValue(initialTask.deadline));
      setSyncGoogleCalendar(Boolean(initialTask.google_event_id));
    } else {
      setTitle('');
      setNotes('');
      setPriority('medium');
      setDeadlineLocal('');
      setSyncGoogleCalendar(googleConnected);
    }
    setError(null);
  }, [open, initialTask, googleConnected]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title,
        notes,
        priority,
        deadline: fromDateTimeLocalValue(deadlineLocal),
        syncGoogleCalendar: Boolean(deadlineLocal && syncGoogleCalendar),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {initialTask ? 'Chỉnh sửa Task' : 'Thêm Task mới'}
            </h2>
            <p className="text-xs text-slate-500">Dự án: {projectName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Tên task</label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Nộp báo cáo chương 2"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Thời gian hoàn thành (Deadline)
              </label>
              <input
                type="datetime-local"
                value={deadlineLocal}
                onChange={(e) => setDeadlineLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Độ ưu tiên</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              >
                <option value="low">Thấp</option>
                <option value="medium">Trung bình</option>
                <option value="high">Cao</option>
              </select>
            </div>
          </div>

          {deadlineLocal && (
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-3.5 space-y-2.5">
              <p className="text-xs text-indigo-800">
                Hệ thống sẽ tự động gửi email nhắc trước <strong>24 giờ</strong> và nhắc lại trước <strong>5 giờ</strong> nếu task chưa hoàn thành.
              </p>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncGoogleCalendar}
                  onChange={(e) => setSyncGoogleCalendar(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs text-slate-700">
                  <span className="font-semibold inline-flex items-center gap-1">
                    <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" />
                    Đặt deadline lên Google Calendar
                  </span>
                  {!googleReady && (
                    <span className="block text-slate-500 mt-0.5">
                      Khi lưu sẽ mở tab Google Calendar điền sẵn thông tin để bạn bấm Lưu nhanh (không cần Google Cloud).
                    </span>
                  )}
                  {googleReady && !googleConnected && (
                    <span className="block text-slate-500 mt-0.5">
                      Sẽ yêu cầu đăng nhập Google Calendar lần đầu khi lưu.
                    </span>
                  )}
                </span>
              </label>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Ghi chú <span className="text-slate-400 font-normal">(tuỳ chọn)</span>
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Chi tiết, link tài liệu hoặc checklist phụ..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {initialTask ? 'Cập nhật Task' : 'Thêm Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
