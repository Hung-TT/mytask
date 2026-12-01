import { useState } from 'react';
import { X, KeyRound, CheckCircle2, Trash2 } from 'lucide-react';
import {
  clearRuntimeConfig,
  getEnvConfig,
  getRuntimeConfig,
  saveRuntimeConfig,
} from '../lib/config';
import { resetSupabaseClient } from '../lib/supabase';

interface ConfigModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ConfigModal({ open, onClose, onSaved }: ConfigModalProps) {
  const env = getEnvConfig();
  const current = getRuntimeConfig();

  const [supabaseUrl, setSupabaseUrl] = useState(current.supabaseUrl);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(current.supabaseAnonKey);
  const [googleClientId, setGoogleClientId] = useState(current.googleClientId);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuntimeConfig({
      supabaseUrl,
      supabaseAnonKey,
      googleClientId,
    });
    resetSupabaseClient();
    onSaved();
    onClose();
  };

  const handleReset = () => {
    clearRuntimeConfig();
    resetSupabaseClient();
    const fresh = getEnvConfig();
    setSupabaseUrl(fresh.supabaseUrl);
    setSupabaseAnonKey(fresh.supabaseAnonKey);
    setGoogleClientId(fresh.googleClientId);
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Cấu hình kết nối Cloud</h2>
              <p className="text-xs text-slate-500">
                Ưu tiên đọc từ GitHub Actions (VITE_*), có thể nhập tạm trên trình duyệt
              </p>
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

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {env.supabaseUrl && env.supabaseAnonKey && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>
                Ứng dụng đã có sẵn cấu hình build từ môi trường (`VITE_SUPABASE_*`). Bạn có thể mở trên mọi máy mà không cần nhập lại.
              </span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Supabase Project URL
            </label>
            <input
              type="url"
              required
              disabled={Boolean(env.supabaseUrl)}
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://xxxxx.supabase.co"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Supabase Anon Key
            </label>
            <input
              type="text"
              required
              disabled={Boolean(env.supabaseAnonKey)}
              value={supabaseAnonKey}
              onChange={(e) => setSupabaseAnonKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Google OAuth Client ID <span className="text-slate-400 font-normal">(tuỳ chọn - cho Google Calendar API)</span>
            </label>
            <input
              type="text"
              disabled={Boolean(env.googleClientId)}
              value={googleClientId}
              onChange={(e) => setGoogleClientId(e.target.value)}
              placeholder="1234567890-abc.apps.googleusercontent.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xoá cấu hình trình duyệt
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Lưu cấu hình
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
