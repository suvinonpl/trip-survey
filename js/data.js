/* ==========================================================================
   TripFuture — Domain Data, Catalogs & Sample Group
   Zero-build static ES module namespace: window.TripFuture.Data
   ========================================================================== */
(function (global) {
  'use strict';

  const TF = (global.TripFuture = global.TripFuture || {});

  /**
   * 8 Octagon Radar Axes (Scale 1–5)
   * Arranged semantically clockwise from 12 o'clock so adjacent axes relate naturally.
   */
  const AXES = [
    {
      key: 'nature',
      label: 'ธรรมชาติ / ภูเขา',
      shortLabel: ['ธรรมชาติ', 'ภูเขา'],
      en: 'Nature & Mountains',
      lowText: 'เฉยๆ',
      highText: 'อินสุดๆ',
      desc: 'ภูเขา ทะเลสาบ อุทยาน วิวธรรมชาติ ถนนสวย'
    },
    {
      key: 'adventure',
      label: 'ผจญภัย / กิจกรรม',
      shortLabel: ['ผจญภัย', 'กิจกรรม'],
      en: 'Adventure & Activities',
      lowText: 'ไม่เน้นลุย',
      highText: 'สายลุยเต็มที่',
      desc: 'เดินป่า เทรกกิ้ง สกี ดำน้ำ ขี่ม้า กิจกรรมเอาท์ดอร์'
    },
    {
      key: 'beach',
      label: 'ทะเล / เกาะ',
      shortLabel: ['ทะเล', 'เกาะ'],
      en: 'Beach & Islands',
      lowText: 'ข้ามได้',
      highText: 'ขาดไม่ได้',
      desc: 'ชายหาด เกาะ น้ำใส นั่งเรือ รับลมทะเล'
    },
    {
      key: 'chill',
      label: 'พักผ่อนชิลๆ',
      shortLabel: ['พักผ่อน', 'ชิลๆ'],
      en: 'Slow & Relaxing',
      lowText: 'ขอเก็บครบ',
      highText: 'เน้นพักจริง',
      desc: 'ตื่นสาย ออนเซ็น สปา นั่งดูวิวไม่รีบเร่ง'
    },
    {
      key: 'cafe',
      label: 'คาเฟ่ / ถ่ายรูป',
      shortLabel: ['คาเฟ่', 'ถ่ายรูป'],
      en: 'Cafes & Photo Spots',
      lowText: 'ถ่ายพอประมาณ',
      highText: 'สายคอนเทนต์',
      desc: 'คาเฟ่สวย มุมถ่ายรูป จุดเช็คอิน สถาปัตยกรรมเก๋ๆ'
    },
    {
      key: 'food',
      label: 'สายกิน / ของอร่อย',
      shortLabel: ['สายกิน', 'ของอร่อย'],
      en: 'Food & Local Eats',
      lowText: 'กินง่ายๆ',
      highText: 'กินเป็นหลัก',
      desc: 'ร้านดัง สตรีทฟู้ด อาหารท้องถิ่น ตลาดกลางคืน'
    },
    {
      key: 'city',
      label: 'เมือง / ช้อปปิ้ง',
      shortLabel: ['เมือง', 'ช้อปปิ้ง'],
      en: 'City & Shopping',
      lowText: 'หนีเมือง',
      highText: 'ช้อปกระจาย',
      desc: 'ย่านดัง แฟชั่น แบรนด์เนม ของฝาก แสงสีในเมือง'
    },
    {
      key: 'culture',
      label: 'วัฒนธรรม / ประวัติศาสตร์',
      shortLabel: ['วัฒนธรรม', 'ประวัติศาสตร์'],
      en: 'Culture & History',
      lowText: 'ผ่านๆ ได้',
      highText: 'ชอบเรียนรู้',
      desc: 'เมืองเก่า พิพิธภัณฑ์ วัด โบสถ์ มรดกโลก วิถีชุมชน'
    }
  ];

  const SCALE_LABELS = {
    1: 'เฉยๆ / ข้ามได้',
    2: 'มีบ้างก็ดี',
    3: 'กลางๆ ชอบพอดี',
    4: 'ชอบมาก อยากมี',
    5: 'ต้องมี! ไฮไลต์เลย'
  };

  const STYLE_PRESETS = [
    {
      id: 'mountain-explorer',
      label: 'สายภูเขา & ลุยธรรมชาติ',
      scores: { nature: 5, adventure: 5, beach: 2, chill: 2, cafe: 3, food: 3, city: 2, culture: 4 }
    },
    {
      id: 'foodie-city',
      label: 'สายกิน & ช้อปในเมือง',
      scores: { nature: 2, adventure: 2, beach: 2, chill: 3, cafe: 5, food: 5, city: 5, culture: 3 }
    },
    {
      id: 'slow-aesthetic',
      label: 'สายคาเฟ่ ถ่ายรูป ชิลๆ',
      scores: { nature: 4, adventure: 1, beach: 3, chill: 5, cafe: 5, food: 4, city: 3, culture: 3 }
    },
    {
      id: 'balanced-all',
      label: 'สายสมดุล เก็บครบทุกฟีล',
      scores: { nature: 4, adventure: 3, beach: 3, chill: 3, cafe: 4, food: 4, city: 4, culture: 4 }
    }
  ];

  const TRAITS = {
    pace: [
      { value: 'slow', label: 'ชิลๆ ไม่รีบ', sub: '1–2 จุด/วัน ตื่นสบายๆ' },
      { value: 'balanced', label: 'สมดุล คุ้มกำลังดี', sub: '3–4 จุด/วัน มีเวลาพัก' },
      { value: 'packed', label: 'แน่นๆ เก็บครบ', sub: 'ออกเช้า เก็บแลนด์มาร์กจุกๆ' }
    ],
    transport: [
      { value: 'transit', label: 'รถไฟ / ขนส่งสาธารณะ', sub: 'เดินทางสะดวกในเมือง' },
      { value: 'selfdrive', label: 'เช่ารถขับเอง (Road Trip)', sub: 'อิสระ แวะจุดลับได้' },
      { value: 'private', label: 'เหมารถพร้อมคนขับ', sub: 'นั่งสบาย ไม่ต้องเหนื่อยขับ' },
      { value: 'flexible', label: 'แบบไหนก็ได้ ยืดหยุ่น', sub: 'ตามความเหมาะสมของประเทศ' }
    ],
    stay: [
      { value: 'budget', label: 'ประหยัด คุ้มค่า', sub: 'สะอาด ทำเลดี งบเบา' },
      { value: 'mid', label: 'กลางๆ สวยอบอุ่น', sub: 'Boutique / 4★ / Airbnb แชร์กัน' },
      { value: 'luxury', label: 'สบายจัดเต็ม วิวสวย', sub: 'Resort / Ryokan / 5★' }
    ]
  };

  const MONTHS = [
    { num: 1, short: 'ม.ค.', full: 'มกราคม', en: 'Jan', season: 'winter' },
    { num: 2, short: 'ก.พ.', full: 'กุมภาพันธ์', en: 'Feb', season: 'winter' },
    { num: 3, short: 'มี.ค.', full: 'มีนาคม', en: 'Mar', season: 'spring' },
    { num: 4, short: 'เม.ย.', full: 'เมษายน', en: 'Apr', season: 'spring' },
    { num: 5, short: 'พ.ค.', full: 'พฤษภาคม', en: 'May', season: 'spring' },
    { num: 6, short: 'มิ.ย.', full: 'มิถุนายน', en: 'Jun', season: 'summer' },
    { num: 7, short: 'ก.ค.', full: 'กรกฎาคม', en: 'Jul', season: 'summer' },
    { num: 8, short: 'ส.ค.', full: 'สิงหาคม', en: 'Aug', season: 'summer' },
    { num: 9, short: 'ก.ย.', full: 'กันยายน', en: 'Sep', season: 'autumn' },
    { num: 10, short: 'ต.ค.', full: 'ตุลาคม', en: 'Oct', season: 'autumn' },
    { num: 11, short: 'พ.ย.', full: 'พฤศจิกายน', en: 'Nov', season: 'autumn' },
    { num: 12, short: 'ธ.ค.', full: 'ธันวาคม', en: 'Dec', season: 'winter' }
  ];

  const SEASONS = [
    { value: 'spring', label: 'ใบไม้ผลิ / ดอกไม้บาน', months: 'มี.ค.–พ.ค.' },
    { value: 'summer', label: 'หน้าร้อน / กรีนซีซัน', months: 'มิ.ย.–ส.ค.' },
    { value: 'autumn', label: 'ใบไม้เปลี่ยนสี', months: 'ก.ย.–พ.ย.' },
    { value: 'winter', label: 'หน้าหนาว / หิมะ', months: 'ธ.ค.–ก.พ.' },
    { value: 'any', label: 'ได้ทุกฤดู ขอแค่วิวสวย', months: 'ตลอดปี' }
  ];

  const DURATIONS = [
    { value: '3-4', label: '3–4 วัน', sub: 'หยุดยาวใกล้บ้าน', minDays: 3, maxDays: 4 },
    { value: '5-6', label: '5–6 วัน', sub: 'กำลังดี ลาไม่เยอะ', minDays: 5, maxDays: 6 },
    { value: '7-9', label: '7–9 วัน', sub: 'เต็มอิ่ม 1 สัปดาห์+', minDays: 7, maxDays: 9 },
    { value: '10-14', label: '10–14 วัน', sub: 'ทริปยาวเจาะลึก', minDays: 10, maxDays: 14 },
    { value: '15+', label: '15+ วัน', sub: 'จัดเต็มข้ามภูมิภาค', minDays: 15, maxDays: 21 }
  ];

  const BUDGET_PRESETS = [
    { id: 'lite', label: 'เอเชียใกล้บ้าน', min: 15000, max: 30000 },
    { id: 'sweet', label: 'เอเชีย / คอเคซัสคุ้มๆ', min: 35000, max: 55000 },
    { id: 'comfort', label: 'ญี่ปุ่น / เอเชียกลางจัดเต็ม', min: 50000, max: 80000 },
    { id: 'europe', label: 'ยุโรป / อิตาลี / โอเชียเนีย', min: 80000, max: 130000 },
    { id: 'luxury', label: 'ทริปในฝัน ไม่จำกัดมาก', min: 120000, max: 200000 }
  ];

  const PARTICIPANT_COLORS = [
    '#0F6B5E', // Alpine Teal
    '#C9643B', // Terracotta
    '#2B4C7E', // Indigo Slate
    '#B8821B', // Ochre Gold
    '#7D3C5C', // Plum Rose
    '#3F7A4D', // Forest Sage
    '#2A7B9B', // Aegean Blue
    '#9E4B2B', // Burnt Sienna
    '#4A5568', // Slate Charcoal
    '#6B7F32'  // Olive Moss
  ];

  const REGIONS = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'east-asia', label: 'เอเชียตะวันออก' },
    { id: 'se-asia', label: 'เอเชียตะวันออกเฉียงใต้' },
    { id: 'central-caucasus', label: 'เอเชียกลาง & คอเคซัส' },
    { id: 'south-me', label: 'เอเชียใต้ & ตะวันออกกลาง' },
    { id: 'europe', label: 'ยุโรป' },
    { id: 'oceania-americas', label: 'โอเชียเนีย / อเมริกา / อื่นๆ' }
  ];

  /**
   * Curated International Destination Catalog (48 destinations)
   * Heavy Asia coverage + Georgia, Italy, Kazakhstan, Kyrgyzstan & global favorites
   * Typical budget = realistic 6–9 day trip from Thailand in THB (flights + stay + food + transport)
   */
  const DESTINATIONS = [
    // --- East Asia ---
    {
      id: 'jp', flag: '🇯🇵', nameTh: 'ญี่ปุ่น', nameEn: 'Japan', region: 'east-asia',
      vibeTh: 'ครบทุกสาย ธรรมชาติ ออนเซ็น อาหาร เมือง ช้อปปิ้ง',
      budgetMin: 40000, budgetMax: 75000, bestMonths: [3, 4, 5, 10, 11, 1, 2], idealDays: [6, 10],
      scores: { nature: 5, adventure: 3, beach: 2, chill: 4, cafe: 5, food: 5, city: 5, culture: 5 }
    },
    {
      id: 'jp-hokkaido', flag: '🇯🇵', nameTh: 'ญี่ปุ่น (ฮอกไกโด)', nameEn: 'Japan - Hokkaido', region: 'east-asia',
      vibeTh: 'หิมะฟู ทุ่งดอกไม้ ขับรถชิล ซีฟู้ดสด ออนเซ็น',
      budgetMin: 45000, budgetMax: 80000, bestMonths: [1, 2, 6, 7, 8, 10, 12], idealDays: [6, 9],
      scores: { nature: 5, adventure: 4, beach: 2, chill: 5, cafe: 4, food: 5, city: 3, culture: 3 }
    },
    {
      id: 'kr', flag: '🇰🇷', nameTh: 'เกาหลีใต้', nameEn: 'South Korea', region: 'east-asia',
      vibeTh: 'คาเฟ่จัดเต็ม ช้อปปิ้ง ปิ้งย่าง ซีรีส์ เกาะเชจู',
      budgetMin: 28000, budgetMax: 52000, bestMonths: [3, 4, 5, 10, 11], idealDays: [5, 7],
      scores: { nature: 3, adventure: 2, beach: 2, chill: 3, cafe: 5, food: 5, city: 5, culture: 4 }
    },
    {
      id: 'tw', flag: '🇹🇼', nameTh: 'ไต้หวัน', nameEn: 'Taiwan', region: 'east-asia',
      vibeTh: 'ตลาดกลางคืน ชานม ภูเขาอาลีซาน เที่ยวง่าย งบดี',
      budgetMin: 20000, budgetMax: 38000, bestMonths: [2, 3, 4, 10, 11, 12], idealDays: [4, 7],
      scores: { nature: 4, adventure: 3, beach: 2, chill: 4, cafe: 5, food: 5, city: 4, culture: 4 }
    },
    {
      id: 'cn', flag: '🇨🇳', nameTh: 'จีน (ฉงชิ่ง / เฉิงตู / ยูนนาน)', nameEn: 'China', region: 'east-asia',
      vibeTh: 'ฟรีวีซ่า วิวภูเขาหิมะอลังการ เมืองไซเบอร์พังก์ หมาล่า',
      budgetMin: 25000, budgetMax: 48000, bestMonths: [3, 4, 5, 9, 10, 11], idealDays: [5, 9],
      scores: { nature: 5, adventure: 4, beach: 1, chill: 3, cafe: 4, food: 5, city: 5, culture: 5 }
    },
    {
      id: 'cn-xinjiang', flag: '🇨🇳', nameTh: 'จีน (ซินเจียง)', nameEn: 'China - Xinjiang', region: 'east-asia',
      vibeTh: 'ทุ่งหญ้า ทะเลสาบสีฟ้า เทือกเขาเทียนซาน ฟีลสวิตเซอร์แลนด์เอเชีย',
      budgetMin: 40000, budgetMax: 68000, bestMonths: [5, 6, 7, 8, 9, 10], idealDays: [8, 12],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 3, cafe: 3, food: 4, city: 2, culture: 4 }
    },
    {
      id: 'hk', flag: '🇭🇰', nameTh: 'ฮ่องกง & มาเก๊า', nameEn: 'Hong Kong & Macau', region: 'east-asia',
      vibeTh: 'ติ่มซำ สายมู ช้อปปิ้ง เส้นทางเดินเขาวิวอ่าว',
      budgetMin: 20000, budgetMax: 38000, bestMonths: [10, 11, 12, 1, 2, 3], idealDays: [3, 5],
      scores: { nature: 3, adventure: 2, beach: 2, chill: 2, cafe: 4, food: 5, city: 5, culture: 4 }
    },
    {
      id: 'mn', flag: '🇲🇳', nameTh: 'มองโกเลีย', nameEn: 'Mongolia', region: 'east-asia',
      vibeTh: 'ทุ่งหญ้าสุดลูกหูลูกตา นอนกระโจมเกอร์ ขี่ม้า ดูดาว',
      budgetMin: 42000, budgetMax: 70000, bestMonths: [6, 7, 8, 9], idealDays: [7, 10],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 3, cafe: 1, food: 2, city: 1, culture: 5 }
    },

    // --- Southeast Asia ---
    {
      id: 'vn', flag: '🇻🇳', nameTh: 'เวียดนาม', nameEn: 'Vietnam', region: 'se-asia',
      vibeTh: 'ซาปา ดานัง ฟูก๊วก คาเฟ่สวยเพียบ อาหารอร่อย งบประหยัด',
      budgetMin: 14000, budgetMax: 28000, bestMonths: [2, 3, 4, 9, 10, 11, 12], idealDays: [4, 7],
      scores: { nature: 4, adventure: 3, beach: 4, chill: 4, cafe: 5, food: 5, city: 3, culture: 4 }
    },
    {
      id: 'sg', flag: '🇸🇬', nameTh: 'สิงคโปร์', nameEn: 'Singapore', region: 'se-asia',
      vibeTh: 'เมืองสะอาด สถาปัตยกรรมล้ำ สวนสนุก อาหารหลากวัฒนธรรม',
      budgetMin: 22000, budgetMax: 42000, bestMonths: [2, 3, 4, 6, 7, 8], idealDays: [3, 5],
      scores: { nature: 2, adventure: 2, beach: 2, chill: 3, cafe: 5, food: 5, city: 5, culture: 3 }
    },
    {
      id: 'id-bali', flag: '🇮🇩', nameTh: 'อินโดนีเซีย (บาหลี / โบรโม่)', nameEn: 'Indonesia - Bali & Java', region: 'se-asia',
      vibeTh: 'บีชคลับ พูลวิลล่า ภูเขาไฟโบรโม่ ดำน้ำ คาเฟ่สายทรอปิคอล',
      budgetMin: 20000, budgetMax: 42000, bestMonths: [4, 5, 6, 7, 8, 9, 10], idealDays: [5, 8],
      scores: { nature: 5, adventure: 4, beach: 5, chill: 5, cafe: 5, food: 4, city: 2, culture: 4 }
    },
    {
      id: 'my', flag: '🇲🇾', nameTh: 'มาเลเซีย (ปีนัง / กัวลาลัมเปอร์)', nameEn: 'Malaysia', region: 'se-asia',
      vibeTh: 'สตรีทอาร์ต อาหารเปอรานากัน คาเฟ่ เมืองมรดกโลก งบเบา',
      budgetMin: 13000, budgetMax: 26000, bestMonths: [1, 2, 3, 6, 7, 8], idealDays: [3, 5],
      scores: { nature: 3, adventure: 2, beach: 3, chill: 3, cafe: 4, food: 5, city: 4, culture: 4 }
    },
    {
      id: 'ph', flag: '🇵🇭', nameTh: 'ฟิลิปปินส์ (ปาลาวัน / เซบู)', nameEn: 'Philippines', region: 'se-asia',
      vibeTh: 'เกาะสวรรค์ น้ำใสระดับโลก ดำน้ำฉลามวาฬ ไอส์แลนด์ฮอปปิ้ง',
      budgetMin: 22000, budgetMax: 42000, bestMonths: [1, 2, 3, 4, 5, 12], idealDays: [5, 7],
      scores: { nature: 4, adventure: 5, beach: 5, chill: 4, cafe: 2, food: 3, city: 2, culture: 2 }
    },
    {
      id: 'la', flag: '🇱🇦', nameTh: 'ลาว (หลวงพระบาง / วังเวียง)', nameEn: 'Laos', region: 'se-asia',
      vibeTh: 'สโลว์ไลฟ์ ริมโขง รถไฟความเร็วสูง น้ำตกสีฟ้า คาเฟ่ริมน้ำ',
      budgetMin: 12000, budgetMax: 24000, bestMonths: [11, 12, 1, 2, 3], idealDays: [4, 6],
      scores: { nature: 4, adventure: 3, beach: 1, chill: 5, cafe: 4, food: 4, city: 1, culture: 5 }
    },

    // --- Central Asia & Caucasus (User highlighted!) ---
    {
      id: 'ge', flag: '🇬🇪', nameTh: 'จอร์เจีย', nameEn: 'Georgia', region: 'central-caucasus',
      vibeTh: 'เทือกเขาคอเคซัส คาซเบกี เมืองเก่าทบิลิซี ไวน์เก่าแก่ วิวหลักแสนในงบคุ้ม',
      budgetMin: 40000, budgetMax: 65000, bestMonths: [4, 5, 6, 9, 10], idealDays: [7, 10],
      scores: { nature: 5, adventure: 4, beach: 2, chill: 4, cafe: 4, food: 4, city: 3, culture: 5 }
    },
    {
      id: 'kz', flag: '🇰🇿', nameTh: 'คาซัคสถาน', nameEn: 'Kazakhstan', region: 'central-caucasus',
      vibeTh: 'ฟรีวีซ่า อัลมาตี ทะเลสาบไคน์ดี หุบเขาชาริน สกีรีสอร์ต วิวเอเชียกลางสุดอลัง',
      budgetMin: 35000, budgetMax: 58000, bestMonths: [4, 5, 6, 9, 10, 1, 2], idealDays: [6, 9],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 3, cafe: 4, food: 3, city: 3, culture: 4 }
    },
    {
      id: 'kg', flag: '🇰🇬', nameTh: 'คีร์กีซสถาน', nameEn: 'Kyrgyzstan', region: 'central-caucasus',
      vibeTh: 'สวิตเซอร์แลนด์แห่งเอเชียกลาง ทะเลสาบอิสซิคคูล ขี่ม้า นอนกระโจม โรดทริปภูเขา',
      budgetMin: 38000, budgetMax: 62000, bestMonths: [6, 7, 8, 9], idealDays: [7, 10],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 3, cafe: 2, food: 3, city: 1, culture: 4 }
    },
    {
      id: 'uz', flag: '🇺🇿', nameTh: 'อุซเบกิสถาน', nameEn: 'Uzbekistan', region: 'central-caucasus',
      vibeTh: 'เส้นทางสายไหม ซามาร์คันด์ สถาปัตยกรรมโดมสีฟ้าสุดตระการตา รถไฟความเร็วสูง',
      budgetMin: 38000, budgetMax: 60000, bestMonths: [3, 4, 5, 9, 10, 11], idealDays: [6, 9],
      scores: { nature: 3, adventure: 3, beach: 1, chill: 3, cafe: 3, food: 4, city: 3, culture: 5 }
    },
    {
      id: 'az', flag: '🇦🇿', nameTh: 'อาเซอร์ไบจาน', nameEn: 'Azerbaijan', region: 'central-caucasus',
      vibeTh: 'บากูเมืองไฟ ตึกโมเดิร์นตัดเมืองเก่า ภูเขาคอเคซัส เที่ยวคู่จอร์เจียได้',
      budgetMin: 42000, budgetMax: 68000, bestMonths: [4, 5, 6, 9, 10], idealDays: [5, 8],
      scores: { nature: 4, adventure: 3, beach: 2, chill: 3, cafe: 4, food: 4, city: 4, culture: 5 }
    },
    {
      id: 'am', flag: '🇦🇲', nameTh: 'อาร์เมเนีย', nameEn: 'Armenia', region: 'central-caucasus',
      vibeTh: 'อารามหินกลางหุบเขา วิวเขาอารารัต เมืองเยเรวานสีชมพู เที่ยวต่อจอร์เจียสะดวก',
      budgetMin: 40000, budgetMax: 62000, bestMonths: [5, 6, 9, 10], idealDays: [5, 8],
      scores: { nature: 5, adventure: 3, beach: 1, chill: 4, cafe: 4, food: 4, city: 3, culture: 5 }
    },

    // --- South Asia & Middle East ---
    {
      id: 'np', flag: '🇳🇵', nameTh: 'เนปาล', nameEn: 'Nepal', region: 'south-me',
      vibeTh: 'หิมาลัย ABC / Poon Hill โพคารา สายเดินป่าที่ต้องไปสักครั้งในชีวิต',
      budgetMin: 30000, budgetMax: 55000, bestMonths: [3, 4, 10, 11], idealDays: [7, 12],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 3, cafe: 3, food: 3, city: 2, culture: 5 }
    },
    {
      id: 'in-leh', flag: '🇮🇳', nameTh: 'อินเดีย (เลห์-ลาดักห์ / แคชเมียร์)', nameEn: 'India - Leh Ladakh', region: 'south-me',
      vibeTh: 'ถนนที่สูงที่สุดในโลก ทะเลสาบปันกอง วัดธิเบต โรดทริปสายผจญภัย',
      budgetMin: 35000, budgetMax: 58000, bestMonths: [5, 6, 7, 8, 9], idealDays: [7, 10],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 2, cafe: 2, food: 3, city: 1, culture: 5 }
    },
    {
      id: 'lk', flag: '🇱🇰', nameTh: 'ศรีลังกา', nameEn: 'Sri Lanka', region: 'south-me',
      vibeTh: 'รถไฟกลางไร่ชา ซาฟารี ทะเลใต้ เมืองโบราณ ครบภูเขา-ทะเลในทริปเดียว',
      budgetMin: 30000, budgetMax: 52000, bestMonths: [12, 1, 2, 3, 4], idealDays: [6, 9],
      scores: { nature: 5, adventure: 4, beach: 4, chill: 4, cafe: 3, food: 4, city: 2, culture: 5 }
    },
    {
      id: 'mv', flag: '🇲🇻', nameTh: 'มัลดีฟส์', nameEn: 'Maldives', region: 'south-me',
      vibeTh: 'วิลล่ากลางน้ำ ทะเลใสกริ๊ง ดำน้ำปะการัง พักผ่อนฮีลใจเต็มพิกัด',
      budgetMin: 45000, budgetMax: 110000, bestMonths: [11, 12, 1, 2, 3, 4], idealDays: [4, 6],
      scores: { nature: 3, adventure: 3, beach: 5, chill: 5, cafe: 3, food: 3, city: 1, culture: 1 }
    },
    {
      id: 'bt', flag: '🇧🇹', nameTh: 'ภูฏาน', nameEn: 'Bhutan', region: 'south-me',
      vibeTh: 'วัดถ้ำพยัคฆ์เหิน หุบเขาหิมาลัย ธรรมชาติบริสุทธิ์ สงบไม่พลุกพล่าน',
      budgetMin: 70000, budgetMax: 110000, bestMonths: [3, 4, 5, 10, 11], idealDays: [6, 8],
      scores: { nature: 5, adventure: 4, beach: 1, chill: 4, cafe: 2, food: 3, city: 1, culture: 5 }
    },
    {
      id: 'tr', flag: '🇹🇷', nameTh: 'ตุรกี', nameEn: 'Turkey', region: 'south-me',
      vibeTh: 'บอลลูนคัปปาโดเกีย อิสตันบูล สองทวีป ทะเลเมดิเตอร์เรเนียน ถ่ายรูปปังทุกมุม',
      budgetMin: 50000, budgetMax: 85000, bestMonths: [4, 5, 9, 10], idealDays: [8, 11],
      scores: { nature: 4, adventure: 4, beach: 3, chill: 3, cafe: 5, food: 5, city: 4, culture: 5 }
    },
    {
      id: 'jo', flag: '🇯🇴', nameTh: 'จอร์แดน', nameEn: 'Jordan', region: 'south-me',
      vibeTh: 'นครเพตรา ทะเลทรายวาดิรัม ลอยตัวทะเลเดดซี อลังการเหมือนดาวอังคาร',
      budgetMin: 55000, budgetMax: 85000, bestMonths: [3, 4, 5, 10, 11], idealDays: [6, 8],
      scores: { nature: 5, adventure: 4, beach: 2, chill: 3, cafe: 3, food: 4, city: 2, culture: 5 }
    },
    {
      id: 'ae', flag: '🇦🇪', nameTh: 'ดูไบ / สหรัฐอาหรับเอมิเรตส์', nameEn: 'Dubai / UAE', region: 'south-me',
      vibeTh: 'เมืองอนาคต ตึกสูงที่สุดในโลก ซาฟารีทะเลทราย ช้อปปิ้งหรูหรา',
      budgetMin: 45000, budgetMax: 85000, bestMonths: [11, 12, 1, 2, 3], idealDays: [4, 6],
      scores: { nature: 2, adventure: 4, beach: 3, chill: 4, cafe: 5, food: 4, city: 5, culture: 3 }
    },
    {
      id: 'om', flag: '🇴🇲', nameTh: 'โอมาน', nameEn: 'Oman', region: 'south-me',
      vibeTh: 'โอเอซิสวาดิ ทะเลทรายสีทอง แกรนด์แคนยอนอาหรับ โรดทริปสงบปลอดภัย',
      budgetMin: 50000, budgetMax: 80000, bestMonths: [11, 12, 1, 2, 3], idealDays: [6, 8],
      scores: { nature: 5, adventure: 4, beach: 4, chill: 4, cafe: 2, food: 3, city: 2, culture: 4 }
    },

    // --- Europe (Including Italy!) ---
    {
      id: 'it', flag: '🇮🇹', nameTh: 'อิตาลี', nameEn: 'Italy', region: 'europe',
      vibeTh: 'โดโลไมต์ โรม ฟลอเรนซ์ อมาลฟี พาสต้า พิซซ่า เจลาโต้ ครบทั้งภูเขา ทะเล ศิลปะ',
      budgetMin: 75000, budgetMax: 130000, bestMonths: [4, 5, 6, 9, 10], idealDays: [8, 14],
      scores: { nature: 5, adventure: 4, beach: 4, chill: 4, cafe: 5, food: 5, city: 5, culture: 5 }
    },
    {
      id: 'ch', flag: '🇨🇭', nameTh: 'สวิตเซอร์แลนด์', nameEn: 'Switzerland', region: 'europe',
      vibeTh: 'รถไฟชมวิวแอลป์ ทะเลสาบสีเทอร์ควอยซ์ เดินเขา วิวโปสการ์ดทุกก้าว',
      budgetMin: 95000, budgetMax: 160000, bestMonths: [5, 6, 7, 8, 9, 12, 1, 2], idealDays: [7, 11],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 4, cafe: 4, food: 3, city: 3, culture: 3 }
    },
    {
      id: 'fr', flag: '🇫🇷', nameTh: 'ฝรั่งเศส', nameEn: 'France', region: 'europe',
      vibeTh: 'ปารีส ช้อปปิ้ง คาเฟ่ เบเกอรี่ โปรวองซ์ ชาโมนิกซ์ ศิลปะระดับโลก',
      budgetMin: 80000, budgetMax: 140000, bestMonths: [4, 5, 6, 9, 10], idealDays: [8, 12],
      scores: { nature: 4, adventure: 3, beach: 3, chill: 4, cafe: 5, food: 5, city: 5, culture: 5 }
    },
    {
      id: 'at', flag: '🇦🇹', nameTh: 'ออสเตรีย', nameEn: 'Austria', region: 'europe',
      vibeTh: 'ฮัลล์ชตัทท์ เวียนนา ทิโรล ภูเขาแอลป์สวยในงบเบากว่าสวิส',
      budgetMin: 70000, budgetMax: 115000, bestMonths: [5, 6, 7, 8, 9, 12], idealDays: [7, 10],
      scores: { nature: 5, adventure: 4, beach: 1, chill: 4, cafe: 5, food: 4, city: 4, culture: 5 }
    },
    {
      id: 'de', flag: '🇩🇪', nameTh: 'เยอรมนี', nameEn: 'Germany', region: 'europe',
      vibeTh: 'ปราสาทบาวาเรีย โรดทริปออโตบาห์น เทือกเขาแอลป์ ตลาดคริสต์มาส',
      budgetMin: 70000, budgetMax: 115000, bestMonths: [5, 6, 7, 9, 10, 12], idealDays: [7, 11],
      scores: { nature: 4, adventure: 3, beach: 1, chill: 3, cafe: 4, food: 4, city: 4, culture: 5 }
    },
    {
      id: 'no', flag: '🇳🇴', nameTh: 'นอร์เวย์', nameEn: 'Norway', region: 'europe',
      vibeTh: 'ฟยอร์ดอลังการ โลโฟเทน แสงเหนือ ถนนแอตแลนติก โรดทริปในฝัน',
      budgetMin: 95000, budgetMax: 160000, bestMonths: [6, 7, 8, 9, 2, 3], idealDays: [8, 12],
      scores: { nature: 5, adventure: 5, beach: 2, chill: 4, cafe: 3, food: 3, city: 2, culture: 3 }
    },
    {
      id: 'is', flag: '🇮🇸', nameTh: 'ไอซ์แลนด์', nameEn: 'Iceland', region: 'europe',
      vibeTh: 'ขับรถรอบเกาะ ธารน้ำแข็ง น้ำตกยักษ์ บ่อน้ำพุร้อน แสงเหนือ',
      budgetMin: 100000, budgetMax: 170000, bestMonths: [6, 7, 8, 9, 10, 2, 3], idealDays: [8, 12],
      scores: { nature: 5, adventure: 5, beach: 2, chill: 4, cafe: 3, food: 3, city: 2, culture: 2 }
    },
    {
      id: 'uk', flag: '🇬🇧', nameTh: 'สหราชอาณาจักร (ลอนดอน / สกอตแลนด์)', nameEn: 'United Kingdom', region: 'europe',
      vibeTh: 'ลอนดอน ช้อปปิ้ง มิวเซียม ไฮแลนด์สกอตแลนด์ เมืองชนบทคอตส์โวลส์',
      budgetMin: 80000, budgetMax: 135000, bestMonths: [5, 6, 7, 8, 9], idealDays: [8, 12],
      scores: { nature: 4, adventure: 3, beach: 1, chill: 3, cafe: 5, food: 4, city: 5, culture: 5 }
    },
    {
      id: 'es', flag: '🇪🇸', nameTh: 'สเปน', nameEn: 'Spain', region: 'europe',
      vibeTh: 'บาร์เซโลนา ทาปาส สถาปัตยกรรมเกาดี้ ชายฝั่งแดดสวย เมืองมีชีวิตชีวา',
      budgetMin: 72000, budgetMax: 120000, bestMonths: [4, 5, 6, 9, 10], idealDays: [8, 12],
      scores: { nature: 3, adventure: 3, beach: 4, chill: 4, cafe: 5, food: 5, city: 5, culture: 5 }
    },
    {
      id: 'pt', flag: '🇵🇹', nameTh: 'โปรตุเกส', nameEn: 'Portugal', region: 'europe',
      vibeTh: 'ลิสบอน ปอร์โต้ รถรางสีเหลือง ชายฝั่งอัลการ์ฟ ทาร์ตไข่ ยุโรปงบน่ารัก',
      budgetMin: 68000, budgetMax: 110000, bestMonths: [4, 5, 6, 9, 10], idealDays: [7, 10],
      scores: { nature: 4, adventure: 3, beach: 4, chill: 5, cafe: 5, food: 5, city: 4, culture: 5 }
    },
    {
      id: 'gr', flag: '🇬🇷', nameTh: 'กรีซ', nameEn: 'Greece', region: 'europe',
      vibeTh: 'ซานโตรินี หมู่เกาะสีขาว-น้ำเงิน ทะเลอีเจียน วิหารโบราณเอเธนส์',
      budgetMin: 75000, budgetMax: 125000, bestMonths: [5, 6, 9, 10], idealDays: [7, 10],
      scores: { nature: 4, adventure: 3, beach: 5, chill: 5, cafe: 5, food: 5, city: 3, culture: 5 }
    },
    {
      id: 'cz', flag: '🇨🇿', nameTh: 'เช็กเกีย (ปราก)', nameEn: 'Czechia', region: 'europe',
      vibeTh: 'เมืองเทพนิยาย เชสกี้ครุมลอฟ ปราสาทสวย ค่าครองชีพยุโรปที่จับต้องได้',
      budgetMin: 62000, budgetMax: 100000, bestMonths: [4, 5, 6, 9, 10, 12], idealDays: [6, 9],
      scores: { nature: 3, adventure: 2, beach: 1, chill: 4, cafe: 5, food: 4, city: 4, culture: 5 }
    },
    {
      id: 'hr', flag: '🇭🇷', nameTh: 'โครเอเชีย', nameEn: 'Croatia', region: 'europe',
      vibeTh: 'ดูบรอฟนิก ทะเลเอเดรียติก อุทยานพลิตวิเซ่ โรดทริปริมทะเลสุดสวย',
      budgetMin: 70000, budgetMax: 115000, bestMonths: [5, 6, 9, 10], idealDays: [7, 10],
      scores: { nature: 5, adventure: 4, beach: 5, chill: 4, cafe: 4, food: 4, city: 3, culture: 5 }
    },
    {
      id: 'fi', flag: '🇫🇮', nameTh: 'ฟินแลนด์ (แลปแลนด์)', nameEn: 'Finland', region: 'europe',
      vibeTh: 'ล่าแสงเหนือ บ้านอิกลูกระจก ซานต้าคลอส นั่งเลื่อนฮัสกี้ ซาวน่าหิมะ',
      budgetMin: 95000, budgetMax: 155000, bestMonths: [12, 1, 2, 3], idealDays: [7, 10],
      scores: { nature: 5, adventure: 4, beach: 1, chill: 5, cafe: 4, food: 3, city: 3, culture: 3 }
    },

    // --- Oceania, Americas & Africa ---
    {
      id: 'nz', flag: '🇳🇿', nameTh: 'นิวซีแลนด์ (เกาะใต้)', nameEn: 'New Zealand', region: 'oceania-americas',
      vibeTh: 'ขับรถบ้าน/เช่ารถ เกาะใต้ ควีนส์ทาวน์ มิลฟอร์ดซาวด์ ธรรมชาติบริสุทธิ์อันดับต้นๆ',
      budgetMin: 75000, budgetMax: 130000, bestMonths: [11, 12, 1, 2, 3, 4], idealDays: [9, 14],
      scores: { nature: 5, adventure: 5, beach: 3, chill: 4, cafe: 4, food: 4, city: 2, culture: 2 }
    },
    {
      id: 'au', flag: '🇦🇺', nameTh: 'ออสเตรเลีย (เมลเบิร์น / ซิดนีย์)', nameEn: 'Australia', region: 'oceania-americas',
      vibeTh: 'เมลเบิร์นเมืองกาแฟ Great Ocean Road ชายหาด สัตว์ป่า เที่ยวง่ายบินตรง',
      budgetMin: 60000, budgetMax: 105000, bestMonths: [3, 4, 5, 9, 10, 11], idealDays: [7, 10],
      scores: { nature: 4, adventure: 4, beach: 4, chill: 4, cafe: 5, food: 4, city: 5, culture: 3 }
    },
    {
      id: 'us', flag: '🇺🇸', nameTh: 'สหรัฐอเมริกา (West Coast / อุทยาน)', nameEn: 'United States', region: 'oceania-americas',
      vibeTh: 'แกรนด์แคนยอน โยเซมิตี นิวยอร์ก โรดทริปยิ่งใหญ่ ช้อปปิ้งจัดเต็ม',
      budgetMin: 100000, budgetMax: 180000, bestMonths: [4, 5, 6, 9, 10], idealDays: [10, 15],
      scores: { nature: 5, adventure: 4, beach: 3, chill: 3, cafe: 4, food: 4, city: 5, culture: 3 }
    },
    {
      id: 'ca', flag: '🇨🇦', nameTh: 'แคนาดา (Banff / Rockies)', nameEn: 'Canada', region: 'oceania-americas',
      vibeTh: 'เทือกเขาร็อกกี้ ทะเลสาบหลุยส์ ใบไม้เปลี่ยนสี เมเปิ้ล โรดทริปธรรมชาติ',
      budgetMin: 95000, budgetMax: 165000, bestMonths: [6, 7, 8, 9, 10], idealDays: [9, 14],
      scores: { nature: 5, adventure: 5, beach: 1, chill: 4, cafe: 4, food: 4, city: 4, culture: 3 }
    },
    {
      id: 'ma', flag: '🇲🇦', nameTh: 'โมร็อกโก', nameEn: 'Morocco', region: 'oceania-americas',
      vibeTh: 'เมืองสีฟ้าเชฟชาอูน ขี่อูฐซาฮาร่า มาร์ราเกช ริยาดถ่ายรูปสุดยูนีค',
      budgetMin: 65000, budgetMax: 105000, bestMonths: [3, 4, 5, 10, 11], idealDays: [8, 11],
      scores: { nature: 4, adventure: 4, beach: 2, chill: 3, cafe: 4, food: 4, city: 3, culture: 5 }
    },
    {
      id: 'eg', flag: '🇪🇬', nameTh: 'อียิปต์', nameEn: 'Egypt', region: 'oceania-americas',
      vibeTh: 'พีระมิด ล่องเรือแม่น้ำไนล์ ทะเลแดง ดำน้ำ ประวัติศาสตร์อารยธรรมโบราณ',
      budgetMin: 55000, budgetMax: 90000, bestMonths: [10, 11, 12, 1, 2, 3], idealDays: [7, 10],
      scores: { nature: 3, adventure: 4, beach: 4, chill: 3, cafe: 2, food: 3, city: 3, culture: 5 }
    }
  ];

  const DEST_BY_ID = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d]));

  /**
   * Realistic 5-person Thai friend group sample dataset
   * Showcases consensus (Nature, Food, Photo) vs divergence (City/Shopping, Adventure, Beach)
   * and rich overlap across Japan, Georgia, Kazakhstan, Kyrgyzstan, Italy!
   */
  const SAMPLE_GROUP_TITLE = 'ทริปแก๊งเพื่อน 2026–2027 (ตัวอย่าง)';
  const SAMPLE_RESPONSES = [
    {
      id: 'sample-meen',
      name: 'มีน',
      color: '#0F6B5E',
      scores: { nature: 5, adventure: 4, beach: 2, chill: 3, cafe: 4, food: 5, city: 3, culture: 4 },
      pace: 'balanced',
      transport: 'selfdrive',
      stay: 'mid',
      countries: ['ge', 'jp', 'kz', 'it'],
      topPicks: ['ge', 'jp'],
      customCountries: [],
      months: [4, 5, 10, 11],
      preferredMonths: [10, 11],
      seasons: ['autumn', 'spring'],
      duration: '7-9',
      budgetMin: 40000,
      budgetMax: 65000,
      notes: 'ขับรถใบขับขี่สากลได้ อยากได้วิวภูเขาสวยๆ กับอาหารอร่อย',
      updatedAt: '2026-11-28T10:15:00.000Z'
    },
    {
      id: 'sample-pete',
      name: 'พีท',
      color: '#C9643B',
      scores: { nature: 5, adventure: 5, beach: 2, chill: 2, cafe: 3, food: 4, city: 2, culture: 4 },
      pace: 'packed',
      transport: 'selfdrive',
      stay: 'mid',
      countries: ['kz', 'kg', 'ge', 'cn-xinjiang', 'nz'],
      topPicks: ['kg', 'kz', 'ge'],
      customCountries: [],
      months: [6, 7, 9, 10, 11],
      preferredMonths: [9, 10],
      seasons: ['autumn', 'summer'],
      duration: '7-9',
      budgetMin: 35000,
      budgetMax: 60000,
      notes: 'อยากลองเอเชียกลางหรือจอร์เจีย โรดทริปภูเขาอลังๆ',
      updatedAt: '2026-11-28T11:40:00.000Z'
    },
    {
      id: 'sample-praew',
      name: 'แพรว',
      color: '#2B4C7E',
      scores: { nature: 4, adventure: 2, beach: 4, chill: 5, cafe: 5, food: 5, city: 5, culture: 4 },
      pace: 'slow',
      transport: 'private',
      stay: 'mid',
      countries: ['jp', 'it', 'ge', 'tw', 'kr'],
      topPicks: ['jp', 'it'],
      customCountries: [],
      months: [3, 4, 10, 11, 12],
      preferredMonths: [4, 10],
      seasons: ['autumn', 'spring'],
      duration: '7-9',
      budgetMin: 45000,
      budgetMax: 80000,
      notes: 'ขอมีคาเฟ่ถ่ายรูปกับวันช้อปปิ้งสักวันสองวันนะ ไม่เดินป่าโหดมาก',
      updatedAt: '2026-11-29T09:20:00.000Z'
    },
    {
      id: 'sample-boss',
      name: 'บอส',
      color: '#B8821B',
      scores: { nature: 4, adventure: 3, beach: 3, chill: 4, cafe: 4, food: 5, city: 4, culture: 5 },
      pace: 'balanced',
      transport: 'flexible',
      stay: 'mid',
      countries: ['jp', 'ge', 'cn', 'it', 'tr'],
      topPicks: ['ge', 'cn'],
      customCountries: [],
      months: [4, 5, 9, 10, 11],
      preferredMonths: [10, 11],
      seasons: ['autumn', 'spring'],
      duration: '7-9',
      budgetMin: 35000,
      budgetMax: 60000,
      notes: 'สายกิน เน้นร้านโลคอล + วิวสวย งบไม่เกิน 6 หมื่นกำลังสวย',
      updatedAt: '2026-11-29T14:05:00.000Z'
    },
    {
      id: 'sample-namtan',
      name: 'น้ำตาล',
      color: '#7D3C5C',
      scores: { nature: 5, adventure: 3, beach: 3, chill: 4, cafe: 5, food: 4, city: 3, culture: 4 },
      pace: 'balanced',
      transport: 'private',
      stay: 'luxury',
      countries: ['ge', 'kz', 'jp', 'it', 'ch'],
      topPicks: ['it', 'ge'],
      customCountries: [],
      months: [4, 10, 11],
      preferredMonths: [10],
      seasons: ['autumn', 'winter'],
      duration: '7-9',
      budgetMin: 45000,
      budgetMax: 85000,
      notes: 'ขอที่พักสวยๆ สักคืนสองคืน + ใบไม้เปลี่ยนสีจะฟินมาก',
      updatedAt: '2026-11-30T08:50:00.000Z'
    }
  ];

  function getTraitLabel(group, value) {
    const list = TRAITS[group] || [];
    const found = list.find((item) => item.value === value);
    return found ? found.label : value || '-';
  }

  function getSeasonLabel(value) {
    const found = SEASONS.find((s) => s.value === value);
    return found ? found.label : value;
  }

  function getDurationLabel(value) {
    const found = DURATIONS.find((d) => d.value === value);
    return found ? found.label : value || '-';
  }

  function formatTHB(amount) {
    const num = Math.round(Number(amount) || 0);
    return '฿' + num.toLocaleString('th-TH');
  }

  function formatShortTHB(amount) {
    const num = Math.round(Number(amount) || 0);
    if (num >= 1000) {
      const k = num / 1000;
      return '฿' + (Number.isInteger(k) ? k : k.toFixed(1)) + 'k';
    }
    return '฿' + num;
  }

  TF.Data = {
    AXES,
    SCALE_LABELS,
    STYLE_PRESETS,
    TRAITS,
    MONTHS,
    SEASONS,
    DURATIONS,
    BUDGET_PRESETS,
    PARTICIPANT_COLORS,
    REGIONS,
    DESTINATIONS,
    DEST_BY_ID,
    SAMPLE_GROUP_TITLE,
    SAMPLE_RESPONSES,
    getTraitLabel,
    getSeasonLabel,
    getDurationLabel,
    formatTHB,
    formatShortTHB
  };
})(window);
