# Kho câu hỏi theo môn (thiết kế)

Ngày: 2026-12-01. Trạng thái: đã duyệt (2026-12-01). Phạm vi đợt này: máy local; đưa lên production là việc riêng, làm sau.

## Ý định

Đề thi bốc lại câu từ một kho, nên một câu xuất hiện ở nhiều đề. Hiện mỗi đề tự giữ ảnh, đáp án, chủ đề của từng câu: cùng một câu bị lưu nhiều lần, không biết nó nằm trong bao nhiêu đề, và đáp án giữa các bản có thể chọi nhau.

Mục tiêu: mỗi môn có một kho câu hỏi; mỗi câu lưu **một lần** (một ảnh, một đáp án, một chủ đề, một lời giải); đề thi chỉ **tham chiếu** tới câu trong kho.

**Luật vào kho** (chủ dự án chốt 2026-12-01): chỉ đề thi FE trắc nghiệm từ 20 câu. Các môn tiếng Anh đọc / viết / nghe (ENG, ENH, ENM, ENT, ENW), đề PE, quiz và đề dưới 20 câu không vào kho; câu đã nối trước đó được gỡ bằng `npm run bank -- release` (trả về ảnh, đáp án và chữ cái trong lịch sử của chính đề đó). Định nghĩa duy nhất: `backend/src/constants/question-bank.ts`.

Số đo trên dữ liệu local (so chữ trùng khít, nên là con số tối thiểu): khoảng 1/4 ảnh câu hỏi là bản lặp; nhiều môn lặp trên 50%; khoảng 180 câu trùng đang có đáp án khác nhau giữa các đề.

## Mục tiêu / không phải mục tiêu / phản mục tiêu

- Mục tiêu: biết mỗi câu có trong bao nhiêu đề; một ảnh cho mỗi câu; sửa đáp án một lần đúng ở mọi đề; không giải thích AI lại câu đã giải.
- Không phải mục tiêu: hiện số đề cho sinh viên; trang duyệt kho; sửa ảnh của một câu cho mọi đề từ giao diện; gộp câu giữa hai môn khác nhau; đề chỉ có tệp (PE); thay cách tính "câu hay ra" hiện có.
- Phản mục tiêu: **gộp nhầm hai câu khác nhau** (tệ hơn nhiều so với sót một câu trùng); làm sai lịch sử làm bài; làm mất lượt người dùng đã mua; để ảnh đề xem được mà không qua kiểm tra quyền.

## Ràng buộc

- Dữ liệu có lịch sử làm bài và lượt mua lời giải: migration chỉ thêm; mọi bước đổi dữ liệu có sao lưu và nhật ký để hoàn lại.
- Backend và frontend phát hành riêng: API chỉ thêm trường.
- Ảnh đề hiện được kiểm tra quyền theo đường dẫn thư mục đề; ảnh để ở chỗ khác phải được đưa vào cùng lớp kiểm tra.
- Database chỉ giữ ảnh, không giữ chữ của câu. Chữ (đề bài, phương án theo thứ tự, có hình hay không) do công cụ chuẩn hoá đề (ngoài repo) đọc ra và là đầu vào của việc dò trùng.

## Các hướng đã cân nhắc

- **A. Bảng kho riêng, chuyển dần ba giai đoạn (được chọn).** Đúng ý "đề chỉ tham chiếu"; mỗi giai đoạn kiểm tra được; quay lại được trước giai đoạn 3. Nhiều bước nhất.
- B. Không thêm bảng, các câu trùng mang chung một mã và đồng bộ đáp án sang nhau. Ít sửa nhất nhưng dữ liệu vẫn chép nhiều bản, sót một chỗ đồng bộ là lệch.
- C. Đổi một lần. Không có giai đoạn song song, khó quay lại khi lỗi.

## Thế nào là "cùng một câu"

Cùng môn, cùng đề bài, cùng số đáp án phải chọn, và **cùng đúng bộ phương án** (thứ tự A, B, C, D không tính). Khác phương án là hai câu.

Cách dò, theo thứ tự:

1. Trùng byte ảnh trong cùng môn: gộp ngay.
2. Trùng chữ sau khi chuẩn hoá nhẹ (chuẩn Unicode NFKC, bỏ khoảng trắng, thống nhất dấu nháy và gạch ngang; **giữ hoa thường, dấu câu, ký hiệu** vì câu code phân biệt chúng) và số lượng phương án bằng nhau: gộp.
3. Gần trùng (lệch vài ký tự, nghi do lỗi đọc): AI xem hai ảnh và trả lời "cùng / khác / không chắc". Chỉ gộp khi "cùng". **Luôn coi là khác** nếu lệch ở con số, từ phủ định (NOT, EXCEPT, không), toán tử hoặc dấu trong code.
4. Câu có hình, bảng, công thức: chữ trùng là chưa đủ, phải trùng cả phần hình (so ảnh; khác thì AI xem; không chắc thì để riêng).

Không gộp khi không ghép được một-một từng phương án (hai phương án giống hệt nhau, đọc thiếu chữ, đọc ra khác số phương án). Câu không đọc được chữ đứng một mình trong kho. Ảnh tài liệu tham khảo (`is_reference`) không vào kho. Đề chưa có mã môn không vào kho cho tới khi được gán môn.

**Ảnh giữ lại:** ưu tiên ảnh dựng lại từ chữ hơn ảnh cắt; rồi độ phân giải cao hơn; rồi đề mới hơn.

## Đáp án đúng của câu trong kho

So đáp án theo **nội dung phương án**, không theo chữ cái. Đáp án tạm (nguồn `DEFAULT`) và đề đang chờ AI không được tính.

| Trường hợp | Lấy |
|---|---|
| Các bản giống nhau | đáp án đó |
| Có đúng một đáp án sửa tay | đáp án sửa tay |
| Không ai sửa tay, có đa số rõ | đa số |
| Hoà, hoặc các đáp án sửa tay chọi nhau | AI giải |

Đáp án sửa tay bị đa số phản đối vẫn được chọn nhưng đánh dấu `NEEDS_REVIEW`; đáp án không đặt được lên ảnh đang giữ cũng vậy. Đáp án ghép nối, sắp xếp giữ nguyên thứ tự.

AI giải dựa trên tài liệu môn học (slide) ở công cụ làm đề, ngoài repo này. Môn không có tài liệu thì giải theo quy tắc "chốt đáp án an toàn nhất": loại phương án chắc chắn sai, chọn đáp án chuẩn giáo trình, không bỏ trống. Câu AI giải được đánh dấu `NEEDS_REVIEW` cho tới khi admin xác nhận.

## Dữ liệu

Bảng mới (migration chỉ thêm):

- `bank_questions`: mã, môn, đường dẫn ảnh, đáp án, nguồn đáp án, trạng thái (`OK` / `NEEDS_REVIEW`), chủ đề, dấu vân tay ảnh, khoá so chữ, đề bài và danh sách phương án theo thứ tự trên ảnh đang giữ.
- `exam_questions.bank_question_id` (cho phép trống, không cho xoá câu kho khi còn đề trỏ tới, có index).
- `bank_explanations`: một lời giải cho một câu kho.
- `bank_merge_log`: mỗi câu của đề được nối vào kho: ảnh cũ, đáp án cũ, bảng đổi chữ cái (cũ → mới), lý do gộp. Dùng để kiểm tra và hoàn lại.

"Câu này có trong bao nhiêu đề" = đếm số đề khác nhau trỏ tới cùng `bank_question_id`.

## Ba giai đoạn

### Giai đoạn 1: dựng kho, web chạy như cũ

- Migration thêm bảng và cột. Công cụ dò trùng chạy ngoài API: nhận tệp chữ của từng đề, xuất danh sách nhóm; một script trong `backend/scripts` ghi nhóm vào database. Cả hai có chạy thử (chỉ báo cáo) trước khi ghi.
- Ghi kho, nối `bank_question_id`, giải các câu mâu thuẫn. Chưa đổi ảnh, đáp án hay lịch sử của đề nào.
- Admin xem đề thấy "Câu này có trong N đề" (trường mới trong API admin).
- Đạt khi: mọi câu thuộc diện vào kho đều đã nối; không nhóm nào có phương án hoặc con số khác nhau; người xem ngẫu nhiên ít nhất 100 nhóm đã gộp, và toàn bộ nhóm gộp bằng AI có hình, không thấy gộp nhầm; chạy lại công cụ không đổi gì.

### Giai đoạn 2: đọc và ghi qua kho

**Quyền xem ảnh (làm trước tiên).** Ảnh kho nằm ở `bank/<MÔN>/`, tên đổi khi nội dung đổi. Đường dẫn này phải đi qua cùng lớp kiểm tra như ảnh đề: xem được khi trong kho của người đó có **ít nhất một đề** trỏ tới câu ấy, hoặc có chữ ký ngắn hạn hợp lệ, hoặc là admin. Có test cho người không có quyền.

**Chuyển đổi một lần** (dừng API, sao lưu, chạy lại công cụ dò trùng vì từ giai đoạn 1 tới lúc này đề và đáp án có thể đã đổi, chạy script, bật lại): đáp án trong kho được tính lại từ dữ liệu hiện tại (giữ các kết quả AI giải); chép ảnh được giữ vào `bank/`; lời giải của câu kho lấy từ bản có đáp án khớp và cùng thứ tự phương án, mới nhất, không có thì tạo lại khi người dùng mở; ở đề bị đổi thứ tự phương án, đổi chữ cái trong lịch sử làm bài, bài đang làm dở, phiếu chọn đáp án, bình luận tạo tự động từ phiếu chọn, và báo cáo đáp án đang chờ.

- Không chấm lại lịch sử: đúng/sai và điểm của bài đã nộp giữ nguyên.
- Bình luận người dùng tự viết giữ nguyên; không hiện ghi chú cho câu đã đổi thứ tự (bỏ ngày 2026-12-01 theo yêu cầu chủ dự án).
- Đạt khi: với mọi bài đã nộp, số câu đúng/sai trước và sau bằng nhau, và nội dung phương án người dùng đã chọn không đổi.

**Đọc:** câu đã nối thì hiện ảnh, đáp án, chủ đề của kho; câu chưa nối (tài liệu tham khảo, đề chưa có môn) lấy từ dòng của đề như cũ. Trong giai đoạn này dòng của đề là bản chép của kho (xem "Giữ đường lui") nên code đọc giữ nguyên; giai đoạn 3 mới chuyển sang đọc thẳng từ kho. Câu `NEEDS_REVIEW` giữ đáp án riêng của từng đề (đã đổi chữ cái) cho tới khi admin duyệt. Trạng thái đáp án của đề (`DEFAULT`, `PENDING`...) giữ nguyên. Hai số câu trong một đề được phép trỏ cùng một câu kho.

**Giữ đường lui:** trong giai đoạn này, mỗi lần ghi vào kho cũng chép ảnh, đáp án, chủ đề xuống các dòng đề liên quan (một chiều, trong cùng transaction, ở một chỗ duy nhất), nên quay về backend cũ vẫn thấy dữ liệu hiện tại.

**Ghi:**

| Việc | Hành vi |
|---|---|
| Admin sửa đáp án ở một đề | sửa câu kho, áp dụng mọi đề; màn hình báo "áp dụng cho N đề" trước khi lưu; lời giải cũ bị bỏ |
| Duyệt báo cáo đáp án | như trên; các báo cáo đang chờ cùng câu kho được đóng, không thưởng thêm lần nữa |
| AI giải lại cả đề | chỉ điền câu trống hoặc câu do AI trả lời mà không đề nào khác dùng; khác với đáp án sửa tay hoặc câu dùng chung thì ghi thành đề xuất `NEEDS_REVIEW`, không ghi đè |
| Gắn chủ đề | gắn ở câu kho; câu đã có chủ đề không gọi AI lại |
| Giải thích AI | đọc và lưu theo câu kho |
| Tải đề mới, thay ảnh | dò kho ngay (mục "Dò kho khi tải đề"); **không bao giờ ghi đè ảnh đang dùng chung** |
| Xoá đề | chỉ xoá dòng của đề; ảnh và câu kho giữ lại |
| Chép đề giữa hai máy (`sync:exams`, `push:exams`) | mang theo bảng kho và ảnh kho |

**Lượt đã mua** (đổi ngày 2026-12-01 theo yêu cầu chủ dự án): mua lời giải câu nào, hoặc mở khoá đề nào, thì chỉ xem được ở đúng đề đó; cùng câu gặp ở đề khác tính như câu chưa mua. Nội dung lời giải đã tạo được dùng lại giữa các đề (không gọi AI lần nữa).

### Dò kho khi tải đề (làm ngay sau giai đoạn 2)

Mục tiêu: tải đề mới thì câu đã có chỉ được trỏ tới, không lưu thêm ảnh. Phải có giai đoạn 2 trước, vì web đọc ảnh từ kho thì mới bỏ được ảnh vừa tải.

`bank_questions` thêm dấu nội dung ảnh (`image_md5`) và khoá chữ (`text_key`: môn, đề bài, số đáp án phải chọn, bộ phương án không kể thứ tự), cả hai có index và do backend tính ở một chỗ; câu đang có trong kho được điền lại một lần.

Lượt tải đề lưu xong như hiện nay rồi một việc chạy nền dò từng câu, mỗi lúc một đề, trúng ở bước nào thì dừng:

1. Trùng `image_md5` trong môn: nối.
2. AI (Haiku) đọc đề bài, phương án, số đáp án phải chọn, có hình hay không; tính khoá chữ. Trùng khoá và cả hai câu không có hình: nối, đổi chữ cái theo thứ tự phương án của câu kho.
3. Trùng khoá nhưng có hình, hoặc chữ gần giống (cùng quy tắc chống gộp nhầm ở trên; câu code không xét gần giống): AI so hai ảnh hai lượt, cả hai đều "cùng" mới nối.
4. Còn lại: câu kho mới.

- Việc tải đề không chờ và không hỏng vì dò kho. AI tắt, lỗi hay hết hạn mức thì câu đứng riêng trong kho và dò lại được sau bằng một nút hoặc lệnh.
- AI chạy sau công tắc riêng trong cấu hình AI, có thời hạn và trần token; ảnh trùng byte không tốn AI.
- Nối vào câu đã có: ảnh vừa tải chỉ xoá sau khi liên kết đã ghi. Đáp án của câu kho **không bị đề mới đổi**; câu kho chưa có đáp án thì nhận đáp án của đề; đáp án của đề khác đáp án kho thì đánh dấu `NEEDS_REVIEW`.
- Admin xem kết quả mỗi lượt tải: bao nhiêu câu đã có, bao nhiêu câu mới, bao nhiêu câu cần duyệt.
- Đạt khi: tải lại một đề đã có thì không câu kho nào mới; đề đảo thứ tự phương án nối đúng đáp án; đổi một con số thì thành câu mới; tắt AI thì tải đề vẫn chạy.

### Giai đoạn 3: dọn

Chỉ sau khi giai đoạn 2 chạy ổn: tạo câu kho riêng cho các dòng chưa nối (môn để trống nếu đề chưa có môn) để mọi dòng đều trỏ vào kho, bỏ việc chép xuống, bỏ cột ảnh, đáp án, chủ đề ở `exam_questions`, bỏ bảng lời giải cũ, xoá ảnh trùng. Migration phá huỷ, cần bạn duyệt riêng và sao lưu.

## Rủi ro

- Gộp nhầm: chặn bằng quy tắc "không chắc thì để riêng", kiểm mẫu, và `bank_merge_log` để tách lại.
- Chữ đọc sai làm sót câu trùng: chấp nhận; chạy dò lại được bất cứ lúc nào.
- Sửa nhầm đáp án giờ ảnh hưởng nhiều đề: cảnh báo số đề trước khi lưu, ghi lịch sử người sửa.
- Đổi chữ cái sai làm hỏng lịch sử: kiểm bất biến ở trên cho toàn bộ dữ liệu trước khi bật lại API.

## Quyết định tạm của tôi (bạn có thể đổi)

- Kho tách theo mã môn viết hoa; hai mã môn khác nhau không dùng chung câu.
- Bình luận, lượt thích, câu đã lưu, sổ câu sai vẫn theo từng đề; ảnh và đáp án hiển thị lấy từ kho.
- Công cụ dò trùng ngoài repo chỉ dùng để dựng kho lần đầu và dò lại hàng loạt.
- Câu kho không còn đề nào trỏ tới được giữ lại, dọn tay khi cần.

## Đã chốt với người dùng

- Lượt mua và mở khoá lời giải chỉ có hiệu lực ở đề đã mua.
- Đợt này chỉ admin thấy "câu này có trong N đề", chưa hiện cho sinh viên.
- Tải đề mới thì tự dò kho ngay (2026-12-01), không đợi chạy công cụ định kỳ.

## Do người xây quyết định

Tên cột, kiểu khoá so chữ, cách so phần hình, định dạng báo cáo chạy thử, và test.
