import type { ChatbotLanguage } from "./chatbot-api";

export interface ChatbotUiStrings {
  title: string;
  subtitle: string;
  welcome: string;
  openAssistant: string;
  dismissWelcome: string;
  openAria: string;
  dragHeaderAria: string;
  newConversation: string;
  history: string;
  resetPosition: string;
  minimize: string;
  close: string;
  customerSession: string;
  guestMode: string;
  displayLanguageAria: string;
  checkingAvailability: string;
  disabledMessage: string;
  dbUnavailableMessage: string;
  fallbackUnavailableMessage: string;
  connectErrorMessage: string;
  retryConnection: string;
  previousConversations: string;
  closeHistory: string;
  loading: string;
  noSavedConversations: string;
  defaultConversationTitle: string;
  thinking: string;
  messagePlaceholderReady: string;
  messagePlaceholderDisabled: string;
  messageInputAria: string;
  sendMessageAria: string;
  helpfulLabel: string;
  unhelpfulLabel: string;
  feedbackError: string;
  feedbackGroupAria: string;
  quickActionsAria: string;
  viewProduct: string;
  viewLink: string;
  cataloguePriceNote: string;
  priceUnavailable: string;
  inStock: string;
  outOfStock: string;
  stockUnverified: string;
  includesLabel: string;
  optionsLabel: string;
  orderStageNotice: string;
  savedCartLabel: string;
  savedWishlistLabel: string;
  finalCheckoutNote: string;
  signInRequired: string;
  partialFailureNotice: string;
  truncatedIntentsNotice: string;
  retryAfterPrefix: string;
  retryAfterSuffix: string;
  supportPreviewTitle: string;
  actionDisabledButton: string;
  supportDisabledButton: string;
  quickActions: {
    budget: string;
    combos: string;
    gift: string;
    album: string;
    track: string;
    cart: string;
    wishlist: string;
    upload: string;
    delivery: string;
    support: string;
  };
}

const EN: ChatbotUiStrings = {
  title: "Mindful AI Assistant",
  subtitle: "Shopping & customer support",
  welcome:
    "Hi! I'm your Mindful AI Assistant. Need help choosing a photo product, finding a combo or tracking your order? Just ask me!",
  openAssistant: "Open assistant",
  dismissWelcome: "Dismiss welcome message",
  openAria: "Open Mindful AI Assistant",
  dragHeaderAria: "Drag Mindful AI Assistant header or use arrow keys to reposition",
  newConversation: "New conversation",
  history: "Conversation history",
  resetPosition: "Reset position",
  minimize: "Minimize Mindful AI Assistant",
  close: "Close Mindful AI Assistant",
  customerSession: "Customer session",
  guestMode: "Guest mode",
  displayLanguageAria: "Assistant display language",
  checkingAvailability: "Checking assistant availability…",
  disabledMessage: "Mindful AI Assistant is currently disabled while setup is being completed.",
  dbUnavailableMessage:
    "Mindful AI Assistant is temporarily unavailable while database verification is pending.",
  fallbackUnavailableMessage:
    "Mindful AI Assistant is currently unavailable. Please use Support for assistance.",
  connectErrorMessage: "Unable to connect to the assistant.",
  retryConnection: "Retry connection",
  previousConversations: "Previous conversations",
  closeHistory: "Close",
  loading: "Loading…",
  noSavedConversations: "No saved conversations yet.",
  defaultConversationTitle: "Conversation",
  thinking: "Thinking…",
  messagePlaceholderReady: "Ask about products, orders, or help…",
  messagePlaceholderDisabled: "Assistant unavailable",
  messageInputAria: "Message Mindful AI Assistant",
  sendMessageAria: "Send message",
  helpfulLabel: "Helpful response",
  unhelpfulLabel: "Unhelpful response",
  feedbackError: "Could not save",
  feedbackGroupAria: "Message feedback",
  quickActionsAria: "Quick actions",
  viewProduct: "View product",
  viewLink: "View",
  cataloguePriceNote: "(catalogue price; final total at checkout)",
  priceUnavailable: "Catalogue price unavailable",
  inStock: "In stock",
  outOfStock: "Out of stock",
  stockUnverified: "Availability unverified",
  includesLabel: "Includes:",
  optionsLabel: "Options:",
  orderStageNotice: "Order-stage tracking only; live courier tracking is shown only when verified.",
  savedCartLabel: "Saved cart",
  savedWishlistLabel: "Saved wishlist",
  finalCheckoutNote: "Final checkout total is confirmed at checkout.",
  signInRequired: "Sign in required",
  partialFailureNotice: "Part of your request could not be completed. Please review each section below.",
  truncatedIntentsNotice:
    "Only the first few requests were processed at once. Ask follow-up questions for the rest.",
  retryAfterPrefix: "Please wait",
  retryAfterSuffix: "s before trying again.",
  supportPreviewTitle: "Support ticket preview",
  actionDisabledButton: "Action disabled pending verification",
  supportDisabledButton: "Submit ticket (disabled pending verification)",
  quickActions: {
    budget: "Products in my budget",
    combos: "Explore combos",
    gift: "Recommend a gift",
    album: "Album for my photos",
    track: "Track my order",
    cart: "View my cart",
    wishlist: "View my wishlist",
    upload: "Photo upload help",
    delivery: "Delivery info",
    support: "Customer support",
  },
};

const TA: ChatbotUiStrings = {
  ...EN,
  subtitle: "ஷாப்பிங் & வாடிக்கையாளர் உதவி",
  welcome:
    "வணக்கம்! நான் உங்கள் Mindful AI Assistant. புகைப்படப் பொருட்கள், காம்போக்கள் அல்லது ஆர்டர் நிலை அறிய என்னிடம் கேளுங்கள்!",
  openAssistant: "உதவியாளரைத் திற",
  dismissWelcome: "வரவேற்பு செய்தியை மூடு",
  openAria: "Mindful AI Assistant-ஐத் திற",
  dragHeaderAria: "தலைப்பை இழுத்து அல்லது அம்பு விசைகளைப் பயன்படுத்தி இடத்தை மாற்றவும்",
  newConversation: "புதிய உரையாடல்",
  history: "உரையாடல் வரலாறு",
  resetPosition: "இடத்தை மீட்டமை",
  minimize: "சிறியதாக்கு",
  close: "மூடு",
  customerSession: "வாடிக்கையாளர் அமர்வு",
  guestMode: "விருந்தினர் முறை",
  displayLanguageAria: "உதவியாளர் மொழி",
  checkingAvailability: "உதவியாளர் நிலையை சரிபார்க்கிறது…",
  disabledMessage: "அமைப்பு பணிகள் முடியும் வரை Mindful AI Assistant தற்காலிகமாக முடக்கப்பட்டுள்ளது.",
  dbUnavailableMessage: "தரவுத்தள சரிபார்ப்பு முடியும் வரை உதவியாளர் தற்காலிகமாகக் கிடைக்கவில்லை.",
  fallbackUnavailableMessage: "உதவியாளர் தற்போது கிடைக்கவில்லை. Support பக்கத்தைப் பயன்படுத்தவும்.",
  connectErrorMessage: "உதவியாளருடன் இணைக்க முடியவில்லை.",
  retryConnection: "மீண்டும் முயற்சி செய்",
  previousConversations: "முந்தைய உரையாடல்கள்",
  closeHistory: "மூடு",
  loading: "ஏற்றுகிறது…",
  noSavedConversations: "சேமிக்கப்பட்ட உரையாடல்கள் இல்லை.",
  defaultConversationTitle: "உரையாடல்",
  thinking: "பதில் தயாராகிறது…",
  messagePlaceholderReady: "பொருட்கள், ஆர்டர்கள் அல்லது உதவி குறித்து கேளுங்கள்…",
  messagePlaceholderDisabled: "உதவியாளர் கிடைக்கவில்லை",
  messageInputAria: "Mindful AI Assistant-க்கு செய்தி",
  sendMessageAria: "செய்தி அனுப்பு",
  helpfulLabel: "பயனுள்ள பதில்",
  unhelpfulLabel: "பயனுள்ளதல்ல",
  feedbackError: "சேமிக்க முடியவில்லை",
  feedbackGroupAria: "பதில் கருத்து",
  quickActionsAria: "விரைவு செயல்கள்",
  viewProduct: "பொருளைப் பார்",
  viewLink: "பார்",
  cataloguePriceNote: "(பட்டியல் விலை; இறுதித் தொகை checkout-இல்)",
  priceUnavailable: "விலை கிடைக்கவில்லை",
  inStock: "கையிருப்பில் உள்ளது",
  outOfStock: "கையிருப்பில் இல்லை",
  stockUnverified: "கையிருப்பு சரிபார்க்கப்படவில்லை",
  includesLabel: "உள்ளடக்கம்:",
  optionsLabel: "விருப்பங்கள்:",
  savedCartLabel: "சேமித்த கார்ட்",
  savedWishlistLabel: "விருப்பப் பட்டியல்",
  finalCheckoutNote: "இறுதித் தொகை checkout-இல் உறுதி செய்யப்படும்.",
  signInRequired: "உள்நுழையவும்",
  partialFailureNotice: "உங்கள் கோரிக்கையின் ஒரு பகுதியை நிறைவேற்ற முடியவில்லை.",
  truncatedIntentsNotice: "முதல் சில கோரிக்கைகள் மட்டுமே செயல்படுத்தப்பட்டன.",
  retryAfterPrefix: "தயவுசெய்து",
  retryAfterSuffix: "விநாடிகள் காத்திருந்து மீண்டும் முயற்சி செய்யவும்.",
  supportPreviewTitle: "ஆதரவு டிக்கெட் முன்னோட்டம்",
  actionDisabledButton: "சரிபார்ப்பு முடியும் வரை முடக்கப்பட்டுள்ளது",
  supportDisabledButton: "டிக்கெட் சமர்ப்பி (முடக்கப்பட்டுள்ளது)",
  quickActions: {
    budget: "என் பட்ஜெட்டில் பொருட்கள்",
    combos: "காம்போக்களைப் பார்",
    gift: "பரிசு பரிந்துரை",
    album: "புகைப்பட ஆல்பம்",
    track: "ஆர்டரைக் கண்காணி",
    cart: "என் கார்ட்",
    wishlist: "விருப்பப் பட்டியல்",
    upload: "புகைப்பட பதிவேற்ற உதவி",
    delivery: "டெலிவரி தகவல்",
    support: "வாடிக்கையாளர் உதவி",
  },
};

const TE: ChatbotUiStrings = {
  ...EN,
  subtitle: "షాపింగ్ & కస్టమర్ సపోర్ట్",
  welcome:
    "నమస్కారం! నేను మీ Mindful AI Assistant. ఫోటో ఉత్పత్తులు, కాంబోలు లేదా ఆర్డర్ ట్రాకింగ్ కోసం నన్ను అడగండి!",
  openAssistant: "అసిస్టెంట్ తెరవండి",
  dismissWelcome: "స్వాగత సందేశాన్ని మూసివేయి",
  openAria: "Mindful AI Assistant తెరవండి",
  dragHeaderAria: "హెడర్‌ను లాగి లేదా బాణం కీలతో స్థానాన్ని మార్చండి",
  newConversation: "కొత్త సంభాషణ",
  history: "సంభాషణ చరిత్ర",
  resetPosition: "స్థానాన్ని రీసెట్ చేయి",
  minimize: "తగ్గించు",
  close: "మూసివేయి",
  customerSession: "కస్టమర్ సెషన్",
  guestMode: "గెస్ట్ మోడ్",
  displayLanguageAria: "అసిస్టెంట్ భాష",
  checkingAvailability: "అసిస్టెంట్ అందుబాటును తనిఖీ చేస్తోంది…",
  disabledMessage: "సెటప్ పూర్తయ్యే వరకు Mindful AI Assistant తాత్కాలికంగా నిలిపివేయబడింది.",
  dbUnavailableMessage: "డేటాబేస్ ధృవీకరణ పూర్తయ్యే వరకు అసిస్టెంట్ తాత్కాలికంగా అందుబాటులో లేదు.",
  fallbackUnavailableMessage: "అసిస్టెంట్ ప్రస్తుతం అందుబాటులో లేదు. Support పేజీని ఉపయోగించండి.",
  connectErrorMessage: "అసిస్టెంట్‌తో కనెక్ట్ కాలేకపోయాము.",
  retryConnection: "మళ్ళీ ప్రయత్నించండి",
  previousConversations: "మునుపటి సంభాషణలు",
  closeHistory: "మూసివేయి",
  loading: "లోడ్ అవుతోంది…",
  noSavedConversations: "సేవ్ చేసిన సంభాషణలు లేవు.",
  defaultConversationTitle: "సంభాషణ",
  thinking: "సమాధానం సిద్ధమవుతోంది…",
  messagePlaceholderReady: "ఉత్పత్తులు, ఆర్డర్లు లేదా సహాయం గురించి అడగండి…",
  messagePlaceholderDisabled: "అసిస్టెంట్ అందుబాటులో లేదు",
  messageInputAria: "Mindful AI Assistant కు సందేశం",
  sendMessageAria: "సందేశం పంపు",
  helpfulLabel: "ఉపయోగకరమైన సమాధానం",
  unhelpfulLabel: "ఉపయోగకరంగా లేదు",
  feedbackError: "సేవ్ కాలేదు",
  feedbackGroupAria: "సమాధానం అభిప్రాయం",
  quickActionsAria: "త్వరిత చర్యలు",
  viewProduct: "ఉత్పత్తిని చూడు",
  viewLink: "చూడు",
  cataloguePriceNote: "(కేటలాగ్ ధర; తుది మొత్తం checkout లో)",
  priceUnavailable: "ధర అందుబాటులో లేదు",
  inStock: "స్టాక్‌లో ఉంది",
  outOfStock: "స్టాక్‌లో లేదు",
  stockUnverified: "లభ్యత ధృవీకరించబడలేదు",
  includesLabel: "ఇవి ఉంటాయి:",
  optionsLabel: "ఎంపికలు:",
  savedCartLabel: "సేవ్ చేసిన కార్ట్",
  savedWishlistLabel: "విష్‌లిస్ట్",
  finalCheckoutNote: "తుది మొత్తం checkout లో నిర్ధారించబడుతుంది.",
  signInRequired: "సైన్ ఇన్ అవసరం",
  partialFailureNotice: "మీ అభ్యర్థనలో కొంత భాగాన్ని పూర్తి చేయలేకపోయాము.",
  truncatedIntentsNotice: "మొదటి కొన్ని అభ్యర్థనలు మాత్రమే ప్రాసెస్ చేయబడ్డాయి.",
  retryAfterPrefix: "దయచేసి",
  retryAfterSuffix: "సెకన్ల తర్వాత మళ్ళీ ప్రయత్నించండి.",
  supportPreviewTitle: "సపోర్ట్ టికెట్ ప్రివ్యూ",
  actionDisabledButton: "ధృవీకరణ వరకు నిలిపివేయబడింది",
  supportDisabledButton: "టికెట్ సమర్పించు (నిలిపివేయబడింది)",
  quickActions: {
    budget: "నా బడ్జెట్‌లో ఉత్పత్తులు",
    combos: "కాంబోలు చూడండి",
    gift: "బహుమతి సూచన",
    album: "ఫోటో ఆల్బమ్",
    track: "ఆర్డర్ ట్రాక్ చేయి",
    cart: "నా కార్ట్",
    wishlist: "నా విష్‌లిస్ట్",
    upload: "ఫోటో అప్‌లోడ్ సహాయం",
    delivery: "డెలివరీ సమాచారం",
    support: "కస్టమర్ సపోర్ట్",
  },
};

const HI: ChatbotUiStrings = {
  ...EN,
  subtitle: "शॉपिंग और ग्राहक सहायता",
  welcome:
    "नमस्ते! मैं आपका Mindful AI Assistant हूँ। फोटो प्रोडक्ट, कॉम्बो या ऑर्डर ट्रैकिंग के लिए मुझसे पूछें!",
  openAssistant: "असिस्टेंट खोलें",
  dismissWelcome: "स्वागत संदेश बंद करें",
  openAria: "Mindful AI Assistant खोलें",
  dragHeaderAria: "हेडर खींचें या स्थान बदलने के लिए तीर कुंजियों का उपयोग करें",
  newConversation: "नई बातचीत",
  history: "बातचीत का इतिहास",
  resetPosition: "स्थान रीसेट करें",
  minimize: "छोटा करें",
  close: "बंद करें",
  customerSession: "ग्राहक सत्र",
  guestMode: "अतिथि मोड",
  displayLanguageAria: "असिस्टेंट की भाषा",
  checkingAvailability: "असिस्टेंट की उपलब्धता जांची जा रही है…",
  disabledMessage: "सेटअप पूरा होने तक Mindful AI Assistant अस्थायी रूप से बंद है।",
  dbUnavailableMessage: "डेटाबेस सत्यापन तक असिस्टेंट अस्थायी रूप से अनुपलब्ध है।",
  fallbackUnavailableMessage: "असिस्टेंट अभी उपलब्ध नहीं है। कृपया Support का उपयोग करें।",
  connectErrorMessage: "असिस्टेंट से कनेक्ट नहीं हो सका।",
  retryConnection: "पुनः प्रयास करें",
  previousConversations: "पिछली बातचीत",
  closeHistory: "बंद करें",
  loading: "लोड हो रहा है…",
  noSavedConversations: "अभी तक कोई सहेजी गई बातचीत नहीं है।",
  defaultConversationTitle: "बातचीत",
  thinking: "उत्तर तैयार हो रहा है…",
  messagePlaceholderReady: "प्रोडक्ट, ऑर्डर या सहायता के बारे में पूछें…",
  messagePlaceholderDisabled: "असिस्टेंट अनुपलब्ध है",
  messageInputAria: "Mindful AI Assistant को संदेश",
  sendMessageAria: "संदेश भेजें",
  helpfulLabel: "उपयोगी उत्तर",
  unhelpfulLabel: "अनुपयोगी उत्तर",
  feedbackError: "सहेजा नहीं जा सका",
  feedbackGroupAria: "उत्तर फ़ीडबैक",
  quickActionsAria: "त्वरित विकल्प",
  viewProduct: "प्रोडक्ट देखें",
  viewLink: "देखें",
  cataloguePriceNote: "(कैटलॉग मूल्य; अंतिम कुल checkout पर)",
  priceUnavailable: "मूल्य उपलब्ध नहीं",
  inStock: "उपलब्ध",
  outOfStock: "स्टॉक में नहीं",
  stockUnverified: "उपलब्धता असत्यापित",
  includesLabel: "शामिल:",
  optionsLabel: "विकल्प:",
  savedCartLabel: "सहेजा गया कार्ट",
  savedWishlistLabel: "विशलिस्ट",
  finalCheckoutNote: "अंतिम कुल checkout पर पुष्टि किया जाएगा।",
  signInRequired: "साइन इन आवश्यक",
  partialFailureNotice: "आपके अनुरोध का एक भाग पूरा नहीं हो सका।",
  truncatedIntentsNotice: "केवल पहले कुछ अनुरोध ही संसाधित किए गए।",
  retryAfterPrefix: "कृपया",
  retryAfterSuffix: "सेकंड बाद फिर प्रयास करें।",
  supportPreviewTitle: "सपोर्ट टिकट पूर्वावलोकन",
  actionDisabledButton: "सत्यापन तक अक्षम",
  supportDisabledButton: "टिकट सबमिट करें (अक्षम)",
  quickActions: {
    budget: "मेरे बजट में प्रोडक्ट",
    combos: "कॉम्बो देखें",
    gift: "उपहार सुझाव",
    album: "फोटो एल्बम",
    track: "ऑर्डर ट्रैक करें",
    cart: "मेरा कार्ट",
    wishlist: "मेरी विशलिस्ट",
    upload: "फोटो अपलोड सहायता",
    delivery: "डिलीवरी जानकारी",
    support: "ग्राहक सहायता",
  },
};

const DICTIONARIES: Record<ChatbotLanguage, ChatbotUiStrings> = {
  en: EN,
  ta: TA,
  te: TE,
  hi: HI,
};

export function getChatbotStrings(language: ChatbotLanguage): ChatbotUiStrings {
  return DICTIONARIES[language] ?? EN;
}
