# Triển khai web khảo sát lên VPS — khaosatnghiencuu.ap.vn

Web chạy hoàn toàn trên VPS của nhóm và không dùng dịch vụ nào của Google.

| Thành phần | Dùng gì |
|---|---|
| Máy chủ web | Node.js |
| Cơ sở dữ liệu | SQLite (một file trên VPS) |
| HTTPS | Caddy, tự xin và gia hạn chứng chỉ Let's Encrypt |
| Đóng gói | Docker |

Tất cả chạy bằng một lệnh.

| Trang | Địa chỉ |
|---|---|
| Người làm khảo sát | `https://khaosatnghiencuu.ap.vn/` |
| Nhóm chạy thử | `https://khaosatnghiencuu.ap.vn/?test=1` |
| Quản trị | `https://khaosatnghiencuu.ap.vn/<ADMIN_PATH>`, tức đường dẫn khó đoán đặt trong file `.env` |

---

## 1. Trỏ tên miền về VPS (làm trước, chờ 5–30 phút)

Vào trang quản lý DNS của nơi bán tên miền và tạo bản ghi:

| Loại | Tên (Host) | Giá trị | TTL |
|---|---|---|---|
| A | `khaosatnghiencuu` (hoặc `@`, tùy cách nhà cung cấp chia) | **IP của VPS** | 300 |

Kiểm tra bằng lệnh `ping khaosatnghiencuu.ap.vn`. Nếu IP trả về đúng là IP của VPS thì xong.

> Lưu ý: `ap.vn` là tên miền con. Nếu nhóm mua đúng `khaosatnghiencuu.ap.vn` thì đặt bản ghi A cho `@`.

## 2. Cài Docker trên VPS (Ubuntu, một lần)

```bash
ssh root@IP_VPS
curl -fsSL https://get.docker.com | sh
# Tường lửa: chỉ mở SSH, HTTP, HTTPS
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

## 3. Đưa code lên VPS

Từ máy tính của bạn, ở thư mục chứa file zip:

```bash
scp web_khao_sat_vps.zip root@IP_VPS:/opt/
ssh root@IP_VPS
cd /opt && apt install -y unzip && unzip web_khao_sat_vps.zip -d khaosat && cd khaosat
```

## 4. Cấu hình

```bash
cp .env.example .env
nano .env
```

Trong file `.env`:

- **`ADMIN_USER` / `ADMIN_PASSWORD`:** đã điền sẵn tài khoản `4anhemsieunhan` / `giainhatfptu`.
  - Hai giá trị này chỉ dùng cho lần chạy đầu tiên. Sau đó mật khẩu được lưu dạng băm trong cơ sở dữ liệu.
  - Đổi mật khẩu trong trang admin, mục **Video & cài đặt**.
  - Sửa `.env` sau lần chạy đầu không còn tác dụng.
- **`ADMIN_PATH`:** đường dẫn trang admin, đã được tạo sẵn ngẫu nhiên (`quan-tri-9378fd4b`). Có thể đổi, nhưng nên giữ khó đoán và không chia sẻ công khai.
- **`ACME_EMAIL`:** email nhận thông báo về chứng chỉ HTTPS.

Sau đó khóa file lại để chỉ tài khoản root đọc được:

```bash
chmod 600 .env
```

## 5. Chạy

```bash
docker compose up -d --build
docker compose logs -f app      # thấy "Khảo sát chạy ở cổng 3000" là được; Ctrl+C để thoát
```

Mở `https://khaosatnghiencuu.ap.vn/`. Lần đầu có thể chờ khoảng 30 giây để Caddy xin chứng chỉ HTTPS.

## 6. Việc cần làm sau khi web chạy

1. Vào trang admin `https://khaosatnghiencuu.ap.vn/quan-tri-9378fd4b`, đăng nhập bằng `4anhemsieunhan` / `giainhatfptu`.
2. Nên vào **Video & cài đặt → Đổi mật khẩu** để đổi sang mật khẩu dài hơn, có cả số.
3. **4 video đã được nạp sẵn.**
   - Lần chạy đầu, máy chủ tự lấy 4 file trong thư mục `seed-videos/` (`VH.mp4`, `UH.mp4`, `VA.mp4`, `UA.mp4`), đổi tên thành mã ngẫu nhiên và đặt khung hình 9:16.
   - Vào mục **Video & cài đặt** bấm **Xem** để kiểm tra từng video đúng điều kiện.
   - Muốn thay video thì tải file mới lên đúng ô.
   - 4 file trong `seed-videos/` là bản **có phụ đề tiếng Việt** (10/12/2026), nén cho web cùng một thông số (H.264 CRF 21, tối đa 3 Mb/s, AAC 128 kb/s). Âm lượng cả 4 đo ở −15,9 đến −16,0 LUFS. Phụ đề giống hệt nhau giữa bản người thật và bản AI, chỉ khác thời điểm hiện chữ theo nhịp đọc.
   - **Máy chủ đang chạy bộ video cũ:** sau khi chép đè thư mục `seed-videos/` và `app/` rồi chạy `docker compose up -d --build`, lần khởi động đầu tiên tự thay cả 4 video bằng bộ mới (một lần duy nhất, theo phiên bản `SEED_VERSION` trong `app/server.js`) và xóa file video cũ. Video tải lên từ trang quản trị sau đó không bị ghi đè. Chỉ cập nhật **giữa hai đợt**, không cập nhật khi đang thu dữ liệu.
4. Mở `https://khaosatnghiencuu.ap.vn/?test=1` và làm thử ít nhất 4 lần, trên cả điện thoại lẫn máy tính, để đi qua đủ 4 route.
   - Kiểm tra tab **Tổng quan** trong admin: các phản hồi thử được đánh dấu `is_test = 1`.
   - Muốn xem cả các phản hồi thử, tick ô "Tính cả phản hồi từ link thử".
5. Khi sẵn sàng pilot, mở đợt **Pilot** theo mục 7, rồi gửi link `https://khaosatnghiencuu.ap.vn/`. Sau pilot, mở đợt **Chính thức**.

## 7. Chạy thử → pilot → chính thức (reset mà vẫn giữ dữ liệu)

Mọi lượt chia route, bài bị loại và bài nộp đều được gắn **chế độ** (Chạy thử / Pilot / Chính thức) và **số đợt**.

**Cách làm:** vào admin, tab **Đợt khảo sát**, phần **Bắt đầu đợt mới (reset)**. Chọn chế độ, ghi chú, gõ `RESET` rồi bấm **Bắt đầu đợt mới**. Khi đó:
- **Đợt mới:** số đợt tăng 1, bộ chia route khối 4 bắt đầu lại từ đầu.
- **Tab Tổng quan:** chuyển sang thống kê đợt mới.
- **Dữ liệu đợt cũ:** **không bị xóa**. Chọn đợt cũ ở ô **Xem dữ liệu của** để xem lại hoặc tải CSV.
- **Ô "Cho phép thiết bị đã làm ở đợt trước làm lại":**
  - Bật khi reset sau các lần test nội bộ.
  - **Tắt** khi chuyển từ pilot sang chính thức, để người đã làm pilot không vào mẫu chính.

**Trình tự gợi ý:**

| Đợt | Chế độ | Việc làm |
|---|---|---|
| 1 | Chạy thử | Có sẵn khi cài. Nhóm tự test thoải mái |
| 2 | Pilot | Đợt pilot 2: web tự thêm 2 câu ESUF (46b, 51b). Tuyển đến khi có 35 người đạt A7 có đủ EVI hai video (tối đa 60), xem chỉ báo "EVI V − U" ở tab Tổng quan một lần |
| (tùy) | Chạy thử | Nếu cần test thêm sau pilot. Bật cho phép làm lại |
| cuối | Chính thức | **Tắt** cho phép làm lại |

Link `?test=1` luôn đánh dấu `is_test = 1`, ở đợt nào cũng vậy.

**Trước mỗi lần reset:** tải CSV của đợt hiện tại để lưu trữ.

## 8. Xuất dữ liệu để phân tích

Vào tab **Dữ liệu**. Các file tải về theo đúng bộ lọc đợt đang chọn.

| Nút | Nội dung |
|---|---|
| **CSV mã hóa số (SPSS/R)** | Mỗi người một dòng, mọi biến là số. Các câu được tách theo **V/U**, không theo video 1/2 (ví dụ `MC1_V`, `MC_U`). Có sẵn biến tổng hợp: `MC_V`, `MC_U`, `D_MC`, `M_MC`, `PI`, `POS_AI`, `NEG_AI`, `TR`, `EX`, `ACC`, `REC_ok_V/U`, `E1_ok`. Có cột trống `DG1_code` để 2 người mã hóa câu mở |
| **CSV dạng dài** | Mỗi người 2 dòng (V và U), dùng cho mô hình hỗn hợp |
| **CSV gốc** | Đúng như lưu trong cơ sở dữ liệu (B* là video 1, C* là video 2) |
| **CSV bị loại**, **CSV phân route** | Dữ liệu sàng lọc và cân bằng route |

Cách mã hóa từng cột có trong **Phụ lục mã hóa dữ liệu** (file Word đi kèm).

**Thời gian làm bài:**
- `duration_sec`: tính từ lúc bấm **Tôi đồng ý tham gia** đến lúc gửi bài.
- `t_p1` … `t_review`: số giây ở từng phần, chỉ tính lúc tab đang mở.
- `WATCH_*` / `v*_watch_sec`: thời gian xem thực tế ở tốc độ bình thường.
- `INTR_*` / `v*_interrupts`: số lần video bị máy tự dừng (khóa màn hình, chuyển ứng dụng).

## 9. Vận hành

| Việc | Lệnh hoặc thao tác |
|---|---|
| Xem trạng thái | `docker compose ps` |
| Khởi động lại | `docker compose restart` |
| Cập nhật code mới | chép đè thư mục `app/` → `docker compose up -d --build` (dữ liệu, video và các đợt giữ nguyên) |
| Sao lưu ngay | `./backup.sh` → file nằm trong `backups/` |
| Sao lưu tự động 2h sáng mỗi ngày | `(crontab -l 2>/dev/null; echo "0 2 * * * cd /opt/khaosat && ./backup.sh") \| crontab -` |
| Tải dữ liệu | Admin → **Dữ liệu** → **Tải CSV** (mở bằng Excel được) |
| Đóng khảo sát | Admin → **Video & cài đặt** → bỏ chọn "Đang mở khảo sát" |
| Trao quà xong | Admin → **Bốc thăm** → **Xóa toàn bộ danh sách** |
| Quên mật khẩu admin | `docker compose exec app node -e "const D=require('better-sqlite3');new D('/data/survey.db').prepare(\"DELETE FROM settings WHERE k='pw'\").run()"` → sửa `ADMIN_PASSWORD` trong `.env` → `docker compose up -d --force-recreate app` |

Dữ liệu (cơ sở dữ liệu và video) nằm trong volume Docker `survey_data`. Volume này **không mất** khi khởi động lại hay cập nhật code. Nó chỉ mất nếu chạy `docker compose down -v`, nên **không dùng cờ `-v`**.

## 10. Bảo mật và quyền riêng tư

**Không lưu IP.**
- Code không ghi IP vào cơ sở dữ liệu hay log.
- Caddy không bật nhật ký truy cập.
- Log của ứng dụng chỉ ghi lỗi hệ thống, không ghi dữ liệu người dùng.
- IP chỉ dùng tạm trong bộ nhớ để giới hạn tần suất gọi. Trước khi dùng, IP được băm bằng một khóa ngẫu nhiên đổi mỗi lần khởi động. Dữ liệu này không bao giờ ghi ra đĩa và mất khi tắt máy chủ.

**Không dùng bên thứ ba.**
- Font Be Vietnam Pro và video đều phát từ chính VPS.
- Trình duyệt của người làm khảo sát không gửi yêu cầu nào tới Google, YouTube hay mạng quảng cáo, trừ khi nhóm chủ động dán link YouTube thay vì tải file lên.

**Ẩn danh.**
- Bảng khảo sát không thu tên, email hay số điện thoại.
- Email bốc thăm nằm ở bảng riêng, không có thời gian, không có mã phản hồi và không lưu thứ tự đăng ký. Bảng này dùng kiểu lưu không có rowid nên không suy ra được thứ tự chèn.
- Bật `secure_delete` để dữ liệu đã xóa bị ghi đè trên đĩa.
- Chỉ người đã nộp bài mới nhận được "vé" một lần để để lại email.

**Trình phát video.**
- Không có thanh tua, **không có nút tạm dừng**, không đổi được tốc độ, không có nút tải về, không bật được chế độ hình trong hình.
- Người xem chỉ bấm ▶ một lần để bắt đầu. Chạm vào video không dừng được.
- Nếu điện thoại tự dừng video (khóa màn hình, chuyển ứng dụng), nút **Tiếp tục xem** hiện ra, và số lần bị dừng được ghi vào cột `v*_interrupts`.
- Có một vạch tiến độ mảnh, không bấm được.
- Câu hỏi chỉ mở khi video phát hết.
- Thời gian xem thực tế ở tốc độ bình thường được lưu vào các cột `v1_watch_sec` và `v2_watch_sec`.

**Giữ route khi tải lại trang.**
- Mã phiên được lưu trong trình duyệt. Tải lại trang hoặc mở lại link trên cùng trình duyệt vẫn giữ đúng route cũ, không bị chia route mới.
- Chế độ chạy thử `?test=1` luôn tạo phiên mới, để nhóm thử được đủ 4 route.
- Cột `assigned_at` lưu thời điểm chia route, dùng để kiểm tra mức cân bằng giữa 4 nhóm, cả theo số người được chia lẫn số người hoàn thành.

**Chống dữ liệu giả.**
- Máy chủ chỉ nhận đúng 56 mã câu hỏi (58 ở đợt pilot), và giá trị phải nằm trong thang đo.
- Vé bốc thăm lưu trong cơ sở dữ liệu dưới dạng băm, dùng một lần; email lưu ở bảng riêng, không kèm mã phản hồi hay thời gian.
- Mỗi bài nộp có một dấu vân câu trả lời (`answers_hash`, mã băm của toàn bộ câu đóng). Trang admin đếm số bài nộp trùng y hệt một bài trước đó.
- Mã phản hồi phải đã được chia route, và mỗi mã chỉ nộp một lần.
- Điều kiện thí nghiệm do máy chủ tự gán.
- Giới hạn tần suất gọi theo từng IP và trên toàn hệ thống. Mức này đã nới đủ rộng để cả lớp dùng chung một wifi vẫn làm được.

**Chống tấn công web.**
- Chính sách bảo mật nội dung (CSP) chặt: chỉ chạy script của chính trang web.
- Cấm trang khác nhúng web vào (chống clickjacking). Bật HSTS để buộc dùng HTTPS.
- Chống gọi chéo site (CSRF) bằng cookie `SameSite=Strict`, header riêng và kiểm tra Origin.
- Chặn công thức độc trong file CSV.
- Kiểm tra file tải lên theo phần đầu file để chắc đó là video thật, không chỉ dựa vào đuôi file. Không thể đọc file ngoài thư mục video.

**Trang admin.**
- Đăng nhập bằng tên đăng nhập và mật khẩu. Sai tên hoặc mật khẩu đều chỉ báo chung "sai tên đăng nhập hoặc mật khẩu".
- Mật khẩu băm bằng scrypt, so sánh theo thời gian hằng.
- Sai 5 lần từ cùng một IP thì khóa 15 phút. Toàn hệ thống sai 50 lần cũng khóa. Mật khẩu `giainhatfptu` không có chữ số, nhưng nhờ băm scrypt và giới hạn số lần thử, việc dò mật khẩu qua mạng là không khả thi. Dù vậy, nên đổi sang mật khẩu dài hơn, có cả số, sau khi cài.
- Phiên đăng nhập nằm trong cookie `HttpOnly`, `Secure`, `SameSite=Strict`. Phiên hết hạn sau 2 giờ, hoặc sau 30 phút không thao tác.
- Đổi mật khẩu thì các phiên đăng nhập khác bị đăng xuất.
- Trang admin không cho máy tìm kiếm đánh chỉ mục.

**Container.**
- Chạy bằng tài khoản thường, không phải root.
- Hệ thống file chỉ đọc, bỏ mọi quyền đặc biệt của Linux (`cap_drop: ALL`), bật `no-new-privileges`.

**Nhóm cần tự làm thêm:**
- **SSH:** đăng nhập VPS bằng SSH key và tắt đăng nhập bằng mật khẩu. Cách làm: thêm key, rồi sửa `PasswordAuthentication no` trong `/etc/ssh/sshd_config`.
- **Cập nhật hệ điều hành:** chạy `apt update && apt upgrade -y` định kỳ.
- **Bản sao lưu:** file trong `backups/` chứa toàn bộ dữ liệu, nên tải về máy và cất ở nơi an toàn. Không gửi qua group chat công khai.
- **Sau khi kết thúc đề tài:** xóa danh sách bốc thăm và tắt web bằng `docker compose down`.
