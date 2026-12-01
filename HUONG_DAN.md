# SỔ THU CHI GIA ĐÌNH – HƯỚNG DẪN ĐƯA LÊN MẠNG

Làm **một lần duy nhất**, mất khoảng 15–20 phút trên MacBook. Sau đó cả nhà dùng chung một đường link cố định, ví dụ `https://so-thu-chi-nha-minh.web.app`.

Phần mềm dùng **Firebase** của Google (gói **Spark miễn phí**, không cần thẻ thanh toán):
- **Authentication**: đăng nhập bằng số điện thoại + mật khẩu (không gửi SMS, không tốn phí).
- **Cloud Firestore**: cơ sở dữ liệu trực tuyến, đồng bộ thời gian thực giữa các điện thoại.
- **Hosting**: đường link cố định `https://<mã-dự-án>.web.app`.

Gói miễn phí cho 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày – dư cho một gia đình.

---

## Bước 1 – Tạo dự án Firebase

1. Mở **https://console.firebase.google.com** và đăng nhập bằng Gmail của bạn.
2. Nhấn **Create a project** (Tạo dự án).
3. Đặt tên, ví dụ: `so-thu-chi-nha-minh` → Continue.
4. Ở bước Google Analytics: **tắt** đi (không cần) → **Create project**.

> Ghi lại **Project ID** (mã dự án) hiện dưới tên dự án, ví dụ `so-thu-chi-nha-minh` hoặc `so-thu-chi-nha-minh-a1b2c`. Bước 5 sẽ dùng mã này.

## Bước 2 – Bật đăng nhập

1. Menu bên trái: **Build → Authentication** → **Get started**.
2. Thẻ **Sign-in method** → chọn **Email/Password**.
3. Bật công tắc **Email/Password** đầu tiên (KHÔNG cần bật "Email link") → **Save**.

> Phần mềm dùng số điện thoại làm tên đăng nhập, bên trong Firebase sẽ hiện dạng `0901234567@sothuchi.app`. Đây là cách làm có chủ ý: không cần email, không tốn phí SMS.

## Bước 3 – Tạo cơ sở dữ liệu

1. Menu bên trái: **Build → Firestore Database** → **Create database**.
2. Nếu được hỏi phiên bản (edition), chọn **Standard edition**.
3. **Location**: chọn **asia-southeast1 (Singapore)** – gần Việt Nam nhất, nhanh nhất. *(Không đổi được sau này.)*
4. Chọn **Start in production mode** → **Create**.

> Đừng lo về luật bảo mật lúc này – Bước 5 sẽ tự động cài luật bảo mật của phần mềm.

## Bước 4 – Lấy cấu hình và dán vào phần mềm

1. Nhấn **biểu tượng bánh răng** cạnh "Project Overview" → **Project settings**.
2. Kéo xuống mục **Your apps** → nhấn biểu tượng **`</>`** (Web).
3. App nickname: `So Thu Chi` → **Register app** (không cần tick Firebase Hosting ở đây).
4. Firebase hiện một đoạn mã có `const firebaseConfig = { ... }`. Sao chép 6 dòng bên trong.
5. Mở tệp **`public/firebase-config.js`** (bằng TextEdit hoặc VS Code) và thay các giá trị mẫu bằng giá trị thật, ví dụ:

```js
export const firebaseConfig = {
  apiKey: "AIzaSyB...thật...",
  authDomain: "so-thu-chi-nha-minh.firebaseapp.com",
  projectId: "so-thu-chi-nha-minh",
  storageBucket: "so-thu-chi-nha-minh.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

> `apiKey` của Firebase web **không phải mật khẩu bí mật** – nó được phép nằm trong phần mềm. Dữ liệu được bảo vệ bằng đăng nhập + luật bảo mật trên máy chủ.

## Bước 5 – Đưa lên mạng (trên MacBook)

Mở ứng dụng **Terminal** (Cmd + Space → gõ "Terminal").

**5.1. Cài công cụ Firebase** (chọn 1 trong 2 cách):

```bash
# Cách 1 – không cần cài gì thêm:
curl -sL https://firebase.tools | bash

# Cách 2 – nếu máy đã có Node.js (nodejs.org):
npm install -g firebase-tools
```

**5.2. Đăng nhập Firebase** (trình duyệt sẽ mở ra, chọn đúng Gmail ở Bước 1):

```bash
firebase login
```

**5.3. Vào thư mục phần mềm và đưa lên mạng:**

```bash
cd ~/Downloads/sothuchi        # đường dẫn tới thư mục đã giải nén
firebase deploy --project so-thu-chi-nha-minh     # thay bằng Project ID của bạn
```

Lệnh này làm 2 việc cùng lúc: cài **luật bảo mật** cho cơ sở dữ liệu và đưa **phần mềm** lên mạng.
Khi xong, Terminal hiện dòng:

```
Hosting URL: https://so-thu-chi-nha-minh.web.app
```

👉 **Đó là đường link cố định của gia đình bạn.**

## Bước 6 – Bắt đầu dùng

**Trên iPhone của bạn (chủ sổ):**
1. Mở đường link bằng **Safari**.
2. Nhấn nút **Chia sẻ** (ô vuông có mũi tên) → **Thêm vào MH chính** → **Thêm**. Biểu tượng "Thu Chi" sẽ nằm trên màn hình như một ứng dụng.
3. Mở ứng dụng → **Tạo tài khoản** (số điện thoại + mật khẩu ≥ 6 ký tự) → chọn tên "Chồng", biểu tượng → **Tạo sổ thu chi**.

**Mời người thân:**
1. Nhấn biểu tượng **Gia đình** (góc trên bên phải) → **Gửi lời mời** → chọn Zalo / Messenger / Tin nhắn.
2. Người thân nhấn link → **Tạo tài khoản** → chọn tên (Ba, Má, Vợ…) → **Gửi yêu cầu tham gia**.
3. Trên máy bạn, biểu tượng Gia đình hiện chấm đỏ → mở ra → nhấn **Duyệt**. Máy người thân tự vào sổ ngay.

> ⚠️ **Quan trọng với ba má:** Zalo/Messenger mở link bằng trình duyệt riêng bên trong ứng dụng. Hãy nhấn **⋯ → Mở bằng trình duyệt (Safari / Chrome)** rồi **Thêm vào màn hình chính**. Như vậy máy sẽ nhớ đăng nhập mãi, lần sau ba má chỉ cần chạm biểu tượng là dùng được.

---

## Sử dụng hằng ngày

- **Thêm tiền thu** (xanh) / **Thêm tiền chi** (cam) → gõ số tiền → **Lưu**. Xong.
- Nút **+000** giúp gõ nhanh: gõ `50` rồi nhấn `+000` = 50.000 đ.
- Muốn nhập cho hôm qua: nhấn **Hôm qua**, hoặc nhấn vào dòng ngày để chọn ngày khác.
- Nhấn vào một giao dịch để **sửa** hoặc **xóa**.
- **Biểu tượng đám mây** ở góc trên: ✓ xanh = đã đồng bộ; ↑ xanh dương = đang gửi; gạch chéo cam = đang mất mạng (vẫn nhập bình thường, có mạng lại tự gửi). Giao dịch chưa gửi có **chấm vàng** nhỏ.

## Quản lý gia đình (chủ sổ)

- **Duyệt / Từ chối** người xin tham gia.
- **Thu hồi**: người đó lập tức không xem được sổ; các khoản họ đã nhập vẫn giữ nguyên.
- Người lạ có đường link nhưng **chưa được duyệt thì không thấy bất kỳ dữ liệu nào** – điều này do luật bảo mật trên máy chủ Firebase quyết định, không chỉ do giao diện.

## Sao lưu & khôi phục

- Dữ liệu được lưu tự động trên máy chủ Google ngay khi nhấn Lưu.
- Nên **sao lưu mỗi tháng một lần**: Gia đình → **Sao lưu dữ liệu** → tệp `.json` được tải về (lưu vào iCloud Drive / Google Drive).
- **Khôi phục** (chỉ chủ sổ): Gia đình → **Khôi phục từ bản sao lưu** → chọn tệp. Khoản nào đã có sẽ không bị nhân đôi.

## Quên mật khẩu

Vì không dùng email thật nên không gửi được thư đặt lại mật khẩu. Cách xử lý:
1. Chủ sổ vào **Firebase Console → Authentication → Users**, tìm dòng `số-điện-thoại@sothuchi.app` → nhấn **⋮ → Delete account**.
2. Người đó mở link mời, **Tạo tài khoản** lại với cùng số điện thoại → chủ sổ **Duyệt** lại.
3. Dữ liệu thu chi **không mất** (dữ liệu thuộc về sổ, không thuộc về tài khoản).

Khi còn nhớ mật khẩu, có thể đổi trong **Gia đình → Đổi mật khẩu**.

## Nâng cấp phần mềm về sau

1. Sửa các tệp trong thư mục `public/`.
2. Tăng số phiên bản ở **`public/sw.js`** (`VERSION = 'v1.0.1'`) và **`public/app.js`** (`APP_VERSION`).
3. Chạy lại `firebase deploy --project <Project ID>`.

Mọi điện thoại tự nhận bản mới trong lần mở tiếp theo (hiện thông báo "Đã có phiên bản mới"). **Dữ liệu nằm trên Firestore nên cập nhật giao diện không bao giờ làm mất dữ liệu.** Chỉ cần **không đổi** `projectId` trong `firebase-config.js`.

---

## Cấu trúc thư mục

```
sothuchi/
├── HUONG_DAN.md            ← tệp này
├── firebase.json           ← cấu hình đưa lên mạng
├── .firebaserc             ← (tùy chọn) ghi sẵn mã dự án để chỉ cần gõ `firebase deploy`
├── firestore.rules         ← luật bảo mật phía máy chủ
└── public/                 ← phần mềm
    ├── index.html
    ├── styles.css
    ├── app.js              ← giao diện & thao tác
    ├── calc.js             ← lõi tính toán Ngày → Tuần → Tháng → Quý → Năm
    ├── db.js               ← kết nối Firebase, đồng bộ, ngoại tuyến
    ├── firebase-config.js  ← DÁN CẤU HÌNH Ở ĐÂY (Bước 4)
    ├── icons.js            ← biểu tượng Lucide
    ├── sw.js               ← chạy ngoại tuyến & tự cập nhật
    ├── manifest.webmanifest
    └── icons/
```

## Nguyên tắc tính toán (đã kiểm thử tự động)

- Nguồn dữ liệu duy nhất là các giao dịch hằng ngày; tuần/tháng/quý/năm luôn được **cộng lại từ ngày**, không lưu riêng.
- Tuần tính từ **Thứ Hai đến Chủ nhật**. Tuần nằm giữa hai tháng: thẻ Tuần tính đủ 7 ngày; tháng chỉ tính phần ngày thuộc tháng đó – không cộng trùng.
- Quý I: T1–T3, Quý II: T4–T6, Quý III: T7–T9, Quý IV: T10–T12. Năm = 4 quý.
- Ngày không có giao dịch = 0 đ. Chi lớn hơn thu → "Còn lại" là số âm.
- "Còn lại" là chênh lệch thu – chi của khoảng thời gian đang xem, **không phải số dư ngân hàng**.
- Giờ Việt Nam (UTC+7), ngày DD/MM/YYYY, số tiền lưu dạng số nguyên (đồng).
- Năm nhuận, tháng 28/29/30/31 ngày đều đúng.
