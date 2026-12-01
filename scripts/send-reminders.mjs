import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';

const HOURS_24_MS = 24 * 60 * 60 * 1000;
const HOURS_5_MS = 5 * 60 * 60 * 1000;

function determineReminderAction(task, now = new Date()) {
  if (task.is_completed || !task.deadline) return 'none';
  const deadlineMs = new Date(task.deadline).getTime();
  if (Number.isNaN(deadlineMs)) return 'none';

  const diffMs = deadlineMs - now.getTime();
  if (diffMs <= 0) return 'none';

  if (diffMs <= HOURS_5_MS) {
    return task.reminded_5h_at ? 'none' : 'send_5h';
  }
  if (diffMs <= HOURS_24_MS) {
    return task.reminded_24h_at ? 'none' : 'send_24h';
  }
  return 'none';
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailContent({ task, projectName, stage, timezone, appUrl }) {
  const is5h = stage === 'send_5h';
  const stageLabel = is5h ? 'Còn dưới 5 tiếng' : 'Còn dưới 1 ngày (24 tiếng)';
  const urgencyColor = is5h ? '#dc2626' : '#d97706';

  const formattedDeadline = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: timezone || 'Asia/Ho_Chi_Minh',
  }).format(new Date(task.deadline));

  const subject = is5h
    ? `[KHẨN - Còn <5h] Nhắc deadline: ${task.title}`
    : `[Nhắc trước 1 ngày] Deadline: ${task.title}`;

  const text = [
    `MyTask - Nhắc nhở deadline (${stageLabel})`,
    '',
    `Dự án: ${projectName}`,
    `Task: ${task.title}`,
    `Deadline: ${formattedDeadline} (${timezone || 'Asia/Ho_Chi_Minh'})`,
    task.notes ? `Ghi chú: ${task.notes}` : '',
    appUrl ? `Mở MyTask: ${appUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #f8fafc; color: #0f172a;">
      <div style="background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 24px;">
        <div style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${urgencyColor}15; color: ${urgencyColor}; font-size: 12px; font-weight: 700;">
          ${escapeHtml(stageLabel)}
        </div>
        <h2 style="margin: 14px 0 8px; font-size: 20px; color: #0f172a;">
          ${escapeHtml(task.title)}
        </h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #475569;">
          Dự án: <strong>${escapeHtml(projectName)}</strong>
        </p>
        <div style="background: #f1f5f9; border-radius: 12px; padding: 14px 16px; margin-bottom: 16px;">
          <div style="font-size: 12px; color: #64748b; margin-bottom: 4px;">Thời hạn hoàn thành</div>
          <div style="font-size: 15px; font-weight: 600; color: #0f172a;">${escapeHtml(formattedDeadline)}</div>
        </div>
        ${
          task.notes
            ? `<p style="font-size: 13px; color: #334155; white-space: pre-line; margin: 0 0 18px;">${escapeHtml(task.notes)}</p>`
            : ''
        }
        ${
          appUrl
            ? `<a href="${escapeHtml(appUrl)}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 10px; font-size: 14px; font-weight: 600;">Mở MyTask</a>`
            : ''
        }
      </div>
    </div>
  `;

  return { subject, text, html };
}

async function createMailer() {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (resendApiKey) {
    const from = process.env.EMAIL_FROM?.trim() || 'MyTask <onboarding@resend.dev>';
    return async ({ to, subject, text, html }) => {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
      });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Resend API error (${response.status}): ${body}`);
      }
    };
  }

  if (smtpUser && smtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT || 465);
    const from = process.env.EMAIL_FROM?.trim() || `MyTask <${smtpUser}>`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });

    return async ({ to, subject, text, html }) => {
      await transporter.sendMail({ from, to, subject, text, html });
    };
  }

  throw new Error(
    'Thiếu cấu hình gửi email: hãy thiết lập RESEND_API_KEY hoặc SMTP_USER + SMTP_PASS trong GitHub Secrets.'
  );
}

async function main() {
  const rawUrl = process.env.SUPABASE_URL?.trim() || '';
  const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const appUrl = process.env.APP_PUBLIC_URL?.trim() || '';

  if (!supabaseUrl || !serviceKey) {
    throw new Error('Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY.');
  }

  const sendEmail = await createMailer();
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const horizonIso = new Date(now.getTime() + HOURS_24_MS).toISOString();

  const { data: candidateTasks, error: tasksError } = await supabase
    .from('tasks')
    .select('id, user_id, project_id, title, notes, deadline, is_completed, reminded_24h_at, reminded_5h_at, projects(name)')
    .eq('is_completed', false)
    .not('deadline', 'is', null)
    .gt('deadline', now.toISOString())
    .lte('deadline', horizonIso);

  if (tasksError) throw tasksError;

  const tasks = candidateTasks || [];
  console.log(`Kiểm tra ${tasks.length} task sắp đến hạn trong 24h tới.`);

  if (tasks.length === 0) return;

  const userIds = [...new Set(tasks.map((t) => t.user_id))];
  const { data: settingsRows, error: settingsErr } = await supabase
    .from('user_settings')
    .select('user_id, notify_email, timezone')
    .in('user_id', userIds);

  if (settingsErr) throw settingsErr;

  const settingsMap = new Map((settingsRows || []).map((row) => [row.user_id, row]));

  let sentCount = 0;
  for (const task of tasks) {
    const action = determineReminderAction(task, now);
    if (action === 'none') continue;

    let userSettings = settingsMap.get(task.user_id);
    if (!userSettings?.notify_email) {
      const { data: authUser } = await supabase.auth.admin.getUserById(task.user_id);
      if (authUser?.user?.email) {
        userSettings = {
          user_id: task.user_id,
          notify_email: authUser.user.email,
          timezone: 'Asia/Ho_Chi_Minh',
        };
        settingsMap.set(task.user_id, userSettings);
      }
    }

    if (!userSettings?.notify_email) {
      console.warn(`Bỏ qua task ${task.id}: không tìm thấy email nhận thông báo.`);
      continue;
    }

    const projectName = task.projects?.name || 'Dự án cá nhân';
    const content = buildEmailContent({
      task,
      projectName,
      stage: action,
      timezone: userSettings.timezone || 'Asia/Ho_Chi_Minh',
      appUrl,
    });

    await sendEmail({
      to: userSettings.notify_email,
      ...content,
    });

    const sentAt = new Date().toISOString();
    const updatePatch =
      action === 'send_5h'
        ? {
            reminded_5h_at: sentAt,
            reminded_24h_at: task.reminded_24h_at || sentAt,
          }
        : {
            reminded_24h_at: sentAt,
          };

    const { error: updateErr } = await supabase
      .from('tasks')
      .update(updatePatch)
      .eq('id', task.id);

    if (updateErr) {
      console.error(`Đã gửi mail nhưng lỗi cập nhật trạng thái task ${task.id}:`, updateErr.message);
    } else {
      sentCount += 1;
      console.log(`Đã gửi ${action} cho task "${task.title}" -> ${userSettings.notify_email}`);
    }
  }

  console.log(`Hoàn tất: đã gửi ${sentCount} email nhắc nhở.`);
}

main().catch((err) => {
  console.error('Lỗi send-reminders:', err);
  process.exit(1);
});
