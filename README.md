# Chốt Kèo (`dmst-chot-keo`)

Ứng dụng web giúp nhóm bạn và cá nhân **chốt khung giờ rảnh, thống nhất ngân sách riêng tư, bình chọn địa điểm đi chơi theo kiểu quẹt thẻ và lập lịch trình chi tiết** trong cùng một phòng dùng chung đồng bộ theo thời gian thực.

---

## Tính năng nổi bật

### 1. Chế độ Đi cùng nhóm (Realtime Group Room)
- **Tạo & Chia sẻ phòng nhanh:** Sinh mã phòng ngẫu nhiên độ dài cao (`CK` + 8 ký tự), chia sẻ link trực tiếp `/room/:roomCode`, có badge trạng thái đồng bộ **Live / Đang kết nối / Mất đồng bộ**.
- **Heatmap giờ rảnh:** Từng thành viên chọn các buổi rảnh theo ngày; hệ thống tự tổng hợp khung giờ trùng đông nhất.
- **Ngân sách riêng tư:** Mỗi thành viên nhập mức chi tối đa cá nhân **không bao giờ hiển thị kèm tên** cho người khác; hệ thống tự tính khoảng ngân sách chung hợp lý cho cả nhóm.
- **Quẹt chọn địa điểm (Swipe Deck + Video Review):** Xem ảnh thực tế hoặc video TikTok/MP4 review quán, quẹt Thích/Bỏ qua đồng bộ realtime; tự động phát hiện **Match đồng thuận** khi cả nhóm cùng thích một địa điểm.
- **Bảng kết quả & Chia sẻ Zalo/Messenger:** Chủ phòng chọn 1–2 phương án chốt kèo, sao chép tóm tắt đẹp mắt nhiều dòng (có emoji, link Google Maps, ngân sách chung, danh sách thành viên và link phòng).
- **Trip Planner tích hợp:** Lập lịch trình theo ngày/buổi, danh sách hành lý (Packing), chia chi phí (Expenses), phân công việc (Tasks) và xuất bản tổng hợp PDF.
- **Chế độ Demo (`DEMO-Q3`):** Trải nghiệm toàn bộ quy trình 4 bước ngay trên trình duyệt mà không cần đăng nhập.

### 2. Chế độ Đi cá nhân (Solo Mode)
- Nhập mong muốn, chọn khu vực, loại hoạt động, tags và mức chi tối đa để nhận toàn bộ danh sách địa điểm phù hợp từ Admin CMS, quẹt lưu vào danh sách yêu thích.

### 3. Xác thực & Hồ sơ cá nhân
- Hỗ trợ song song **Email & Mật khẩu** (Đăng nhập, Đăng ký, Quên mật khẩu, Đổi mật khẩu) và **Google Sign-In** (tự động fallback sang redirect trên trình duyệt trong Zalo/Facebook).
- Lưu hồ sơ cá nhân, lịch sử phòng đã tham gia, lịch sử chuyến đi và danh sách yêu thích tách biệt hoàn toàn theo `uid`.

### 4. Hệ thống quản trị nội dung (Admin CMS tại `/admin`)
- Phân quyền RBAC 3 cấp lưu trong database (`super_admin`, `editor`, `viewer`).
- **Quản lý Địa điểm tối giản:** Nhập nhanh theo đơn vị nghìn đồng (`k`) + 6 mức chọn nhanh 1 chạm, tự động tách tọa độ GPS từ link Google Maps, kéo thả tải nhiều ảnh lên Supabase Storage, dán nhanh link video TikTok ngay trong form địa điểm.
- **Đồng bộ tức thì sang User:** Danh mục hoạt động, Khu vực, Tags, Địa điểm và Video đã xuất bản tự động đồng bộ sang tất cả tài khoản User khi tạo phòng mới hoặc tìm chế độ Solo.
- **Thống kê ẩn danh:** Theo dõi lượt xem, lượt thích, bỏ qua và lượt mở bản đồ (`place_analytics`).

---

## Kiến trúc tổng thể (Dual-Backend)

Dự án sử dụng kiến trúc **Dual-Backend** tách biệt theo thế mạnh từng nền tảng:

```mermaid
flowchart LR
    U["User Web App\n(React 19 + Vite + Tailwind 4)"] -->|Auth + Realtime Room Sync| FB["Firebase\n(Auth + Cloud Firestore)"]
    U -->|Đọc danh mục công khai\n& ghi analytics ẩn danh| SB["Supabase\n(PostgreSQL + RLS + Storage)"]
    A["Admin CMS (/admin)"] -->|Admin Auth + CRUD + Upload| SB
    A -->|Tạo tài khoản Admin| EF["Supabase Edge Function\n(create-admin-user)"]
```

- **Firebase (Auth + Cloud Firestore):** Quản lý tài khoản người dùng cuối (Google + Email/Password), hồ sơ cá nhân (`/users/{uid}`), và phòng nhóm realtime (`/rooms/{roomCode}`, `/members/{uid}`, `/votes/{placeId}_{uid}`).
- **Supabase (PostgreSQL + RLS + Storage + Edge Functions):** Quản lý tài khoản quản trị (`admin_profiles`), danh mục địa điểm công khai (`places`, `areas`, `categories`, `tags`, `place_images`, `place_videos`), lưu trữ ảnh/video (`place-images`, `place-videos`) và thống kê (`place_analytics`).

> **Lưu ý vận hành:** Hệ thống tài khoản User (Firebase Auth) và tài khoản Admin (Supabase Auth) là **2 hệ danh tính độc lập**.

---

## Công nghệ sử dụng

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (`motion/react`), Lucide React
- **Realtime & User Auth:** Firebase JS SDK v13 (Auth, Firestore, App Check tùy chọn)
- **CMS & Storage:** Supabase JS v2 (PostgreSQL RLS, Storage, Edge Functions)
- **Triển khai:** Vercel (SPA rewrite + Security Headers & CSP cấu hình sẵn tại [vercel.json](./vercel.json))

---

## Cấu trúc thư mục chính

```text
dmst-chot-keo/
├── public/assets/aistudio/          # Logo & bộ minh họa 3D thương hiệu
├── src/
│   ├── components/
│   │   ├── admin/                   # Toàn bộ giao diện Admin CMS (/admin/*)
│   │   ├── steps/                   # 4 bước trong phòng (Time, Budget, Swipe, Results)
│   │   ├── trip-planner/            # Trip Planner (Itinerary, Packing, Expenses, Tasks, Summary)
│   │   ├── AuthModal.tsx            # Modal đăng nhập (Email/Password + Google)
│   │   ├── EmailPasswordAuthForm.tsx# Form Email/Password dùng chung
│   │   ├── GoogleAuthGate.tsx       # Màn hình yêu cầu đăng nhập cho Tạo phòng & Link mời
│   │   ├── HomeView.tsx             # Trang chủ + Gallery Art tự chuyển
│   │   ├── CreateRoomView.tsx       # Màn hình tạo phòng nhóm
│   │   ├── JoinRoomView.tsx         # Màn hình tìm & tham gia phòng
│   │   ├── RoomWorkspace.tsx        # Không gian làm việc của phòng nhóm
│   │   ├── SoloView.tsx             # Chế độ đi cá nhân
│   │   └── Footer.tsx               # Footer + Modal Chính sách quyền riêng tư & Điều khoản
│   ├── constants/                   # brandAssets.ts, legalContent.ts
│   ├── contexts/                    # AuthContext.tsx (Firebase), AdminAuthContext.tsx (Supabase)
│   ├── data/                        # demoData.ts (phòng mẫu DEMO-Q3 & fallback)
│   ├── img assets/                  # Bộ ảnh nghệ thuật & danh thắng Việt Nam cho Gallery Art
│   ├── lib/                         # firebase.ts, supabase.ts, mediaValidation.ts, navigation.ts
│   ├── services/                    # firestoreService, realtimeRoomService, publicCatalogService, admin*Service
│   ├── types/                       # room.ts, admin.ts
│   └── utils/                       # calculations.ts, tripPlanner.ts
├── supabase/
│   ├── migrations/                  # 001_chot_keo_admin_schema.sql (Schema, RLS, Storage buckets)
│   └── functions/create-admin-user/ # Edge Function tạo tài khoản Admin (chỉ Super Admin)
├── firestore.rules                  # Firestore Security Rules (Default-deny, strict ownership)
├── security_spec.md                 # Đặc tả bất biến bảo mật Firestore
├── vercel.json                      # SPA rewrites + Security Headers & CSP
└── .env.example                     # Mẫu biến môi trường
```

---

## Hướng dẫn cài đặt & chạy cục bộ (Local Development)

### Yêu cầu môi trường
- Node.js `>= 20` (hoặc [Bun](https://bun.sh/))
- Tài khoản [Firebase](https://console.firebase.google.com/) (đã tạo Web App, bật **Authentication** và **Cloud Firestore**)
- Tài khoản [Supabase](https://supabase.com/) (nếu sử dụng Admin CMS & đồng bộ địa điểm thật)

### Bước 1 — Cài đặt thư viện
```bash
bun install
# Hoặc nếu dùng npm:
npm install --legacy-peer-deps
```

### Bước 2 — Cấu hình biến môi trường (`.env.local`)
Sao chép `.env.example` thành `.env.local` ngay tại thư mục gốc (file `.env.local` đã nằm trong `.gitignore`, không bị push lên GitHub):

```bash
cp .env.example .env.local
```

Điền các biến cần thiết vào `.env.local`:

```env
# --- Firebase (Bắt buộc cho Đăng nhập & Phòng nhóm Realtime) ---
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=        # Tùy chọn
VITE_FIREBASE_DATABASE_ID=           # Chỉ điền nếu Firestore DB không phải "(default)"
VITE_FIREBASE_RECAPTCHA_SITE_KEY=    # Tùy chọn (Firebase App Check)

# --- Supabase (Bắt buộc cho Admin CMS & Đồng bộ địa điểm) ---
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

> ⚠️ **Lưu ý bảo mật:** Không bao giờ đưa `SUPABASE_SERVICE_ROLE_KEY` vào `.env.local` của frontend hay gắn tiền tố `VITE_`. Biến này chỉ cấu hình trong **Supabase Edge Functions Secrets**.

### Bước 3 — Khởi tạo Firebase
1. Vào **Firebase Console → Authentication → Sign-in method**: bật **Email/Password** và **Google**.
2. Vào **Firebase Console → Authentication → Settings → Authorized domains**: đảm bảo có `localhost` (và tên miền production khi deploy).
3. Vào **Firebase Console → Firestore Database**: tạo database.
4. Deploy bộ luật bảo mật [firestore.rules](./firestore.rules):
   ```bash
   npx firebase-tools deploy --only firestore:rules
   ```

### Bước 4 — Khởi tạo Supabase (Cho Admin CMS & Kho địa điểm)
1. Chạy file SQL migration `supabase/migrations/001_chot_keo_admin_schema.sql` trong **Supabase Dashboard → SQL Editor** (tạo toàn bộ bảng, RLS policies bằng `SECURITY DEFINER`, và 2 Storage buckets `place-images`, `place-videos`).
2. Tạo tài khoản Admin đầu tiên trong **Supabase → Authentication → Users**, sau đó chèn bản ghi tương ứng vào bảng `public.admin_profiles` với `role = 'super_admin'` và `is_active = true`.
3. (Tùy chọn) Deploy Edge Function tạo admin từ giao diện `/admin/users`:
   ```bash
   supabase functions deploy create-admin-user
   ```

### Bước 5 — Chạy dự án
```bash
npm run dev
```
Truy cập:
- Ứng dụng người dùng: `http://localhost:3000`
- Trang quản trị Admin CMS: `http://localhost:3000/admin`

---

## Các lệnh hữu ích

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy máy chủ phát triển Vite tại cổng `3000` |
| `npm run lint` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) |
| `npm run build` | Đóng gói bản production vào thư mục `dist/` |
| `npm run preview` | Xem trước bản build production cục bộ |
| `npx eslint firestore.rules` | Kiểm tra lint bảo mật cho `firestore.rules` |

---

## Bảo mật & Triển khai Production (Vercel)

1. Kết nối repo với **Vercel**, nạp đầy đủ các biến `VITE_FIREBASE_*` và `VITE_SUPABASE_*` trong **Project Settings → Environment Variables**.
2. File [vercel.json](./vercel.json) đã cấu hình sẵn SPA fallback (`/(.*)` → `/index.html`) cho các đường dẫn `/room/:code` và `/admin/*`, cùng các Security Headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`).
3. Khuyến nghị giới hạn **HTTP Referrer** cho Firebase Web API Key trong **Google Cloud Console → APIs & Services → Credentials** theo tên miền production của bạn.
4. Tham khảo chi tiết các nguyên tắc bảo mật dữ liệu tại [security_spec.md](./security_spec.md).

---

## Bản quyền

© 2026 Đội ngũ phát triển Chốt Kèo. Mọi quyền được bảo lưu.
