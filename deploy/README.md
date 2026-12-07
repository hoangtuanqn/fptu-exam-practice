# Triển khai backend và web lên VPS

Hai môi trường:

| | Development | Production |
|---|---|---|
| Chạy ở | máy bạn | VPS Ubuntu 22.04 (1 core, 2 GB) |
| Web | `http://localhost:5173` | `https://fepass.top` (Nginx → Next cổng 3000) |
| API | `http://localhost:8000` (Next dev chuyển tiếp `/api`) | `https://api.fepass.top` (Nginx → Node cổng 8000) |
| Cấu hình | `backend/.env` (từ `.env.example`) | `backend/.env` trên VPS (từ `.env.production.example`) |
| Tiến trình | `npm run dev` | PM2 (`fepass-api`, `fepass-web`) |

Khác biệt chính trong `.env` production: `NODE_ENV=production`, `CLIENT_URL=https://fepass.top`, `API_URL=https://api.fepass.top`, `TRUST_PROXY=1`, `STORAGE_DIR=/home/fepass/storage`.

## 0. Một lần: tạo khóa SSH (trên máy bạn)

```bash
ssh-keygen -t ed25519 -C "fepass-vps"      # Enter để dùng đường dẫn mặc định
cat ~/.ssh/id_ed25519.pub                   # chép dòng này (ssh-ed25519 AAAA...)
```

## 1. Trỏ DNS

Ở trang quản lý domain `fepass.top`, thêm bản ghi:

| Loại | Tên | Giá trị |
|---|---|---|
| A | `api` | IP của VPS |

Kiểm tra: `nslookup api.fepass.top` phải ra IP VPS (cần xong trước bước certbot).

## 2. Cài máy chủ (root, một lần)

Trên máy bạn, copy thư mục `deploy` lên VPS rồi chạy:

```bash
scp -r deploy root@<IP>:/root/
ssh root@<IP>
PUBKEY="ssh-ed25519 AAAA... fepass-vps" bash /root/deploy/setup-server.sh
```

Script cài: swap 2 GB, Node 22 (>= 22.13), PM2, MySQL (đã giảm RAM), Nginx, tường lửa (22/80/443), backup hằng đêm, tạo user `fepass`, rồi **tắt đăng nhập mật khẩu và đăng nhập root**.

**Trước khi đóng phiên root**, mở cửa sổ mới thử `ssh fepass@<IP>`. Vào được mới đóng phiên cũ.

## 3. Lấy mã nguồn (user fepass)

```bash
ssh fepass@<IP>
git clone https://github.com/hoangtuanqn/fptu-exam-practice.git ~/app
```

Nếu repo private: tạo deploy key (`ssh-keygen -t ed25519 -f ~/.ssh/deploy_key -N ""`), thêm nội dung `deploy_key.pub` vào GitHub → Settings → Deploy keys (chỉ đọc), rồi clone bằng `git@github.com:...` (thêm `~/.ssh/config` trỏ `IdentityFile ~/.ssh/deploy_key`).

## 4. Deploy lần đầu

```bash
bash ~/app/deploy/deploy.sh      # lần 1: tạo backend/.env rồi dừng
nano ~/app/backend/.env          # điền SMTP, ANTHROPIC_API_KEY, GOOGLE_CLIENT_ID...
bash ~/app/deploy/deploy.sh      # lần 2: cài, migrate, build, chạy PM2
cd ~/app/backend && npm run seed # tạo tài khoản admin (ADMIN_EMAIL / ADMIN_PASSWORD trong .env)
```

Mật khẩu admin do script sinh sẵn và in ra ở lần 1. Đổi lại sau khi đăng nhập.

## 5. HTTPS

Khi DNS đã trỏ đúng:

```bash
sudo certbot --nginx -d api.fepass.top --redirect -m <email của bạn> --agree-tos
```

Certbot tự gia hạn. Kiểm tra: `curl https://api.fepass.top/api/v1/auth/google/config`.

Người dùng đi thẳng tới VPS (xem mục 7) nên phải bật HTTP/2 ở Nginx, certbot không tự bật. Làm lại sau mỗi lần certbot ghi lại cấu hình (kể cả ở 6.3):

```bash
sudo cp -L /etc/nginx/sites-enabled/fepass-{api,web} ~/
sudo sed -i --follow-symlinks -E 's/(listen[^;#]*443 ssl)( ipv6only=on)?;/ http2;/' /etc/nginx/sites-enabled/fepass-{api,web}
sudo nginx -t && sudo systemctl reload nginx
```

## 6. Web (Next.js)

Web chạy bản `standalone` của Next bằng PM2 (`fepass-web`, chỉ nghe `127.0.0.1:3000`), Nginx phục vụ `fepass.top`. PM2 chỉ khai báo `fepass-web` khi có `~/app/release/web/server.js`; chưa có thì `deploy.sh` chỉ deploy API như cũ.

### 6.1 Kiểm tra máy trước (một lần)

```bash
free -h          # xem cột "available": cần còn trống vài trăm MB cho tiến trình web
swapon --show    # phải có swap
```

Chưa có swap thì tạo (`setup-server.sh` đã làm sẵn trên máy mới):

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Vẫn thiếu RAM thì nâng máy, đừng chuyển DNS.

### 6.2 Build và đưa lên

**Trước khi deploy** (web đọc dữ liệu bằng cách gọi thẳng API ở cổng 8000):

1. Mọi `location` của Nginx đang chạy có `proxy_pass` tới cổng 8000 phải đặt `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Thiếu header, API coi khách là cuộc gọi nội bộ và không giới hạn tốc độ. `deploy.sh` **không** chép cấu hình Nginx, nên kiểm tra trên VPS bằng `sudo nginx -T | grep -nE "location|proxy_pass|X-Forwarded-For"`, so với `deploy/nginx-api.conf`, sửa xong chạy `sudo nginx -t && sudo systemctl reload nginx`.
2. Deploy backend **trước** (`bash ~/app/deploy/deploy.sh`), web sau.

Không build web trên VPS. Build ở máy Linux hoặc CI với các biến `NEXT_PUBLIC_*` của production (`NEXT_PUBLIC_API_URL=https://api.fepass.top`, `NEXT_PUBLIC_SITE_URL=https://fepass.top`...; đổi biến phải build lại; thiếu `NEXT_PUBLIC_SITE_URL` thì sitemap rỗng). Bản build là thư mục `release/web` (có `server.js`, đã chép kèm `static` và `public`).

```bash
ssh fepass@<IP VPS> 'mkdir -p ~/app/release && rm -rf ~/app/release/web.new'   # xoá bản tải dở lần trước
scp -r release/web fepass@<IP VPS>:~/app/release/web.new
# trên VPS:
cd ~/app/release && [ -f web.new/server.js ] && rm -rf web.old && { [ ! -d web ] || mv web web.old; } && mv web.new web
pm2 startOrReload ~/app/backend/ecosystem.config.cjs --only fepass-web --update-env && pm2 save
curl -I http://127.0.0.1:3000/
```

Bản mới lỗi thì quay lại bản trước (trên VPS):

```bash
cd ~/app/release && [ -f web.old/server.js ] && rm -rf web.bad && mv web web.bad && mv web.old web
pm2 startOrReload ~/app/backend/ecosystem.config.cjs --only fepass-web --update-env && pm2 save
```

### 6.3 Nginx và HTTPS (làm trước khi đổi DNS)

```bash
sudo cp ~/app/deploy/nginx-web.conf /etc/nginx/sites-available/fepass-web
sudo ln -sf /etc/nginx/sites-available/fepass-web /etc/nginx/sites-enabled/fepass-web
sudo nginx -t && sudo systemctl reload nginx
```

DNS còn trỏ hosting cũ nên lấy chứng chỉ lần đầu bằng bản ghi TXT (certbot in ra, thêm vào Cloudflare):

```bash
sudo certbot certonly --manual --preferred-challenges dns --cert-name fepass.top -d fepass.top -d www.fepass.top
sudo certbot install --nginx --cert-name fepass.top --redirect
curl -I --resolve fepass.top:443:127.0.0.1 https://fepass.top/    # phải ra 200
```

File `nginx-web.conf` không tự cập nhật. Copy đè sẽ mất phần HTTPS certbot đã thêm: copy xong chạy lại `sudo certbot install --nginx --cert-name fepass.top --redirect`.

### 6.4 Đổi DNS

1. **Ghi lại** loại và giá trị hiện tại của bản ghi `fepass.top` và `www` (để quay lại).
2. Cloudflare → DNS: trỏ `fepass.top` (A) và `www` về IP VPS, DNS only (xem mục 7). Nếu bản ghi cũ có AAAA mà VPS không dùng IPv6 thì xoá.
3. Bật HTTP/2 (xem mục 5).
4. Kiểm tra: trang chủ, một trang môn, đăng nhập, `www` chuyển về `fepass.top`, `/sw.js`, file xác minh Google, `llms.txt`.
5. Chuyển chứng chỉ sang kiểu tự gia hạn được (bản `--manual` ở trên **không** tự gia hạn):

```bash
sudo certbot --nginx --cert-name fepass.top -d fepass.top -d www.fepass.top --redirect --force-renewal
sudo certbot renew --dry-run
```

### 6.5 Quay lại hosting tĩnh cũ

Giữ nguyên hosting cũ (không xoá file) cho tới khi bản mới chạy ổn. Chứng chỉ HTTPS trên hosting cũ phải còn hạn thì quay lại bằng DNS mới được (SSL Full (strict)): kiểm tra hạn trước khi đổi DNS và giữ nó được gia hạn. Khi cần quay lại: đặt bản ghi `fepass.top` và `www` về giá trị đã ghi ở 6.4. Không cần đụng tới API. Muốn dừng web trên VPS: `pm2 delete fepass-web && mv ~/app/release/web ~/app/release/web.off && pm2 save` (đổi tên để `deploy.sh` không bật lại).

Việc cần làm ở dịch vụ ngoài khi lên domain:
- **Google OAuth:** thêm `https://fepass.top` vào *Authorized JavaScript origins*.
- **Email (SPF/DKIM):** cấu hình bản ghi cho `fepass.top` nếu gửi thư từ domain này, để thư xác minh không vào Spam.

## Thứ tự deploy (mỗi lần đưa bản Next.js lên)

1. **Backend trước, web sau.** Bản web mới cần backend mới: bài học miễn phí đọc được khi chưa đăng nhập (`GET /lessons/:id` cho khách) và miễn giới hạn tốc độ cho cuộc gọi nội bộ. Backend cũ thì bài miễn phí vẫn đòi đăng nhập, và trang môn có thể lỗi vì bị giới hạn tốc độ. Chạy `bash ~/app/deploy/deploy.sh`.
2. **Biến môi trường (chỉ tên biến).** Frontend đã đổi `VITE_*` thành `NEXT_PUBLIC_*` (ví dụ `VITE_API_URL` thành `NEXT_PUBLIC_API_URL`, `VITE_TURNSTILE_SITE_KEY` thành `NEXT_PUBLIC_TURNSTILE_SITE_KEY`). Dùng tên cũ thì build hỏng hoặc thiếu khóa. `npm run release` bắt buộc có `NEXT_PUBLIC_API_URL` và `NEXT_PUBLIC_SITE_URL`; xem `frontend/.env.example`. Trên VPS, PM2 đặt `API_INTERNAL_URL` (cuộc gọi của web tới API qua loopback, xem `backend/ecosystem.config.cjs`), không cần sửa tay.
3. **Backend chạy ở chế độ production** (`NODE_ENV=production` trong `backend/.env`). Chỉ khi đó cuộc gọi loopback của web (không có `X-Forwarded-For`) mới được miễn giới hạn tốc độ. Nếu không, crawler và web bị 429/500 (lần thử không ở chế độ production: 356 trong 386 trang `/mon/` trả 500).
4. **Nginx luôn đặt `X-Forwarded-For`** ở mọi `location` có `proxy_pass` tới API (`deploy/nginx-api.conf`, `deploy/nginx-web.conf`). Thiếu thì khách bên ngoài bị coi là cuộc gọi nội bộ và không bị giới hạn. Kiểm tra bằng lệnh ở 6.2.
5. **Build lại trên Linux, không đưa `.next` build ở máy cá nhân lên.** Chạy `npm run release` ở máy Linux hoặc CI với biến `NEXT_PUBLIC_*` production, rồi đưa `release/web` lên theo 6.2.
6. **Tab cũ:** người đang mở tab từ bản trước có thể gặp thẻ "Trang gặp sự cố" khi chuyển trang (file cũ đã mất). Nút "Tải lại trang" là đủ, không cần xử lý thêm.

Quay lại khi bản mới lỗi:
- Web: các lệnh quay lại ở 6.2 (`web.old` thành `web`).
- Backend: `deploy.sh` luôn chạy lại nhánh `main` mới nhất, nên quay lại bằng cách tạo commit revert trên `main` rồi chạy lại `bash ~/app/deploy/deploy.sh`. Migration đã chạy không tự quay lại.
- Nếu cần dừng hẳn web mới: xem 6.5.

Kiểm tra sau khi deploy:

```bash
curl -s -o /dev/null -w '%{http_code}
' http://127.0.0.1:8000/api/v1/auth/google/config   # 200 (trên VPS)
curl -s -o /dev/null -w '%{http_code}
' http://127.0.0.1:3000/                              # 200 (trên VPS)
curl -sI https://fepass.top/ | head -1                                                         # 200
curl -sI https://fepass.top/mon/pro192/ | head -1                                             # 200
curl -sI https://fepass.top/mon/khong-co/ | head -1                                           # 404
curl -s https://fepass.top/sitemap.xml | grep -c '<loc>'                                       # hàng trăm URL, không rỗng
curl -sI https://fepass.top/sw.js | grep -i cache-control                                      # no-cache
curl -sI https://fepass.top/robots.txt | head -1                                               # 200
pm2 status && pm2 logs fepass-web --lines 50 --nostream | grep -iE "error| 429 | 500 "         # không có lỗi mới
```

Rồi mở bằng tay: một trang môn, một bài học miễn phí khi chưa đăng nhập, đăng nhập, `www` chuyển về `fepass.top`. Duyệt sitemap một lượt: không có trang `/mon/` nào trả 5xx hoặc 429. Danh sách việc kiểm tay còn lại nằm ở cuối `docs/superpowers/plans/nextjs-checklist.md`.

## 7. Cloudflare: chỉ làm DNS (đám mây xám)

`fepass.top`, `www` và `api` để **DNS only**: người dùng đi thẳng tới VPS, vì đi qua proxy hay bị rớt gói lúc mở kết nối. `ufw` mở 22/80/443 cho mọi người. Đổi lại không có lớp chống DDoS và IP VPS là công khai. Không cần Purge cache.

**Bật proxy (đám mây cam) khi bị tấn công.** Làm đúng thứ tự, ngược lại là web sập:

1. Cloudflare → DNS: bật proxy cho cả ba tên, SSL **Full (strict)**. Đợi vài phút.
2. Trên VPS, nếu chưa cài: `sudo install -m 755 ~/app/deploy/update-cloudflare-ips.sh /usr/local/bin/ && sudo /usr/local/bin/update-cloudflare-ips.sh` (Nginx lấy đúng IP người dùng, `ufw` cho Cloudflare vào).
3. `sudo ufw delete allow 80/tcp; sudo ufw delete allow 443/tcp`. Giữ nguyên cổng 22.

**Tắt proxy:** mở cổng **trước** (`sudo ufw allow 80/tcp; sudo ufw allow 443/tcp`), kiểm tra bằng `curl --resolve fepass.top:443:<IP VPS> https://fepass.top/`, rồi mới chuyển sang đám mây xám.

Lưu ý: SSH luôn dùng IP gốc của VPS. Đừng bật *I'm Under Attack Mode* cho cả site: lời gọi API của frontend không vượt được trang kiểm tra.

## Vận hành

| Việc | Lệnh |
|---|---|
| Cập nhật phiên bản mới | `bash ~/app/deploy/deploy.sh` |
| Xem log | `pm2 logs fepass-api --lines 100` (web: `fepass-web`) |
| Trạng thái, RAM | `pm2 status`, `free -h`, `df -h` |
| Khởi động lại | `pm2 restart fepass-api` |
| Backup thủ công | `bash ~/app/deploy/backup-db.sh` (file ở `~/backups`, giữ 7 ngày) |
| Khôi phục | `gunzip < file.sql.gz \| mysql exam_practice` |

Trước khi deploy bản có Phân tích slide: `node -v` phải >= 22.13; sau `npm ci`, chạy `node -e "require('@napi-rs/canvas')"` trong `~/app/backend` (không báo lỗi là gói vẽ trang chạy được trên máy này). File `deploy/nginx-api.conf` không tự cập nhật: đổi nó thì copy tay lên `/etc/nginx/sites-available/fepass-api` rồi `sudo nginx -t && sudo systemctl reload nginx`.

Nên định kỳ tải thư mục `~/backups` về máy khác. Ảnh đề ở `~/storage` có thể lấy lại bằng cách crawl, nhưng backup cùng lúc cho chắc.

Cổng 8000 không mở ra ngoài (tường lửa chỉ cho 22/80/443); chỉ Nginx gọi vào được.

## Theo dõi truy vấn chậm

- App tự ghi cảnh báo `[db] truy vấn chậm ...` vào log PM2 khi một truy vấn quá 300ms (đổi bằng biến `SLOW_QUERY_MS`). Xem: `pm2 logs fepass-api --lines 200 | grep "\[db\]"`.
- Số kết nối tối đa của app tới MySQL mặc định 10 (đổi bằng `DB_POOL_SIZE`, hoặc đặt `connection_limit` trong `DATABASE_URL`).
- Máy mới do `setup-server.sh` dựng đã bật sẵn slow query log của MySQL (ngưỡng 0,5 giây, file `/var/log/mysql/slow.log`). Máy cũ bật tay một lần (cần root):
  `sudo mysql -e "SET GLOBAL slow_query_log=ON; SET GLOBAL long_query_time=0.5;"` rồi thêm ba dòng `slow_query_log`, `long_query_time`, `slow_query_log_file` vào `/etc/mysql/mysql.conf.d/99-lowmem.cnf` để giữ sau khi khởi động lại.
