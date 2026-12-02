// ─── Trợ lý AI — kho câu trả lời mẫu của bản demo ────────────────────────────
//
// Không gọi dịch vụ AI: khớp từ khoá (cả Việt / Nhật, không dấu) với các chủ đề dưới đây, trả lời theo ngôn ngữ
// đang chọn. Nội dung viết lại từ kho trợ lý của bản c-QMS cho đúng tính năng Phase 2 hiện tại.
// Bản triển khai: AI chạy local on-premise, đọc tài liệu hướng dẫn + dữ liệu của chính hệ thống.

export interface Topic {
  id: string;
  title: [string, string];
  question: [string, string];
  keywords: string[];
  answer: [string, string];
  link?: { to: string; label: [string, string] };
}

export const TOPICS: Topic[] = [
  {
    id: 'createSheet',
    title: ['Tạo phiếu kiểm tra', '検査票の作成'],
    question: ['Làm sao để tạo một phiếu kiểm tra?', '検査票はどう作成しますか？'],
    keywords: ['tạo phiếu', 'lập phiếu', 'phiếu mới', 'giao phiếu', 'tao phieu', '検査票作成', '作成', '新規'],
    answer: [
      'Vào **Phiếu kiểm tra** → nút **+ Tạo phiếu kiểm tra** (cạnh ô tìm kiếm):\n1. Chọn loại IQC / IPQC / OQC rồi chọn **mã hàng** — form đo lấy theo checksheet của mã đó.\n2. Nhập **số lô** và **số lượng lô**. Phiếu IQC tự gợi ý **số mẫu** theo bảng AQL của SMTV và lịch sử lô nhập.\n3. Phiếu IQC có thể nhập **file Excel số đo của NCC** (DIMENSION DATA) để so với số nội bộ đo.\n4. Chọn **người đo**: chọn chính mình → bắt đầu đo ngay; chọn Operator khác → phiếu ở trạng thái **Chờ đo** và hiện ở tab **Theo dõi phiếu** của người đó.',
      '**検査票** → **+ 検査票作成** (検索欄の横):\n1. IQC / IPQC / OQC を選び**品番**を選択 — 測定項目はその品番のチェックシートどおり。\n2. **ロット No.** と**数量**を入力。IQC は SMTV の AQL 表と受入履歴から**サンプル数**を自動提案。\n3. IQC は**仕入先の測定 Excel** (DIMENSION DATA) を取込み、社内測定と比較可能。\n4. **測定者**を選択：自分 → すぐ測定、他のオペレーター → **測定待ち**となり担当者の**検査票の追跡**に表示。',
    ],
    link: { to: '/p2/sheets', label: ['Mở Phiếu kiểm tra', '検査票を開く'] },
  },
  {
    id: 'measure',
    title: ['Đo từ dụng cụ & phán định', '測定器入力と判定'],
    question: ['Đo trực tiếp từ dụng cụ và phán định ○ △ ✕ thế nào?', '測定器からの直接入力と ○ △ ✕ 判定は？'],
    keywords: ['f9', 'dụng cụ', 'thiết bị', 'đo', 'phán định', 'tam giác', '80%', 'measure', '測定器', '判定', '機器'],
    answer: [
      'Ở màn đo, dụng cụ (thước kẹp U-Wave, panme, đồng hồ…) bấm gửi số là giá trị vào thẳng ô đang chọn, không qua Excel. Bản demo giả lập bằng **F9** (số trong spec) và **Shift + F9** (số NG).\nPhán định tự động theo quy tắc báo cáo nhập kho F01-Q-QC-PR-005:\n- **○** trong 80% dung sai\n- **△** ngoài 80% dung sai (ô cam)\n- **✕** ngoài dung sai (ô đỏ)\nChữ **D** ở góc ô = số từ thiết bị, **M** = nhập tay.',
      '測定画面では測定器 (U-Wave ノギス、マイクロメータ等) の送信値が Excel を介さず選択セルへ直接入力されます。デモでは **F9** (規格内) と **Shift + F9** (NG) で模擬。\n判定は受入報告書 F01-Q-QC-PR-005 のルールで自動:\n- **○** 公差の80%以内\n- **△** 80%超 (橙)\n- **✕** 公差外 (赤)\nセル右上 **D** = 機器、**M** = 手入力。',
    ],
    link: { to: '/p2/devices', label: ['Mở Thiết bị đo', '測定機器を開く'] },
  },
  {
    id: 'device',
    title: ['Thiết bị đo mất kết nối', '測定器の接続切れ'],
    question: ['Thiết bị đo mất kết nối thì làm gì?', '測定器が切断されたら？'],
    keywords: ['mất kết nối', 'ngắt', 'không nhận', 'lỗi thiết bị', 'u-wave', 'rs232', '切断', '接続', 'エラー'],
    answer: [
      '- Kiểm tra bộ thu **U-Wave**, cáp **RS232** hoặc **thư mục chia sẻ** của máy đo (CMM, Quick Vision…). Cách truyền số của từng dụng cụ xem ở màn **Thiết bị đo**.\n- Chưa khắc phục được thì **gõ tay** giá trị vào ô rồi Enter — phán định vẫn chạy ngay. Ô nhập tay được đánh dấu **M** để phân biệt.\n- Báo Leader nếu thiết bị lỗi kéo dài để đổi thiết bị dự phòng.',
      '- **U-Wave** 受信機、**RS232** ケーブル、測定機の**共有フォルダ** (CMM、Quick Vision 等) を確認。各機器の転送方式は**測定機器**画面で確認。\n- 復旧しない場合はセルへ**手入力**して Enter — 判定はすぐ実行。手入力セルは **M** で区別。\n- 長引く場合はリーダーへ連絡し予備機へ交換。',
    ],
    link: { to: '/p2/devices', label: ['Mở Thiết bị đo', '測定機器を開く'] },
  },
  {
    id: 'ncc',
    title: ['So số đo NCC với nội bộ', '仕入先値と社内測定の比較'],
    question: ['So số đo NCC với số nội bộ đo ở đâu?', '仕入先の測定値と社内測定はどこで比較？'],
    keywords: ['ncc', 'nhà cung cấp', 'coa', 'dimension data', 'so sánh', 'nội bộ', 'lệch', '仕入先', '比較', '社内'],
    answer: [
      '- **Một lô**: phiếu IQC đã nhập file NCC → dưới lưới đo có bảng **Số đo NCC ⇄ nội bộ đo** (n, trung bình, Cpk mỗi bên, lệch trung bình theo % dung sai; đỏ khi lệch > 10%). Dưới bảng là **biểu đồ theo mẫu**: NCC chấm cam, nội bộ ô vuông xanh.\n- **Nhiều lô**: màn **SPC** → khối **TB NCC ⇄ TB nội bộ theo lô** — ghép file NCC theo ngày sản xuất với lô nội bộ cùng ngày.\nGhép hạng mục theo **số vị trí trên bản vẽ**.',
      '- **1 ロット**: 仕入先ファイルを取込んだ IQC 検査票 → 測定表の下に**仕入先測定 ⇄ 社内測定**表 (n、平均、Cpk、公差に対する平均差。10%超は赤)。その下に**サンプル別グラフ** (仕入先 橙●、社内 青■)。\n- **複数ロット**: **SPC** 画面 → **仕入先平均 ⇄ 社内平均 (ロット別)** — 製造日で同日の社内ロットと照合。\n項目は**図面位置番号**で照合。',
    ],
    link: { to: '/p2/spc', label: ['Mở SPC', 'SPC を開く'] },
  },
  {
    id: 'approval',
    title: ['Đối sách NG/△ & phê duyệt', 'NG/△ 対策と承認'],
    question: ['Phiếu có NG thì duyệt thế nào?', 'NG がある検査票の承認は？'],
    keywords: ['duyệt', 'phê duyệt', 'đối sách', '4m', 'leader', 'manager', 'đo lại', '承認', '対策', '差し戻し'],
    answer: [
      'Luồng duyệt 2 bước: **Đo → Leader duyệt → Manager duyệt**.\n- Hạng mục **NG / △** phải có **đối sách** (nguyên nhân, biện pháp, file đính kèm) thì Leader mới phê duyệt được. Đối sách và tài liệu **4M** do Leader / Manager ghi ở nút **Đối sách & 4M** trên phiếu.\n- Leader / Manager có thể **Yêu cầu đo lại** kèm lý do — phiếu trả về người đo.\n- Manager duyệt xong, phiếu thành **một lô trong màn Dashboard** (IQC / OQC / IPQC, Wall).',
      '2 段階承認: **測定 → リーダー承認 → マネージャー承認**。\n- **NG / △** 項目は**対策** (原因・処置・添付) がないとリーダー承認不可。対策と **4M** 資料は検査票の**対策・4M**からリーダー / マネージャーが記入。\n- リーダー / マネージャーは理由付きで**再測定依頼**が可能。\n- マネージャー承認後、検査票は **Dashboard のロット**として反映 (IQC / OQC / IPQC、Wall)。',
    ],
    link: { to: '/p2/sheets?status=nocm', label: ['Phiếu NG/△ chưa đối sách', '対策未記入の検査票'] },
  },
  {
    id: 'shipment',
    title: ['Data xuất hàng (OQC)', '出荷データ (OQC)'],
    question: ['Xuất Data xuất hàng cho khách thế nào?', '出荷データはどう出力しますか？'],
    keywords: ['xuất hàng', 'data xuất hàng', 'oqc', 'brother', 'pdf', 'excel', 'gửi khách', '出荷', '出力', '顧客'],
    answer: [
      'Luồng OQC dùng **một file form** của khách ("Phiếu kiểm tra xuất hàng MCA 15TL (Brother)"):\n1. **Mã hàng** → mã MCA 15TL → **Checksheet form**: import form — hạng mục + ô ghi số.\n2. **Phiếu kiểm tra**: đo đúng các hạng mục của form.\n3. Trên phiếu OQC bấm **Data xuất hàng**: xem chính file form đã điền số đo + thông tin lô → **Xuất Excel** (đúng file của khách) hoặc **Xuất PDF**.',
      'OQC は顧客の**様式ファイル 1 つ** (「出荷検査 MCA 15TL (Brother)」) を使用:\n1. **品番** → MCA 15TL → **チェックシート様式**: 様式を取込 — 項目と記入セル。\n2. **検査票**: 様式の項目どおり測定。\n3. OQC 検査票の**出荷データ**: 測定値とロット情報を記入済みの様式を表示 → **Excel 出力** (顧客原本) または **PDF 出力**。',
    ],
    link: { to: '/p2/sheets?type=OQC', label: ['Mở phiếu OQC', 'OQC 検査票を開く'] },
  },
  {
    id: 'checksheet',
    title: ['Import checksheet Excel', 'チェックシート Excel の取込'],
    question: ['Làm sao import checksheet Excel của khách?', '顧客のチェックシート Excel はどう取込みますか？'],
    keywords: ['import', 'checksheet', 'file mẫu', 'ai đọc', 'mapping', 'ô excel', 'チェックシート', '取込', '様式'],
    answer: [
      'Vào **Mã hàng** → chọn mã → tab **Checksheet form** → **Import checksheet của khách (AI)** → chọn file .xlsx / .xlsm.\n- AI đọc **thông tin chung** (mã hàng, lô, ngày…) và **bảng hạng mục**: số vị trí, quy cách, dụng cụ, ô ghi số của mẫu 1 → mẫu cuối, chiều chạy dọc / ngang. Mỗi dòng có **độ tin cậy %** — kết quả là gợi ý, người dùng xác nhận trước khi dùng.\n- Bản demo nhận ra 2 mẫu thật: **báo cáo nhập kho IQC** và **phiếu xuất hàng Brother**.\n- Phiếu IQC: nút **Xuất Excel checksheet** trên màn đo ghi số vào đúng file mẫu.',
      '**品番** → 品番を選択 → **チェックシート様式** タブ → **顧客チェックシートを取込 (AI)** → .xlsx / .xlsm を選択。\n- AI が**ヘッダー** (品番・ロット・日付等) と**項目表** (位置番号・規格・測定具・サンプル 1〜最後の記入セル・縦/横方向) を読取り。各行に**信頼度 %** — 提案のため確認後に使用。\n- デモは実様式 2 種を認識: **IQC 受入報告書**、**Brother 出荷検査**。\n- IQC は測定画面の**チェックシート Excel 出力**で原本へ記入。',
    ],
    link: { to: '/p2/products', label: ['Mở Mã hàng', '品番を開く'] },
  },
  {
    id: 'sampling',
    title: ['Số mẫu & AQL (SMTV)', 'サンプル数と AQL (SMTV)'],
    question: ['Số mẫu cần đo được xác định thế nào?', 'サンプル数はどう決まりますか？'],
    keywords: ['aql', 'số mẫu', 'lấy mẫu', 'miễn kiểm', 'nới lỏng', 'kỹ', 'sampling', 'サンプル', '緩和', 'きつい'],
    answer: [
      'Phiếu IQC tự gợi ý số mẫu theo **bảng SMTV** (Đạt 0 · Trả 1):\n- Lô 2–35.000: kích thước **5 / 13 / 20** (Sơ bộ / Thông thường / Kỹ), ngoại quan 20 / 50 / 80. Lô lớn hơn: 13 / 32 / 50.\n- Mức kiểm theo **lưu đồ chuyển mức**: lô đầu khuôn mới Kỹ → 3 lô OK → Thông thường → 10 lô OK → Nới lỏng → 5 lô OK → đánh giá rủi ro → miễn kiểm. **1 lô NG → về Kỹ.**\nBảng và ngưỡng sửa ở màn **Quy tắc AQL** (Manager / Admin).',
      'IQC 検査票は **SMTV 表** (Ac0 · Re1) でサンプル数を提案:\n- ロット 2〜35,000: 寸法 **5 / 13 / 20** (緩和 / 通常 / きつい)、外観 20 / 50 / 80。それ以上: 13 / 32 / 50。\n- 検査水準は**切替フロー**: 新金型初ロットはきつい → 3 ロット合格 → 通常 → 10 ロット合格 → 緩和 → 5 ロット合格 → リスク評価 → 免除。**1 ロット NG → きつい。**\n表としきい値は **AQL ルール**画面で編集 (マネージャー / 管理者)。',
    ],
    link: { to: '/p2/aql', label: ['Mở Quy tắc AQL', 'AQL ルールを開く'] },
  },
  {
    id: 'specVsControl',
    title: ['USL/LSL khác UCL/LCL', 'USL/LSL と UCL/LCL の違い'],
    question: ['USL/LSL khác gì UCL/LCL?', 'USL/LSL と UCL/LCL の違いは？'],
    keywords: ['usl', 'lsl', 'ucl', 'lcl', 'giới hạn', 'dung sai', 'kiểm soát', '規格', '管理限界', '公差'],
    answer: [
      '- **USL / LSL**: giới hạn **dung sai** trên bản vẽ của khách — đo vượt là **NG**. Trả lời câu hỏi "sản phẩm có đạt không".\n- **UCL / LCL**: giới hạn **kiểm soát** tính từ chính dữ liệu đo (X̄̄ ± A2·R̄ hoặc A3·S̄). Trả lời câu hỏi "quá trình có ổn định không".\nTrên biểu đồ SPC: USL/LSL màu tím, UCL/LCL đỏ đứt, CL xanh.',
      '- **USL / LSL**: 顧客図面の**公差** — 超えると **NG**。「製品は合格か」。\n- **UCL / LCL**: 測定データから計算する**管理限界** (X̄̄ ± A2·R̄ または A3·S̄)。「工程は安定しているか」。\nSPC グラフ: USL/LSL 紫、UCL/LCL 赤破線、CL 緑。',
    ],
    link: { to: '/p2/spc', label: ['Mở SPC', 'SPC を開く'] },
  },
  {
    id: 'cpk',
    title: ['Cp / Cpk và mốc 1.33', 'Cp / Cpk と 1.33'],
    question: ['Cp và Cpk là gì? Vì sao cần 1.33?', 'Cp と Cpk とは？なぜ 1.33？'],
    keywords: ['cp', 'cpk', '1.33', 'năng lực', 'capability', '工程能力'],
    answer: [
      '- **Cp = (USL − LSL) / 6σ**: quá trình có đủ chụm so với dung sai không.\n- **Cpk = min(USL − X̄, X̄ − LSL) / 3σ**: tính thêm việc phân bố có nằm đúng tâm dung sai không.\nCp cao mà Cpk thấp → chỉ cần chỉnh máy về tâm; Cp thấp → phải cải tiến quá trình.\nThang: ≥ 1.67 rất tốt · ≥ **1.33 đạt** · 1.00–1.33 cần cải tiến · < 1.00 không đạt. Spec một phía chỉ tính Cpk theo phía có giới hạn.',
      '- **Cp = (USL − LSL) / 6σ**: 公差に対してばらつきが十分小さいか。\n- **Cpk = min(USL − X̄, X̄ − LSL) / 3σ**: 中心からの偏りも考慮。\nCp 高・Cpk 低 → 中心へ調整すればよい。Cp 低 → 工程改善が必要。\n基準: ≥1.67 優 · ≥**1.33 合格** · 1.00〜1.33 要改善 · <1.00 不可。片側規格は限界のある側のみで Cpk。',
    ],
    link: { to: '/p2/spc', label: ['Mở SPC', 'SPC を開く'] },
  },
  {
    id: 'spcAlert',
    title: ['Cảnh báo SPC', 'SPC 警告'],
    question: ['Đọc cảnh báo SPC trên Trang chủ thế nào?', 'ホームの SPC 警告の見方は？'],
    keywords: ['cảnh báo', 'xu hướng', 'trượt', '6 lô', '8 lô', 'alert', '警告', '傾向'],
    answer: [
      'Trang chủ quét 30 ngày gần nhất theo 3 quy tắc trên **trung bình từng lô**, chỉ giữ vi phạm kết thúc trong 7 ngày cuối:\n- **Ngoài giới hạn kiểm soát**: quá trình dao động bất thường.\n- **6 lô liên tục tăng / giảm**: máy đang trượt dần (mòn dao, nhiệt khuôn…).\n- **8 lô liên tiếp cùng một phía** đường tâm: tâm quá trình đã dịch.\nGiá trị: phát hiện trượt khi sản phẩm **vẫn còn trong dung sai**. Bấm cảnh báo để mở SPC của hạng mục.',
      'ホームは直近 30 日を**ロット平均**で 3 ルール判定し、最後の 7 日以内に終わった違反を表示:\n- **管理限界外**: 異常な変動。\n- **6 ロット連続上昇 / 下降**: 工具摩耗・金型温度などのドリフト。\n- **中心線の片側に 8 ロット連続**: 工程中心の移動。\n製品が**まだ公差内**のうちにドリフトを検知。警告をクリックで SPC を表示。',
    ],
    link: { to: '/p2', label: ['Mở Trang chủ', 'ホームを開く'] },
  },
];

export const FALLBACK: [string, string] = [
  'Mình chưa tìm thấy câu trả lời phù hợp trong kho kiến thức mẫu của bản demo. Bạn thử hỏi bằng từ khoá khác, hoặc chọn một chủ đề dưới đây.',
  'デモのサンプル知識に該当する回答が見つかりませんでした。別のキーワードで質問するか、下のトピックを選んでください。',
];

function normalize(t: string): string {
  return t.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
}

/** Từ khoá Latin ngắn (cp, aql, 4m…) phải khớp nguyên từ, tránh "cp" khớp "cpk". */
function hit(q: string, keyword: string): boolean {
  const k = normalize(keyword).trim();
  if (!k) return false;
  if (/^[a-z0-9.\-/%]{1,4}$/.test(k)) {
    const esc = k.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(q);
  }
  return q.includes(k);
}

export function answerOf(question: string): Topic | null {
  const q = normalize(question);
  let best: Topic | null = null;
  let score = 0;
  for (const t of TOPICS) {
    const s = t.keywords.reduce((sum, k) => (hit(q, k) ? sum + 1 + Math.min(k.length, 20) / 10 : sum), 0);
    if (s > score) {
      best = t;
      score = s;
    }
  }
  return best;
}
