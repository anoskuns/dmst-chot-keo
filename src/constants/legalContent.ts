export const LEGAL_OPERATOR_NAME = 'Đội ngũ phát triển Chốt Kèo';
export const LEGAL_CONTACT_EMAIL = 'support@chotkeo.app';
export const LEGAL_EFFECTIVE_DATE = '09/12/2026';

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  subtitle: string;
  effectiveDate: string;
  sections: LegalSection[];
}

export const PRIVACY_POLICY_DOC: LegalDocument = {
  title: 'Chính sách quyền riêng tư',
  subtitle:
    'Cam kết minh bạch về cách Chốt Kèo thu thập, bảo vệ và xử lý dữ liệu cá nhân của bạn theo tinh thần Nghị định 13/2023/NĐ-CP.',
  effectiveDate: LEGAL_EFFECTIVE_DATE,
  sections: [
    {
      title: '1. Phạm vi áp dụng & Đơn vị vận hành',
      paragraphs: [
        `Chính sách này áp dụng cho toàn bộ người dùng truy cập và sử dụng ứng dụng web Chốt Kèo (bao gồm chế độ Nhóm, chế độ Cá nhân và Hồ sơ cá nhân) do ${LEGAL_OPERATOR_NAME} vận hành.`,
        'Khi đăng ký tài khoản, tham gia phòng nhóm hoặc sử dụng các tính năng trên nền tảng, bạn xác nhận đã đọc và hiểu cách dữ liệu của mình được xử lý theo chính sách này.',
      ],
    },
    {
      title: '2. Dữ liệu chúng tôi thu thập',
      bullets: [
        'Thông tin tài khoản: tên hiển thị, địa chỉ email, ảnh đại diện (nếu có), mã định danh người dùng (UID) và phương thức đăng nhập (Google OAuth hoặc Email/Mật khẩu) thông qua Firebase Authentication.',
        'Dữ liệu tham gia phòng nhóm: biệt danh trong phòng, trạng thái trực tuyến, khung giờ rảnh đã chọn, lượt bình chọn địa điểm (thích/bỏ qua), mức ngân sách riêng tư và nội dung bạn tự đóng góp trong Trip Planner (lịch trình, hành lý, chia chi phí, công việc).',
        'Dữ liệu cá nhân hóa: danh sách chuyến đi đã tham gia, lịch sử phòng và các địa điểm/kèo bạn lưu vào mục Yêu thích.',
        'Dữ liệu kỹ thuật & thống kê ẩn danh: sự kiện xem/thích/mở bản đồ địa điểm được ghi nhận ẩn danh theo mã phiên trình duyệt ngẫu nhiên (không gắn email hay danh tính thật) nhằm cải thiện chất lượng gợi ý địa điểm.',
        'Bộ nhớ trình duyệt (sessionStorage): lưu tạm bản nháp phòng Demo và trạng thái điều hướng khi đăng nhập để khôi phục phiên mượt mà; không lưu mật khẩu hay mã bí mật.',
      ],
    },
    {
      title: '3. Cam kết bảo vệ “Ngân sách riêng tư”',
      paragraphs: [
        'Ngân sách tối đa cá nhân bạn nhập trong phòng nhóm chỉ được dùng để thuật toán tính khoảng chi chung phù hợp cho cả nhóm và gợi ý địa điểm tương thích.',
        'Giao diện Chốt Kèo tuyệt đối không hiển thị con số ngân sách riêng đi kèm tên hoặc biệt danh của bạn cho bất kỳ thành viên nào khác trong phòng.',
      ],
    },
    {
      title: '4. Mục đích sử dụng & Hạ tầng lưu trữ',
      bullets: [
        'Cung cấp tính năng tạo phòng, đồng bộ realtime giữa các thành viên, tính giao điểm lịch rảnh, chốt địa điểm và lập kế hoạch chuyến đi.',
        'Hồ sơ cá nhân và phòng nhóm realtime được lưu trữ trên hạ tầng Google Firebase (Firebase Authentication & Cloud Firestore).',
        'Danh mục địa điểm công khai, hình ảnh/video review và số liệu thống kê ẩn danh được quản lý trên hạ tầng Supabase.',
        'Chúng tôi không bán, cho thuê hoặc chia sẻ thông tin cá nhân của bạn cho bên thứ ba phục vụ mục đích quảng cáo thương mại.',
      ],
    },
    {
      title: '5. Biện pháp bảo vệ dữ liệu',
      bullets: [
        'Áp dụng cơ chế từ chối mặc định (Default-Deny) ở tầng bảo mật cơ sở dữ liệu: tài liệu hồ sơ cá nhân (/users/{uid}, lịch sử chuyến đi, mục yêu thích) chỉ chủ tài khoản mới có quyền đọc và chỉnh sửa.',
        'Trong phòng nhóm thật, mỗi thành viên chỉ được tạo/cập nhật đúng bản ghi mang mã định danh của chính mình; chỉ chủ phòng mới có quyền khóa phòng và xác nhận chốt kèo.',
        'Mã phòng được sinh ngẫu nhiên độ dài cao để hạn chế dò quét trái phép; mọi đường dẫn ngoài và nội dung hiển thị đều được kiểm lọc an toàn.',
      ],
    },
    {
      title: '6. Thời gian lưu trữ & Quyền của bạn',
      paragraphs: [
        'Dữ liệu tài khoản và lịch sử chuyến đi được lưu giữ trong suốt thời gian bạn duy trì tài khoản để phục vụ tra cứu lại. Đối với phiên trải nghiệm phòng Demo, dữ liệu chỉ lưu cục bộ trên trình duyệt của bạn.',
      ],
      bullets: [
        'Quyền truy cập & chỉnh sửa: bạn có thể cập nhật tên hiển thị, ảnh đại diện, giới thiệu bản thân hoặc đổi mật khẩu trực tiếp trong mục Hồ sơ.',
        'Quyền rút lại đồng ý & yêu cầu xóa dữ liệu: bạn có thể gửi yêu cầu trích xuất dữ liệu hoặc xóa vĩnh viễn tài khoản cùng toàn bộ lịch sử cá nhân bất kỳ lúc nào qua email liên hệ bên dưới; chúng tôi sẽ xử lý trong vòng 07 ngày làm việc.',
      ],
    },
    {
      title: '7. Cập nhật chính sách & Liên hệ',
      paragraphs: [
        'Chính sách quyền riêng tư có thể được cập nhật định kỳ để phù hợp với tính năng mới hoặc yêu cầu pháp lý. Ngày cập nhật gần nhất luôn được hiển thị rõ ở đầu tài liệu.',
        `Mọi thắc mắc hoặc yêu cầu liên quan đến quyền riêng tư và dữ liệu cá nhân, vui lòng liên hệ ${LEGAL_OPERATOR_NAME} qua email ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
  ],
};

export const TERMS_OF_SERVICE_DOC: LegalDocument = {
  title: 'Điều khoản sử dụng',
  subtitle:
    'Các quy định cơ bản khi sử dụng nền tảng lập kèo nhóm, bình chọn địa điểm và lập lịch trình trên Chốt Kèo.',
  effectiveDate: LEGAL_EFFECTIVE_DATE,
  sections: [
    {
      title: '1. Giới thiệu & Chấp nhận điều khoản',
      paragraphs: [
        `Chốt Kèo là ứng dụng web do ${LEGAL_OPERATOR_NAME} phát triển nhằm hỗ trợ nhóm bạn và cá nhân chọn giờ rảnh, thống nhất ngân sách chung, bình chọn địa điểm đi chơi và lập kế hoạch chuyến đi.`,
        'Bằng việc truy cập hoặc tạo tài khoản trên Chốt Kèo, bạn đồng ý tuân thủ các điều khoản dưới đây. Chốt Kèo chỉ đóng vai trò công cụ hỗ trợ lên kế hoạch, không phải đơn vị đặt bàn, đặt phòng, bán vé hay trung gian thu hộ thanh toán.',
      ],
    },
    {
      title: '2. Tài khoản & Trách nhiệm bảo mật',
      bullets: [
        'Để tạo phòng nhóm realtime, lưu lịch sử chuyến đi và danh sách yêu thích, bạn cần đăng nhập bằng Google hoặc tài khoản Email/Mật khẩu hợp lệ.',
        'Bạn có trách nhiệm bảo mật thông tin đăng nhập của mình và chỉ chia sẻ mã phòng / đường dẫn mời (/room/...) cho những người bạn thực sự muốn mời tham gia.',
        'Bạn cam kết cung cấp thông tin biệt danh và nội dung hiển thị lành mạnh, không mạo danh cá nhân hay tổ chức khác.',
      ],
    },
    {
      title: '3. Quyền hạn trong Phòng nhóm & Trip Planner',
      bullets: [
        'Chủ phòng (người tạo phòng) có quyền khởi động vòng bình chọn, khóa/mở khóa phòng, xác nhận phương án chốt kèo cuối cùng và chốt lịch trình tổng hợp.',
        'Thành viên tham gia có quyền đóng góp giờ rảnh, ngân sách riêng tư, bình chọn địa điểm và cùng cập nhật các hạng mục trong Trip Planner khi phòng đang mở.',
        'Mọi khoản chi tiêu ghi nhận trong mục Chia tiền (Expenses) chỉ mang tính ghi chú và tính toán tham khảo giữa các thành viên; Chốt Kèo không xử lý giao dịch tiền thật.',
      ],
    },
    {
      title: '4. Thông tin địa điểm & Liên kết bên thứ ba',
      paragraphs: [
        'Tên quán, địa chỉ, mức giá dự kiến, hình ảnh, liên kết Google Maps và video review (bao gồm video nhúng từ TikTok) trên Chốt Kèo được tổng hợp nhằm mục đích tham khảo.',
        'Giá cả, giờ mở cửa hoặc tình trạng hoạt động thực tế của địa điểm có thể thay đổi bất cứ lúc nào. Bạn nên kiểm tra lại trực tiếp với địa điểm trước khi di chuyển. Chốt Kèo không chịu trách nhiệm đối với nội dung, chính sách hoặc dịch vụ trên các trang web bên thứ ba.',
      ],
    },
    {
      title: '5. Hành vi bị nghiêm cấm',
      bullets: [
        'Sử dụng công cụ tự động để dò mã phòng, gửi yêu cầu hàng loạt (spam), làm sai lệch số liệu thống kê hoặc gây quá tải hệ thống.',
        'Cố tình vượt qua cơ chế phân quyền, can thiệp trái phép vào dữ liệu của phòng hoặc tài khoản người dùng khác.',
        'Đăng tải nội dung vi phạm pháp luật Việt Nam, xúc phạm danh dự, chứa mã độc hoặc liên kết lừa đảo trong tên phòng, ghi chú lịch trình hay hồ sơ.',
      ],
    },
    {
      title: '6. Quyền sở hữu trí tuệ',
      paragraphs: [
        `Toàn bộ giao diện, mã nguồn, logo, nhận diện thương hiệu và tài nguyên thiết kế của Chốt Kèo thuộc quyền quản lý của ${LEGAL_OPERATOR_NAME} (trừ các hình ảnh, video hoặc liên kết thuộc quyền sở hữu của bên thứ ba được trích dẫn hợp lệ). Bạn không được sao chép, phân phối lại vì mục đích thương mại khi chưa có sự đồng ý bằng văn bản.`,
      ],
    },
    {
      title: '7. Giới hạn trách nhiệm & Thay đổi dịch vụ',
      paragraphs: [
        'Ứng dụng hiện được cung cấp theo hiện trạng (“as-is”) và liên tục được hoàn thiện. Chúng tôi nỗ lực duy trì hệ thống ổn định nhưng không đảm bảo dịch vụ không bao giờ gián đoạn do sự cố mạng, bảo trì hạ tầng (Firebase, Supabase, Vercel) hoặc yếu tố bất khả kháng.',
        `Chúng tôi có quyền điều chỉnh tính năng hoặc cập nhật điều khoản khi cần thiết. Nếu có góp ý hoặc cần hỗ trợ, vui lòng liên hệ ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
  ],
};
