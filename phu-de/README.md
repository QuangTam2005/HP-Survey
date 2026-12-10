# Phụ đề 4 video (10/12/2026)

- Lời phụ đề lấy nguyên văn từ kịch bản `scripts_V_U_v2` (V: thông số; U: trải nghiệm). Số viết dạng số: 5 ngăn, 15,6 inch, 0,8 kg, 42 – 30 – 14 cm.
- Chữ, chỗ xuống dòng, phông (Inter Bold 54/1080), nền đen mờ và vị trí giống hệt nhau giữa bản người thật (H) và AI (A); chỉ thời điểm hiện chữ khác nhau theo nhịp đọc của từng người dẫn.
- `*.srt`: phụ đề dạng chữ để sửa. `*.ass`: file đã dùng để gắn cứng vào video.
- Gắn lại sau khi sửa (ví dụ V-H):
  `ffmpeg -i V-H_goc.mp4 -vf "ass=V-H.ass" -c:v libx264 -preset slow -crf 21 -maxrate 3000k -bufsize 6000k -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart VH.mp4`
- Sau khi thay file trong `seed-videos/`, đổi chuỗi `SEED_VERSION` trong `app/server.js` để máy chủ đang chạy tự nạp bộ mới.
