/**
 * KaviKanvas Configuration
 * ----------------------
 * Holds canvas dimensions, supported languages, Google Fonts pairings,
 * mood keywords (English, Hindi, Urdu/Roman Urdu, Gujarati), and sample poems.
 * No API keys or external secrets live here.
 */

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1350; // 4:5 Instagram Portrait Post

// Safe visual margins inside the 1080x1350 frame (in pixels)
export const SAFE_PADDING_X = 76;
export const SAFE_PADDING_Y = 84;

// WCAG 2.1 AA minimum contrast ratio target for text legibility
export const WCAG_AA_CONTRAST = 4.5;

// Language metadata + script detection + safe line-height multipliers
export const LANGUAGES = {
  en: {
    code: 'en',
    label: 'English',
    dir: 'ltr',
    // Line-height multiplier so ascenders/descenders breathe nicely
    lineHeight: 1.38,
    maxFontSize: 78,
    minFontSize: 28,
    defaultFont: 'Playfair Display',
    fallbackStack: 'Georgia, "Times New Roman", serif',
  },
  hi: {
    code: 'hi',
    label: 'हिन्दी (Hindi)',
    dir: 'ltr',
    // Devanagari matras (ि ी ु ू े ै) need extra vertical room so nothing clips
    lineHeight: 1.56,
    maxFontSize: 72,
    minFontSize: 28,
    defaultFont: 'Tiro Devanagari Hindi',
    fallbackStack: '"Noto Sans Devanagari", "Kohinoor Devanagari", sans-serif',
  },
  ur: {
    code: 'ur',
    label: 'اردو (Urdu)',
    dir: 'rtl',
    // Nastaliq script slopes steeply vertically — generous line-height prevents overlap
    lineHeight: 2.15,
    maxFontSize: 66,
    minFontSize: 26,
    defaultFont: 'Noto Nastaliq Urdu',
    fallbackStack: '"Noto Nastaliq Urdu", "Noto Naskh Arabic", Tahoma, serif',
  },
  gu: {
    code: 'gu',
    label: 'ગુજરાતી (Gujarati)',
    dir: 'ltr',
    // Extra breathing room for Gujarati vowel signs above/below the baseline
    lineHeight: 1.58,
    maxFontSize: 72,
    minFontSize: 28,
    defaultFont: 'Noto Serif Gujarati',
    fallbackStack: '"Noto Sans Gujarati", "Shruti", sans-serif',
  },
};

// Curated Google Fonts catalog organized by script.
// Every font listed here is loaded via <link> in index.html.
export const FONTS = [
  // English / Latin
  { id: 'Playfair Display', label: 'Playfair Display', lang: 'en', weight: 500, italicSupport: true, style: 'serif', mood: ['love', 'melancholy', 'night', 'editorial'] },
  { id: 'Cormorant Garamond', label: 'Cormorant Garamond', lang: 'en', weight: 500, italicSupport: true, style: 'serif', mood: ['calm', 'spiritual', 'love', 'melancholy'] },
  { id: 'Lora', label: 'Lora', lang: 'en', weight: 400, italicSupport: true, style: 'serif', mood: ['nature', 'hope', 'editorial'] },
  { id: 'DM Sans', label: 'DM Sans', lang: 'en', weight: 500, italicSupport: false, style: 'sans', mood: ['strength', 'hope', 'minimal'] },
  { id: 'Caveat', label: 'Caveat (Handwritten)', lang: 'en', weight: 600, italicSupport: false, style: 'script', mood: ['love', 'nature', 'hope'] },

  // Hindi (Devanagari)
  { id: 'Tiro Devanagari Hindi', label: 'Tiro Devanagari', lang: 'hi', weight: 400, italicSupport: true, style: 'serif', mood: ['calm', 'love', 'melancholy', 'spiritual'] },
  { id: 'Noto Serif Devanagari', label: 'Noto Serif Hindi', lang: 'hi', weight: 500, italicSupport: false, style: 'serif', mood: ['editorial', 'night', 'hope'] },
  { id: 'Rozha One', label: 'Rozha One (Display)', lang: 'hi', weight: 400, italicSupport: false, style: 'display', mood: ['strength', 'cinema', 'love'] },
  { id: 'Noto Sans Devanagari', label: 'Noto Sans Hindi', lang: 'hi', weight: 500, italicSupport: false, style: 'sans', mood: ['minimal', 'nature', 'calm'] },

  // Urdu (Arabic/Nastaliq RTL)
  { id: 'Noto Nastaliq Urdu', label: 'Noto Nastaliq Urdu', lang: 'ur', weight: 400, italicSupport: false, style: 'serif', mood: ['love', 'melancholy', 'night', 'calm', 'spiritual'] },
  { id: 'Gulzar', label: 'Gulzar (Classic)', lang: 'ur', weight: 400, italicSupport: false, style: 'display', mood: ['cinema', 'love', 'strength'] },
  { id: 'Noto Naskh Arabic', label: 'Noto Naskh (Clean)', lang: 'ur', weight: 500, italicSupport: false, style: 'sans', mood: ['minimal', 'hope', 'nature'] },

  // Gujarati
  { id: 'Noto Serif Gujarati', label: 'Noto Serif Gujarati', lang: 'gu', weight: 500, italicSupport: false, style: 'serif', mood: ['love', 'melancholy', 'spiritual', 'calm'] },
  { id: 'Anek Gujarati', label: 'Anek Gujarati', lang: 'gu', weight: 500, italicSupport: false, style: 'sans', mood: ['minimal', 'hope', 'nature', 'strength'] },
  { id: 'Shrikhand', label: 'Shrikhand (Expressive)', lang: 'gu', weight: 400, italicSupport: false, style: 'display', mood: ['cinema', 'love', 'strength'] },
  { id: 'Noto Sans Gujarati', label: 'Noto Sans Gujarati', lang: 'gu', weight: 500, italicSupport: false, style: 'sans', mood: ['editorial', 'calm'] },
];

// Secondary font for the small poet signature line below the poem
export const SIGNATURE_FONTS = {
  en: 'DM Sans',
  hi: 'Noto Sans Devanagari',
  ur: 'Noto Naskh Arabic',
  gu: 'Noto Sans Gujarati',
};

// Nine anchor positions inside the 4:5 canvas (normalized 0..1 coordinates)
export const REGION_ANCHORS = [
  { id: 'top-left', label: 'Top Left', x: 0.08, y: 0.08, w: 0.72, h: 0.34, align: 'left' },
  { id: 'top-center', label: 'Top Center', x: 0.08, y: 0.08, w: 0.84, h: 0.34, align: 'center' },
  { id: 'top-right', label: 'Top Right', x: 0.20, y: 0.08, w: 0.72, h: 0.34, align: 'right' },
  { id: 'mid-left', label: 'Middle Left', x: 0.08, y: 0.30, w: 0.72, h: 0.40, align: 'left' },
  { id: 'center', label: 'Center', x: 0.08, y: 0.28, w: 0.84, h: 0.44, align: 'center' },
  { id: 'mid-right', label: 'Middle Right', x: 0.20, y: 0.30, w: 0.72, h: 0.40, align: 'right' },
  { id: 'bottom-left', label: 'Bottom Left', x: 0.08, y: 0.56, w: 0.72, h: 0.36, align: 'left' },
  { id: 'bottom-center', label: 'Bottom Center', x: 0.08, y: 0.56, w: 0.84, h: 0.36, align: 'center' },
  { id: 'bottom-right', label: 'Bottom Right', x: 0.20, y: 0.56, w: 0.72, h: 0.36, align: 'right' },
];

// Offline keyword dictionaries to estimate mood before Phase 2 AI arrives
export const MOOD_KEYWORDS = {
  love: [
    'love', 'heart', 'kiss', 'beloved', 'darling', 'warm', 'touch', 'eyes', 'hold', 'forever',
    'इश्क़', 'इश्क', 'प्यार', 'दिल', 'मोहब्बत', 'चाहत', 'याद', 'आँखें', 'साँस', 'ishq', 'pyar', 'pyaar', 'dil', 'mohabbat', 'yaad',
    'محبت', 'عشق', 'دل', 'پیار', 'آئینہ', 'آنکھیں', 'یاد', 'جان', 'چاہت',
    'પ્રેમ', 'હૃદય', 'દિલ', 'યાદ', 'સ્નેહ', 'આંખ', 'વહાલ',
  ],
  melancholy: [
    'alone', 'lonely', 'rain', 'tears', 'cry', 'empty', 'goodbye', 'lost', 'fade', 'ache', 'silent', 'miss', 'broken', 'shadow', 'dust',
    'तन्हा', 'अकेला', 'आँसू', 'दर्द', 'ख़ामोश', 'खामोश', 'अलविदा', 'सूना', 'गम', 'ग़म', 'tanha', 'aansu', 'dard', 'khamosh', 'gham',
    'تنہا', 'اداس', 'آنسو', 'درد', 'خاموش', 'غم', 'جدائی', 'سفر', 'بکھر', 'الوداع',
    'એકલતા', 'આંસુ', 'દર્દ', 'મૌન', 'વિરહ', 'ખોવાય', 'ઉદાસ', 'સૂનું',
  ],
  night: [
    'night', 'moon', 'stars', 'midnight', 'dark', 'sleep', 'dream', 'sky', 'silver', 'lantern', 'glow',
    'रात', 'चाँद', 'चांद', 'सितारे', 'तारे', 'अँधेरा', 'ख़्वाब', 'ख्वाब', 'सपने', 'raat', 'chaand', 'chand', 'sitare', 'khwab',
    'رات', 'چاند', 'ستارے', 'خواب', 'اندھیرا', 'نیند', 'آسمان', 'تارے',
    'રાત', 'ચાંદ', 'તારા', 'સ્વપ્ન', 'અંધારું', 'આકાશ', 'રાત્રી',
  ],
  hope: [
    'hope', 'morning', 'dawn', 'sunrise', 'light', 'bloom', 'rise', 'wings', 'tomorrow', 'begin', 'shine', 'gold', 'smile',
    'सुबह', 'उम्मीद', 'रोशनी', 'सवेरा', 'किरण', 'आशा', 'सूरज', 'खिल', 'subah', 'umeed', 'roshni', 'savera', 'kiran',
    'صبح', 'امید', 'روشنی', 'سویرا', 'کرن', 'سورج', 'کل', 'اٹھ',
    'સવાર', 'આશા', 'પ્રકાશ', 'કિરણ', 'સૂરજ', 'નવી', 'ઉષા',
  ],
  nature: [
    'rain', 'wind', 'breeze', 'sea', 'ocean', 'river', 'mountain', 'leaf', 'leaves', 'tree', 'flower', 'petals', 'earth', 'garden', 'cloud', 'storm', 'forest',
    'बारिश', 'हवा', 'फूल', 'नदी', 'पहाड़', 'बादल', 'धूप', 'मिट्टी', 'सावन', 'बाग़', 'baarish', 'barish', 'hawa', 'phool', 'badal',
    'بارش', 'ہوا', 'پھول', 'دریا', 'بادل', 'خزاں', 'بہار', 'باغ', 'مٹی',
    'વરસાદ', 'પવન', 'ફૂલ', 'નદી', 'વાદળ', 'ધરતી', 'વૃક્ષ', 'પાંદડું',
  ],
  spiritual: [
    'soul', 'god', 'prayer', 'grace', 'peace', 'divine', 'temple', 'sacred', 'breath', 'truth', 'eternal', 'faith', 'bless',
    'रूह', 'आत्मा', 'दुआ', 'प्रार्थना', 'ईश्वर', 'ख़ुदा', 'खुदा', 'सुकून', 'सत्य', 'शांति', 'rooh', 'dua', 'khuda', 'sukoon',
    'روح', 'دعا', 'خدا', 'سکون', 'نماز', 'رب', 'عبادت', 'سجدہ',
    'આત્મા', 'પ્રાર્થના', 'ઈશ્વર', 'શાંતિ', 'સત્ય', 'ભક્તિ', 'મન',
  ],
  strength: [
    'fire', 'storm', 'strong', 'brave', 'fight', 'stand', 'burn', 'wild', 'thunder', 'warrior', 'fearless', 'courage', 'voice',
    'आग', 'तूफ़ान', 'हौसला', 'जुनून', 'हिम्मत', 'ताक़त', 'चिंगारी', 'लड़', 'aag', 'toofan', 'hausla', 'junoon', 'himmat',
    'آگ', 'طوفان', 'حوصلہ', 'جنون', 'ہمت', 'آواز', 'عزم',
    'આગ', 'તોફાન', 'હિંમત', 'શક્તિ', 'જુસ્સો', 'અવાજ', 'સંઘર્ષ',
  ],
  calm: [
    'still', 'quiet', 'soft', 'gentle', 'slow', 'calm', 'rest', 'tea', 'coffee', 'breeze', 'pause', 'home', 'peace',
    'शांत', 'सुकून', 'धीमे', 'ठहर', 'चाय', 'आराम', 'घर', 'sukoon', 'shaant', 'dheeme', 'chai',
    'پرسکون', 'آرام', 'گھر', 'چائے', 'ٹھہر', 'نرم',
    'શાંત', 'ધીમે', 'વિરામ', 'ઘર', 'ચા', 'હળવું',
  ],
};

// Human-friendly mood labels shown in the UI badge
export const MOOD_LABELS = {
  love: 'Warm Romance',
  melancholy: 'Quiet Melancholy',
  night: 'Midnight Stillness',
  hope: 'Golden Hope',
  nature: 'Earth & Rain',
  spiritual: 'Soulful & Sacred',
  strength: 'Fierce Courage',
  calm: 'Editorial Calm',
};

// Ready-to-try sample poems in all 4 languages so users can test in 1 tap
export const SAMPLE_POEMS = [
  {
    lang: 'en',
    label: 'English',
    text: 'Between the noise of who we were\nand the quiet of who we are becoming,\nthere is a soft lantern\nwaiting to be lit.',
    signature: '— Anonymous',
  },
  {
    lang: 'hi',
    label: 'हिन्दी',
    text: 'ख़ामोश शाम की दहलीज़ पर,\nकुछ अनकहे अल्फ़ाज़ ठहर गए,\nजैसे बारिश की पहली बूँद ने\nसूखी मिट्टी से गुफ़्तगू की हो।',
    signature: '— कवि',
  },
  {
    lang: 'ur',
    label: 'اردو',
    text: 'ہم نے ہر شام چراغوں کی طرح جلتے دیکھا\nتیری یادوں کو ہواؤں میں بکھرتے دیکھا\nکوئی آہٹ نہ ہوئی، پھر بھی یہ دل جاگتا رہا\nچاند کو شب کے کنارے سے اترتے دیکھا',
    signature: '— شاعر',
  },
  {
    lang: 'gu',
    label: 'ગુજરાતી',
    text: 'સાંજના આછા અજવાળે\nમનના એકાંત ખૂણે,\nતારી એક મીઠી યાદ\nદીવા જેમ પ્રગટી ઊઠી.',
    signature: '— કવિ',
  },
];

// Phase 2 optional Cloudflare Worker endpoint (no secrets in client code!).
// Leave blank to stay 100% offline, or set your deployed Worker URL, e.g.:
// 'https://poempost-worker.<your-subdomain>.workers.dev'
export const AI_WORKER_URL = 'https://poempost-worker.makepost.workers.dev';
export const AI_WORKER_URL_STORAGE_KEY = 'poempost.aiWorkerUrl';
export const AI_REQUEST_TIMEOUT_MS = 12000;

// Clean fallback photo gradients used when user taps "Try sample photo"
// (Generated locally on canvas — zero external network requests!)
export const SAMPLE_SCENES = [
  {
    id: 'dusk-mist',
    label: 'Dusk Mist',
    top: '#1b2038',
    mid: '#5f465e',
    bot: '#cf8c68',
    glowX: 0.72,
    glowY: 0.56,
    glowColor: '#ffd4a3',
  },
  {
    id: 'monsoon-leaf',
    label: 'Monsoon Teal',
    top: '#102426',
    mid: '#1f4548',
    bot: '#0b1819',
    glowX: 0.30,
    glowY: 0.28,
    glowColor: '#76b5ad',
  },
  {
    id: 'parchment-dawn',
    label: 'Warm Paper',
    top: '#efe6d8',
    mid: '#e2d2bc',
    bot: '#c9b194',
    glowX: 0.55,
    glowY: 0.25,
    glowColor: '#fff9f0',
  },
];
