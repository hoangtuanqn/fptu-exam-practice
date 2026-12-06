// Tính đếm ngược tới 0h ngày 25/12 (giờ máy người dùng) của năm hiện tại.

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** 0h 25/12 năm hiện tại; từ tháng 1 đến tháng 10 trả null (chưa tới mùa, tránh đếm cả năm) */
export function xmasTarget(now: Date): Date | null {
  return now.getMonth() >= 10 ? new Date(now.getFullYear(), 11, 25) : null;
}

/** Phần còn lại tới mốc; null khi đã tới hoặc qua mốc (hoặc không có mốc) */
export function countdownParts(now: Date): CountdownParts | null {
  const target = xmasTarget(now);
  if (!target) return null;
  const total = Math.floor((target.getTime() - now.getTime()) / 1000);
  if (total <= 0) return null;
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
