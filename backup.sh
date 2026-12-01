#!/usr/bin/env bash
# Sao lưu cơ sở dữ liệu ra thư mục ./backups (chạy trên VPS, trong thư mục deploy)
# Đặt lịch hằng ngày lúc 2h sáng:  (crontab -l; echo "0 2 * * * cd $(pwd) && ./backup.sh") | crontab -
set -euo pipefail
mkdir -p backups
STAMP=$(date +%Y%m%d-%H%M)
TMP="backups/.survey-$STAMP.db.tmp"
trap 'rm -f "$TMP"' EXIT
docker compose exec -T app node -e "
const fs = require('fs'), Database = require('better-sqlite3');
const db = new Database('/data/survey.db', { readonly: true });
db.backup('/tmp/b.db').then(() => {
  db.close();
  const s = fs.createReadStream('/tmp/b.db');
  s.on('close', () => fs.rmSync('/tmp/b.db', { force: true }));
  s.on('error', e => { fs.rmSync('/tmp/b.db', { force: true }); console.error(e); process.exit(1); });
  s.pipe(process.stdout);
}).catch(e => { try { db.close(); } catch {} fs.rmSync('/tmp/b.db', { force: true }); console.error(e); process.exit(1); });
" > "$TMP"
[ -s "$TMP" ] || { echo "Lỗi: file sao lưu rỗng." >&2; exit 1; }
mv "$TMP" "backups/survey-$STAMP.db"
chmod 600 "backups/survey-$STAMP.db"
ls -1t backups/survey-*.db | tail -n +15 | xargs -r rm --   # giữ 14 bản gần nhất
echo "Đã sao lưu: backups/survey-$STAMP.db"
