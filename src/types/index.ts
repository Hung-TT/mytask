export type TaskPriority = 'low' | 'medium' | 'high';

export interface UserSettings {
  user_id: string;
  notify_email: string;
  timezone: string;
  updated_at?: string;
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  deadline: string | null;
  is_completed: boolean;
  completed_at: string | null;
  google_event_id: string | null;
  google_event_link: string | null;
  reminded_24h_at: string | null;
  reminded_5h_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectProgress {
  total: number;
  completed: number;
  remaining: number;
  percentage: number;
}

export interface RuntimeConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  googleClientId: string;
}

export type ReminderAction = 'send_24h' | 'send_5h' | 'none';
