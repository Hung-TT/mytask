import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Bell,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  FolderKanban,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import type { Project, Task, TaskPriority, UserSettings } from './types';
import {
  createProject,
  createTask,
  deleteProject,
  deleteTask,
  fetchProjects,
  fetchTasks,
  fetchUserSettings,
  updateTask,
  updateUserSettings,
} from './lib/api';
import {
  buildGoogleCalendarQuickAddUrl,
  calculateProjectProgress,
  getDeadlineBadge,
} from './lib/domain';
import {
  connectGoogleCalendar,
  deleteGoogleCalendarEvent,
  isGoogleCalendarConfigured,
  isGoogleCalendarConnected,
  upsertGoogleCalendarEvent,
} from './lib/googleCalendar';
import { getSupabaseClient } from './lib/supabase';
import { AuthView } from './components/AuthView';
import { ConfigModal } from './components/ConfigModal';
import { ProjectModal } from './components/ProjectModal';
import { SettingsModal } from './components/SettingsModal';
import { TaskFormModal } from './components/TaskFormModal';

type TaskFilter = 'all' | 'active' | 'completed';

const PRIORITY_STYLE: Record<TaskPriority, { label: string; className: string }> = {
  high: { label: 'Cao', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  medium: { label: 'Trung bình', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  low: { label: 'Thấp', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const DEADLINE_TONE_STYLE = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  soon: 'bg-amber-50 text-amber-700 border-amber-200',
  urgent: 'bg-rose-50 text-rose-700 border-rose-200',
  overdue: 'bg-rose-100 text-rose-800 border-rose-300',
  done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function App() {
  const [configVersion, setConfigVersion] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarConnected, setCalendarConnected] = useState(isGoogleCalendarConnected());

  const [configOpen, setConfigOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [syncingTaskId, setSyncingTaskId] = useState<string | null>(null);

  // Subscribe to Supabase auth session
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setSession(null);
      setAuthReady(true);
      return;
    }

    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [configVersion]);

  const loadWorkspace = useCallback(async (activeSession: Session) => {
    setLoadingData(true);
    setBannerError(null);
    try {
      const [loadedProjects, loadedTasks, loadedSettings] = await Promise.all([
        fetchProjects(),
        fetchTasks(),
        fetchUserSettings(activeSession.user.id, activeSession.user.email || ''),
      ]);
      setProjects(loadedProjects);
      setTasks(loadedTasks);
      setSettings(loadedSettings);
      setSelectedProjectId((prev) => {
        if (prev && loadedProjects.some((p) => p.id === prev)) return prev;
        return loadedProjects[0]?.id ?? null;
      });
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể tải dữ liệu.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      void loadWorkspace(session);
    } else {
      setProjects([]);
      setTasks([]);
      setSettings(null);
      setSelectedProjectId(null);
    }
  }, [session, loadWorkspace]);

  const tasksByProject = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      const list = map.get(task.project_id) ?? [];
      list.push(task);
      map.set(task.project_id, list);
    }
    return map;
  }, [tasks]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  const selectedProjectTasks = useMemo(() => {
    if (!selectedProjectId) return [];
    return tasksByProject.get(selectedProjectId) ?? [];
  }, [selectedProjectId, tasksByProject]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedProjectTasks.filter((task) => {
      if (filter === 'active' && task.is_completed) return false;
      if (filter === 'completed' && !task.is_completed) return false;
      if (!q) return true;
      return (
        task.title.toLowerCase().includes(q) ||
        task.notes.toLowerCase().includes(q)
      );
    });
  }, [selectedProjectTasks, filter, searchQuery]);

  const overallProgress = useMemo(() => calculateProjectProgress(tasks), [tasks]);
  const selectedProgress = useMemo(
    () => calculateProjectProgress(selectedProjectTasks),
    [selectedProjectTasks]
  );

  const upcoming24hCount = useMemo(() => {
    const now = Date.now();
    const limit = now + 24 * 60 * 60 * 1000;
    return tasks.filter((t) => {
      if (t.is_completed || !t.deadline) return false;
      const ms = new Date(t.deadline).getTime();
      return ms > now && ms <= limit;
    }).length;
  }, [tasks]);

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
  };

  const handleCreateProject = async (input: { name: string; description: string; color: string }) => {
    if (!session) return;
    const created = await createProject({
      userId: session.user.id,
      ...input,
    });
    setProjects((prev) => [...prev, created]);
    setSelectedProjectId(created.id);
    setBannerInfo(`Đã tạo dự án "${created.name}".`);
  };

  const handleDeleteProject = async (project: Project) => {
    setBannerError(null);
    try {
      await deleteProject(project.id);
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== project.id);
        if (selectedProjectId === project.id) {
          setSelectedProjectId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      setTasks((prev) => prev.filter((t) => t.project_id !== project.id));
      setConfirmDeleteProjectId(null);
      setBannerInfo(`Đã xoá dự án "${project.name}".`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể xoá dự án.');
    }
  };

  const handleSaveTask = async (input: {
    title: string;
    notes: string;
    priority: TaskPriority;
    deadline: string | null;
    syncGoogleCalendar: boolean;
  }) => {
    if (!session || !selectedProject) return;
    setBannerError(null);

    let googleEventId = editingTask?.google_event_id ?? null;
    let googleEventLink = editingTask?.google_event_link ?? null;

    if (input.syncGoogleCalendar && input.deadline) {
      if (isGoogleCalendarConfigured()) {
        const synced = await upsertGoogleCalendarEvent({
          title: input.title,
          notes: input.notes,
          projectName: selectedProject.name,
          deadlineIso: input.deadline,
          timezone: settings?.timezone || 'Asia/Ho_Chi_Minh',
          existingEventId: googleEventId,
        });
        setCalendarConnected(isGoogleCalendarConnected());
        googleEventId = synced.eventId;
        googleEventLink = synced.htmlLink;
      } else {
        const url = buildGoogleCalendarQuickAddUrl({
          title: input.title,
          notes: input.notes,
          projectName: selectedProject.name,
          deadlineIso: input.deadline,
        });
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    }

    if (editingTask) {
      const updated = await updateTask(editingTask, {
        title: input.title,
        notes: input.notes,
        priority: input.priority,
        deadline: input.deadline,
        google_event_id: googleEventId,
        google_event_link: googleEventLink,
      });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setBannerInfo(`Đã cập nhật task "${updated.title}".`);
    } else {
      const created = await createTask({
        userId: session.user.id,
        projectId: selectedProject.id,
        title: input.title,
        notes: input.notes,
        priority: input.priority,
        deadline: input.deadline,
        googleEventId,
        googleEventLink,
      });
      setTasks((prev) => [created, ...prev]);
      setBannerInfo(
        googleEventLink
          ? `Đã thêm task "${created.title}" và đặt deadline lên Google Calendar.`
          : `Đã thêm task "${created.title}".`
      );
    }
  };

  const handleToggleTask = async (task: Task) => {
    setBannerError(null);
    const nextCompleted = !task.is_completed;
    // Optimistic update
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, is_completed: nextCompleted } : t
      )
    );
    try {
      const updated = await updateTask(task, { is_completed: nextCompleted });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      // Revert on failure
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      setBannerError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái task.');
    }
  };

  const handleDeleteTask = async (task: Task) => {
    setBannerError(null);
    try {
      if (task.google_event_id && isGoogleCalendarConnected()) {
        await deleteGoogleCalendarEvent(task.google_event_id);
      }
      await deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      setBannerInfo(`Đã xoá task "${task.title}".`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể xoá task.');
    }
  };

  const handleSyncSingleTaskToCalendar = async (task: Task) => {
    if (!task.deadline || !selectedProject) return;
    setBannerError(null);

    if (!isGoogleCalendarConfigured()) {
      const url = buildGoogleCalendarQuickAddUrl({
        title: task.title,
        notes: task.notes,
        projectName: selectedProject.name,
        deadlineIso: task.deadline,
      });
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    setSyncingTaskId(task.id);
    try {
      const synced = await upsertGoogleCalendarEvent({
        title: task.title,
        notes: task.notes,
        projectName: selectedProject.name,
        deadlineIso: task.deadline,
        timezone: settings?.timezone || 'Asia/Ho_Chi_Minh',
        existingEventId: task.google_event_id,
      });
      setCalendarConnected(isGoogleCalendarConnected());
      const updated = await updateTask(task, {
        google_event_id: synced.eventId,
        google_event_link: synced.htmlLink,
      });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setBannerInfo(`Đã đồng bộ "${task.title}" lên Google Calendar.`);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Đồng bộ Google Calendar thất bại.');
    } finally {
      setSyncingTaskId(null);
    }
  };

  const handleConnectCalendarQuick = async () => {
    setBannerError(null);
    if (!isGoogleCalendarConfigured()) {
      setConfigOpen(true);
      return;
    }
    try {
      await connectGoogleCalendar('consent');
      setCalendarConnected(isGoogleCalendarConnected());
      setBannerInfo('Đã kết nối Google Calendar!');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể kết nối Google Calendar.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <AuthView onOpenConfig={() => setConfigOpen(true)} />
        <ConfigModal
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          onSaved={() => setConfigVersion((v) => v + 1)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">MyTask</h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                {session.user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isGoogleCalendarConfigured() ? (
              <button
                type="button"
                onClick={handleConnectCalendarQuick}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border transition ${
                  calendarConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {calendarConnected ? 'Google Calendar: Đã kết nối' : 'Kết nối Google Calendar'}
                </span>
              </button>
            ) : (
              <a
                href="https://calendar.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Google Calendar</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nhắc nhở &amp; Cài đặt</span>
            </button>

            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              title="Cấu hình kết nối"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <KeyRound className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title="Đăng xuất"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Global Status Banners */}
        {bannerError && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-semibold hover:underline"
            >
              Đóng
            </button>
          </div>
        )}
        {bannerInfo && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <span>{bannerInfo}</span>
            <button
              type="button"
              onClick={() => setBannerInfo(null)}
              className="text-xs font-semibold hover:underline"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Overview KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Tổng dự án</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-slate-900">{projects.length}</span>
              <FolderKanban className="h-4 w-4 text-indigo-500" />
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Tiến độ tổng thể</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-indigo-600">{overallProgress.percentage}%</span>
              <span className="text-xs text-slate-500">
                {overallProgress.completed}/{overallProgress.total} task
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${overallProgress.percentage}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Sắp hết hạn (&le; 24h)</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-amber-600">{upcoming24hCount}</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm">
            <div className="text-xs font-medium text-slate-500">Email nhắc nhở</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-slate-800">
                {settings?.notify_email || session.user.email}
              </span>
              <Mail className="h-4 w-4 shrink-0 text-emerald-600" />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Nhắc trước 24h &amp; 5h</p>
          </div>
        </section>

        {/* Two-column Project & Task Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sidebar: Projects */}
          <aside className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Dự án</h2>
                <p className="text-xs text-slate-500">Chọn dự án để quản lý task</p>
              </div>
              <button
                type="button"
                onClick={() => setProjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm dự án
              </button>
            </div>

            {loadingData ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            ) : projects.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm text-slate-500">Bạn chưa có dự án nào.</p>
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tạo dự án đầu tiên
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {projects.map((project) => {
                  const pTasks = tasksByProject.get(project.id) ?? [];
                  const progress = calculateProjectProgress(pTasks);
                  const isSelected = project.id === selectedProjectId;
                  const confirmingDelete = confirmDeleteProjectId === project.id;

                  return (
                    <div
                      key={project.id}
                      className={`p-4 transition ${
                        isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId(project.id)}
                          className="flex-1 text-left"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 rounded-full shrink-0"
                              style={{ backgroundColor: project.color }}
                            />
                            <span className="font-semibold text-sm text-slate-900 line-clamp-1">
                              {project.name}
                            </span>
                          </div>
                          {project.description && (
                            <p className="mt-1 text-xs text-slate-500 line-clamp-1 pl-5">
                              {project.description}
                            </p>
                          )}
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            {progress.percentage}%
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteProjectId(confirmingDelete ? null : project.id)
                            }
                            title="Xoá dự án"
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(project.id)}
                        className="mt-3 block w-full text-left"
                      >
                        <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${progress.percentage}%`,
                              backgroundColor: project.color,
                            }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            {progress.completed}/{progress.total} task hoàn thành
                          </span>
                          <span>{progress.remaining} còn lại</span>
                        </div>
                      </button>

                      {confirmingDelete && (
                        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 space-y-2">
                          <p>
                            Xoá dự án <strong>{project.name}</strong> và toàn bộ {pTasks.length} task bên trong?
                          </p>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProjectId(null)}
                              className="rounded-lg bg-white px-2.5 py-1 font-medium text-slate-700 border border-slate-200"
                            >
                              Huỷ
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProject(project)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 font-medium text-white hover:bg-rose-700"
                            >
                              Xác nhận xoá
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Workspace: Selected Project Tasks */}
          <section className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            {!selectedProject ? (
              <div className="p-12 text-center space-y-3">
                <FolderKanban className="mx-auto h-10 w-10 text-slate-300" />
                <h3 className="text-base font-semibold text-slate-800">Chưa chọn dự án</h3>
                <p className="text-sm text-slate-500">
                  Hãy tạo một dự án mới bên trái để bắt đầu thêm task, đặt deadline và đồng bộ Google Calendar.
                </p>
              </div>
            ) : (
              <>
                {/* Selected Project Header + Progress */}
                <div className="border-b border-slate-100 p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: selectedProject.color }}
                        />
                        <h2 className="text-lg font-bold text-slate-900">
                          {selectedProject.name}
                        </h2>
                      </div>
                      {selectedProject.description && (
                        <p className="mt-1 text-sm text-slate-500">
                          {selectedProject.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(null);
                        setTaskModalOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Thêm Task
                    </button>
                  </div>

                  {/* Detailed Project Progress Bar */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="font-medium text-slate-700">
                        Tiến độ hoàn thành dự án
                      </span>
                      <span className="font-bold text-indigo-600">
                        {selectedProgress.percentage}% ({selectedProgress.completed}/{selectedProgress.total} task)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${selectedProgress.percentage}%`,
                          backgroundColor: selectedProject.color,
                        }}
                      />
                    </div>
                  </div>

                  {/* Filter & Search Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1">
                      {(
                        [
                          ['all', 'Tất cả'],
                          ['active', 'Đang làm'],
                          ['completed', 'Hoàn thành'],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setFilter(value)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                            filter === value
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm task..."
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      />
                    </div>
                  </div>
                </div>

                {/* Task List */}
                {filteredTasks.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    {selectedProjectTasks.length === 0
                      ? 'Dự án này chưa có task nào. Nhấn "Thêm Task" để bắt đầu.'
                      : 'Không tìm thấy task phù hợp với bộ lọc hiện tại.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredTasks.map((task) => {
                      const badge = getDeadlineBadge(task.deadline, task.is_completed);
                      const priorityMeta = PRIORITY_STYLE[task.priority];
                      const formattedDeadline = task.deadline
                        ? new Intl.DateTimeFormat('vi-VN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                            timeZone: settings?.timezone || undefined,
                          }).format(new Date(task.deadline))
                        : null;

                      return (
                        <div
                          key={task.id}
                          className={`p-4 sm:px-6 transition ${
                            task.is_completed ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => void handleToggleTask(task)}
                              className="mt-0.5 text-slate-400 hover:text-indigo-600 transition shrink-0"
                              aria-label={
                                task.is_completed ? 'Đánh dấu chưa hoàn thành' : 'Đánh dấu hoàn thành'
                              }
                            >
                              {task.is_completed ? (
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                              ) : (
                                <Circle className="h-5 w-5" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <h3
                                  className={`text-sm font-semibold ${
                                    task.is_completed
                                      ? 'line-through text-slate-400'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {task.title}
                                </h3>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTask(task);
                                      setTaskModalOpen(true);
                                    }}
                                    title="Chỉnh sửa"
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteTask(task)}
                                    title="Xoá task"
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {task.notes && (
                                <p className="text-xs text-slate-600 whitespace-pre-line">
                                  {task.notes}
                                </p>
                              )}

                              {/* Badges Row */}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.className}`}
                                >
                                  Ưu tiên: {priorityMeta.label}
                                </span>

                                {formattedDeadline && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                      DEADLINE_TONE_STYLE[badge.tone]
                                    }`}
                                  >
                                    <Clock className="h-3 w-3" />
                                    {formattedDeadline} · {badge.label}
                                  </span>
                                )}

                                {task.deadline && !task.is_completed && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
                                    <Bell className="h-3 w-3 text-indigo-500" />
                                    24h: {task.reminded_24h_at ? 'Đã gửi' : 'Chờ'} · 5h:{' '}
                                    {task.reminded_5h_at ? 'Đã gửi' : 'Chờ'}
                                  </span>
                                )}

                                {task.deadline &&
                                  (task.google_event_link ? (
                                    <a
                                      href={task.google_event_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                                    >
                                      <CalendarCheck className="h-3 w-3" />
                                      Đã đặt trên Google Calendar
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={syncingTaskId === task.id}
                                      onClick={() => void handleSyncSingleTaskToCalendar(task)}
                                      className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                                    >
                                      {syncingTaskId === task.id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Calendar className="h-3 w-3" />
                                      )}
                                      Đặt lên Google Calendar
                                    </button>
                                  ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* Modals */}
      <ConfigModal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        onSaved={() => setConfigVersion((v) => v + 1)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={async (next) => {
          const saved = await updateUserSettings(next);
          setSettings(saved);
        }}
        onCalendarStatusChange={() => setCalendarConnected(isGoogleCalendarConnected())}
        onOpenRuntimeConfig={() => setConfigOpen(true)}
      />

      <ProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onCreate={handleCreateProject}
      />

      <TaskFormModal
        open={taskModalOpen}
        projectName={selectedProject?.name || ''}
        initialTask={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
      />
    </div>
  );
}

export default App;
