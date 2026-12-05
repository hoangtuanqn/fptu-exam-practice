// PM2: API chạy một tiến trình duy nhất (hàng đợi crawl/AI và cron nằm trong tiến trình này nên không chạy cluster)
const fs = require("node:fs");
const path = require("node:path");

// Bản build standalone của web (Next). Chưa có thì không khai báo fepass-web, deploy backend vẫn như cũ.
const webDir = path.join(__dirname, "..", "release", "web");

const config = {
  apps: [
    {
      name: "fepass-api",
      script: "dist/index.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      node_args: "--max-old-space-size=600",
      max_memory_restart: "800M", // máy 2 GB (MySQL ~250 MB, hệ điều hành ~300 MB): tự khởi động lại nếu rò rỉ bộ nhớ
      kill_timeout: 8000, // chờ index.ts đóng kết nối DB êm trước khi buộc tắt
      env: { NODE_ENV: "production" },
      time: true,
    },
  ],
};

if (fs.existsSync(path.join(webDir, "server.js"))) {
  config.apps.push({
    name: "fepass-web",
    script: "server.js",
    cwd: webDir,
    instances: 1,
    exec_mode: "fork",
    max_memory_restart: "400M",
    // Chỉ nghe loopback (Nginx đứng trước); gọi API qua loopback, không đi vòng ra Internet
    env: { NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: "3000", API_INTERNAL_URL: "http://127.0.0.1:8000" },
    time: true,
  });
}

module.exports = config;
