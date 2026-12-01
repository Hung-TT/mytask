# MyTask — Personal Project TodoList

Ứng dụng quản lý công việc cá nhân theo dự án, xây dựng theo phương pháp **Spec-Driven Development (Spec-Kit)** trong thư mục [`.specify/`](./.specify/), triển khai miễn phí trên **GitHub Pages** để mở từ bất kỳ máy nào chỉ với một đường link GitHub.

## Tính năng chính
- **Mở ở bất kỳ máy nào qua link GitHub Pages**: Dữ liệu và tài khoản đồng bộ qua **Supabase** (PostgreSQL + Auth + Row-Level Security).
- **Quản lý theo dự án**: Thêm / xoá dự án (có xác nhận xoá), gắn màu nhận diện, xem tiến độ **% hoàn thành** theo từng dự án và tổng thể.
- **Quản lý task**: Thêm / sửa / xoá / đánh dấu hoàn thành task trong từng dự án, độ ưu tiên, tìm kiếm và lọc trạng thái.
- **Nhắc nhở qua Email tự động (trước 1 ngày & trước 5 tiếng)**: Workflow GitHub Actions (`email-reminders.yml`) chạy mỗi 15 phút, kiểm tra deadline và gửi email qua **Resend** hoặc **Gmail SMTP**.
- **Đặt deadline lên Google Calendar**: Tích hợp trực tiếp **Google Calendar API (OAuth 2.0)** (tự động tạo/cập nhật/xoá sự kiện trên Google Calendar) kèm fallback mở nhanh Google Calendar nếu chưa gắn Client ID.

---

## Kiến trúc & Cấu trúc Spec-Kit
```text
mytask/
├── .specify/
│   ├── feature.json
│   ├── memory/constitution.md
│   ├── templates/
│   └── specs/001-personal-todolist/
│       ├── spec.md
│       ├── plan.md
│       └── tasks.md
├── .github/workflows/
│   ├── deploy.yml              # Build & deploy lên GitHub Pages
│   └── email-reminders.yml     # Cron mỗi 15 phút gửi email nhắc 24h & 5h
├── scripts/
│   └── send-reminders.mjs      # Worker gửi email nhắc nhở
├── supabase/
│   └── schema.sql              # Bảng user_settings, projects, tasks + RLS
└── src/
```

---

## Hướng dẫn thiết lập (1 lần duy nhất)

### Bước 1: Tạo dự án Supabase (miễn phí)
1. Truy cập [supabase.com](https://supabase.com) và tạo project mới.
2. Mở **SQL Editor**, copy toàn bộ nội dung file [`supabase/schema.sql`](./supabase/schema.sql) và nhấn **Run**.
3. Lấy thông tin kết nối trong **Project Settings** (menu bên trái):
   - Vào **Project Settings → Data API** để copy `Project URL` (dạng `https://<Project ID>.supabase.co`, dùng cho `VITE_SUPABASE_URL` và `SUPABASE_URL`).
   - Vào **Project Settings → API Keys**:
     - Copy **Publishable key** (`sb_publishable_...`) — hoặc `anon public` ở tab *Legacy anon, service_role API keys* — dùng cho `VITE_SUPABASE_ANON_KEY`.
     - Copy **Secret key** (`sb_secret_...`) — hoặc `service_role` ở tab *Legacy anon, service_role API keys* — dùng cho `SUPABASE_SERVICE_ROLE_KEY` (**chỉ đặt trong GitHub Secrets**, tuyệt đối không đặt vào biến `VITE_*`).

### Bước 2: Google Calendar (Mặc định dùng miễn phí — Có thể bỏ qua Google Cloud)
- **Cách mặc định (không cần Google Cloud):** Bỏ trống `VITE_GOOGLE_CLIENT_ID`. Khi bấm nút **"Đặt lên Google Calendar"** trên từng task (hoặc tick chọn khi tạo task), web sẽ tự mở trang Google Calendar đã điền sẵn tên task, dự án và deadline để bạn bấm **Save**.
- **Tuỳ chọn (nếu muốn đồng bộ ngầm qua API):** Có thể tạo miễn phí `VITE_GOOGLE_CLIENT_ID` trên [Google Cloud Console](https://console.cloud.google.com/) (bật *Google Calendar API*, cấu hình *OAuth consent screen* chế độ Testing, tạo *OAuth client ID - Web application*).

### Bước 3: Cấu hình GitHub Repository & GitHub Pages
Đẩy mã nguồn lên một repository GitHub (ví dụ `mytask`), sau đó vào **Settings** của repository:

1. **Settings → Pages → Build and deployment**:
   - Source: chọn **GitHub Actions**.

2. **Settings → Secrets and variables → Actions → Variables** (tab *Variables*):
   - `VITE_SUPABASE_URL`: `https://<Project ID>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY`: Publishable key (hoặc `anon public` key) của Supabase
   - `APP_PUBLIC_URL`: Link GitHub Pages của bạn (ví dụ `https://<username>.github.io/mytask/`)
   - `VITE_GOOGLE_CLIENT_ID`: *(Không bắt buộc — bỏ qua nếu không dùng Google Cloud)*

3. **Settings → Secrets and variables → Actions → Secrets** (tab *Secrets*):
   - `SUPABASE_URL`: Project URL của Supabase
   - `SUPABASE_SERVICE_ROLE_KEY`: Service Role Key của Supabase
   - **Chọn 1 trong 2 cách gửi email**:
     - *Cách A (Resend)*: `RESEND_API_KEY` (và tuỳ chọn `EMAIL_FROM`)
     - *Cách B (Gmail SMTP)*: `SMTP_USER` (địa chỉ Gmail), `SMTP_PASS` (App Password 16 ký tự của Google), tuỳ chọn `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`

4. Chạy workflow **Deploy to GitHub Pages** (hoặc push lên nhánh `main`). Sau khi deploy xong, bạn có thể mở link `https://<username>.github.io/<repo>/` trên bất kỳ máy nào!

---

## Chạy cục bộ (Local Development)
```bash
npm install
cp .env.example .env   # Điền VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GOOGLE_CLIENT_ID
npm run dev
```

Kiểm tra chất lượng mã nguồn:
```bash
npm run typecheck
npm test
npm run build
```
