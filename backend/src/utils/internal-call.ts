const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Lời gọi từ máy chủ web chạy cùng máy, không qua proxy. `ip` phải là địa chỉ kết nối thật (socket), không phải req.ip.
 * Khách bên ngoài luôn đi qua Nginx, nơi luôn gắn X-Forwarded-For, nên chỉ cần header này có mặt (kể cả rỗng) là không tính.
 */
export const isInternalCall = (ip: string | undefined, forwardedFor: string | undefined, production: boolean): boolean =>
  production && forwardedFor === undefined && ip !== undefined && LOOPBACK.has(ip);
