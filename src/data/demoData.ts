import {
  ActivityType,
  PlaceOption,
  PlaceVideoReview,
  RoomData,
  RoomFeatures,
} from '../types/room';
import { buildRoomDays } from '../utils/calculations';

export const DEMO_ROOM_CODE = 'DEMO-Q3';
export const EXPIRED_ROOM_CODE = 'HET-HAN';

export const DEFAULT_ROOM_FEATURES: RoomFeatures = {
  time: true,
  budget: true,
  places: true,
};

export const AREA_PRESETS: string[] = [
  'Gần KTX Khu A',
  'Gần KTX Khu B',
  'Dĩ An',
  'Quận 5',
  'Quận 1',
  'Đà Lạt',
  'Vũng Tàu',
];

const IMG_OC = '/src/assets/images/place_oc_dao_q3_1796183345531.jpg';
const IMG_CAFE = '/src/assets/images/place_cafe_garden_q3_1796183345543.jpg';
const IMG_BBQ = '/src/assets/images/place_bbq_nhat_q3_1796183347552.jpg';
const IMG_BOARDGAME = '/src/assets/images/place_boardgame_q3_1796183348139.jpg';
const IMG_ROOFTOP = '/src/assets/images/place_rooftop_q3_1796183349440.jpg';
const IMG_LAU = '/src/assets/images/place_lau_bo_q3_1796183351444.jpg';

export function buildGoogleMapsSearchUrl(name: string, area: string): string {
  const query = encodeURIComponent(`${name}, ${area}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

function buildFallbackVideoReview(
  name: string,
  category: ActivityType,
  priceMin: number,
  priceMax: number,
  area: string
): PlaceVideoReview {
  const handles: Record<ActivityType, string> = {
    'Ăn uống': '@saigon.anngon',
    'Cà phê': '@di.caphe.chill',
    'Vui chơi': '@hoiban.cuoituan',
    'Dã ngoại/khác': '@ngoaitroi.saigon',
  };
  const avgK = Math.round((priceMin + priceMax) / 2000);
  return {
    creatorHandle: handles[category] ?? '@chotkeo.review',
    durationSec: 18,
    viewsLabel: '48,2K lượt xem',
    hookTitle: `Ghé thử ${name} có đáng tiền không?`,
    captions: [
      `Nằm ngay khu ${area}, tối tới không khí cực kỳ dễ chịu luôn!`,
      `Điểm cộng là không gian hợp ngồi lâu, đồ lên nhanh không phải chờ.`,
      `Tính trung bình tầm ${avgK}k/người — note liền vào list cuối tuần nha!`,
    ],
  };
}

export const DEMO_PLACES_Q3: PlaceOption[] = [
  {
    id: 'oc-vo-van-tan',
    name: 'Ốc Chảo Võ Văn Tần',
    category: 'Ăn uống',
    area: 'Võ Văn Tần, Quận 3',
    priceMin: 120000,
    priceMax: 190000,
    description:
      'Quán ốc vỉa hè quen mặt hội sinh viên, sốt bơ tỏi chấm bánh mì cực dính, ngồi dưới tán cây mát rượi.',
    highlight: 'Phục vụ nhanh · Bàn ghép nhóm tới 10 người',
    tags: ['Ốc vỉa hè', 'Sốt bơ tỏi', 'Mở khuya', 'Giá sinh viên'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Ốc Chảo Võ Văn Tần', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@anvat.quan3',
      durationSec: 18,
      viewsLabel: '124K lượt xem',
      hookTitle: 'Quán ốc bơ tỏi siêu dính ngay Võ Văn Tần!',
      captions: [
        'Tối thứ Bảy ra Võ Văn Tần ngồi dưới tán cây gió mát rượi luôn mấy bạn ơi.',
        'Must-try là ốc hương sốt bơ tỏi béo ngậy, chấm bánh mì nóng giòn hết sảy!',
        'Đi 4 người gọi 6 đĩa đầy ắp chia ra chưa tới 170k/người, quá ổn áp.',
      ],
    },
    imageUrl: IMG_OC,
    fallbackTone: 'orange',
  },
  {
    id: 'cafe-tu-xuong',
    name: 'Tiệm Cà Phê Sân Vườn Tú Xương',
    category: 'Cà phê',
    area: 'Tú Xương, Quận 3',
    priceMin: 65000,
    priceMax: 110000,
    description:
      'Biệt thự Pháp cổ phủ đầy cây xanh, bàn gỗ sân vườn thoáng đãng, hợp ngồi tám chuyện và chụp ảnh kỷ niệm.',
    highlight: 'Không gian mở · Dễ gửi xe máy',
    tags: ['Biệt thự cổ', 'Sân vườn xanh', 'Chụp ảnh đẹp', 'Matcha & Cà phê'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Cà Phê Sân Vườn Tú Xương', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@cafehopping.sg',
      durationSec: 18,
      viewsLabel: '89,5K lượt xem',
      hookTitle: 'Biệt thự sân vườn Tú Xương góc nào lên hình cũng xinh',
      captions: [
        'Bước qua cổng là tách hẳn tiếng còi xe, nguyên khu vườn monstera xanh mướt.',
        'Bạc xỉu với matcha latte pha vừa ngọt, bàn gỗ ngoài trời siêu thoáng.',
        'Ngồi từ chiều tới tối đèn vàng bật lên cực ấm, đi 1 mình hay cả nhóm đều hợp.',
      ],
    },
    imageUrl: IMG_CAFE,
    fallbackTone: 'emerald',
  },
  {
    id: 'nuong-nam-ky',
    name: 'Nướng Than Hoa Nam Kỳ',
    category: 'Ăn uống',
    area: 'Nam Kỳ Khởi Nghĩa, Quận 3',
    priceMin: 260000,
    priceMax: 360000,
    description:
      'Thịt bò nướng than hoa kiểu Nhật đậm vị, phòng máy lạnh có hút khói tốt, bàn dài thoải mái cho nhóm đông.',
    highlight: 'Thịt tươi mềm · Có combo chia nhóm',
    tags: ['Yakiniku Nhật', 'Bếp than hoa', 'Máy lạnh', 'Hút khói tốt'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Nướng Than Hoa Nam Kỳ Khởi Nghĩa', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@thitnuong.saigon',
      durationSec: 18,
      viewsLabel: '162K lượt xem',
      hookTitle: 'Bò nướng than hoa mềm tan không lo ám mùi quần áo',
      captions: [
        'Thịt bò cắt dày vân mỡ đều tăm tắp, đặt lên bếp than xèo xèo thơm nức mũi.',
        'Sốt chấm tare đậm vị cuốn lá tía tô với kimchi nhà làm ăn hoài không ngán.',
        'Gọi combo nhóm tính ra tầm 300k/người, hợp dịp tụ họp ăn no nê!',
      ],
    },
    imageUrl: IMG_BBQ,
    fallbackTone: 'rose',
  },
  {
    id: 'boardgame-nguyen-dinh-chieu',
    name: 'Tổ Boardgame & Trà Trái Cây',
    category: 'Vui chơi',
    area: 'Nguyễn Đình Chiểu, Quận 3',
    priceMin: 80000,
    priceMax: 140000,
    description:
      'Hơn 100 bộ boardgame từ Ma Sói, Mèo Nổ đến Catan; có nhân viên giải thích luật chơi và trà trái cây tươi.',
    highlight: 'Không tính giờ thêm · Quẩy tới 22h30',
    tags: ['100+ Boardgame', 'Có hướng dẫn luật', 'Trà trái cây', 'Không tính giờ'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Boardgame Cafe Nguyễn Đình Chiểu', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@cuoituan.choigi',
      durationSec: 18,
      viewsLabel: '74,1K lượt xem',
      hookTitle: 'Tụ tập cuối tuần không bấm điện thoại thì đi đâu?',
      captions: [
        'Tủ game cao chạm trần từ Ma Sói, Uno tới Catan — không biết chơi có bạn chỉ liền.',
        'Gọi 1 ly trà thanh long hoặc trà đào bánh croissant là ngồi chơi thoải mái cả buổi.',
        'Tầm 100k/người cười rần rần từ chiều tới tối, siêu vui cho hội bạn!',
      ],
    },
    imageUrl: IMG_BOARDGAME,
    fallbackTone: 'amber',
  },
  {
    id: 'rooftop-pasteur',
    name: 'Tầng Thượng Gió Lộng Pasteur',
    category: 'Cà phê',
    area: 'Pasteur, Quận 3',
    priceMin: 130000,
    priceMax: 210000,
    description:
      'Sân thượng tầng 6 nhìn ra hàng cây xanh Quận 3 buổi tối, nhạc acoustic nhẹ nhàng và mocktail trái cây mát lạnh.',
    highlight: 'View hoàng hôn đẹp · Nhạc sống cuối tuần',
    tags: ['Rooftop gió mát', 'View hoàng hôn', 'Nhạc Acoustic', 'Mocktail'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Rooftop Cafe Pasteur', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@chilldem.hcm',
      durationSec: 18,
      viewsLabel: '205K lượt xem',
      hookTitle: 'Chiếc rooftop gió lộng ngắm hoàng hôn cực chill giữa Q3',
      captions: [
        'Đi tầm 17h30 lên tầng thượng bắt trọn bầu trời xanh tím và hàng cây Pasteur.',
        'Mocktail cam thảo mộc với cold brew đều dễ uống, bàn ghế mây ngồi siêu êm.',
        'Cuối tuần có ban nhạc acoustic nhẹ nhàng, hợp ngồi tâm sự xả stress cả tuần.',
      ],
    },
    imageUrl: IMG_ROOFTOP,
    fallbackTone: 'sky',
  },
  {
    id: 'lau-bo-le-van-sy',
    name: 'Lẩu Bò Nhúng Giấm Lê Văn Sỹ',
    category: 'Ăn uống',
    area: 'Lê Văn Sỹ, Quận 3',
    priceMin: 150000,
    priceMax: 220000,
    description:
      'Nồi lẩu sôi thơm mùi sả dứa, thịt bò thái mỏng ăn kèm rau sống cuốn bánh tráng, chia tiền nhóm rất vừa túi.',
    highlight: 'Nồi lớn 4–6 người · Mở tới 23h',
    tags: ['Lẩu bò nhúng giấm', 'Cuốn bánh tráng', 'Rau tươi đầy ắp', 'Mở tới 23h'],
    googleMapsUrl: buildGoogleMapsSearchUrl('Lẩu Bò Nhúng Giấm Lê Văn Sỹ', 'Quận 3, TP.HCM'),
    videoReview: {
      creatorHandle: '@laubo.review',
      durationSec: 18,
      viewsLabel: '112K lượt xem',
      hookTitle: 'Trời mát rủ nhau đi ăn nồi lẩu bò nhúng giấm nóng hổi',
      captions: [
        'Nồi đồng sôi sùng sục thơm nức mùi sả với dứa, nghe tiếng thôi đã thấy đói.',
        'Bò thái tươi mềm nhúng tới đâu ăn tới đó, cuốn bánh tráng rau sống chấm mắm nêm!',
        'Đi ăn tối nhóm 4–5 người chia ra chưa tới 200k/người mà no căng bụng.',
      ],
    },
    imageUrl: IMG_LAU,
    fallbackTone: 'indigo',
  },
];

type CatalogItem = Omit<PlaceOption, 'area' | 'googleMapsUrl' | 'videoReview'> & {
  videoReview?: PlaceVideoReview;
};

/**
 * Curated 24-venue catalog (6 per activity type) covering budget from 55k up to premium dining/experiences
 * so both Group multi-activity matching and Solo budget/desire recommendations feel rich and accurate.
 */
const PLACE_CATALOG_BY_ACTIVITY: Record<ActivityType, CatalogItem[]> = {
  'Ăn uống': [
    {
      id: 'eat-oc-chao',
      name: 'Ốc Chảo Sốt Bơ Tỏi Đêm',
      category: 'Ăn uống',
      priceMin: 120000,
      priceMax: 190000,
      description:
        'Quán ốc vỉa hè rộng rãi, sốt bơ tỏi và trứng muối chấm bánh mì nóng giòn, rất hợp ngồi tụ tập cuối tuần.',
      highlight: 'Phục vụ nhanh · Bàn ghép nhóm tới 10 người',
      tags: ['Ốc vỉa hè', 'Sốt bơ tỏi', 'Mở khuya', 'Ăn đêm'],
      videoReview: DEMO_PLACES_Q3[0].videoReview,
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'eat-lau-bo',
      name: 'Lẩu Bò Nhúng Giấm Bếp Đồng',
      category: 'Ăn uống',
      priceMin: 150000,
      priceMax: 220000,
      description:
        'Nồi lẩu sôi thơm mùi sả dứa, thịt bò thái mỏng cuốn bánh tráng rau sống đầy đặn, chia tiền nhóm cực nhẹ.',
      highlight: 'Nồi lớn 4–6 người · Mở tới 23h',
      tags: ['Lẩu bò', 'Cuốn bánh tráng', 'Rau sống tươi', 'Ăn tối'],
      videoReview: DEMO_PLACES_Q3[5].videoReview,
      imageUrl: IMG_LAU,
      fallbackTone: 'indigo',
    },
    {
      id: 'eat-bbq-than',
      name: 'Nướng Than Hoa Kiểu Nhật',
      category: 'Ăn uống',
      priceMin: 260000,
      priceMax: 360000,
      description:
        'Thịt bò vân mỡ nướng than hoa thơm lừng, phòng máy lạnh hút khói tốt, bàn dài thoải mái cho hội bạn.',
      highlight: 'Thịt tươi mềm · Có combo chia nhóm',
      tags: ['Thịt nướng BBQ', 'Bếp than hoa', 'Máy lạnh', 'Kiểu Nhật'],
      videoReview: DEMO_PLACES_Q3[2].videoReview,
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
    {
      id: 'eat-hai-san-nuong',
      name: 'Hải Sản Nướng Mỡ Hành Sân Vườn',
      category: 'Ăn uống',
      priceMin: 170000,
      priceMax: 260000,
      description:
        'Sò điệp, hàu nướng mỡ hành và bạch tuộc sa tế làm nóng tại bàn, không gian ngoài trời thoáng gió.',
      highlight: 'Đồ tươi trong ngày · Giữ xe miễn phí',
      tags: ['Hải sản nướng', 'Ngoài trời', 'Sò điệp mỡ hành', 'Thoáng mát'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'eat-lau-thai',
      name: 'Lẩu Thái Chua Cay & Đồ Nhúng',
      category: 'Ăn uống',
      priceMin: 140000,
      priceMax: 210000,
      description:
        'Nước lẩu Tomyum đậm đà kèm hải sản, bò Mỹ và nấm tươi, gọi thêm đồ ăn vặt chia nhóm rất vừa ngân sách.',
      highlight: 'Vị cay chỉnh theo nhóm · Có phòng riêng',
      tags: ['Lẩu Thái', 'Chua cay', 'Có phòng riêng', 'Hải sản'],
      imageUrl: IMG_LAU,
      fallbackTone: 'amber',
    },
    {
      id: 'eat-wagyu-omakase',
      name: 'Nhà Hàng Bò Wagyu Nướng Than Cao Cấp',
      category: 'Ăn uống',
      priceMin: 850000,
      priceMax: 1500000,
      description:
        'Trải nghiệm nướng bò Wagyu A5 tại bàn bởi đầu bếp riêng, không gian sang trọng ấm cúng cho dịp đặc biệt.',
      highlight: 'Đầu bếp nướng tại bàn · Không gian riêng tư',
      tags: ['Wagyu A5', 'Fine dining', 'Dịp đặc biệt', 'Riêng tư'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
  ],
  'Cà phê': [
    {
      id: 'cafe-san-vuon',
      name: 'Tiệm Cà Phê Sân Vườn Biệt Thự',
      category: 'Cà phê',
      priceMin: 65000,
      priceMax: 110000,
      description:
        'Không gian sân vườn nhiều cây xanh, ánh nắng dịu nhẹ buổi chiều, bàn gỗ lớn dễ ngồi trò chuyện cả nhóm.',
      highlight: 'Nhiều góc chụp hình · Dễ gửi xe máy',
      tags: ['Sân vườn', 'Biệt thự cổ', 'Chụp ảnh', 'Chill chiều'],
      videoReview: DEMO_PLACES_Q3[1].videoReview,
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'cafe-rooftop',
      name: 'Tầng Thượng Gió Lộng & Acoustic',
      category: 'Cà phê',
      priceMin: 130000,
      priceMax: 210000,
      description:
        'Sân thượng thoáng gió nhìn ra hàng cây và ánh đèn thành phố, có cold brew, mocktail trái cây và nhạc nhẹ.',
      highlight: 'View hoàng hôn đẹp · Nhạc sống cuối tuần',
      tags: ['Rooftop', 'Hoàng hôn', 'Acoustic', 'Mocktail'],
      videoReview: DEMO_PLACES_Q3[4].videoReview,
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'cafe-matcha-banh',
      name: 'Tiệm Trà Sữa Matcha & Bánh Nướng',
      category: 'Cà phê',
      priceMin: 55000,
      priceMax: 95000,
      description:
        'Matcha đánh tay đậm vị ăn kèm croissant và bánh flan nướng, máy lạnh mát rượi hợp ngồi học hoặc tám chuyện.',
      highlight: 'Giá sinh viên · Bàn dài có ổ cắm',
      tags: ['Matcha', 'Bánh ngọt', 'Có ổ cắm', 'Giá mềm'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'cafe-tra-trai-cay',
      name: 'Quán Trà Trái Cây & Ngồi Bệt',
      category: 'Cà phê',
      priceMin: 60000,
      priceMax: 105000,
      description:
        'Menu trà đào, trà mãng cầu và sinh tố mát lạnh, không gian sáng sủa có khu ngồi nhóm 6–8 người.',
      highlight: 'Không phụ thu · Mở tới 23h',
      tags: ['Trà trái cây', 'Ngồi bệt', 'Mở khuya', 'Yên tĩnh'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'amber',
    },
    {
      id: 'cafe-coldbrew-dem',
      name: 'Sân Thượng Cold Brew Mở Khuya',
      category: 'Cà phê',
      priceMin: 90000,
      priceMax: 150000,
      description:
        'Góc ngồi ngoài trời đèn vàng ấm áp cho người thích đi muộn, đồ uống pha thủ công vừa miệng.',
      highlight: 'Mở tới nửa đêm · Không gian yên vừa phải',
      tags: ['Cold brew', 'Đi đêm', 'Đèn vàng ấm', 'Một mình chill'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'indigo',
    },
    {
      id: 'cafe-nha-kinh',
      name: 'Nhà Kính Cà Phê & Đọc Sách',
      category: 'Cà phê',
      priceMin: 70000,
      priceMax: 120000,
      description:
        'Quán thiết kế cửa kính lớn tràn ánh sáng tự nhiên, hợp tụ họp nhẹ nhàng hoặc ngồi đọc sách cuối tuần.',
      highlight: 'Ánh sáng tự nhiên · Bánh ngọt làm mới mỗi ngày',
      tags: ['Đọc sách', 'Nhà kính', 'Sáng sủa', 'Yên tĩnh'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
  ],
  'Vui chơi': [
    {
      id: 'play-boardgame',
      name: 'Tổ Boardgame & Trà Trái Cây',
      category: 'Vui chơi',
      priceMin: 80000,
      priceMax: 140000,
      description:
        'Hơn 100 bộ boardgame từ Ma Sói, Mèo Nổ đến Catan; có nhân viên hướng dẫn luật chơi và đồ uống mát lạnh.',
      highlight: 'Không tính giờ thêm · Quẩy tới 22h30',
      tags: ['Boardgame', 'Ma Sói', 'Catan', 'Trà trái cây'],
      videoReview: DEMO_PLACES_Q3[3].videoReview,
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'amber',
    },
    {
      id: 'play-acoustic-lounge',
      name: 'Sân Thượng Hát Cho Nhau Nghe',
      category: 'Vui chơi',
      priceMin: 120000,
      priceMax: 190000,
      description:
        'Không gian mở buổi tối có sân khấu acoustic thân thiện, vừa uống nước vừa nghe nhạc sống thư giãn.',
      highlight: 'Đăng ký hát miễn phí · Không khí vui vẻ',
      tags: ['Nhạc sống', 'Acoustic', 'Rooftop', 'Giao lưu'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'play-workshop-ve',
      name: 'Góc Tô Tượng, Vẽ Tranh & Trà Bánh',
      category: 'Vui chơi',
      priceMin: 110000,
      priceMax: 180000,
      description:
        'Tự tay vẽ tranh acrylic hoặc tô tượng mang về làm kỷ niệm, đã bao gồm đầy đủ màu vẽ, khung và nước uống.',
      highlight: 'Phù hợp người mới · Có khu chụp sản phẩm',
      tags: ['Workshop vẽ', 'Tô tượng', 'Thư giãn', 'Đi một mình hợp'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'play-bowling-arcade',
      name: 'Khu Boardgame Chiến Thuật & Phi Tiêu',
      category: 'Vui chơi',
      priceMin: 100000,
      priceMax: 170000,
      description:
        'Kết hợp nhiều trò chơi nhóm từ boardgame tốc độ đến phi tiêu, rất dễ phá băng cho hội bạn.',
      highlight: 'Tính gói theo lượt · Có đồ ăn vặt tại chỗ',
      tags: ['Trò chơi nhóm', 'Phi tiêu', 'Năng động', 'Ăn vặt'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'indigo',
    },
    {
      id: 'play-foodtour-dem',
      name: 'Tổ Hợp Ăn Vặt & Chơi Rút Gỗ',
      category: 'Vui chơi',
      priceMin: 90000,
      priceMax: 150000,
      description:
        'Bàn ngoài trời vui nhộn có sẵn bộ rút gỗ, bài Uno và hàng loạt món ăn vặt chia nhau cả buổi tối.',
      highlight: 'Thoải mái cười nói · Mở tới khuya',
      tags: ['Foodtour đêm', 'Uno & Rút gỗ', 'Vỉa hè', 'Nhộn nhịp'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'play-bbq-karaoke',
      name: 'Phòng Riêng Ăn Nướng & Hát Nhóm',
      category: 'Vui chơi',
      priceMin: 250000,
      priceMax: 420000,
      description:
        'Vừa ăn tiệc nướng vừa hát hò trong phòng riêng kín đáo, dàn âm thanh rõ và không lo làm phiền xung quanh.',
      highlight: 'Phòng cho 5–10 người · Đặt trước giữ chỗ',
      tags: ['Phòng riêng', 'Karaoke', 'Ăn nướng', 'Tụ tập'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
  ],
  'Dã ngoại/khác': [
    {
      id: 'out-san-vuon-picnic',
      name: 'Sân Vườn Ngoài Trời & Tiệc Trà Chiều',
      category: 'Dã ngoại/khác',
      priceMin: 85000,
      priceMax: 150000,
      description:
        'Bãi cỏ và sân vườn thoáng mát rợp bóng cây, có sẵn bàn gỗ và đồ uống lạnh để tổ chức buổi gặp cuối tuần.',
      highlight: 'Không gian xanh rộng · Dễ mang thêm boardgame',
      tags: ['Picnic', 'Sân vườn', 'Trà chiều', 'Nhiều cây xanh'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'out-nuong-ngoai-troi',
      name: 'Vườn Nướng Than Hoa Phong Cách Camping',
      category: 'Dã ngoại/khác',
      priceMin: 190000,
      priceMax: 290000,
      description:
        'Tiệc nướng BBQ ngoài trời với bếp than riêng, đèn dây ấm áp buổi tối và nhiều rau củ nướng tươi.',
      highlight: 'Không khí camping · Bàn dài cho nhóm đông',
      tags: ['Glamping', 'BBQ ngoài trời', 'Đèn dây', 'Cuối tuần'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'orange',
    },
    {
      id: 'out-hoang-hon-gio-mat',
      name: 'Sân Thượng Đón Gió & Ngắm Hoàng Hôn',
      category: 'Dã ngoại/khác',
      priceMin: 110000,
      priceMax: 180000,
      description:
        'Điểm hẹn ngoài trời thoáng đãng đón gió chiều, hợp đi dạo rồi dừng chân uống nước và ngắm thành phố lên đèn.',
      highlight: 'Tầm nhìn thoáng · Đẹp nhất từ 17h30',
      tags: ['Ngắm hoàng hôn', 'Ngoài trời', 'Gió mát', 'Chụp ảnh'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'out-picnic-boardgame',
      name: 'Không Gian Mở Chơi Trò Tập Thể',
      category: 'Dã ngoại/khác',
      priceMin: 75000,
      priceMax: 135000,
      description:
        'Khu bàn gỗ rộng gần cửa sổ lớn và sân vườn, dễ tổ chức trò chơi tập thể nhẹ nhàng cho nhóm 4–10 người.',
      highlight: 'Ánh sáng tự nhiên · Có nước trái cây bình lớn',
      tags: ['Không gian mở', 'Trò chơi tập thể', 'Giá nhẹ', 'Sáng sủa'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'amber',
    },
    {
      id: 'out-lau-ngoai-troi',
      name: 'Sân Vườn Lẩu Bò Buổi Tối',
      category: 'Dã ngoại/khác',
      priceMin: 145000,
      priceMax: 220000,
      description:
        'Ngồi ăn lẩu nóng hổi giữa sân thoáng mát, gió nhẹ buổi tối, cực hợp chốt hạ một ngày đi chơi.',
      highlight: 'Thoáng mát không ám mùi · Phục vụ nhiệt tình',
      tags: ['Lẩu ngoài trời', 'Sân vườn', 'Buổi tối', 'Ấm cúng'],
      imageUrl: IMG_LAU,
      fallbackTone: 'indigo',
    },
    {
      id: 'out-glamping-resort',
      name: 'Khu Glamping Nghỉ Dưỡng Cuối Tuần Ven Sông',
      category: 'Dã ngoại/khác',
      priceMin: 1200000,
      priceMax: 2500000,
      description:
        'Lều máy lạnh tiện nghi ven sông có chèo SUP buổi chiều, tiệc nướng BBQ tối và bữa sáng trong không gian xanh.',
      highlight: 'Trọn gói trong ngày / qua đêm · Chèo SUP miễn phí',
      tags: ['Glamping ven sông', 'Chèo SUP', 'Nghỉ dưỡng', 'Cao cấp'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
  ],
};

/**
 * Authentic signature spots per requested area so selecting KTX Khu A/B, Dĩ An, Q5, Q1, Đà Lạt,
 * or Vũng Tàu immediately feels tailored and real.
 */
const AREA_SIGNATURE_CATALOG: Record<string, CatalogItem[]> = {
  'ktx khu a': [
    {
      id: 'ktxa-lau-bo-lang-dh',
      name: 'Lẩu Bò Đêm Làng Đại Học',
      category: 'Ăn uống',
      priceMin: 70000,
      priceMax: 120000,
      description: 'Nồi lẩu đầy ú ụ giá sinh viên, nước dùng thơm sả ớt ngồi thoáng ngay cổng Khu A.',
      highlight: 'Giá sinh viên · Mở tới 23h',
      tags: ['KTX Khu A', 'Lẩu bò', 'Giá sinh viên', 'Đi bộ được'],
      imageUrl: IMG_LAU,
      fallbackTone: 'indigo',
    },
    {
      id: 'ktxa-cafe-chay-dl',
      name: 'Tiệm Cà Phê Sân Vườn Hồ Đá',
      category: 'Cà phê',
      priceMin: 40000,
      priceMax: 75000,
      description: 'Không gian thoáng mát nhiều cây xanh, ổ cắm đầy đủ hợp ngồi học nhóm hoặc chill chiều.',
      highlight: 'Wifi mạnh · Gần KTX Khu A',
      tags: ['KTX Khu A', 'Cà phê học bài', 'Sân vườn', 'Giá mềm'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'ktxa-oc-dem-sinh-vien',
      name: 'Ốc Bơ Tỏi Chợ Đêm Nông Lâm',
      category: 'Ăn uống',
      priceMin: 60000,
      priceMax: 110000,
      description: 'Đồng giá đĩa ốc nóng hổi, cút lộn xào me và bánh mì nướng muối ớt tụ tập siêu vui.',
      highlight: 'Nhộn nhịp buổi tối · Bàn dài',
      tags: ['Chợ đêm', 'Ốc sinh viên', 'Ăn vặt', 'KTX Khu A'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'ktxa-boardgame-dhqg',
      name: 'Góc Boardgame & Trà Sữa Khu A',
      category: 'Vui chơi',
      priceMin: 50000,
      priceMax: 90000,
      description: 'Chơi Ma Sói, Uno, Mèo Nổ thoải mái không tính giờ thêm, đồ uống siêu hạt dẻ.',
      highlight: 'Không phụ thu giờ · Hội sinh viên',
      tags: ['Boardgame', 'KTX Khu A', 'Ma Sói', 'Trà trái cây'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'amber',
    },
  ],
  'ktx khu b': [
    {
      id: 'ktxb-nuong-ngoai-troi',
      name: 'Nướng Chảo Gang Cổng Khu B',
      category: 'Ăn uống',
      priceMin: 80000,
      priceMax: 140000,
      description: 'Bò nướng bơ phô mai béo ngậy, ngồi ngoài trời gió mát ngay khu vực KTX Khu B.',
      highlight: 'Combo nhóm 4 người · Rất gần Khu B',
      tags: ['KTX Khu B', 'Bò nướng bơ', 'Giá sinh viên', 'Tụ tập tối'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
    {
      id: 'ktxb-tra-chanh-san-thuong',
      name: 'Sân Thượng Trà Chanh & Acoustic Khu B',
      category: 'Cà phê',
      priceMin: 45000,
      priceMax: 85000,
      description: 'Tầng thượng lộng gió ngắm toàn cảnh Làng Đại Học buổi tối, cuối tuần có hát acoustic.',
      highlight: 'Gió mát rượi · Nhạc acoustic',
      tags: ['KTX Khu B', 'Rooftop sinh viên', 'Acoustic', 'Trà chanh'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'ktxb-lau-thai-to-vinh-dien',
      name: 'Lẩu Thái Hải Sản Tô Vĩnh Diện',
      category: 'Ăn uống',
      priceMin: 75000,
      priceMax: 130000,
      description: 'Nồi lẩu chua cay đậm vị đi 5 phút từ KTX Khu B, topping tươi và refill nước lẩu free.',
      highlight: 'Gần Khu B · Bàn nhóm đông',
      tags: ['Lẩu Thái', 'KTX Khu B', 'Chua cay', 'Ăn tối'],
      imageUrl: IMG_LAU,
      fallbackTone: 'amber',
    },
    {
      id: 'ktxb-boardgame-chill',
      name: 'Tổ Boardgame & Tô Tượng Khu B',
      category: 'Vui chơi',
      priceMin: 55000,
      priceMax: 100000,
      description: 'Vừa tô tượng vừa chơi boardgame máy lạnh mát rượi, đi bộ từ KTX Khu B siêu tiện.',
      highlight: 'Máy lạnh mát · Mở tới 22h30',
      tags: ['Boardgame', 'Tô tượng', 'KTX Khu B', 'Thư giãn'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'emerald',
    },
  ],
  'dĩ an': [
    {
      id: 'dian-oc-dem-nguyen-an-ninh',
      name: 'Ốc Nướng Mỡ Hành Nguyễn An Ninh',
      category: 'Ăn uống',
      priceMin: 90000,
      priceMax: 160000,
      description: 'Quán ốc quen mặt dân Dĩ An, sò điệp nướng phô mai và ốc len xào dừa cực đậm vị.',
      highlight: 'Rộng rãi · Giữ xe miễn phí',
      tags: ['Dĩ An', 'Ốc đêm', 'Sò điệp', 'Thoáng mát'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'dian-cafe-vuon-xanh',
      name: 'Tiệm Cà Phê Sân Vườn Dĩ An',
      category: 'Cà phê',
      priceMin: 50000,
      priceMax: 90000,
      description: 'Sân vườn nhiều bóng cây mát mẻ, góc chụp hình vintage và trà trái cây tươi giải nhiệt.',
      highlight: 'Đậu xe thoải mái · View sân vườn',
      tags: ['Dĩ An', 'Sân vườn', 'Chụp ảnh', 'Trà trái cây'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
    {
      id: 'dian-bbq-than-hoa',
      name: 'Vườn Nướng Than Hoa Dĩ An',
      category: 'Dã ngoại/khác',
      priceMin: 150000,
      priceMax: 240000,
      description: 'Nướng ngoài trời đèn dây ấm cúng kiểu camping, bàn dài cực hợp hội bạn tụ họp cuối tuần.',
      highlight: 'Không gian mở · Tiệc nướng tối',
      tags: ['Dĩ An', 'Camping BBQ', 'Ngoài trời', 'Cuối tuần'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
  ],
  'quận 5': [
    {
      id: 'q5-lau-sa-te-nguoi-hoa',
      name: 'Lẩu Bò Sa Tế Triều Châu Quận 5',
      category: 'Ăn uống',
      priceMin: 130000,
      priceMax: 210000,
      description: 'Nước lẩu sa tế đậu phộng thơm béo trứ danh khu Chợ Lớn, ăn kèm mì tươi và bò mềm.',
      highlight: 'Chuẩn vị Quận 5 · Mở tới 23h',
      tags: ['Quận 5', 'Lẩu sa tế', 'Ẩm thực Hoa', 'Ăn đêm'],
      imageUrl: IMG_LAU,
      fallbackTone: 'indigo',
    },
    {
      id: 'q5-cafe-retro-cho-lon',
      name: 'Cà Phê Vợt & Bánh Nướng Chợ Lớn',
      category: 'Cà phê',
      priceMin: 55000,
      priceMax: 95000,
      description: 'Quán mang phong cách Hồng Kông cổ điển ngay trung tâm Quận 5, ánh đèn ấm chụp hình cực chất.',
      highlight: 'Góc chụp Hong Kong · Nước ngon',
      tags: ['Quận 5', 'Phong cách Retro', 'Chụp ảnh', 'Cà phê sữa'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'amber',
    },
    {
      id: 'q5-oc-nguyen-trai',
      name: 'Ốc Chảo Đêm Nguyễn Trãi Q5',
      category: 'Ăn uống',
      priceMin: 110000,
      priceMax: 185000,
      description: 'Hải sản tươi chế biến tại chỗ, sốt trứng muối và tiêu xanh đậm đà ngay phố ăn uống Q5.',
      highlight: 'Đông vui · Phục vụ nhanh',
      tags: ['Quận 5', 'Ốc đêm', 'Sốt trứng muối', 'Nhộn nhịp'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
  ],
  'quận 1': [
    {
      id: 'q1-rooftop-ben-nghe',
      name: 'Rooftop Acoustic View Bến Nghé',
      category: 'Cà phê',
      priceMin: 140000,
      priceMax: 240000,
      description: 'Sân thượng nhìn thẳng skyline trung tâm Quận 1, gió sông mát rượi và mocktail thủ công.',
      highlight: 'View trung tâm Q1 · Nhạc acoustic',
      tags: ['Quận 1', 'Rooftop', 'View thành phố', 'Chill tối'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'q1-yakiniku-le-thanh-ton',
      name: 'Bò Nướng Than Hoa Phố Nhật Q1',
      category: 'Ăn uống',
      priceMin: 260000,
      priceMax: 420000,
      description: 'Quán nướng phong cách Izakaya chuẩn Nhật ngay Lê Thánh Tôn, thịt mềm và sốt chấm đặc trưng.',
      highlight: 'Phố Nhật Q1 · Hút khói tốt',
      tags: ['Quận 1', 'BBQ Nhật', 'Máy lạnh', 'Tụ tập'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
    {
      id: 'q1-boardgame-da-kao',
      name: 'Tổ Boardgame & Cold Brew Đa Kao',
      category: 'Vui chơi',
      priceMin: 90000,
      priceMax: 160000,
      description: 'Hơn 120 bộ boardgame mới nhất ngay trung tâm Q1, không gian sáng và đồ uống pha cực ổn.',
      highlight: '120+ boardgame · Dễ hẹn trung tâm',
      tags: ['Quận 1', 'Boardgame', 'Cold brew', 'Hội bạn'],
      imageUrl: IMG_BOARDGAME,
      fallbackTone: 'amber',
    },
  ],
  'đà lạt': [
    {
      id: 'dalat-cafe-san-may',
      name: 'Tiệm Cà Phê Đồi Thông Ngắm Hoàng Hôn',
      category: 'Cà phê',
      priceMin: 70000,
      priceMax: 130000,
      description: 'Ban công gỗ nhìn ra thung lũng thông xanh mướt, uống cacao nóng giữa không khí se lạnh Đà Lạt.',
      highlight: 'View đồi thông · Đẹp nhất lúc 16h30',
      tags: ['Đà Lạt', 'View đồi thông', 'Hoàng hôn', 'Sống ảo'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'dalat-lau-bo-ba-toa',
      name: 'Lẩu Bò Nồi Đất Se Lạnh Đà Lạt',
      category: 'Ăn uống',
      priceMin: 130000,
      priceMax: 210000,
      description: 'Trời lạnh ngồi quanh nồi lẩu bò gân nạm sôi sùng sục, rau Đà Lạt xanh giòn chấm chao béo.',
      highlight: 'Chuẩn vị phố núi · Nồi lớn nhóm 4–6',
      tags: ['Đà Lạt', 'Lẩu bò', 'Trời lạnh', 'Rau tươi'],
      imageUrl: IMG_LAU,
      fallbackTone: 'indigo',
    },
    {
      id: 'dalat-bbq-ngoai-troi',
      name: 'Vườn Nướng Than Hoa Đèn Dây Đà Lạt',
      category: 'Dã ngoại/khác',
      priceMin: 180000,
      priceMax: 280000,
      description: 'Bếp than hồng ấm áp giữa vườn thông, thịt ướp tiêu rừng và khoai lang nướng cực chill.',
      highlight: 'Không khí camping · Đèn dây ấm áp',
      tags: ['Đà Lạt', 'BBQ ngoài trời', 'Glamping', 'Tụ tập tối'],
      imageUrl: IMG_BBQ,
      fallbackTone: 'rose',
    },
  ],
  'vũng tàu': [
    {
      id: 'vt-hai-san-bai-sau',
      name: 'Hải Sản Nướng Mỡ Hành Gió Biển',
      category: 'Ăn uống',
      priceMin: 160000,
      priceMax: 280000,
      description: 'Hàu phô mai, ốc hương rang muối ớt và bạch tuộc nướng tươi rói nghe tiếng sóng biển rì rào.',
      highlight: 'Tươi trong ngày · View thoáng mát',
      tags: ['Vũng Tàu', 'Hải sản tươi', 'Ốc biển', 'Bãi Sau'],
      imageUrl: IMG_OC,
      fallbackTone: 'orange',
    },
    {
      id: 'vt-cafe-bien-hoang-hon',
      name: 'Cà Phê Ban Công Ngắm Hoàng Hôn Bãi Trước',
      category: 'Cà phê',
      priceMin: 65000,
      priceMax: 125000,
      description: 'Góc ngồi sát biển đón gió mát lồng lộng, ngắm mặt trời lặn cam rực trên vịnh Vũng Tàu.',
      highlight: 'Sát biển · Check-in hoàng hôn',
      tags: ['Vũng Tàu', 'View biển', 'Hoàng hôn', 'Chill chiều'],
      imageUrl: IMG_ROOFTOP,
      fallbackTone: 'sky',
    },
    {
      id: 'vt-glamping-bien',
      name: 'Khu Picnic & BBQ Hoàng Hôn Ven Biển',
      category: 'Dã ngoại/khác',
      priceMin: 190000,
      priceMax: 350000,
      description: 'Tụ tập nướng hải sản, nghe nhạc acoustic và chơi boardgame ngoài trời cạnh bờ biển Vũng Tàu.',
      highlight: 'Không gian mở · Nhóm bạn cuối tuần',
      tags: ['Vũng Tàu', 'BBQ biển', 'Picnic', 'Acoustic'],
      imageUrl: IMG_CAFE,
      fallbackTone: 'emerald',
    },
  ],
};

function getSignatureItemsForArea(area: string, activities: ActivityType[]): CatalogItem[] {
  const normalized = area.trim().toLowerCase();
  const matchedEntries: CatalogItem[] = [];
  for (const [key, items] of Object.entries(AREA_SIGNATURE_CATALOG)) {
    if (normalized.includes(key)) {
      matchedEntries.push(...items.filter((item) => activities.includes(item.category)));
    }
  }
  return matchedEntries;
}

function hydrateCatalogItem(item: CatalogItem, area: string, idSuffix: string): PlaceOption {
  return {
    ...item,
    id: idSuffix,
    area,
    googleMapsUrl: buildGoogleMapsSearchUrl(item.name, area),
    videoReview:
      item.videoReview ||
      buildFallbackVideoReview(item.name, item.category, item.priceMin, item.priceMax, area),
  };
}

/**
 * Returns the exact number of balanced recommended venues for a given selection of activities.
 * 1 activity -> 6 | 2 activities -> 8 (4+4) | 3 activities -> 6 (2+2+2) | 4 activities -> 8 (2x4)
 */
export function getMatchedPlaceCount(activities: ActivityType[]): number {
  const uniqueCount = Math.max(1, new Set(activities).size);
  if (uniqueCount === 1) return 6;
  if (uniqueCount === 2) return 8;
  if (uniqueCount === 3) return 6;
  return 8;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Matches and randomly shuffles 6–8 balanced sample venues across the selected activity types,
 * prioritizing authentic area signature venues when a preset area is chosen.
 */
export function buildPlacesForCustomRoom(
  area: string,
  activities: ActivityType[]
): PlaceOption[] {
  const cleanArea = area.trim() || 'Quận 1';
  const selected = Array.from(new Set(activities));
  const activeList: ActivityType[] = selected.length > 0 ? selected : ['Ăn uống'];

  const perCategory = activeList.length === 1 ? 6 : activeList.length === 2 ? 4 : 2;
  const areaSpecials = getSignatureItemsForArea(cleanArea, activeList);
  const picked: CatalogItem[] = [];

  for (const act of activeList) {
    const localFirst = shuffleArray(areaSpecials.filter((item) => item.category === act));
    const generalBucket = shuffleArray(
      PLACE_CATALOG_BY_ACTIVITY[act] ?? PLACE_CATALOG_BY_ACTIVITY['Ăn uống'] ?? []
    );
    const combined = [...localFirst, ...generalBucket].slice(0, perCategory);
    picked.push(...combined);
  }

  return shuffleArray(picked).map((item, idx) => {
    const venueArea = cleanArea.toLowerCase().startsWith('gần ')
      ? cleanArea
      : idx % 2 === 0
        ? cleanArea
        : `Gần ${cleanArea}`;
    return hydrateCatalogItem(item, venueArea, `room-place-${item.id}-${idx + 1}`);
  });
}

/**
 * Recommends a freshly shuffled deck of venues matching a Solo user's desire, tags/activities, area, and max budget.
 */
export function buildPlacesForSolo(params: {
  desire: string;
  area: string;
  activities: ActivityType[];
  maxBudgetVnd: number;
  excludeIds?: string[];
}): { places: PlaceOption[]; matchedNote: string } {
  const cleanArea = params.area.trim() || 'Quận 1';
  const query = params.desire.trim().toLowerCase();
  const tokens = query
    .split(/[\s,.;!?/+-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const selectedActivities =
    params.activities.length > 0
      ? params.activities
      : (['Ăn uống', 'Cà phê', 'Vui chơi', 'Dã ngoại/khác'] as ActivityType[]);

  const excludeSet = new Set(params.excludeIds || []);
  const areaSpecials = getSignatureItemsForArea(cleanArea, selectedActivities);
  const fullPool: CatalogItem[] = [
    ...areaSpecials,
    ...selectedActivities.flatMap((act) => PLACE_CATALOG_BY_ACTIVITY[act]),
  ];
  const freshPool = fullPool.filter((item) => !excludeSet.has(item.id));
  const pool = freshPool.length >= 4 ? freshPool : fullPool;
  const areaSpecialIds = new Set(areaSpecials.map((i) => i.id));

  const scored = shuffleArray(pool).map((item) => {
    let score = areaSpecialIds.has(item.id) ? 8 : 0;
    const haystack = `${item.name} ${item.category} ${item.description} ${item.tags.join(' ')}`.toLowerCase();

    for (const token of tokens) {
      if (haystack.includes(token)) {
        score += 10;
      }
    }

    if (item.priceMax <= params.maxBudgetVnd) {
      score += 6;
    } else if (item.priceMin <= params.maxBudgetVnd) {
      score += 3;
    } else {
      score -= 8;
    }

    if (params.maxBudgetVnd >= 1_000_000 && item.priceMin >= 250_000) {
      score += 4;
    }

    const jitter = Math.random() * 4;
    return { item, score: score + jitter };
  });

  scored.sort((a, b) => b.score - a.score);

  const withinBudget = scored.filter((s) => s.item.priceMin <= params.maxBudgetVnd);
  const chosenRaw = shuffleArray((withinBudget.length >= 4 ? withinBudget : scored).slice(0, 8)).slice(0, 6);

  const stamp = Date.now().toString(36);
  const places = chosenRaw.map((entry, idx) => {
    const venueArea = cleanArea.toLowerCase().startsWith('gần ')
      ? cleanArea
      : idx % 2 === 0
        ? cleanArea
        : `Gần ${cleanArea}`;
    return hydrateCatalogItem(
      entry.item,
      venueArea,
      `solo-${entry.item.id}-${stamp}-${idx + 1}`
    );
  });

  const matchedNote = `${places.length} gợi ý · ${cleanArea} · ≤ ${params.maxBudgetVnd.toLocaleString('vi-VN')} ₫`;

  return { places, matchedNote };
}

export function createDemoRoom(): RoomData {
  const days = buildRoomDays('2026-12-04', 4);

  return {
    code: DEMO_ROOM_CODE,
    title: 'Tối thứ bảy đi đâu?',
    area: 'Quận 3, TP.HCM',
    activity: 'Ăn uống',
    activities: ['Ăn uống', 'Cà phê', 'Vui chơi'],
    enableTimeStep: true,
    enableTripPlanner: true,
    features: { ...DEFAULT_ROOM_FEATURES },
    days,
    places: DEMO_PLACES_Q3,
    isLocked: false,
    isDemo: true,
    status: 'active',
    confirmedPlan: null,
    createdAt: '2026-12-02T10:30:00+07:00',
    members: [
      {
        id: 'demo-minh',
        nickname: 'Minh',
        isHost: true,
        isDemoSample: true,
        joinedAt: '2026-12-02T10:30:00+07:00',
        availableSlots: [
          '2026-12-04_toi',
          '2026-12-05_trua',
          '2026-12-05_chieu',
          '2026-12-05_toi',
          '2026-12-06_toi',
        ],
        hasSubmittedTime: true,
        privateBudgetVnd: 320000,
        placeVotes: {
          'oc-vo-van-tan': 'like',
          'cafe-tu-xuong': 'like',
          'nuong-nam-ky': 'like',
          'boardgame-nguyen-dinh-chieu': 'skip',
          'rooftop-pasteur': 'skip',
          'lau-bo-le-van-sy': 'like',
        },
      },
      {
        id: 'demo-linh',
        nickname: 'Linh',
        isHost: false,
        isDemoSample: true,
        joinedAt: '2026-12-02T10:42:00+07:00',
        availableSlots: ['2026-12-05_trua', '2026-12-05_toi', '2026-12-06_chieu', '2026-12-06_toi'],
        hasSubmittedTime: true,
        privateBudgetVnd: 230000,
        placeVotes: {
          'oc-vo-van-tan': 'like',
          'cafe-tu-xuong': 'like',
          'nuong-nam-ky': 'skip',
          'boardgame-nguyen-dinh-chieu': 'like',
          'rooftop-pasteur': 'like',
          'lau-bo-le-van-sy': 'like',
        },
      },
      {
        id: 'demo-huy',
        nickname: 'Huy',
        isHost: false,
        isDemoSample: true,
        joinedAt: '2026-12-02T11:05:00+07:00',
        availableSlots: ['2026-12-04_toi', '2026-12-05_toi', '2026-12-06_toi'],
        hasSubmittedTime: true,
        privateBudgetVnd: 280000,
        placeVotes: {
          'oc-vo-van-tan': 'like',
          'cafe-tu-xuong': 'skip',
          'nuong-nam-ky': 'skip',
          'boardgame-nguyen-dinh-chieu': 'like',
          'rooftop-pasteur': 'skip',
          'lau-bo-le-van-sy': 'like',
        },
      },
      {
        id: 'demo-trang',
        nickname: 'Trang',
        isHost: false,
        isDemoSample: true,
        joinedAt: '2026-12-02T11:18:00+07:00',
        availableSlots: ['2026-12-05_chieu', '2026-12-07_toi'],
        hasSubmittedTime: true,
        privateBudgetVnd: null,
        placeVotes: {},
      },
    ],
  };
}

export function createExpiredSampleRoom(): RoomData {
  return {
    code: EXPIRED_ROOM_CODE,
    title: 'Kèo cà phê tháng trước',
    area: 'Quận 1, TP.HCM',
    activity: 'Cà phê',
    activities: ['Cà phê'],
    enableTimeStep: true,
    features: { ...DEFAULT_ROOM_FEATURES },
    days: buildRoomDays('2026-11-10', 3),
    places: DEMO_PLACES_Q3,
    members: [],
    isLocked: true,
    isDemo: true,
    status: 'expired',
    confirmedPlan: null,
    createdAt: '2026-11-05T09:00:00+07:00',
  };
}

/**
 * Ensures any room restored from an older sessionStorage snapshot has valid
 * `activities`, `features`, and place metadata (`tags`, `googleMapsUrl`, `videoReview`).
 */
export function normalizeRoomData(raw: RoomData): RoomData {
  const activities: ActivityType[] =
    Array.isArray(raw.activities) && raw.activities.length > 0
      ? raw.activities
      : [raw.activity || 'Ăn uống'];

  const rawFeatures = raw.features;
  const features: RoomFeatures = {
    time: typeof rawFeatures?.time === 'boolean' ? rawFeatures.time : raw.enableTimeStep ?? true,
    budget: typeof rawFeatures?.budget === 'boolean' ? rawFeatures.budget : true,
    places: typeof rawFeatures?.places === 'boolean' ? rawFeatures.places : true,
  };

  if (!features.time && !features.budget && !features.places) {
    features.places = true;
  }

  const demoPlaceMap = new Map(DEMO_PLACES_Q3.map((p) => [p.id, p]));
  const normalizedPlaces = (raw.places || []).map((p) => {
    const demoMatch = demoPlaceMap.get(p.id);
    return {
      ...p,
      tags: Array.isArray(p.tags) && p.tags.length > 0 ? p.tags : demoMatch?.tags || [p.category],
      googleMapsUrl: p.googleMapsUrl || demoMatch?.googleMapsUrl || buildGoogleMapsSearchUrl(p.name, p.area),
      videoReview:
        p.videoReview ||
        demoMatch?.videoReview ||
        buildFallbackVideoReview(p.name, p.category, p.priceMin, p.priceMax, p.area),
    };
  });

  return {
    ...raw,
    activity: activities[0],
    activities,
    enableTimeStep: features.time,
    enableTripPlanner: Boolean(raw.enableTripPlanner),
    features,
    places: normalizedPlaces,
    tripPlanner: raw.tripPlanner ?? null,
  };
}

/**
 * Searches built-in venue catalogs for adding extra places inside Trip Planner.
 */
export function searchExtraPlacesForPlanner(
  query: string,
  area: string,
  excludeNames: string[] = []
): PlaceOption[] {
  const q = query.trim().toLowerCase();
  const excluded = new Set(excludeNames.map((n) => n.trim().toLowerCase()));
  const pool = [
    ...buildPlacesForCustomRoom(area || 'TP.HCM', [
      'Ăn uống',
      'Cà phê',
      'Vui chơi',
      'Dã ngoại/khác',
    ]),
    ...DEMO_PLACES_Q3,
  ];

  const seen = new Set<string>();
  const unique: PlaceOption[] = [];
  for (const item of pool) {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key) || excluded.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  if (!q) return unique.slice(0, 6);
  return unique
    .filter((item) => {
      const hay = `${item.name} ${item.category} ${item.area} ${item.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 6);
}

export function generateRoomCode(existingCodes: string[]): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let attempt = '';
  for (let tries = 0; tries < 20; tries++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    attempt = `CK-${suffix}`;
    if (!existingCodes.includes(attempt)) return attempt;
  }
  return `CK-${Date.now().toString().slice(-4)}`;
}
