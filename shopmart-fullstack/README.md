# ShopMart Full-Stack (NCKH Định giá động Model V4)

Kiến trúc full-stack kết nối thật với **MongoDB Atlas (Replica Set)**, **Express 5 API**, **Python FastAPI ML Service (Model V4)** và giao diện **React 19 + Vite**.

## 1. Cấu trúc thư mục
- `data/`: 144 sản phẩm đa ngành chuẩn từ **DummyJSON (MIT License)** + `model_v4_summary.json` trích trực tiếp từ `NCKH_FRN50K/results/v4/v4_results.json`.
- `server/`: Node.js + Express 5 + Mongoose 8 (`Transaction`, `Idempotency-Key`, `409 PRICE_CHANGED`, `HttpOnly Session`, `CSRF`, `RBAC`, `NoSQL operator filter`, `CSV injection guard`).
- `ml/`: Python FastAPI bọc hàm lõi Model V4 (`CDL-H`, `G-AW`, `PN-KM`) + gợi ý TF-IDF/cosine (có timeout 1,5s + fallback ở Express).
- `client/`: Giao diện React 19 tối giản, responsive (mobile-first cho khách quét QR) + **Admin Pricing Studio** có khóa đăng nhập.

## 2. Chạy thử ngay trên máy (không cần cài MongoDB)
```powershell
# Terminal 1 — Backend (tự chạy MongoDB Memory Replica Set ở chế độ demo)
cd server
npm install
npm start

# Terminal 2 — Frontend
cd client
npm install
npm run dev

# (Tùy chọn) Terminal 3 — Python FastAPI ML Service
cd ml
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
- Cửa hàng: `http://localhost:5173`
- Tài khoản Admin mặc định (đổi trong `.env` khi deploy): `admin@shopmart.vn` / `Admin@123`
- Tài khoản khách demo (`isSeed: true`): `ngan.tran@demo.shopmart.vn` / `Demo@123`

## 3. Chạy bộ kiểm thử tự động (API + Bảo mật + Mua đồng thời)
```powershell
cd server
npm test
```

## 4. Deploy lấy Link HTTPS & Mã QR thật (Miễn phí)
1. **MongoDB Atlas**: Tạo cluster **M0 (Free)** → lấy `MONGODB_URI`.
2. **Render**: Push repo lên GitHub → Blueprint → chọn `render.yaml` → điền `MONGODB_URI`, `CLIENT_ORIGIN` (link Vercel), `ML_SERVICE_URL` (link `shopmart-ml`), `ADMIN_PASSWORD`.
3. **Vercel**: Import thư mục `client/` → sửa URL backend Render trong `client/vercel.json` → **Deploy**.
4. Mở trang **Admin Pricing Studio → Link & Mã QR thật** để lấy link & mã QR gửi cho khách hàng.
