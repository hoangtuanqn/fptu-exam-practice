// Một quy tắc cho "môn có trang /mon/<mã> được liên kết": sitemap và mục lục /kho-de/ cùng dùng, để hai nơi không lệch nhau
export const subjectsWithExams = <T extends { total: number }>(subjects: T[]): T[] => subjects.filter((s) => s.total > 0);
