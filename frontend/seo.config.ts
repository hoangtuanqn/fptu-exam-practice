// Tiêu đề và mô tả riêng cho từng trang (SEO + khi chia sẻ link). Dùng chung cho:
//  - trình duyệt (src/shared/seo/metadata.ts sinh metadata cho từng trang)
//  - lúc build (Next dựng sẵn HTML cho các trang công khai, để Facebook/Zalo/bot đọc được mà không cần chạy JS)
// Mỗi trang một mô tả khác nhau, vì bot coi các trang trùng mô tả là một trang.

import subjectList from "./seo.subjects.json";

export interface PageSeo {
  title: string; // ngắn gọn, khoảng 60 ký tự trở xuống
  description: string; // khoảng 150 ký tự trở xuống, khác nhau giữa các trang
  index?: boolean; // true = cho phép lên Google (mặc định: không)
}

// Trang công khai, cho phép lên Google. Khoá là đường dẫn.
export const PUBLIC_PAGES: Record<string, PageSeo> = {
  "/": {
    title: "Đề thi FE FPTU có đáp án, luyện đề online | FEPass",
    description: "Luyện đề thi FE FPTU online theo môn: đề có đáp án AI, giải thích từng câu, thi thử tính giờ, chấm điểm thang 10. Đăng ký miễn phí để làm thử.",
    index: true,
  },
  "/features": {
    title: "Luyện đề FE: đáp án AI, thi thử tính giờ",
    description: "Đáp án AI cho cả đề, giải thích từng câu, luyện tập và thi thử tính giờ, chấm điểm thang 10, tiện ích Chrome đồng bộ điểm FAP, gói Pro.",
    index: true,
  },
  "/kho-de": {
    title: "Ngân hàng đề thi FE FPTU theo môn, theo kỳ",
    description: "Kho đề thi FE FPTU theo môn và theo kỳ, có đáp án AI. Chọn đề để luyện tập hoặc thi thử tính giờ, chấm điểm thang 10. Đăng ký miễn phí.",
    index: true,
  },
  "/learn": {
    title: "Ôn thi FE FPTU theo bài học và đề thật",
    description: "Bí Kíp FE giúp ôn thi FE theo từng chương: đề hỏi gì học cái đó, học xong luyện đề ngay với câu hỏi thật. Học thử chương 1 miễn phí.",
    index: true,
  },
  "/pro": {
    title: "Gói Pro luyện thi FE FPTU, dùng trọn kỳ",
    description: "Trả một lần dùng cả kỳ: không giới hạn lượt lấy đề và giải thích AI khi luyện đề thi FE FPTU. Xem quyền lợi và nâng cấp gói Pro.",
    index: true,
  },
  "/flashcard": {
    title: "Flashcard ôn thi FE FPTU theo từng môn",
    description: "Flashcard ôn thi FE từng môn FPTU: xem lần lượt từng câu hỏi, bấm hiện đáp án để tự kiểm tra trước khi luyện đề. Chọn môn và ôn ngay.",
    index: true,
  },
  "/changelog": {
    title: "Có gì mới: lịch sử cập nhật web và tiện ích",
    description: "Danh sách tính năng mới, cải tiến và sửa lỗi theo từng phiên bản của Luyện thi FE FPTU và tiện ích Chrome, cập nhật liên tục.",
    index: true,
  },
  "/chinh-sach": {
    title: "Chính sách của FEPass",
    description: "Điều khoản sử dụng, chính sách bảo mật, quy định thanh toán và hoàn tiền của FEPass, nền tảng luyện thi FE FPTU. Đọc trước khi dùng dịch vụ.",
    index: true,
  },
  "/dieu-khoan": {
    title: "Điều khoản sử dụng",
    description: "Quy định khi tạo tài khoản và dùng FEPass: tài khoản, nội dung, credit, bản quyền và cách xử lý vi phạm. Áp dụng cho mọi thành viên.",
    index: true,
  },
  "/bao-mat": {
    title: "Chính sách bảo mật",
    description: "FEPass thu thập dữ liệu nào, dùng vào việc gì, chia sẻ với ai và bạn có những quyền gì với dữ liệu cá nhân của mình khi dùng nền tảng.",
    index: true,
  },
  "/thanh-toan-hoan-tien": {
    title: "Thanh toán và hoàn tiền",
    description: "Cách nạp credit, mua gói Pro, hạn dùng credit và các trường hợp được hoàn tiền tại FEPass. Xem chi tiết trước khi thanh toán.",
    index: true,
  },
  "/register": {
    title: "Đăng ký tài khoản, nhận credit miễn phí",
    description: "Tạo tài khoản Luyện thi FE FPTU bằng email, Google hoặc GitHub. Đăng ký lần đầu nhận ngay credit để lấy đề và làm thử không tốn phí.",
    index: true,
  },
  "/login": {
    title: "Đăng nhập Luyện thi FE FPTU",
    description: "Đăng nhập Luyện thi FE FPTU bằng email, Google hoặc GitHub để vào kho đề của bạn, xem lịch sử làm bài và số dư credit.",
    index: true,
  },
};

// Trang không cho lên Google (cần đăng nhập, riêng tư, hoặc không có nội dung). Khoá là đường dẫn.
export const PRIVATE_PAGES: Record<string, PageSeo> = {
  "/account/coursera": { title: "Đặt đơn Coursera", description: "Tìm khóa học, đặt đơn Coursera và theo dõi tiến độ xử lý tại FEPass." },
  "/admin/coursera": { title: "Quản trị: Coursera", description: "Quản lý danh mục khóa học và xử lý đơn Coursera của thành viên." },
  "/forgot-password": { title: "Quên mật khẩu", description: "Nhập email để nhận liên kết đặt lại mật khẩu tài khoản Luyện thi FE FPTU." },
  "/reset-password": { title: "Đặt lại mật khẩu", description: "Tạo mật khẩu mới cho tài khoản Luyện thi FE FPTU của bạn." },
  "/fetch": { title: "Kho đề", description: "Chọn môn và mở đề để luyện." },
  "/verify-email": { title: "Xác minh email", description: "Xác minh địa chỉ email để mở khoá đầy đủ tính năng tài khoản." },
  "/unsubscribe": { title: "Huỷ nhận thư gợi ý", description: "Dừng nhận thư gợi ý ôn tập và ưu đãi. Thư về tài khoản và giao dịch vẫn được gửi." },
  "/auth/github/callback": { title: "Đăng nhập bằng GitHub", description: "Đang hoàn tất đăng nhập bằng tài khoản GitHub của bạn." },

  "/account": { title: "Tổng quan tài khoản", description: "Số dư credit, đề đã lấy, lần làm bài gần đây và các lối tắt trong tài khoản của bạn." },
  "/account/exams": { title: "Kho đề", description: "Đề bạn đã lấy và toàn bộ đề FE của từng môn. Bấm vào một đề để luyện tập hoặc thi thử." },
  "/account/catalog": { title: "Kho đề", description: "Chuyển sang Kho đề, tab Theo môn." },
  "/account/frequent": { title: "Câu hay ra", description: "Những câu lặp lại ở nhiều đề của cùng một môn, ôn trước để đạt hiệu quả cao nhất." },
  "/account/materials": { title: "Phân tích slide", description: "Tải slide PDF của môn học, AI tóm tắt từng chương và cho biết chương đó xuất hiện trong bao nhiêu đề." },
  "/account/chapters": { title: "Bộ đề theo chương", description: "Chọn môn và chương, chỉ luyện các câu thuộc chương bạn đang muốn ôn." },
  "/account/review": { title: "Sổ câu sai", description: "Các câu bạn từng làm sai, tự nhắc ôn lại đúng lúc để nhớ lâu." },
  "/account/review/practice": { title: "Ôn câu sai", description: "Ôn lần lượt các câu đến hạn trong sổ câu sai của bạn." },
  "/account/saved": { title: "Câu đã lưu", description: "Những câu bạn đã lưu để xem lại ảnh đề, đáp án và mở lại đề." },
  "/account/contribute": { title: "Đóng góp đề thi", description: "Gửi ảnh đề thi của môn bạn vừa thi, miễn phí và không cần đáp án." },
  "/account/reports": { title: "Báo cáo đáp án", description: "Theo dõi các báo cáo đáp án sai bạn đã gửi và trạng thái xử lý." },
  "/account/nhan-luot": { title: "Nhận lượt giải thích", description: "Nhận lượt giải thích AI miễn phí sau khi vượt link." },
  "/account/grades": { title: "Điểm FAP", description: "Điểm trung bình từng kỳ, lịch thi và điểm cần đạt ở bài thi cuối kỳ để qua từng môn, lấy từ FAP khi bạn bật đồng bộ." },
  "/account/attempts": { title: "Lịch sử làm bài", description: "Xem lại các lần luyện tập, thi thử cùng điểm số từng lần." },
  "/account/deposit": { title: "Nạp credit", description: "Chuyển khoản qua mã QR để nạp credit, credit được cộng tự động." },
  "/account/referral": { title: "Giới thiệu bạn bè", description: "Mời bạn bè bằng mã giới thiệu, cả hai cùng nhận thưởng credit." },
  "/account/giftcode": { title: "Nhập giftcode", description: "Nhập mã quà tặng để nhận thêm credit vào tài khoản." },
  "/account/transactions": { title: "Lịch sử giao dịch", description: "Toàn bộ biến động credit: nạp, thưởng, mua đề và hoàn tiền." },
  "/account/profile": { title: "Hồ sơ cá nhân", description: "Đổi ảnh đại diện, tên hiển thị, mật khẩu và kết nối đăng nhập." },
  "/account/badges": { title: "Huy hiệu", description: "Huy hiệu bạn đã đạt khi luyện đề, ôn tập và đóng góp, kèm tiến độ lên bậc tiếp theo." },
  "/account/notifications": { title: "Thông báo", description: "Các thông báo gửi tới tài khoản của bạn." },

  "/admin": { title: "Quản trị: tổng quan", description: "Số liệu tổng quan hệ thống dành cho quản trị viên." },
  "/admin/users": { title: "Quản trị: thành viên", description: "Danh sách và quản lý thành viên." },
  "/admin/online": { title: "Quản trị: đang online", description: "Người dùng đang online và trang họ đang xem." },
  "/admin/referrals": { title: "Quản trị: giới thiệu", description: "Theo dõi lượt giới thiệu và thưởng." },
  "/admin/account-settings": { title: "Quản trị: cấu hình đăng ký", description: "Thiết lập tặng credit và quy tắc đăng ký." },
  "/admin/promotions": { title: "Quản trị: ưu đãi và khuyến mãi", description: "Cấu hình mốc thưởng nạp tiền và ưu đãi." },
  "/admin/season": { title: "Quản trị: giao diện mùa", description: "Bật hoặc tắt giao diện Giáng sinh cho toàn website." },
  "/admin/wallet": { title: "Quản trị: biến động số dư", description: "Lịch sử cộng trừ credit của toàn bộ thành viên." },
  "/admin/crawl-jobs": { title: "Quản trị: lịch sử lấy đề", description: "Phí mở đề, các lượt lấy đề trước đây và trạng thái từng lượt." },
  "/admin/attempts": { title: "Quản trị: lịch sử làm bài", description: "Các lượt làm bài của thành viên." },
  "/admin/purchases": { title: "Quản trị: lịch sử mua", description: "Các lượt mua đề và mua gói." },
  "/admin/deposits": { title: "Quản trị: lệnh nạp tiền", description: "Danh sách lệnh nạp và trạng thái đối soát." },
  "/admin/bank-transactions": { title: "Quản trị: giao dịch ngân hàng", description: "Giao dịch ngân hàng nhận từ SePay." },
  "/admin/gift-codes": { title: "Quản trị: giftcode", description: "Tạo và quản lý mã quà tặng." },
  "/admin/sepay": { title: "Quản trị: cấu hình SePay", description: "Thiết lập kết nối cổng thanh toán SePay." },
  "/admin/exams": { title: "Quản trị: đề thi", description: "Quản lý kho đề thi và chỉnh sửa câu hỏi." },
  "/admin/exam-upload": { title: "Quản trị: tải đề lên", description: "Tạo đề mới từ thư mục ảnh và đáp án." },
  "/admin/exam-gaps": { title: "Quản trị: đề cần bổ sung", description: "Đề còn thiếu ảnh hoặc đáp án và bài chưa có đề." },
  "/admin/reports": { title: "Quản trị: báo cáo đáp án", description: "Xử lý báo cáo đáp án sai từ người dùng." },
  "/admin/contributions": { title: "Quản trị: đề đóng góp", description: "Xem và duyệt ảnh đề thi thành viên gửi lên." },
  "/admin/exam-comments": { title: "Quản trị: bình luận đề", description: "Duyệt bình luận bị giữ lại hoặc bị báo cáo." },
  "/admin/explanation-feedback": { title: "Quản trị: đánh giá lời giải AI", description: "Xem đánh giá hữu ích hoặc chưa tốt của người dùng về lời giải AI." },
  "/admin/notifications": { title: "Quản trị: thông báo", description: "Hành vi của người dùng và các việc admin cần nắm." },
  "/admin/subjects": { title: "Quản trị: quản lý môn học", description: "Xem và chỉnh kỳ, chương, syllabus của từng môn." },
  "/admin/link-rewards": { title: "Quản trị: vượt link", description: "Cấu hình và số liệu vượt link nhận lượt giải thích miễn phí." },
  "/admin/ai": { title: "Quản trị: AI giải đáp án", description: "Thiết lập mô hình AI giải đáp án và giải thích." },
  "/admin/funnel": { title: "Quản trị: phễu người dùng", description: "Người đăng ký đi được tới đâu: lấy đề, nộp bài, nạp tiền, mua Pro." },
  "/admin/quality": { title: "Quản trị: chất lượng đề", description: "Câu nhiều người sai và đáp án có thể sai theo bài làm thực tế." },
  "/admin/badges": { title: "Quản trị: huy hiệu", description: "Số người đạt từng huy hiệu và từng bậc." },
  "/admin/chatbot": { title: "Quản trị: chatbot hỗ trợ", description: "Cấu hình trợ lý Cóc Pass." },
  "/admin/marketing": { title: "Quản trị: email marketing", description: "Bật tắt các chiến dịch thư gợi ý và gửi thư mẫu." },
  "/admin/system-notices": { title: "Quản trị: gửi thông báo", description: "Gửi thông báo hệ thống tới mọi người dùng." },
};

// Trang có tham số trên đường dẫn (khớp theo mẫu)
export const PATTERN_PAGES: { test: RegExp; seo: PageSeo }[] = [
  { test: /^\/exam\/[^/]+$/, seo: { title: "Làm đề thi FE", description: "Làm đề thi FE với đáp án, giải thích AI và chấm điểm thang 10." } },
  { test: /^\/exam\/[^/]+\/preview$/, seo: { title: "Xem trước đề thi", description: "Xem các trang và tệp đính kèm của đề, rồi chọn luyện đề hoặc thi thử." } },
  { test: /^\/exam\/[^/]+\/trial$/, seo: { title: "Đề đang khoá", description: "Mở khoá đề này hoặc nâng cấp Pro để xem và làm bài." } },
  { test: /^\/exam\/[^/]+\/view$/, seo: { title: "Xem đề thi FE", description: "Xem cả đề thi FE kèm đáp án và chủ đề từng câu, lưu câu để xem lại." } },
  { test: /^\/flashcard\/[^/]+$/, seo: { title: "Flashcard theo môn", description: "Xem lần lượt từng câu hỏi của môn, bấm hiện đáp án để tự kiểm tra, phím mũi tên để chuyển câu." } },
  { test: /^\/learn\/lessons\/[^/]+\/chapter-practice$/, seo: { title: "Luyện đề cả chương", description: "Luyện mọi câu của các phần trong một chương." } },
  { test: /^\/learn\/lessons\/[^/]+\/practice$/, seo: { title: "Luyện đề theo phần", description: "Luyện mọi câu của một phần bài học, xem đề nào đã ra câu đó." } },
  { test: /^\/learn\/lessons\/[^/]+$/, seo: { title: "Bài học Bí Kíp FE", description: "Đọc bài rồi luyện đúng các câu của phần đó." } },
  { test: /^\/learn\/[^/]+$/, seo: { title: "Bí Kíp FE: học theo bài rồi làm đề", description: "Bài học theo chương, dạy đúng kiến thức đề FE hỏi, đọc xong luyện ngay." } },
  { test: /^\/deposit\/[^/]+$/, seo: { title: "Thanh toán nạp credit", description: "Quét mã QR để chuyển khoản cho lệnh nạp credit này." } },
  { test: /^\/account\/attempts\/[^/]+$/, seo: { title: "Chi tiết lần làm bài", description: "Xem lại từng câu, đáp án đã chọn và điểm của lần làm bài này." } },
  { test: /^\/attempts\/[^/]+\/review$/, seo: { title: "Xem lại bài đã làm", description: "Xem lại đề cùng đáp án bạn đã chọn trong lần làm bài này." } },
  { test: /^\/account\/materials\/[^/]+$/, seo: { title: "Kết quả phân tích slide", description: "Tóm tắt từng chương từ slide của bạn, kèm ý chính và số đề có chương đó." } },
  { test: /^\/account\/deposit\/[^/]+$/, seo: { title: "Chi tiết lệnh nạp", description: "Theo dõi trạng thái và mã QR của lệnh nạp credit." } },
  { test: /^\/admin\/users\/[^/]+$/, seo: { title: "Quản trị: chi tiết thành viên", description: "Thông tin, ví và hoạt động của một thành viên." } },
  { test: /^\/admin\/exams\/[^/]+$/, seo: { title: "Quản trị: sửa đề thi", description: "Chỉnh sửa câu hỏi và đáp án của một đề thi." } },
];

export const NOT_FOUND_SEO: PageSeo = { title: "Không tìm thấy trang", description: "Địa chỉ này không tồn tại hoặc đã được chuyển đi. Quay về trang chủ để tiếp tục luyện đề." };

// Trang SEO của từng môn: /mon/<mã môn viết thường>. Danh sách lấy từ seo.subjects.json (npm run export:subjects ở backend).
export const SUBJECTS: { code: string; name: string }[] = subjectList;
const subjectByPath = new Map(SUBJECTS.map((s) => [`/mon/${s.code.toLowerCase()}`, s]));

export const subjectPath = (code: string) => `/mon/${code.toLowerCase()}`;

// Giới hạn hiển thị trên Google: tiêu đề kèm hậu tố " | FEPass" khoảng 60 ký tự, mô tả khoảng 160 ký tự
const TITLE_MAX = 60 - 9; // 9 = độ dài hậu tố " | FEPass"
const DESC_MAX = 160;

/** Cắt chuỗi dài hơn `max` ở ranh giới từ và thêm "…", để tên môn dài không làm tiêu đề/mô tả bị Google cắt giữa chừng */
export function fit(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, Math.max(1, max - 1));
  const word = cut.replace(/\s+\S*$/, "").replace(/[\s,:;(\-–&]+$/, "");
  return word.replace(/\s+(và|and|of|the|for|to|in|với|của)$/i, "") + "…"; // không kết thúc bằng từ nối
}

// Mỗi môn một tiêu đề và mô tả riêng (có mã môn và tên môn), nên không trùng nhau giữa 300+ trang
export function subjectSeo(s: { code: string; name: string }): PageSeo {
  const head = `Đề thi FE ${s.code} có đáp án: `;
  const body = (name: string) => `Đề thi FE ${s.code} (${name}) có đáp án AI, giải thích từng câu. Luyện đề ${s.code} online, thi thử tính giờ, xem câu hay ra, chấm điểm thang 10.`;
  const nameRoom = DESC_MAX - body("").length;
  return {
    title: head + fit(s.name, TITLE_MAX - head.length),
    description: body(fit(s.name, nameRoom)),
    index: true,
  };
}

// Trang bài học của từng môn: /learn/<mã môn>. Mã không có trong danh sách môn thì giữ mô tả chung, không lên Google.
const subjectByCode = new Map(SUBJECTS.map((s) => [s.code.toLowerCase(), s]));

export function learnSeo(s: { code: string; name: string }): PageSeo {
  const head = `Bí Kíp FE ${s.code}: `;
  const body = (name: string) => `Ôn thi FE ${s.code} (${name}) theo bài học soạn từ đề thi FE FPTU: đề hỏi gì học cái đó, rồi luyện ngay với câu hỏi thật. Học thử miễn phí.`;
  const nameRoom = DESC_MAX - body("").length;
  return {
    title: head + fit(s.name, TITLE_MAX - head.length),
    description: body(fit(s.name, nameRoom)),
    index: true,
  };
}

export function seoFor(pathname: string): PageSeo {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const subject = subjectByPath.get(path.toLowerCase());
  if (subject) return subjectSeo(subject);
  const learn = subjectByCode.get(/^\/learn\/([^/]+)$/.exec(path)?.[1]?.toLowerCase() ?? "");
  if (learn) return learnSeo(learn);
  return PUBLIC_PAGES[path] ?? PRIVATE_PAGES[path] ?? PATTERN_PAGES.find((p) => p.test.test(path))?.seo ?? NOT_FOUND_SEO;
}

export const TITLE_SUFFIX = " | FEPass";

// Tiêu đề hiển thị trên tab và kết quả tìm kiếm: trang chủ giữ nguyên, các trang khác thêm hậu tố thương hiệu
export function fullTitle(pathname: string, seo: PageSeo): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === "/" ? seo.title : seo.title + TITLE_SUFFIX;
}
