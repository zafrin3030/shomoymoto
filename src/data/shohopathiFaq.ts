export type FaqLang = 'bn' | 'banglish' | 'en';

export interface ShohopathiFaqEntry {
  id: string;
  /** Keywords & phrases checked case-insensitively in Bangla, English, and Banglish */
  keywords: string[];
  /** Higher weight breaks ties toward more specific intents (e.g. apply > job) */
  priority?: number;
  includeNoticeTable?: boolean;
  replies: {
    bn: string;
    banglish: string;
    en: string;
  };
}

/**
 * Local FAQ engine for সহপাঠী — pre-coded Bangla, English, and Banglish answers
 * so common user questions respond instantly without extra round-trips.
 */
export const SHOHOPATHI_FAQ_ENTRIES: ShohopathiFaqEntry[] = [
  {
    id: 'greeting',
    priority: 1,
    keywords: [
      'hi',
      'hello',
      'hey',
      'assalamu',
      'salam',
      'kemon acho',
      'kemon aso',
      'কেমন আছো',
      'সালাম',
      'হ্যালো',
      'হাই',
    ],
    replies: {
      bn: 'ওয়ালাইকুম আসসালাম! আমি সহপাঠী। সময়মতো ব্যবহার, পরীক্ষার রুটিন, চাকরির লিংক, খরচ লেখা বা অ্যাপ ইনস্টল — যা জানতে চান বাংলায় জিজ্ঞাসা করুন।',
      banglish:
        'Walaikum assalam! Ami Shohopathi. সময়মতো, exam routine, job circular, khoroch lekha ba app install niye ja jante chan likhte paren.',
      en: 'Hello! I am Shohopathi. Ask me anything about using সময়মতো, exam schedules, official job links, expenses, or installing the app.',
    },
  },
  {
    id: 'website-about',
    priority: 2,
    keywords: [
      'ki niye',
      'what is',
      'about',
      'ei website',
      'website ki',
      'website kiser',
      'shomoymoto',
      'সময়মতো',
      'ওয়েবসাইট',
      'কিসের',
      'এটা কী',
      'app ta ki',
    ],
    replies: {
      bn: 'সময়মতো বাংলাদেশি শিক্ষার্থী ও চাকরিপ্রার্থীদের জন্য একটি সহজ ও গোছানো প্ল্যানার।\n• আজকের কাজ, পরীক্ষার রুটিন ও সময়মতো রিমাইন্ডার\n• নোটিশের ছবি থেকে পরীক্ষার সূচি সাজানো\n• যাচাইকৃত সরকারি ও ব্যাংকের চাকরির অফিশিয়াল লিংক\n• নিজের ভাষায় দৈনিক ও মাসিক খরচের হিসাব\n• ব্যক্তিগত ডকুমেন্ট আপনার নিজের Google Drive-এ সংরক্ষণ\n• সম্পূর্ণ ফ্রি ও প্রতিটি ব্যবহারকারীর জন্য আলাদা ব্যক্তিগত।',
      banglish:
        'সময়মতো holo Bangladeshi student ar job-seeker der jonno ekta shohoj daily planner.\n• Ajker kaj, exam routine ar reminder\n• Notice chhobi theke porikkhar date sajano\n• Official government o bank job-er verified link\n• Nijer bhashay daily o monthly khorocher hisab\n• Document apnar nijer Google Drive-e save\n• Shompurno free ar apnar nijer jonno private.',
      en: 'সময়মতো is a calm daily organizer built for Bangladeshi students and job-seekers:\n• Today’s tasks, exam schedules, and deadline reminders\n• Organize exam dates from notice photos\n• Verified government & bank job portal links (apply directly on official sites)\n• Daily & monthly expenses written in your own words\n• Personal files saved inside your own Google Drive\n• Free to use and private to your account.',
    },
  },
  {
    id: 'features-list',
    priority: 3,
    keywords: [
      'feature',
      'ki ki',
      'suvidha',
      'subidha',
      'kya kya',
      'কী কী',
      'ফিচার',
      'সুবিধা',
      'কি কি',
    ],
    replies: {
      bn: 'সময়মতো-তে যে সুবিধাগুলো পাচ্ছেন:\n• কাজ ও ক্যালেন্ডার রিমাইন্ডার (৪৮ ঘণ্টা → ৬ ঘণ্টা → মূল দিন)\n• একাডেমিক রুটিন ও সহপাঠী নোটিশ-ছবি সহায়ক\n• অফিশিয়াল সরকারি চাকরির ডিরেক্টরি ও সার্কুলার লিংক\n• বাংলা বা ইংরেজিতে ফ্রি-টেক্সট দৈনিক ও মাসিক খরচ\n• নিজের Google Drive-এ জীবনবৃত্তান্ত, প্রবেশপত্র ও সনদ সংরক্ষণ\n• ডার্ক/লাইট মোড, বাংলা/ইংরেজি ভাষা ও মোবাইল অ্যাপ ইনস্টল।',
      banglish:
        'সময়মতো-te ei shob feature paben:\n• Task ar calendar reminder (48h → 6h → deadline day)\n• Academic tracker ar Shohopathi notice chhobi helper\n• Official govt o bank job link directory\n• Bangla ba English-e daily/monthly khoroch hisab\n• Apnar nijer Google Drive-e CV, admit card save\n• Dark/light mode, EN/BN language ar phone-e app install.',
      en: 'Everything included in সময়মতো:\n• Tasks, goals, and automatic deadline reminders (48h → 6h → deadline day)\n• Academic prep & Shohopathi notice photo schedule helper\n• Official government & bank job directory links\n• Free-text daily & monthly expenses in any wording you prefer\n• Personal document storage in your own Google Drive\n• Dark/light mode, language toggle, and mobile app install.',
    },
  },
  {
    id: 'free-cost',
    priority: 4,
    keywords: [
      'free',
      'price',
      'cost',
      'paid',
      'tk lagbe',
      'taka lagbe',
      'charge',
      'subscription',
      'naki',
      'ফ্রি',
      'টাকা লাগবে',
      'ফ্রী',
      'পয়সা',
    ],
    replies: {
      bn: 'হ্যাঁ, সময়মতো ব্যবহার সম্পূর্ণ ফ্রি। অ্যাকাউন্ট খোলা, টাস্ক, রিমাইন্ডার, খরচ লেখা বা চাকরির উৎস দেখা — কোনো কিছুর জন্যই টাকা লাগে না।',
      banglish:
        'Ji, সময়মতো bebohar korte kono taka lage na — ekdom free. Account khola, task, reminder, khoroch ba job link shobkichui free.',
      en: 'Yes, সময়মতো is completely free to use. Creating an account, tracking tasks, reminders, job directories, and expenses cost nothing.',
    },
  },
  {
    id: 'job-apply',
    priority: 6,
    keywords: [
      'apply',
      'abedon',
      'aavedon',
      'kivhabe apply',
      'kibhabe apply',
      'apply korbo',
      'form fill',
      'আবেদন',
      'অ্যাপ্লাই',
      'আবেদন করব',
    ],
    replies: {
      bn: 'সময়মতো-তে "চাকরি" বা "সার্কুলার" পেজ থেকে পছন্দের পদের অফিশিয়াল লিংকে ক্লিক করুন। লিংকটি সরাসরি সংশ্লিষ্ট সরকারি বা ব্যাংকের মূল ওয়েবসাইটে খুলবে — আবেদন সেখানেই নিরাপদে সম্পন্ন করবেন। পাশাপাশি সময়মতো-তে ডেডলাইন রিমাইন্ডার সেট করে রাখতে পারবেন।',
      banglish:
        'সময়মতো-er "Jobs / Circulars" page theke official link-e tap korun. Oita shorashori ashol govt ba bank website-e khulbe — apply shekhanei korben. Chaile ekhane shesh tarikh-er reminder set kore rakhte parben.',
      en: 'Open any listing in Jobs or Circulars and tap the official portal link. It takes you directly to the verified government or bank website where you submit your application safely, while letting you save the deadline reminder here.',
    },
  },
  {
    id: 'job-circulars',
    priority: 4,
    keywords: [
      'job',
      'circular',
      'chakri',
      'sarkari',
      'sorkari',
      'bpsc',
      'bank',
      'ntrca',
      'directory',
      'চাকরি',
      'সার্কুলার',
      'বিসিএস',
      'সরকারি',
    ],
    replies: {
      bn: 'মেনু থেকে "চাকরি" বা "সার্কুলার" পেজে যান। এখানে BPSC, বাংলাদেশ ব্যাংক, বিভিন্ন মন্ত্রণালয়, সরকারি বিশ্ববিদ্যালয় ও NTRCA-সহ অফিশিয়াল চাকরির পোর্টাল, বিভাগ/শিক্ষাগত যোগ্যতা অনুযায়ী ফিল্টার এবং সরাসরি লিংক পাবেন।',
      banglish:
        'Menu theke "Jobs / Circulars" page-e jan. Sekhane BPSC, Bangladesh Bank, ministry, public university ar NTRCA-er official portal, filter ar direct link paben.',
      en: 'Go to Jobs or Circulars from the menu. You will find curated official portals (BPSC, Bangladesh Bank, ministries, universities, NTRCA) with division and education filters and direct official links.',
    },
  },
  {
    id: 'expense-daily-monthly',
    priority: 6,
    keywords: [
      'daily',
      'monthly',
      'masik',
      'doinik',
      'hisab',
      'breakdown',
      'total khoroch',
      'মাসিক',
      'দৈনিক',
      'মোট খরচ',
      'হিসাব',
    ],
    replies: {
      bn: 'খরচ পেজে উপরে "দৈনিক" ও "মাসিক" ট্যাব পাবেন। আপনার লেখা একই জায়গার নাম (যেমন "বাজার" বা "রিকশা ভাড়া") অনুযায়ী দৈনিক ও পুরো মাসের মোট টাকা, গ্রাফ ও প্রগ্রেস বার স্বয়ংক্রিয়ভাবে হিসাব হয়ে যাবে। চাইলে উপরে সার্চ করেও নির্দিষ্ট খরচ খুঁজতে পারবেন।',
      banglish:
        'Expenses page-e "Daily" ar "Monthly" view ache. Apnar lekha jaigar nam onujayi shob taka auto jog hoye total, chart ar progress bar dekha jabe. Search koreo khujte parben.',
      en: 'On the Expenses page, switch between Daily and Monthly tabs. Totals, breakdown bars, and search automatically group entries matching your own labels so you can see both daily and full-month spending at a glance.',
    },
  },
  {
    id: 'expense-write',
    priority: 4,
    keywords: [
      'khoroch',
      'expense',
      'taka',
      'likhbo',
      'kothay khoroch',
      'bazar',
      'rickshaw',
      'খরচ',
      'লিখব',
      'টাকা',
      'কোথায় খরচ',
      'বাজার',
    ],
    replies: {
      bn: 'খরচ পেজে গিয়ে টাকা ও তারিখ দিন এবং "কোথায় খরচ হলো?" ঘরে নিজের মতো লিখুন — যেমন "বাজার", "রিকশা ভাড়া" বা "মোবাইল রিচার্জ"। কোনো বাঁধাধরা তালিকা নেই; আপনার আগের লেখা নামগুলো নিচে দ্রুত নির্বাচনের জন্য দেখাবে।',
      banglish:
        'Expenses page-e giye taka ar date diye "Kothay khoroch holo?" ghor-e ja khushi likhun. Kono preset list nai; apnar ager lekha nam gulo chip hishebe thakbe.',
      en: 'Open Expenses, enter the amount and date, and type where you spent in your own words — for example "Groceries", "Commute", or "Mobile recharge". No preset dropdown is forced, and your previous entries appear as quick shortcuts.',
    },
  },
  {
    id: 'notice-photo',
    priority: 5,
    includeNoticeTable: true,
    keywords: [
      'notice',
      'chhobi',
      'photo',
      'routine',
      'ছবি',
      'নোটিশ',
      'রুটিন',
      'exam table',
    ],
    replies: {
      bn: 'লগইন করা অবস্থায় "নোটিশের ছবি দিন" বোতামে চাপ দিয়ে পরীক্ষার রুটিন বা নোটিশের ছবি আপলোড করে তারিখ, সময় ও (থাকলে) রুমের তালিকা সাজাতে পারবেন। রুম দেওয়া বাধ্যতামূলক নয় — খালি রেখেও ক্যালেন্ডারে যোগ ও পরীক্ষার আগের অ্যালার্ম চালু করতে পারবেন।',
      banglish:
        'Dashboard ba Shohopathi page theke "Notice photo" button-e chap diye notice photo upload kore date, time ar room sajate parben. Room deya badhyotamulok noy.',
      en: 'Tap "Upload notice photo" inside your workspace to upload an exam routine photo, then review and confirm dates, times, and optional rooms into your calendar with pre-exam alarms.',
    },
  },
  {
    id: 'google-calendar',
    priority: 6,
    keywords: [
      'google calendar',
      'gcal',
      'calendar keno',
      'ক্যালেন্ডার কেন',
      'গুগল ক্যালেন্ডার',
      'browser bondho',
      'tab closed',
    ],
    replies: {
      bn: 'Google Calendar যুক্ত করলে আপনার ফোন বা কম্পিউটারে ব্রাউজার বন্ধ থাকলেও সময়মতো পপআপ ও ইমেইল রিমাইন্ডার পাবেন। পাশাপাশি অ্যাপ নোটিফিকেশনও চালু থাকবে — আর শুধু আপনার নিজের ক্যালেন্ডারের ইভেন্টই যোগ হবে।',
      banglish:
        'Google Calendar connect korle browser bondho thakleo time moto popup ar email reminder paben. Er pashapashi app notification-o chalu thakbe — ar shudhu apnar nijer calendar-ei event add hobe.',
      en: 'Connecting Google Calendar ensures you still receive popup and email deadline reminders even when your browser is closed. It works alongside App Notifications, and only touches reminder events you create.',
    },
  },
  {
    id: 'reminders',
    priority: 4,
    keywords: [
      'reminder',
      'alert',
      'notification',
      'alarm',
      'bell',
      'রিমাইন্ডার',
      'নোটিফিকেশন',
      'অ্যালার্ট',
      'অ্যালার্ম',
      'মনে করাবে',
    ],
    replies: {
      bn: 'কোনো কাজ বা পরীক্ষার জন্য চাইলে অ্যালার্ম চালু করতে পারেন — অ্যাপ খোলা বা ইনস্টল থাকলে জোরে শব্দ, ভাইব্রেশন ও পুরো স্ক্রিন অ্যালার্ট বাজবে (স্নুজ ও বন্ধ করার সুযোগসহ)। পাশাপাশি Google Calendar ও অ্যাপ নোটিফিকেশন রিমাইন্ডার তো থাকছেই!',
      banglish:
        'Kono task ba exam-er jonno alarm chalu korte parben — app khola ba install thakle jore sound, vibration ar full-screen alert bajbe (snooze ar dismiss soho). Pashapashi Google Calendar ar app notification reminder to thakchei!',
      en: 'You can turn on a loud alarm for any task, event, or notice exam — it plays sound, vibration, and a full-screen alert with snooze and dismiss while the app is open or installed, alongside Google Calendar and App Notification reminders.',
    },
  },
  {
    id: 'documents-drive',
    priority: 5,
    keywords: [
      'document',
      'drive',
      'file',
      'pdf',
      'admit',
      'cv',
      'certificate',
      'signature',
      'ডকুমেন্ট',
      'ফাইল',
      'ড্রাইভ',
      'প্রবেশপত্র',
    ],
    replies: {
      bn: 'আপনার অ্যাডমিট কার্ড, সিভি, ছবি, স্বাক্ষর ও সনদপত্র আপনার নিজের Google Drive-এর একটি ব্যক্তিগত ফোল্ডারে ("Shomoymoto") জমা থাকে। আপনি অনুমতি না দিলে অন্য কেউ দেখতে পারে না।',
      banglish:
        'Apnar admit card, CV, photo, signature ar certificate apnar nijer Google Drive-er ekta private folder-e ("Shomoymoto") save thake. Apni share na korle keo dekhte parbe na.',
      en: 'Your admit cards, CV, photos, signatures, and certificates save directly inside a private folder in your own Google Drive, and only you control who can view them.',
    },
  },
  {
    id: 'privacy-security',
    priority: 5,
    keywords: [
      'private',
      'privacy',
      'safe',
      'security',
      'nirapod',
      'gopon',
      'keu dekhbe',
      'প্রাইভেট',
      'নিরাপদ',
      'গোপন',
      'সুরক্ষিত',
    ],
    replies: {
      bn: 'হ্যাঁ, আপনার তথ্য সম্পূর্ণ ব্যক্তিগত। প্রতিটি অ্যাকাউন্টের টাস্ক, ক্যালেন্ডার, নোট ও খরচ শুধু সেই অ্যাকাউন্ট থেকেই দেখা যায়; ফাইলগুলোও থাকে আপনার নিজের Google Drive-এ।',
      banglish:
        'Ji, apnar shob data ekdom private. Protiti account-er task, calendar, note ar khoroch shudhu apni nijei dekhte parben; file gulo-o apnar nijer Google Drive-e thake.',
      en: 'Yes, your workspace is strictly private. Your tasks, calendar, notes, and expenses are visible only to your signed-in account, and files live inside your own Google Drive.',
    },
  },
  {
    id: 'app-install',
    priority: 5,
    keywords: [
      'install',
      'home screen',
      'android',
      'iphone',
      'ios',
      'safari',
      'phone app',
      'download app',
      'ইনস্টল',
      'অ্যাপ',
      'হোম স্ক্রিন',
      'মোবাইল',
    ],
    replies: {
      bn: 'ফোনে অ্যাপ হিসেবে ইনস্টল করা খুব সহজ:\n• Android (Chrome/Edge): উপরের "অ্যাপ ইনস্টল" বোতামে চাপুন অথবা ব্রাউজার মেনু থেকে "Install App" / "Add to Home screen" বেছে নিন।\n• iPhone (Safari): নিচের Share বোতাম → "Add to Home Screen" → "Add" ট্যাপ করুন।',
      banglish:
        'Phone-e app hishebe install kora khub shohoj:\n• Android (Chrome/Edge): "Install App" button chapun ba browser menu theke "Install App" / "Add to Home screen" din.\n• iPhone (Safari): Share button → "Add to Home Screen" → "Add" tap korun.',
      en: 'You can add সময়মতো to your Home Screen like a regular app:\n• Android (Chrome/Edge): Tap the "Install App" button or choose "Install App" / "Add to Home screen" from the browser menu.\n• iPhone (Safari): Tap Share → "Add to Home Screen" → "Add".',
    },
  },
  {
    id: 'offline-mode',
    priority: 5,
    keywords: [
      'offline',
      'internet na',
      'net na',
      'wifi chara',
      'without internet',
      'internet chara',
      'অফলাইন',
      'ইন্টারনেট',
      'নেট ছাড়া',
    ],
    replies: {
      bn: 'অ্যাপটি ইনস্টল বা একবার খোলার পর ইন্টারনেট না থাকলেও কিছু সংরক্ষিত পেজ ও তালিকা দেখতে পারবেন। তবে নতুন কাজ সেভ, লগইন বা ফাইল আপলোডের জন্য ইন্টারনেট সংযোগ প্রয়োজন হবে।',
      banglish:
        'App install ba ekbar kholar por internet na thakleo kichu page khulbe ar dekha jabe. Tobe notun kaj save, login ba file upload korte internet lagbe.',
      en: 'After you install or open the app once, previously opened pages stay accessible even without internet. Signing in, syncing tasks, or uploading files still requires an internet connection.',
    },
  },
  {
    id: 'password-forgot',
    priority: 7,
    keywords: [
      'password',
      'bhule',
      'forgot',
      'reset password',
      'পাসওয়ার্ড',
      'ভুলে',
    ],
    replies: {
      bn: 'পাসওয়ার্ড ভুলে গেলে লগইন পেজে গিয়ে "পাসওয়ার্ড ভুলে গেছেন?" লিংকে ক্লিক করুন এবং আপনার ইমেইল দিন। আপনার ইমেইলে নতুন পাসওয়ার্ড সেট করার লিংক চলে যাবে। (Google দিয়ে সাইন-ইন করে থাকলে সরাসরি Google বোতামে চাপলেই ঢুকতে পারবেন।)',
      banglish:
        'Password bhule gele Login page-e giye "Forgot password?"-e tap kore apnar email din. Email-e password reset link jabe.',
      en: 'On the Login page, tap "Forgot password?" and enter your email to receive a password reset link. If you signed up with Google, you can simply tap "Continue with Google".',
    },
  },
  {
    id: 'login-signup',
    priority: 4,
    keywords: [
      'login',
      'register',
      'signup',
      'sign up',
      'sign in',
      'account',
      'khulbo',
      'লগইন',
      'অ্যাকাউন্ট',
      'রেজিস্ট্রেশন',
      'খুলব',
    ],
    replies: {
      bn: 'উপরের "লগইন" বোতামে গিয়ে Google অ্যাকাউন্ট দিয়ে এক ক্লিকে, অথবা আপনার ইমেইল ও পাসওয়ার্ড দিয়ে নতুন অ্যাকাউন্ট খুলতে পারবেন।',
      banglish:
        'Uporer "Login" button-e giye ek click-e Google diye ba email-password diye account khulte parben.',
      en: 'Tap Login to sign in with Google in one click or register with your email and password.',
    },
  },
  {
    id: 'language-toggle',
    priority: 5,
    keywords: [
      'language',
      'bhasha',
      'bangla',
      'english',
      'banglish',
      'ভাষা',
      'ইংরেজি',
      'বাংলা কর',
    ],
    replies: {
      bn: 'উপরের হেডারে থাকা ভাষা পরিবর্তন বোতামে ট্যাপ করলেই পুরো অ্যাপ মুহূর্তেই বাংলা বা ইংরেজিতে বদলে যাবে।',
      banglish:
        'Uporer bar-e language button-e chaplei pura app Bangla ba English hoye jabe.',
      en: 'Tap the language button in the top bar (or Settings on mobile) anytime to switch cleanly between English and Bangla.',
    },
  },
  {
    id: 'theme-dark-light',
    priority: 5,
    keywords: [
      'dark',
      'light',
      'theme',
      'night mode',
      'ডার্ক',
      'লাইট',
      'থিম',
      'রাতের মোড',
    ],
    replies: {
      bn: 'উপরের চাঁদ/সূর্য আইকনে অথবা সেটিংস পেজে গিয়ে এক ট্যাপেই ডার্ক ও লাইট মোড পরিবর্তন করতে পারবেন — আপনার পছন্দ স্বয়ংক্রিয়ভাবে মনে রাখা হয়।',
      banglish:
        'Uporer chand/surjo icon-e ba Settings page theke ek tap-ei Dark ar Light mode change korte parben — apnar pochondo save thake.',
      en: 'Tap the Moon/Sun icon in the top bar (or inside More / Settings on mobile) to switch cleanly between Dark and Light modes anytime.',
    },
  },
];

export const SHOHOPATHI_FAQ_COUNT = SHOHOPATHI_FAQ_ENTRIES.length;

export function detectShohopathiLang(query: string, fallbackBn: boolean): FaqLang {
  const q = query.normalize('NFC').trim();
  const strippedBrand = q.replace(/সময়মতো|সহপাঠী/g, '').trim();
  if (/[\u0980-\u09FF]/.test(strippedBrand)) {
    return 'bn';
  }
  const lower = q.toLowerCase();
  if (
    /\b(ei|ta|ki|niye|ache|ase|naki|kivhabe|kibhabe|pabo|likhbo|khoroch|ajker|sajao|chhobi|dao|koro|kothay|holo|parbo|parbe|chakri|taka|lagbe|hobey|hobe|korbo|dekhbo|janbo|amar|amader|porikkha|porikha|bhule|gele|cholbe|thakbe|keno|bhasha|khulbo|kore|din|korun)\b/.test(
      lower,
    )
  ) {
    return 'banglish';
  }
  if (/[a-z]/i.test(q)) {
    return 'en';
  }
  return fallbackBn ? 'bn' : 'en';
}

export interface ShohopathiMatchResult {
  matched: boolean;
  faqId: string | null;
  lang: FaqLang;
  text: string;
  includeNoticeTable?: boolean;
}

/**
 * Matches user input against the local pre-coded FAQ library first (zero external calls).
 */
export function resolveShohopathiReply(
  query: string,
  fallbackBn: boolean,
): ShohopathiMatchResult {
  const lang = detectShohopathiLang(query, fallbackBn);
  const normalized = query
    .normalize('NFC')
    .toLowerCase()
    .replace(/[?!.,।;:'"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return {
      matched: false,
      faqId: null,
      lang,
      text: SHOHOPATHI_FAQ_ENTRIES[0].replies[lang],
    };
  }

  let bestEntry: ShohopathiFaqEntry | null = null;
  let bestScore = 0;

  for (const entry of SHOHOPATHI_FAQ_ENTRIES) {
    let hits = 0;
    let maxLen = 0;
    for (const kw of entry.keywords) {
      if (normalized.includes(kw)) {
        hits += 1;
        if (kw.length > maxLen) maxLen = kw.length;
      }
    }
    if (hits > 0) {
      const score = hits * 10 + (entry.priority ?? 1) * 4 + Math.min(8, maxLen);
      if (score > bestScore) {
        bestScore = score;
        bestEntry = entry;
      }
    }
  }

  if (bestEntry) {
    return {
      matched: true,
      faqId: bestEntry.id,
      lang,
      text: bestEntry.replies[lang],
      includeNoticeTable: bestEntry.includeNoticeTable,
    };
  }

  if (lang === 'bn') {
    return {
      matched: false,
      faqId: null,
      lang,
      text: 'উন্নত AI উত্তর এই মুহূর্তে চালু নেই। তবে সময়মতো সম্পর্কিত সাধারণ প্রশ্ন, আজকের আসল পরিকল্পনা, ডেডলাইন দেখা, কাজ যোগ করা ও অ্যালার্ম সেট করা সরাসরি কাজ করবে।',
    };
  }
  if (lang === 'banglish') {
    return {
      matched: false,
      faqId: null,
      lang,
      text: 'Unnoto AI uttor ei muhurte chalu nei. Tobe somoymoto feature, ajker ashol plan, deadline, kaj jog kora o alarm set kora shorashori kaj korbe.',
    };
  }
  return {
    matched: false,
    faqId: null,
    lang,
    text: 'Advanced AI answers are currently unavailable. You can still ask about সময়মতো features, view today’s real plan and deadlines, add tasks, or set alarms directly.',
  };
}
