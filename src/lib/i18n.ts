import type { LanguageCode } from '@/types/sidepark';

export interface DriverTranslations {
  pageTitle: string;
  pageSubtitle: string;
  clusterLabel: string;
  vehicleAll: string;
  vehicle2W: string;
  vehicle4W: string;
  walkMetres: (m: number) => string;
  twoWheelerOpen: string;
  fourWheelerOpen: string;
  totalSuffix: string;
  getDirections: string;
  reportFeedback: string;
  lastVerified: string;
  confidenceLabel: string;
  restrictionsLabel: string;
  hoursLabel: string;
  simAuthNotice: string;
  noApprovedLanes: string;
  listLabel: string;
  mapLabel: string;
  bestOpenLabel: string;
  verifiedTrustBadge: string;
  deliveryDropLabel: string;
  needsVerification: string;
  feedbackModalTitle: string;
  feedbackModalSubtitle: string;
  optionalNoteLabel: string;
  cancelLabel: string;
  submitFeedbackLabel: string;
  submittingLabel: string;
  lowTechTip: string;
  statusLabels: {
    AVAILABLE: string;
    LIMITED: string;
    FULL: string;
    UNKNOWN: string;
    RESIDENTS_ONLY: string;
    TEMPORARILY_CLOSED: string;
  };
  feedbackOptions: {
    ACCURATE: string;
    MORE_SPACES: string;
    FEWER_SPACES: string;
    FULL: string;
    BLOCKED: string;
    UNAUTHORIZED: string;
  };
}

export const DRIVER_I18N: Record<LanguageCode, DriverTranslations> = {
  en: {
    pageTitle: 'Nearby side-lane parking',
    pageSubtitle:
      'Approved side lanes checked by local shopkeepers and volunteers. Free to use, no app needed.',
    clusterLabel: 'Nagpur locality',
    vehicleAll: 'All vehicles',
    vehicle2W: '2-Wheeler',
    vehicle4W: '4-Wheeler',
    walkMetres: (m) => `${m} m walk from main road`,
    twoWheelerOpen: '2-Wheeler bays',
    fourWheelerOpen: '4-Wheeler bays',
    totalSuffix: 'total',
    getDirections: 'Navigate',
    reportFeedback: 'Report accuracy',
    lastVerified: 'Last verified',
    confidenceLabel: 'Confidence',
    restrictionsLabel: 'Lane rules & notes',
    hoursLabel: 'Hours',
    simAuthNotice: 'Prototype zone record — check street signage on arrival',
    noApprovedLanes: 'No approved public lanes match this filter right now.',
    listLabel: 'List',
    mapLabel: 'Map',
    bestOpenLabel: 'Nearest open side lane',
    verifiedTrustBadge: 'Human-checked',
    deliveryDropLabel: '15-min delivery drop',
    needsVerification: 'Needs verification',
    feedbackModalTitle: 'Report lane accuracy',
    feedbackModalSubtitle:
      'Help other drivers by confirming availability or flagging blocked lanes.',
    optionalNoteLabel: 'Optional note',
    cancelLabel: 'Cancel',
    submitFeedbackLabel: 'Submit feedback',
    submittingLabel: 'Submitting...',
    lowTechTip: 'No app needed · Shareable QR junction signs · EN / HI / MR',
    statusLabels: {
      AVAILABLE: 'Available',
      LIMITED: 'Limited',
      FULL: 'Full',
      UNKNOWN: 'Unknown / Needs check',
      RESIDENTS_ONLY: 'Residents only now',
      TEMPORARILY_CLOSED: 'Temporarily closed',
    },
    feedbackOptions: {
      ACCURATE: 'Availability matches display',
      MORE_SPACES: 'More spaces open',
      FEWER_SPACES: 'Fewer spaces left',
      FULL: 'Completely full',
      BLOCKED: 'Lane blocked / obstructed',
      UNAUTHORIZED: 'Parking appears unauthorized',
    },
  },
  hi: {
    pageTitle: 'पास की गली में पार्किंग खोजें',
    pageSubtitle:
      'दुकानदारों और स्वयंसेवकों द्वारा जांची गई गली पार्किंग। पूरी तरह मुफ्त, बिना किसी ऐप के।',
    clusterLabel: 'नागपुर क्षेत्र चुनें',
    vehicleAll: 'सभी वाहन',
    vehicle2W: 'दो-पहिया (2W)',
    vehicle4W: 'चार-पहिया (4W)',
    walkMetres: (m) => `मुख्य सड़क से ${m} मीटर पैदल`,
    twoWheelerOpen: 'दो-पहिया स्थान',
    fourWheelerOpen: 'चार-पहिया स्थान',
    totalSuffix: 'कुल',
    getDirections: 'नेविगेट करें',
    reportFeedback: 'सही जानकारी बताएं',
    lastVerified: 'अंतिम जांच',
    confidenceLabel: 'विश्वसनीयता',
    restrictionsLabel: 'नियम व चेतावनी',
    hoursLabel: 'समय',
    simAuthNotice: 'प्रोटोटाइप रिकॉर्ड — मौके पर स्थानीय सड़क बोर्ड अवश्य देखें',
    noApprovedLanes: 'इस फ़िल्टर के लिए अभी कोई सार्वजनिक गली उपलब्ध नहीं है।',
    listLabel: 'सूची',
    mapLabel: 'मैप',
    bestOpenLabel: 'सबसे नजदीकी खाली गली',
    verifiedTrustBadge: 'स्थानीय जांच',
    deliveryDropLabel: '15-मिनट डिलीवरी ज़ोन',
    needsVerification: 'जांच आवश्यक',
    feedbackModalTitle: 'पार्किंग स्थिति की पुष्टि करें',
    feedbackModalSubtitle: 'सही जानकारी या अवरोध बताकर अन्य चालकों की मदद करें।',
    optionalNoteLabel: 'अतिरिक्त टिप्पणी (वैकल्पिक)',
    cancelLabel: 'रद्द करें',
    submitFeedbackLabel: 'भेजें',
    submittingLabel: 'भेजा जा रहा है...',
    lowTechTip: 'किसी ऐप की जरूरत नहीं · QR बोर्ड से सीधी जानकारी',
    statusLabels: {
      AVAILABLE: 'जगह उपलब्ध',
      LIMITED: 'सीमित जगह',
      FULL: 'पूरी तरह भरा',
      UNKNOWN: 'जानकारी पुरानी / जांच आवश्यक',
      RESIDENTS_ONLY: 'अभी केवल निवासियों के लिए',
      TEMPORARILY_CLOSED: 'अस्थायी रूप से बंद',
    },
    feedbackOptions: {
      ACCURATE: 'दिखाई गई जानकारी सही है',
      MORE_SPACES: 'यहाँ और अधिक जगह खाली है',
      FEWER_SPACES: 'उम्मीद से कम जगह बची है',
      FULL: 'गली पूरी तरह भरी हुई है',
      BLOCKED: 'गली में अवरोध / रास्ता बंद है',
      UNAUTHORIZED: 'यहाँ पार्किंग अनधिकृत लग रही है',
    },
  },
  mr: {
    pageTitle: 'जवळच्या गल्लीतील पार्किंग शोधा',
    pageSubtitle:
      'स्थानिक दुकानदार आणि स्वयंसेवकांनी तपासलेली गल्ली पार्किंग. मोफत सेवा, कोणत्याही अ‍ॅपशिवाय.',
    clusterLabel: 'नागपूर विभाग निवडा',
    vehicleAll: 'सर्व वाहने',
    vehicle2W: 'दुचाकी (2W)',
    vehicle4W: 'चारचाकी (4W)',
    walkMetres: (m) => `मुख्य रस्त्यापासून ${m} मीटर चालत`,
    twoWheelerOpen: 'दुचाकी जागा',
    fourWheelerOpen: 'चारचाकी जागा',
    totalSuffix: 'एकूण',
    getDirections: 'नेव्हिगेट करा',
    reportFeedback: 'स्थिती नोंदवा',
    lastVerified: 'शेवटची तपासणी',
    confidenceLabel: 'विश्वासार्हता',
    restrictionsLabel: 'नियम व सूचना',
    hoursLabel: 'वेळ',
    simAuthNotice: 'प्रोटोटाइप नोंद — प्रत्यक्ष ठिकाणी स्थानिक फलक तपासा',
    noApprovedLanes: 'या निवडीसाठी सध्या कोणतीही सार्वजनिक गल्ली उपलब्ध नाही.',
    listLabel: 'यादी',
    mapLabel: 'नकाशा',
    bestOpenLabel: 'सर्वात जवळची मोकळी गल्ली',
    verifiedTrustBadge: 'प्रत्यक्ष तपासलेले',
    deliveryDropLabel: '15-मिनिट डिलिव्हरी झोन',
    needsVerification: 'तपासणी आवश्यक',
    feedbackModalTitle: 'पार्किंग स्थिती कळवा',
    feedbackModalSubtitle: 'इतर वाहनचालकांच्या मदतीसाठी अचूक माहिती किंवा अडथळा नोंदवा.',
    optionalNoteLabel: 'अतिरिक्त नोंद (ऐच्छिक)',
    cancelLabel: 'रद्द करा',
    submitFeedbackLabel: 'पाठवा',
    submittingLabel: 'पाठवत आहे...',
    lowTechTip: 'अ‍ॅपची गरज नाही · चौकातील QR फलकावरून थेट माहिती',
    statusLabels: {
      AVAILABLE: 'जागा उपलब्ध',
      LIMITED: 'मर्यादित जागा',
      FULL: 'पूर्ण भरलेले',
      UNKNOWN: 'माहिती जुनी / तपासणी आवश्यक',
      RESIDENTS_ONLY: 'सध्या फक्त रहिवाशांसाठी',
      TEMPORARILY_CLOSED: 'तात्पुरते बंद',
    },
    feedbackOptions: {
      ACCURATE: 'दाखवलेली माहिती बरोबर आहे',
      MORE_SPACES: 'येथे आणखी जागा रिकाम्या आहेत',
      FEWER_SPACES: 'दाखवलेल्यापेक्षा कमी जागा शिल्लक आहेत',
      FULL: 'गल्ली पूर्णपणे भरली आहे',
      BLOCKED: 'गल्लीत अडथळा / रस्ता बंद आहे',
      UNAUTHORIZED: 'येथील पार्किंग अनधिकृत वाटते',
    },
  },
};
