# SmartExpress — Web Admin & Dispatcher Portal (Next.js 16)

Giao diện Quản trị & Điều phối cho hệ thống **Quản lý Giao hàng Chặng cuối Tích hợp Tối ưu hóa Lộ trình (SmartExpress / SmartDelivery)**.

- **Production URL (Vercel):** `https://kltn-hk1-2026-delivery-web.vercel.app`
- **Backend API (Railway):** `https://kltn-hk1-2026-delivery-backend-production.up.railway.app/api`
- **Nhóm thực hiện:** Trần Văn Hậu & Tô Hoàng Thành (HK1 2026)

---

## 1. Tính năng chính

- **Xác thực & Phân quyền RBAC:** Đăng nhập JWT, phân quyền màn hình theo vai trò `ADMIN` và `DISPATCHER`, đổi/đặt lại mật khẩu.
- **Dashboard KPI trực tiếp:** Thống kê tổng quan đơn hàng, tỷ lệ giao thành công, trạng thái đội xe và biểu đồ Recharts.
- **Quản lý Đơn hàng & Import Excel:** Tạo/sửa đơn, nhập hàng loạt từ Excel, kiểm tra tọa độ vào vùng giao hàng, xem chi tiết ảnh POD từ AWS S3.
- **Phân vùng GeoJSON:** Vẽ và chỉnh sửa đa giác vùng giao hàng trực tiếp trên bản đồ Leaflet, gán độc quyền tài xế theo vùng.
- **Tối ưu hóa Lộ trình VRP:** Chọn kho, đơn trạng thái `NEW` và đội tài xế → chạy thuật toán CVRP → trực quan hóa các tuyến màu trên bản đồ → xác nhận phân tuyến nguyên tử.
- **Giám sát GPS Thời gian thực (Live Tracking):** Kết nối Socket.IO + Redis Pub/Sub, chọn marker hai chiều, tự động `flyTo` theo tài xế được chọn.
- **Báo cáo 4-Tab, Đối soát COD & Xuất Excel:** Tổng quan, Doanh thu, Top tài xế, Top khách hàng; mở `ShiftDetailModal` & đối soát COD đơn lẻ/hàng loạt (giữ nguyên số tiền khai báo `codSubmitted`, hiển thị `reconciledByName`).
- **Trợ lý AI Analyst (Hybrid RAG):** Hỏi đáp số liệu vận hành bằng tiếng Việt trực tiếp trên giao diện quản trị.

---

## 2. Công nghệ sử dụng

- **Next.js 16** (App Router) + **React 19** + **TypeScript 5**
- **Tailwind CSS v4** + **Lucide Icons**
- **Leaflet / React-Leaflet** (Bản đồ vùng GeoJSON, tuyến VRP, Live GPS)
- **Recharts** (Biểu đồ báo cáo) & **Socket.IO Client** (Realtime GPS & thông báo)

---

## 3. Hướng dẫn cài đặt & chạy cục bộ

### Bước 1: Clone repository & cài đặt dependencies
```bash
git clone https://github.com/tranvanhau04/kltn-hk1-2026-delivery-web.git
cd kltn-hk1-2026-delivery-web
npm install
```

### Bước 2: Cấu hình biến môi trường (`.env.local`)
Tạo file `.env.local` ở thư mục gốc của repo web:
```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:3001
```
*(Khi kết nối trực tiếp tới Backend Production trên Railway, dùng `https://kltn-hk1-2026-delivery-backend-production.up.railway.app/api` và `https://kltn-hk1-2026-delivery-backend-production.up.railway.app`).*

### Bước 3: Khởi chạy
```bash
# Chế độ phát triển (http://localhost:3000)
npm run dev

# Kiểm tra lint & build production
npm run lint
npm run build
npm run start
```

---

## 4. Tài khoản Demo

| Vai trò | Email | Mật khẩu mặc định |
| :--- | :--- | :--- |
| **ADMIN** | `admin@smartexpress.vn` | `123456` *(hoặc mật khẩu mới nhất trên Railway)* |
| **DISPATCHER** | `dispatcher1@smartexpress.vn` | `123456` |
