import type { Project, Task, TaskPriority, UserSettings } from '../types';
import { shouldResetRemindersOnDeadlineChange } from './domain';
import { getSupabaseClient } from './supabase';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase.');
  }
  return client;
}

export async function fetchUserSettings(userId: string, fallbackEmail: string): Promise<UserSettings> {
  const client = requireClient();
  const { data, error } = await client
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (data) return data as UserSettings;

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  const defaultSettings: UserSettings = {
    user_id: userId,
    notify_email: fallbackEmail,
    timezone: detectedTz,
  };

  const { data: inserted, error: insertError } = await client
    .from('user_settings')
    .upsert(defaultSettings, { onConflict: 'user_id' })
    .select()
    .single();

  if (insertError) throw insertError;
  return inserted as UserSettings;
}

export async function updateUserSettings(settings: UserSettings): Promise<UserSettings> {
  const client = requireClient();
  const { data, error } = await client
    .from('user_settings')
    .upsert(
      {
        user_id: settings.user_id,
        notify_email: settings.notify_email.trim(),
        timezone: settings.timezone.trim() || 'Asia/Ho_Chi_Minh',
      },
      { onConflict: 'user_id' }
    )
    .select()
    .single();

  if (error) throw error;
  return data as UserSettings;
}

export async function fetchProjects(): Promise<Project[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('projects')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as Project[];
}

export async function createProject(params: {
  userId: string;
  name: string;
  description: string;
  color: string;
}): Promise<Project> {
  const client = requireClient();
  const { data, error } = await client
    .from('projects')
    .insert({
      user_id: params.userId,
      name: params.name.trim(),
      description: params.description.trim(),
      color: params.color,
    })
    .select()
    .single();

  if (error) throw error;
  return data as Project;
}

export async function deleteProject(projectId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('projects').delete().eq('id', projectId);
  if (error) throw error;
}

export async function fetchTasks(): Promise<Task[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('tasks')
    .select('*')
    .order('is_completed', { ascending: true })
    .order('deadline', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Task[];
}

export async function createTask(params: {
  userId: string;
  projectId: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  deadline: string | null;
  googleEventId?: string | null;
  googleEventLink?: string | null;
}): Promise<Task> {
  const client = requireClient();
  const { data, error } = await client
    .from('tasks')
    .insert({
      user_id: params.userId,
      project_id: params.projectId,
      title: params.title.trim(),
      notes: params.notes.trim(),
      priority: params.priority,
      deadline: params.deadline,
      google_event_id: params.googleEventId ?? null,
      google_event_link: params.googleEventLink ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as Task;
}

export async function updateTask(
  task: Task,
  patch: Partial<{
    title: string;
    notes: string;
    priority: TaskPriority;
    deadline: string | null;
    is_completed: boolean;
    google_event_id: string | null;
    google_event_link: string | null;
  }>
): Promise<Task> {
  const client = requireClient();

  const updatePayload: Record<string, unknown> = { ...patch };

  if (typeof patch.title === 'string') {
    updatePayload.title = patch.title.trim();
  }
  if (typeof patch.notes === 'string') {
    updatePayload.notes = patch.notes.trim();
  }
  if (typeof patch.is_completed === 'boolean') {
    updatePayload.completed_at = patch.is_completed ? new Date().toISOString() : null;
  }
  if (patch.deadline !== undefined && shouldResetRemindersOnDeadlineChange(task.deadline, patch.deadline)) {
    updatePayload.reminded_24h_at = null;
    updatePayload.reminded_5h_at = null;
  }

  const { data, error } = await client
    .from('tasks')
    .update(updatePayload)
    .eq('id', task.id)
    .select()
    .single();

  if (error) throw error;
  return data as Task;
}

export async function deleteTask(taskId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('tasks').delete().eq('id', taskId);
  if (error) throw error;
}
