import type { SupportedLanguage } from '../types/grievance';

export interface LandingCopy {
  prototypeBadge: string;
  prototypeDisclaimerShort: string;
  tagline: string;
  description: string;
  skipToContent: string;
  nav: {
    home: string;
    about: string;
    services: string;
    howItWorks: string;
    categories: string;
    faqs: string;
    contact: string;
    login: string;
    registerGrievance: string;
    menuOpen: string;
    menuClose: string;
    mobilePrimary: string;
    bottomHome: string;
    bottomServices: string;
    bottomCategories: string;
    bottomFaq: string;
    bottomLogin: string;
  };
  accessibility: {
    toolbarLabel: string;
    cardTitle: string;
    decreaseText: string;
    decreaseTextAria: string;
    resetText: string;
    resetTextAria: string;
    increaseText: string;
    increaseTextAria: string;
    highContrast: string;
    highContrastOn: string;
    highContrastOff: string;
    screenReaderTitle: string;
    screenReaderNote: string;
    fontSizeStatusPrefix: string;
  };
  languageCard: {
    title: string;
    subtitle: string;
    selectAria: string;
  };
  hero: {
    eyebrow: string;
    titleLine1: string;
    titleLine2: string;
    titleLine3: string;
    ctaRegister: string;
    ctaTrack: string;
    ctaLogin: string;
    previewTitle: string;
    previewBadge: string;
    previewNote: string;
    previewStageSubmitted: string;
    previewStageAi: string;
    previewStageReview: string;
    previewStageAction: string;
    previewStageResolved: string;
    previewRefLabel: string;
    previewRefSample: string;
    previewStatusLabel: string;
    previewStatusSample: string;
    previewModeLabel: string;
    previewModeSample: string;
  };
  features: {
    sectionLabel: string;
    items: Array<{
      id: 'security' | 'ai' | 'human' | 'transparency';
      title: string;
      description: string;
    }>;
  };
  howItWorks: {
    title: string;
    subtitle: string;
    viewAll: string;
    steps: Array<{
      step: number;
      title: string;
      description: string;
    }>;
  };
  services: {
    title: string;
    subtitle: string;
    items: Array<{
      id: 'submit' | 'track' | 'history' | 'notifications' | 'support';
      title: string;
      description: string;
      cta: string;
      to: string;
    }>;
  };
  categories: {
    title: string;
    subtitle: string;
    loading: string;
    errorTitle: string;
    errorBody: string;
    retry: string;
    emptyTitle: string;
    emptyBody: string;
    liveSourceBadge: string;
    subcategoriesSuffix: string;
    slaPrefix: string;
    slaDaysSuffix: string;
    sensitiveTag: string;
    fileInCategory: string;
    showingCount: string;
    viewAllToggle: string;
    showLessToggle: string;
  };
  aboutCard: {
    title: string;
    body: string;
    learnMore: string;
  };
  transparency: {
    title: string;
    subtitle: string;
    aiTitle: string;
    aiPoints: string[];
    privacyTitle: string;
    privacyPoints: string[];
    noCertClaimNote: string;
  };
  faqs: {
    title: string;
    subtitle: string;
    items: Array<{
      id: string;
      question: string;
      answer: string;
    }>;
  };
  contact: {
    title: string;
    subtitle: string;
    contactTitle: string;
    contactUnconfigured: string;
    contactConfiguredPrefix: string;
    issueTitle: string;
    issueDesc: string;
    issueCta: string;
    feedbackTitle: string;
    feedbackDesc: string;
    feedbackCta: string;
    modalClose: string;
    feedbackModalTitle: string;
    issueModalTitle: string;
    modalHonestyBanner: string;
    fieldName: string;
    fieldNamePlaceholder: string;
    fieldSubject: string;
    fieldSubjectPlaceholder: string;
    fieldMessage: string;
    fieldMessagePlaceholder: string;
    validateBtn: string;
    validationNameRequired: string;
    validationMessageMin: string;
    validatedNotice: string;
  };
  footer: {
    platformHeading: string;
    resourcesHeading: string;
    policiesHeading: string;
    portalsHeading: string;
    links: {
      about: string;
      howItWorks: string;
      services: string;
      categories: string;
      faqs: string;
      help: string;
      sitemap: string;
      privacy: string;
      terms: string;
      accessibility: string;
      login: string;
      citizenPortal: string;
      officerPortal: string;
      reviewerPortal: string;
      supervisorPortal: string;
    };
    staffNote: string;
    bottomLeft: string;
    bottomRight: string;
  };
  login: {
    pageTitle: string;
    pageSubtitle: string;
    backToHome: string;
    backendStatusLabel: string;
    backendOnlineDev: string;
    backendOnlineProd: string;
    backendOffline: string;
    citizenCardTitle: string;
    citizenCardBadge: string;
    citizenCardBody: string;
    citizenSessionNote: string;
    citizenStartBtn: string;
    citizenStartingBtn: string;
    citizenActiveTitle: string;
    citizenGoSubmit: string;
    citizenGoTrack: string;
    citizenNoRegisterNote: string;
    staffCardTitle: string;
    staffCardBadge: string;
    staffCardBody: string;
    roleLabel: string;
    roleOfficer: string;
    roleReviewer: string;
    roleSupervisor: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    submitStaffBtn: string;
    submittingStaffBtn: string;
    validationRequired: string;
    staffSignedInTitle: string;
    openPortalBtn: string;
    signOutBtn: string;
    noPublicRoleNote: string;
  };
  citizenPortal: {
    pageTitle: string;
    pageSubtitle: string;
    sessionCardTitle: string;
    sessionActive: string;
    sessionInactive: string;
    sessionStartCta: string;
    sessionScopeNote: string;
    actionsTitle: string;
  };
}

const enLanding: LandingCopy = {
  prototypeBadge: 'Public Grievance Management',
  prototypeDisclaimerShort: 'Transparent, Accountable Grievance Resolution',
  tagline: 'From Grievance to Verified Resolution.',
  description:
    'An AI-powered platform for transparent, accountable and efficient public grievance management.',
  skipToContent: 'Skip to main content',
  nav: {
    home: 'Home',
    about: 'About',
    services: 'Services',
    howItWorks: 'How It Works',
    categories: 'Grievance Categories',
    faqs: 'FAQs',
    contact: 'Contact',
    login: 'Login',
    registerGrievance: 'Register a Grievance',
    menuOpen: 'Open navigation menu',
    menuClose: 'Close navigation menu',
    mobilePrimary: 'Primary navigation',
    bottomHome: 'Home',
    bottomServices: 'Services',
    bottomCategories: 'Categories',
    bottomFaq: 'FAQs',
    bottomLogin: 'Login',
  },
  accessibility: {
    toolbarLabel: 'Accessibility controls',
    cardTitle: 'Accessibility Tools',
    decreaseText: 'A-',
    decreaseTextAria: 'Decrease text size',
    resetText: 'A',
    resetTextAria: 'Reset text size to default',
    increaseText: 'A+',
    increaseTextAria: 'Increase text size',
    highContrast: 'High Contrast',
    highContrastOn: 'Disable high contrast mode',
    highContrastOff: 'Enable high contrast mode',
    screenReaderTitle: 'Keyboard & Screen Reader Access',
    screenReaderNote:
      'Use Tab to move through links and controls, Enter or Space to activate, and Skip to Main Content at the top of every page.',
    fontSizeStatusPrefix: 'Text size:',
  },
  languageCard: {
    title: 'Select Language',
    subtitle: 'Updates interface text across English, Hindi, and Marathi.',
    selectAria: 'Select display language',
  },
  hero: {
    eyebrow: 'AI-Assisted Public Grievance Management',
    titleLine1: 'Your Voice.',
    titleLine2: 'Our Priority.',
    titleLine3: 'Verified Resolution.',
    ctaRegister: 'Register a Grievance',
    ctaTrack: 'Track Grievance',
    ctaLogin: 'Login',
    previewTitle: 'Grievance Lifecycle Preview',
    previewBadge: 'Illustrative Preview',
    previewNote: 'Sample visual showing workflow stages. Live status appears after submission.',
    previewStageSubmitted: 'Submitted',
    previewStageAi: 'AI Analysis',
    previewStageReview: 'Review',
    previewStageAction: 'In Progress',
    previewStageResolved: 'Resolved',
    previewRefLabel: 'Reference Format',
    previewRefSample: 'Issued on submission',
    previewStatusLabel: 'Human Gate',
    previewStatusSample: 'Required for sensitive cases',
    previewModeLabel: 'Notifications',
    previewModeSample: 'In-portal (simulated)',
  },
  features: {
    sectionLabel: 'Platform capabilities',
    items: [
      {
        id: 'security',
        title: 'Secure Grievance Handling',
        description:
          'Session-scoped citizen access, role-restricted staff APIs, and identity masking for sensitive submissions.',
      },
      {
        id: 'ai',
        title: 'AI-Assisted Categorisation',
        description:
          'Assists with language normalisation, structured extraction, and category suggestions before citizen confirmation.',
      },
      {
        id: 'human',
        title: 'Human Oversight',
        description:
          'Sensitive, identity-protected, and uncertain cases are routed to human reviewers; AI auto-close is blocked.',
      },
      {
        id: 'transparency',
        title: 'Transparent Grievance Lifecycle',
        description:
          'View status history, classification reasoning, policy rules applied, and audit entries across each step.',
      },
    ],
  },
  howItWorks: {
    title: 'How It Works',
    subtitle:
      'A structured seven-stage workflow designed so citizens stay informed and human judgment remains central.',
    viewAll: 'Start Intake',
    steps: [
      {
        step: 1,
        title: 'Citizen Submits Grievance',
        description: 'Describe the issue in English, Hindi, or Marathi via text or voice transcript.',
      },
      {
        step: 2,
        title: 'AI Analyses the Complaint',
        description: 'Extracts details and suggests a category from the configured category master.',
      },
      {
        step: 3,
        title: 'Clarification Where Required',
        description: 'Requests missing context such as locality before asking for explicit confirmation.',
      },
      {
        step: 4,
        title: 'Human Review Where Required',
        description: 'Routes sensitive, protected, or low-confidence cases to an authorized reviewer.',
      },
      {
        step: 5,
        title: 'Department / Officer Action',
        description: 'Assigned department or officer records validated status updates and actions.',
      },
      {
        step: 6,
        title: 'Citizen Tracks Progress',
        description: 'Follow status transitions and simulated portal updates using the reference ID.',
      },
      {
        step: 7,
        title: 'Resolution & Further Action',
        description: 'Case closes after review with full status history available for accountability.',
      },
    ],
  },
  services: {
    title: 'Citizen Services',
    subtitle: 'Access the supported citizen workflows directly.',
    items: [
      {
        id: 'submit',
        title: 'Submit Grievance',
        description: 'Start a multilingual intake draft, review extracted fields, and confirm before filing.',
        cta: 'Open Intake',
        to: '/submit',
      },
      {
        id: 'track',
        title: 'Track Grievance',
        description: 'Check current status, SLA deadline, and processing timeline with your reference ID.',
        cta: 'Track Status',
        to: '/track',
      },
      {
        id: 'history',
        title: 'View Grievance History',
        description: 'Inspect status history for grievances created inside your active citizen session.',
        cta: 'Citizen Portal',
        to: '/citizen',
      },
      {
        id: 'notifications',
        title: 'Receive Notifications',
        description: 'View in-portal simulated status notifications. External SMS and email are not enabled.',
        cta: 'View Tracking',
        to: '/track',
      },
      {
        id: 'support',
        title: 'Help & Support',
        description: 'Read guidance, accessibility help, FAQs, or report a technical issue.',
        cta: 'Get Help',
        to: '/help',
      },
    ],
  },
  categories: {
    title: 'Grievance Categories',
    subtitle: 'Loaded directly from the backend API (GET /api/categories). No categories are fabricated.',
    loading: 'Loading categories from backend API...',
    errorTitle: 'Unable to load live grievance categories',
    errorBody:
      'The backend API (/api/categories) could not be reached or returned an error. Categories are only displayed when supplied by the connected FastAPI server.',
    retry: 'Retry Loading',
    emptyTitle: 'No categories returned',
    emptyBody: 'The backend responded successfully, but no category master records are currently configured.',
    liveSourceBadge: 'Live from /api/categories',
    subcategoriesSuffix: 'subcategories',
    slaPrefix: 'SLA:',
    slaDaysSuffix: 'days',
    sensitiveTag: 'Human Review Protected',
    fileInCategory: 'File grievance',
    showingCount: 'Showing categories loaded from the connected backend:',
    viewAllToggle: 'Show all categories',
    showLessToggle: 'Show fewer',
  },
  aboutCard: {
    title: 'About MASTERmind AI',
    body: 'MASTERmind AI is an AI-assisted public grievance management platform designed for transparent tracking, multilingual intake, and accountable human oversight.',
    learnMore: 'Learn more',
  },
  transparency: {
    title: 'Transparency & Privacy',
    subtitle: 'Clear explanation of how AI assists, where human oversight applies, and how session privacy is handled.',
    aiTitle: 'AI Assistance & Human Oversight',
    aiPoints: [
      'AI assists with multilingual text normalisation, detail extraction, and category suggestions only.',
      'No grievance is submitted until the citizen explicitly reviews and confirms the structured draft.',
      'Sensitive, identity-hiding, and uncertain complaints are blocked from AI auto-close and routed to human reviewers.',
      'Historical precedents (when available) are advisory references and never override master policy rules.',
    ],
    privacyTitle: 'Privacy & Session Model',
    privacyPoints: [
      'Citizen access uses an anonymous, temporary session issued by POST /api/auth/citizen-session — not persistent account registration.',
      'Staff consoles (Officer, Reviewer, Supervisor) require authenticated backend credentials via POST /api/auth/login.',
      'Identity-hiding flags mask identifying locality details in non-privileged API responses.',
      'Notifications are recorded as simulated in-portal entries — no external SMS or emails are sent.',
    ],
    noCertClaimNote:
      'Security notice: Please do not submit passwords, financial details, or urgent life-safety emergencies through this web form. No third-party certification claims are made here.',
  },
  faqs: {
    title: 'Frequently Asked Questions',
    subtitle: 'Key answers about how MASTERmind AI works.',
    items: [
      {
        id: 'faq-submit',
        question: 'How do I submit a grievance?',
        answer:
          'Select "Register a Grievance" to open the intake workflow. Describe your issue in English, Hindi, or Marathi, review the structured draft created with AI assistance, answer any clarification prompt if asked, and explicitly confirm before submission.',
      },
      {
        id: 'faq-account',
        question: 'Do I need to create a permanent citizen account?',
        answer:
          'No. The backend provides anonymous, session-scoped citizen access via POST /api/auth/citizen-session. Persistent citizen account registration is not currently enabled.',
      },
      {
        id: 'faq-track',
        question: 'How can I track my grievance?',
        answer:
          'After confirming a submission, you receive a unique reference ID. Open "Track Grievance" and enter that ID. Note that in the live backend, anonymous citizen sessions can only inspect grievances created within their own session.',
      },
      {
        id: 'faq-ai',
        question: 'Can AI automatically close my complaint?',
        answer:
          'Sensitive or identity-protected complaints are explicitly blocked from autonomous AI closure by backend policy rules and are routed to an authorized human reviewer. Citizens must also confirm the intake draft before any record is created.',
      },
      {
        id: 'faq-categories',
        question: 'Why are grievance categories unavailable when the backend is offline?',
        answer:
          'This frontend only displays categories returned by the live FastAPI endpoint (GET /api/categories). It avoids fabricating or hardcoding fake department or category lists.',
      },
      {
        id: 'faq-privacy',
        question: 'Are real SMS or email notifications sent?',
        answer:
          'No. Notification records are stored as simulated portal entries inside your tracking timeline, and no external SMS or email alerts are dispatched.',
      },
    ],
  },
  contact: {
    title: 'Need Help & Contact',
    subtitle: 'Support options and technical issue reporting.',
    contactTitle: 'Project Contact',
    contactUnconfigured:
      'No public contact email or helpline is currently configured.',
    contactConfiguredPrefix: 'Configured contact:',
    issueTitle: 'Report a Technical Issue',
    issueDesc: 'Validate a technical issue description before sharing it with the platform team.',
    issueCta: 'Open Issue Form',
    feedbackTitle: 'Share Feedback',
    feedbackDesc: 'Provide feedback about usability, clarity, or accessibility on the landing page.',
    feedbackCta: 'Open Feedback Form',
    modalClose: 'Close dialog',
    feedbackModalTitle: 'Feedback Form',
    issueModalTitle: 'Report Technical Issue',
    modalHonestyBanner:
      'Service notice: No public feedback or issue-submission API endpoint is currently configured in the backend. This form validates your input locally and does not send or store data on a server.',
    fieldName: 'Your Name (Optional)',
    fieldNamePlaceholder: 'Enter your name',
    fieldSubject: 'Topic / Page Area',
    fieldSubjectPlaceholder: 'e.g., Navigation, Categories, Accessibility',
    fieldMessage: 'Details',
    fieldMessagePlaceholder: 'Describe your feedback or the technical issue (minimum 10 characters)...',
    validateBtn: 'Validate Entry',
    validationNameRequired: 'Please enter at least 2 characters for your name if provided.',
    validationMessageMin: 'Please enter at least 10 characters describing your message.',
    validatedNotice:
      'Your entry passed client-side validation. Because no backend endpoint is configured for feedback/issues yet, nothing was submitted to a server.',
  },
  footer: {
    platformHeading: 'Platform',
    resourcesHeading: 'Resources',
    policiesHeading: 'Policies',
    portalsHeading: 'Portal Access',
    links: {
      about: 'About',
      howItWorks: 'How It Works',
      services: 'Services',
      categories: 'Grievance Categories',
      faqs: 'FAQs',
      help: 'Help',
      sitemap: 'Sitemap',
      privacy: 'Privacy',
      terms: 'Terms',
      accessibility: 'Accessibility',
      login: 'Login',
      citizenPortal: 'Citizen Portal',
      officerPortal: 'Officer Portal',
      reviewerPortal: 'Human Reviewer Portal',
      supervisorPortal: 'Supervisor Portal',
    },
    staffNote: 'Staff portals require authorized backend credentials.',
    bottomLeft: 'MASTERmind AI · Public Grievance Management',
    bottomRight: 'From Grievance to Verified Resolution.',
  },
  login: {
    pageTitle: 'Sign In & Session Access',
    pageSubtitle:
      'Choose anonymous citizen session access to submit/track a grievance, or sign in with authorized staff credentials.',
    backToHome: 'Back to Home',
    backendStatusLabel: 'Backend API Status:',
    backendOnlineDev: 'Connected (Development Mode)',
    backendOnlineProd: 'Connected (Production Auth Mode)',
    backendOffline: 'Offline / Unreachable',
    citizenCardTitle: 'Citizen Access',
    citizenCardBadge: 'Anonymous Session',
    citizenCardBody:
      'Start a temporary, server-signed anonymous citizen session via POST /api/auth/citizen-session.',
    citizenSessionNote:
      'This is NOT persistent citizen account registration. Your session token is stored only in this browser tab session.',
    citizenStartBtn: 'Start Anonymous Citizen Session',
    citizenStartingBtn: 'Creating Session...',
    citizenActiveTitle: 'Active anonymous citizen session',
    citizenGoSubmit: 'Register a Grievance',
    citizenGoTrack: 'Track Grievance',
    citizenNoRegisterNote:
      'Persistent citizen account signup is not currently supported by the backend API.',
    staffCardTitle: 'Authorized Staff Sign-In',
    staffCardBadge: 'Credentials Required',
    staffCardBody:
      'Authenticate as an Officer, Human Reviewer, or Supervisor using POST /api/auth/login.',
    roleLabel: 'Assigned Staff Role',
    roleOfficer: 'Officer',
    roleReviewer: 'Human Reviewer',
    roleSupervisor: 'Supervisor',
    usernameLabel: 'Staff Username',
    usernamePlaceholder: 'Enter configured username',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter configured password',
    submitStaffBtn: 'Sign In',
    submittingStaffBtn: 'Verifying...',
    validationRequired: 'Please enter both username and password.',
    staffSignedInTitle: 'Signed in as',
    openPortalBtn: 'Open Assigned Portal',
    signOutBtn: 'Sign Out',
    noPublicRoleNote:
      'Public visitors cannot register or self-assign privileged roles. Credentials are validated strictly by the FastAPI backend.',
  },
  citizenPortal: {
    pageTitle: 'Citizen Portal',
    pageSubtitle:
      'Access supported citizen grievance workflows for this temporary browser session.',
    sessionCardTitle: 'Current Citizen Session',
    sessionActive: 'Anonymous session active',
    sessionInactive: 'No active citizen session yet',
    sessionStartCta: 'Start Session on Login Page',
    sessionScopeNote:
      'Sessions issued by /api/auth/citizen-session are temporary and anonymous — not persistent user accounts. You can view grievances submitted within this session.',
    actionsTitle: 'Available Citizen Actions',
  },
};

const hiLanding: LandingCopy = {
  prototypeBadge: 'सार्वजनिक शिकायत प्रबंधन',
  prototypeDisclaimerShort: 'पारदर्शी एवं जवाबदेह शिकायत निवारण',
  tagline: 'शिकायत से सत्यापित समाधान तक।',
  description:
    'पारदर्शी, जवाबदेह और कुशल सार्वजनिक शिकायत प्रबंधन के लिए एक AI-सहायता प्राप्त मंच।',
  skipToContent: 'मुख्य सामग्री पर जाएं',
  nav: {
    home: 'होम',
    about: 'परिचय',
    services: 'सेवाएं',
    howItWorks: 'यह कैसे काम करता है',
    categories: 'शिकायत श्रेणियां',
    faqs: 'सामान्य प्रश्न',
    contact: 'संपर्क',
    login: 'लॉगिन',
    registerGrievance: 'शिकायत दर्ज करें',
    menuOpen: 'नेविगेशन मेनू खोलें',
    menuClose: 'नेविगेशन मेनू बंद करें',
    mobilePrimary: 'मुख्य नेविगेशन',
    bottomHome: 'होम',
    bottomServices: 'सेवाएं',
    bottomCategories: 'श्रेणियां',
    bottomFaq: 'प्रश्न',
    bottomLogin: 'लॉगिन',
  },
  accessibility: {
    toolbarLabel: 'सुगम्यता नियंत्रण',
    cardTitle: 'सुगम्यता उपकरण',
    decreaseText: 'A-',
    decreaseTextAria: 'टेक्स्ट का आकार छोटा करें',
    resetText: 'A',
    resetTextAria: 'टेक्स्ट का आकार सामान्य करें',
    increaseText: 'A+',
    increaseTextAria: 'टेक्स्ट का आकार बड़ा करें',
    highContrast: 'हाई कॉन्ट्रास्ट',
    highContrastOn: 'हाई कॉन्ट्रास्ट मोड बंद करें',
    highContrastOff: 'हाई कॉन्ट्रास्ट मोड चालू करें',
    screenReaderTitle: 'कीबोर्ड और स्क्रीन रीडर सहायता',
    screenReaderNote:
      'लिंक और नियंत्रणों पर जाने के लिए Tab दबाएं, सक्रिय करने के लिए Enter या Space दबाएं, और शीर्ष पर दिए Skip लिंक का उपयोग करें।',
    fontSizeStatusPrefix: 'टेक्स्ट आकार:',
  },
  languageCard: {
    title: 'भाषा चुनें',
    subtitle: 'अंग्रेज़ी, हिन्दी और मराठी में प्रदर्शित टेक्स्ट बदलें।',
    selectAria: 'प्रदर्शन भाषा चुनें',
  },
  hero: {
    eyebrow: 'AI-सहायता प्राप्त सार्वजनिक शिकायत प्रबंधन',
    titleLine1: 'आपकी आवाज़।',
    titleLine2: 'हमारी प्राथमिकता।',
    titleLine3: 'सत्यापित समाधान।',
    ctaRegister: 'शिकायत दर्ज करें',
    ctaTrack: 'शिकायत ट्रैक करें',
    ctaLogin: 'लॉगिन',
    previewTitle: 'शिकायत प्रक्रिया पूर्वावलोकन',
    previewBadge: 'उदाहरण पूर्वावलोकन',
    previewNote: 'यह केवल कार्यप्रवाह चरणों का दृश्य उदाहरण है। वास्तविक स्थिति शिकायत दर्ज होने के बाद दिखेगी।',
    previewStageSubmitted: 'दर्ज',
    previewStageAi: 'AI विश्लेषण',
    previewStageReview: 'समीक्षा',
    previewStageAction: 'प्रगति पर',
    previewStageResolved: 'समाधान',
    previewRefLabel: 'संदर्भ आईडी',
    previewRefSample: 'सबमिशन पर जारी',
    previewStatusLabel: 'मानव समीक्षा',
    previewStatusSample: 'संवेदनशील मामलों में अनिवार्य',
    previewModeLabel: 'सूचनाएं',
    previewModeSample: 'पोर्टल में (सिम्युलेटेड)',
  },
  features: {
    sectionLabel: 'प्लेटफ़ॉर्म क्षमताएं',
    items: [
      {
        id: 'security',
        title: 'सुरक्षित शिकायत प्रबंधन',
        description:
          'सत्र-आधारित नागरिक पहुँच, भूमिका-प्रतिबंधित स्टाफ API, और संवेदनशील शिकायतों के लिए पहचान संरक्षण।',
      },
      {
        id: 'ai',
        title: 'AI-सहायता प्राप्त वर्गीकरण',
        description:
          'नागरिक की पुष्टि से पहले भाषा सामान्यीकरण, विवरण निकालने और श्रेणी सुझाव देने में सहायता करता है।',
      },
      {
        id: 'human',
        title: 'मानव निरीक्षण',
        description:
          'संवेदनशील, गोपनीय और अनिश्चित शिकायतें मानव समीक्षकों को भेजी जाती हैं; AI स्वतः बंद नहीं कर सकता।',
      },
      {
        id: 'transparency',
        title: 'पारदर्शी शिकायत चक्र',
        description:
          'प्रत्येक चरण पर स्थिति इतिहास, नीति नियम और ऑडिट रिकॉर्ड स्पष्ट रूप से देखें।',
      },
    ],
  },
  howItWorks: {
    title: 'यह कैसे काम करता है',
    subtitle: 'सात चरणों की स्पष्ट प्रक्रिया जिसमें नागरिक जानकारी और मानव निर्णय केंद्र में रहते हैं।',
    viewAll: 'शिकायत शुरू करें',
    steps: [
      {
        step: 1,
        title: 'नागरिक शिकायत दर्ज करता है',
        description: 'अंग्रेज़ी, हिन्दी या मराठी में टेक्स्ट या वॉइस ट्रांसक्रिप्ट से समस्या लिखें।',
      },
      {
        step: 2,
        title: 'AI शिकायत का विश्लेषण करता है',
        description: 'मुख्य विवरण निकालता है और कॉन्फ़िगर श्रेणी सूची से सुझाव देता है।',
      },
      {
        step: 3,
        title: 'आवश्यक होने पर स्पष्टीकरण',
        description: 'स्थान या अन्य छूटी जानकारी मांगी जाती है और अंतिम पुष्टि ली जाती है।',
      },
      {
        step: 4,
        title: 'आवश्यक होने पर मानव समीक्षा',
        description: 'संवेदनशील या कम विश्वसनीय मामले अधिकृत मानव समीक्षक को भेजे जाते हैं।',
      },
      {
        step: 5,
        title: 'विभाग / अधिकारी कार्रवाई',
        description: 'संबंधित विभाग या अधिकारी सत्यापित स्थिति अपडेट दर्ज करता है।',
      },
      {
        step: 6,
        title: 'नागरिक प्रगति ट्रैक करता है',
        description: 'संदर्भ आईडी से स्थिति परिवर्तन और सिम्युलेटेड पोर्टल अपडेट देखें।',
      },
      {
        step: 7,
        title: 'समाधान और अगली कार्रवाई',
        description: 'समीक्षा के बाद पूर्ण स्थिति इतिहास के साथ शिकायत बंद होती है।',
      },
    ],
  },
  services: {
    title: 'नागरिक सेवाएं',
    subtitle: 'उपलब्ध नागरिक कार्यप्रवाहों का सीधा उपयोग करें।',
    items: [
      {
        id: 'submit',
        title: 'शिकायत दर्ज करें',
        description: 'बहुभाषी ड्राफ्ट बनाएं, विवरण जांचें और पुष्टि के बाद सबमिट करें।',
        cta: 'फॉर्म खोलें',
        to: '/submit',
      },
      {
        id: 'track',
        title: 'शिकायत ट्रैक करें',
        description: 'संदर्भ आईडी से वर्तमान स्थिति, समयसीमा और इतिहास देखें।',
        cta: 'स्थिति देखें',
        to: '/track',
      },
      {
        id: 'history',
        title: 'शिकायत इतिहास देखें',
        description: 'अपने सक्रिय नागरिक सत्र में दर्ज शिकायतों का इतिहास जांचें।',
        cta: 'नागरिक पोर्टल',
        to: '/citizen',
      },
      {
        id: 'notifications',
        title: 'सूचनाएं प्राप्त करें',
        description: 'पोर्टल में सिम्युलेटेड स्थिति सूचनाएं देखें (SMS/ईमेल सक्षम नहीं है)।',
        cta: 'ट्रैकिंग खोलें',
        to: '/track',
      },
      {
        id: 'support',
        title: 'सहायता एवं समर्थन',
        description: 'उपयोग मार्गदर्शन, सुगम्यता जानकारी, प्रश्न और तकनीकी समस्या फॉर्म।',
        cta: 'सहायता लें',
        to: '/help',
      },
    ],
  },
  categories: {
    title: 'शिकायत श्रेणियां',
    subtitle: 'सीधे बैकएंड API (GET /api/categories) से लोड की जाती हैं। कोई काल्पनिक श्रेणी नहीं दिखाई जाती।',
    loading: 'बैकएंड API से श्रेणियां लोड हो रही हैं...',
    errorTitle: 'लाइव शिकायत श्रेणियां लोड नहीं हो सकीं',
    errorBody:
      'बैकएंड API (/api/categories) से संपर्क नहीं हो सका या त्रुटि आई। श्रेणियां केवल कनेक्टेड FastAPI सर्वर से मिलने पर दिखाई जाती हैं।',
    retry: 'पुनः प्रयास करें',
    emptyTitle: 'कोई श्रेणी उपलब्ध नहीं',
    emptyBody: 'बैकएंड ने उत्तर दिया, लेकिन अभी कोई श्रेणी रिकॉर्ड कॉन्फ़िगर नहीं है।',
    liveSourceBadge: '/api/categories से लाइव',
    subcategoriesSuffix: 'उप-श्रेणियां',
    slaPrefix: 'SLA:',
    slaDaysSuffix: 'दिन',
    sensitiveTag: 'मानव समीक्षा संरक्षित',
    fileInCategory: 'शिकायत दर्ज करें',
    showingCount: 'कनेक्टेड बैकएंड से लोड श्रेणियां:',
    viewAllToggle: 'सभी श्रेणियां दिखाएं',
    showLessToggle: 'कम दिखाएं',
  },
  aboutCard: {
    title: 'MASTERmind AI का परिचय',
    body: 'MASTERmind AI एक AI-सहायता प्राप्त सार्वजनिक शिकायत प्रबंधन मंच है, जिसे पारदर्शी ट्रैकिंग, बहुभाषी पंजीकरण और जवाबदेह मानव निरीक्षण के लिए बनाया गया है।',
    learnMore: 'और जानें',
  },
  transparency: {
    title: 'पारदर्शिता एवं गोपनीयता',
    subtitle: 'AI की भूमिका, मानव निरीक्षण और सत्र गोपनीयता की स्पष्ट जानकारी।',
    aiTitle: 'AI सहायता और मानव निरीक्षण',
    aiPoints: [
      'AI केवल बहुभाषी पाठ सामान्यीकरण, विवरण निष्कर्षण और श्रेणी सुझाव में सहायता करता है।',
      'नागरिक की स्पष्ट पुष्टि के बिना कोई भी शिकायत दर्ज नहीं होती।',
      'संवेदनशील और पहचान-संरक्षित शिकायतें AI स्वतः बंद नहीं कर सकता; वे मानव समीक्षक को भेजी जाती हैं।',
      'ऐतिहासिक संदर्भ केवल परामर्श के लिए होते हैं और नीति नियमों से ऊपर नहीं हैं।',
    ],
    privacyTitle: 'गोपनीयता और सत्र मॉडल',
    privacyPoints: [
      'नागरिक पहुँच POST /api/auth/citizen-session से अस्थायी, गुमनाम सत्र बनाती है — यह स्थायी खाता पंजीकरण नहीं है।',
      'स्टाफ पोर्टल POST /api/auth/login के माध्यम से अधिकृत क्रेडेंशियल मांगते हैं।',
      'पहचान-सुरक्षित मामलों में स्थान विवरण सामान्य API प्रतिक्रियाओं में छिपाया जाता है।',
      'सूचनाएं पोर्टल में सिम्युलेटेड प्रविष्टियों के रूप में दर्ज की जाती हैं — बाहरी SMS/ईमेल नहीं भेजे जाते।',
    ],
    noCertClaimNote:
      'सुरक्षा सूचना: कृपया इस वेब फॉर्म के माध्यम से पासवर्ड, वित्तीय विवरण या आपातकालीन सुरक्षा अनुरोध न भेजें। यहां किसी तृतीय-पक्ष प्रमाणन का दावा नहीं किया जाता।',
  },
  faqs: {
    title: 'सामान्य प्रश्न (FAQs)',
    subtitle: 'MASTERmind AI से जुड़े प्रमुख प्रश्न।',
    items: [
      {
        id: 'faq-submit',
        question: 'मैं शिकायत कैसे दर्ज करूं?',
        answer:
          '"शिकायत दर्ज करें" पर क्लिक करें, अंग्रेज़ी/हिन्दी/मराठी में अपनी समस्या लिखें, AI-निर्मित ड्राफ्ट जांचें, आवश्यक स्पष्टीकरण दें और पुष्टि कर सबमिट करें।',
      },
      {
        id: 'faq-account',
        question: 'क्या स्थायी नागरिक खाता बनाना आवश्यक है?',
        answer:
          'नहीं। वर्तमान बैकएंड POST /api/auth/citizen-session के माध्यम से अस्थायी गुमनाम सत्र बनाता है। स्थायी नागरिक पंजीकरण उपलब्ध नहीं है।',
      },
      {
        id: 'faq-track',
        question: 'मैं अपनी शिकायत कैसे ट्रैक कर सकता हूँ?',
        answer:
          'शिकायत दर्ज करने के बाद प्राप्त संदर्भ आईडी को "शिकायत ट्रैक करें" पृष्ठ पर दर्ज करें। लाइव बैकएंड में गुमनाम सत्र केवल अपनी शिकायतें देख सकता है।',
      },
      {
        id: 'faq-ai',
        question: 'क्या AI शिकायत को स्वतः बंद कर सकता है?',
        answer:
          'संवेदनशील या पहचान-सुरक्षित शिकायतों को AI स्वतः बंद नहीं कर सकता; उन्हें अधिकृत मानव समीक्षक के पास भेजा जाता है।',
      },
      {
        id: 'faq-categories',
        question: 'बैकएंड बंद होने पर श्रेणियां क्यों नहीं दिखतीं?',
        answer:
          'यह पृष्ठ केवल लाइव FastAPI एंडपॉइंट (GET /api/categories) से प्राप्त श्रेणियां दिखाता है और नकली डेटा नहीं बनाता।',
      },
      {
        id: 'faq-privacy',
        question: 'क्या वास्तविक SMS या ईमेल सूचनाएं भेजी जाती हैं?',
        answer:
          'नहीं। सूचना रिकॉर्ड आपकी ट्रैकिंग टाइमलाइन में सिम्युलेटेड पोर्टल प्रविष्टियों के रूप में सहेजे जाते हैं; बाहरी SMS या ईमेल अलर्ट नहीं भेजे जाते।',
      },
    ],
  },
  contact: {
    title: 'सहायता और संपर्क',
    subtitle: 'सहायता विकल्प और तकनीकी समस्या रिपोर्टिंग।',
    contactTitle: 'प्रोजेक्ट संपर्क',
    contactUnconfigured:
      'वर्तमान में कोई सार्वजनिक संपर्क ईमेल या हेल्पलाइन कॉन्फ़िगर नहीं है।',
    contactConfiguredPrefix: 'कॉन्फ़िगर संपर्क:',
    issueTitle: 'तकनीकी समस्या बताएं',
    issueDesc: 'प्लेटफ़ॉर्म टीम के साथ साझा करने से पहले तकनीकी समस्या का विवरण जांचें।',
    issueCta: 'समस्या फॉर्म खोलें',
    feedbackTitle: 'फ़ीडबैक दें',
    feedbackDesc: 'उपयोगिता, स्पष्टता या सुगम्यता पर अपने विचार साझा करें।',
    feedbackCta: 'फ़ीडबैक फॉर्म खोलें',
    modalClose: 'संवाद बंद करें',
    feedbackModalTitle: 'फ़ीडबैक फॉर्म',
    issueModalTitle: 'तकनीकी समस्या रिपोर्ट',
    modalHonestyBanner:
      'बैकएंड सूचना: वर्तमान FastAPI बैकएंड में फ़ीडबैक/समस्या जमा करने का API एंडपॉइंट उपलब्ध नहीं है। यह फॉर्म केवल स्थानीय सत्यापन करता है और सर्वर पर कुछ नहीं भेजता।',
    fieldName: 'आपका नाम (वैकल्पिक)',
    fieldNamePlaceholder: 'अपना नाम दर्ज करें',
    fieldSubject: 'विषय / पृष्ठ भाग',
    fieldSubjectPlaceholder: 'उदा., नेविगेशन, श्रेणियां, सुगम्यता',
    fieldMessage: 'विवरण',
    fieldMessagePlaceholder: 'अपना फ़ीडबैक या तकनीकी समस्या लिखें (कम से कम 10 अक्षर)...',
    validateBtn: 'प्रविष्टि जांचें',
    validationNameRequired: 'यदि नाम लिखें तो कम से कम 2 अक्षर दर्ज करें।',
    validationMessageMin: 'कृपया कम से कम 10 अक्षरों में विवरण दर्ज करें।',
    validatedNotice:
      'आपकी प्रविष्टि स्थानीय सत्यापन में उत्तीर्ण हो गई। बैकएंड एंडपॉइंट उपलब्ध न होने के कारण सर्वर पर कोई डेटा नहीं भेजा गया।',
  },
  footer: {
    platformHeading: 'प्लेटफ़ॉर्म',
    resourcesHeading: 'संसाधन',
    policiesHeading: 'नीतियां',
    portalsHeading: 'पोर्टल पहुँच',
    links: {
      about: 'परिचय',
      howItWorks: 'यह कैसे काम करता है',
      services: 'सेवाएं',
      categories: 'शिकायत श्रेणियां',
      faqs: 'सामान्य प्रश्न',
      help: 'सहायता',
      sitemap: 'साइटमैप',
      privacy: 'गोपनीयता',
      terms: 'नियम एवं शर्तें',
      accessibility: 'सुगम्यता',
      login: 'लॉगिन',
      citizenPortal: 'नागरिक पोर्टल',
      officerPortal: 'अधिकारी पोर्टल',
      reviewerPortal: 'मानव समीक्षक पोर्टल',
      supervisorPortal: 'पर्यवेक्षक पोर्टल',
    },
    staffNote: 'स्टाफ पोर्टल के लिए अधिकृत बैकएंड क्रेडेंशियल आवश्यक हैं।',
    bottomLeft: 'MASTERmind AI · सार्वजनिक शिकायत प्रबंधन',
    bottomRight: 'शिकायत से सत्यापित समाधान तक।',
  },
  login: {
    pageTitle: 'लॉगिन एवं सत्र पहुँच',
    pageSubtitle:
      'शिकायत दर्ज/ट्रैक करने के लिए अस्थायी गुमनाम नागरिक सत्र शुरू करें या अधिकृत स्टाफ क्रेडेंशियल से लॉगिन करें।',
    backToHome: 'होम पर वापस जाएं',
    backendStatusLabel: 'बैकएंड API स्थिति:',
    backendOnlineDev: 'कनेक्टेड (डेवलपमेंट मोड)',
    backendOnlineProd: 'कनेक्टेड (प्रोडक्शन ऑथ मोड)',
    backendOffline: 'ऑफ़लाइन / पहुँच से बाहर',
    citizenCardTitle: 'नागरिक पहुँच',
    citizenCardBadge: 'गुमनाम सत्र',
    citizenCardBody:
      'POST /api/auth/citizen-session के माध्यम से अस्थायी गुमनाम नागरिक सत्र शुरू करें।',
    citizenSessionNote:
      'यह स्थायी खाता पंजीकरण नहीं है। सत्र टोकन केवल इस ब्राउज़र टैब में सहेजा जाता है।',
    citizenStartBtn: 'अस्थायी नागरिक सत्र शुरू करें',
    citizenStartingBtn: 'सत्र बन रहा है...',
    citizenActiveTitle: 'सक्रिय गुमनाम नागरिक सत्र',
    citizenGoSubmit: 'शिकायत दर्ज करें',
    citizenGoTrack: 'शिकायत ट्रैक करें',
    citizenNoRegisterNote:
      'वर्तमान बैकएंड API स्थायी नागरिक खाता पंजीकरण का समर्थन नहीं करता।',
    staffCardTitle: 'अधिकृत स्टाफ लॉगिन',
    staffCardBadge: 'क्रेडेंशियल आवश्यक',
    staffCardBody:
      'POST /api/auth/login के माध्यम से अधिकारी, मानव समीक्षक या पर्यवेक्षक के रूप में लॉगिन करें।',
    roleLabel: 'असाइन स्टाफ भूमिका',
    roleOfficer: 'अधिकारी',
    roleReviewer: 'मानव समीक्षक',
    roleSupervisor: 'पर्यवेक्षक',
    usernameLabel: 'स्टाफ उपयोगकर्ता नाम',
    usernamePlaceholder: 'कॉन्फ़िगर उपयोगकर्ता नाम दर्ज करें',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholder: 'कॉन्फ़िगर पासवर्ड दर्ज करें',
    submitStaffBtn: 'लॉगिन करें',
    submittingStaffBtn: 'सत्यापन हो रहा है...',
    validationRequired: 'कृपया उपयोगकर्ता नाम और पासवर्ड दोनों दर्ज करें।',
    staffSignedInTitle: 'लॉगिन भूमिका:',
    openPortalBtn: 'संबंधित पोर्टल खोलें',
    signOutBtn: 'लॉगआउट',
    noPublicRoleNote:
      'सार्वजनिक उपयोगकर्ता स्वयं विशेषाधिकार प्राप्त भूमिकाएं नहीं बना सकते। क्रेडेंशियल बैकएंड द्वारा सत्यापित होते हैं।',
  },
  citizenPortal: {
    pageTitle: 'नागरिक पोर्टल',
    pageSubtitle: 'इस अस्थायी ब्राउज़र सत्र के लिए उपलब्ध नागरिक कार्यप्रवाह।',
    sessionCardTitle: 'वर्तमान नागरिक सत्र',
    sessionActive: 'गुमनाम सत्र सक्रिय है',
    sessionInactive: 'अभी कोई सक्रिय नागरिक सत्र नहीं है',
    sessionStartCta: 'लॉगिन पृष्ठ से सत्र शुरू करें',
    sessionScopeNote:
      '/api/auth/citizen-session से बना सत्र अस्थायी और गुमनाम होता है — यह स्थायी उपयोगकर्ता खाता नहीं है।',
    actionsTitle: 'उपलब्ध नागरिक कार्य',
  },
};

const mrLanding: LandingCopy = {
  prototypeBadge: 'सार्वजनिक तक्रार व्यवस्थापन',
  prototypeDisclaimerShort: 'पारदर्शक आणि जबाबदार तक्रार निवारण',
  tagline: 'तक्रारीपासून सत्यापित निवारणापर्यंत.',
  description:
    'पारदर्शक, जबाबदार आणि कार्यक्षम सार्वजनिक तक्रार व्यवस्थापनासाठी AI-सहाय्यित व्यासपीठ.',
  skipToContent: 'मुख्य मजकुराकडे जा',
  nav: {
    home: 'मुख्यपृष्ठ',
    about: 'परिचय',
    services: 'सेवा',
    howItWorks: 'हे कसे कार्य करते',
    categories: 'तक्रार श्रेणी',
    faqs: 'नेहमीचे प्रश्न',
    contact: 'संपर्क',
    login: 'लॉगिन',
    registerGrievance: 'तक्रार नोंदवा',
    menuOpen: 'नेव्हिगेशन मेनू उघडा',
    menuClose: 'नेव्हिगेशन मेनू बंद करा',
    mobilePrimary: 'मुख्य नेव्हिगेशन',
    bottomHome: 'मुख्यपृष्ठ',
    bottomServices: 'सेवा',
    bottomCategories: 'श्रेणी',
    bottomFaq: 'प्रश्न',
    bottomLogin: 'लॉगिन',
  },
  accessibility: {
    toolbarLabel: 'सुगम्यता नियंत्रणे',
    cardTitle: 'सुगम्यता साधने',
    decreaseText: 'A-',
    decreaseTextAria: 'मजकुराचा आकार लहान करा',
    resetText: 'A',
    resetTextAria: 'मजकुराचा आकार सामान्य करा',
    increaseText: 'A+',
    increaseTextAria: 'मजकुराचा आकार मोठा करा',
    highContrast: 'हाय कॉन्ट्रास्ट',
    highContrastOn: 'हाय कॉन्ट्रास्ट मोड बंद करा',
    highContrastOff: 'हाय कॉन्ट्रास्ट मोड सुरू करा',
    screenReaderTitle: 'कीबोर्ड आणि स्क्रीन रीडर सहाय्य',
    screenReaderNote:
      'लिंक आणि नियंत्रणांवर जाण्यासाठी Tab दाबा, सुरू करण्यासाठी Enter किंवा Space दाबा आणि वरील Skip लिंकचा वापर करा.',
    fontSizeStatusPrefix: 'मजकूर आकार:',
  },
  languageCard: {
    title: 'भाषा निवडा',
    subtitle: 'इंग्रजी, हिन्दी आणि मराठी भाषेत मजकूर बदला.',
    selectAria: 'प्रदर्शन भाषा निवडा',
  },
  hero: {
    eyebrow: 'AI-सहाय्यित सार्वजनिक तक्रार व्यवस्थापन',
    titleLine1: 'तुमचा आवाज.',
    titleLine2: 'आमचे प्राधान्य.',
    titleLine3: 'सत्यापित निवारण.',
    ctaRegister: 'तक्रार नोंदवा',
    ctaTrack: 'तक्रार स्थिती पहा',
    ctaLogin: 'लॉगिन',
    previewTitle: 'तक्रार प्रक्रियेचे पूर्वावलोकन',
    previewBadge: 'नमुना पूर्वावलोकन',
    previewNote: 'हा केवळ प्रक्रियेच्या टप्प्यांचा नमुना आहे. प्रत्यक्ष स्थिती तक्रार नोंदवल्यानंतर दिसेल.',
    previewStageSubmitted: 'सादर',
    previewStageAi: 'AI विश्लेषण',
    previewStageReview: 'पुनरावलोकन',
    previewStageAction: 'प्रगतीपथावर',
    previewStageResolved: 'निवारण',
    previewRefLabel: 'संदर्भ क्रमांक',
    previewRefSample: 'नोंदणीवर मिळतो',
    previewStatusLabel: 'मानवी देखरेख',
    previewStatusSample: 'संवेदनशील प्रकरणांत अनिवार्य',
    previewModeLabel: 'सूचना',
    previewModeSample: 'पोर्टलमध्ये (सिम्युलेटेड)',
  },
  features: {
    sectionLabel: 'प्लॅटफॉर्म वैशिष्ट्ये',
    items: [
      {
        id: 'security',
        title: 'सुरक्षित तक्रार हाताळणी',
        description:
          'सत्र-आधारित नागरिक प्रवेश, भूमिका-मर्यादित स्टाफ API आणि संवेदनशील प्रकरणांसाठी ओळख संरक्षण.',
      },
      {
        id: 'ai',
        title: 'AI-सहाय्यित वर्गीकरण',
        description:
          'नागरिकांच्या पुष्टीपूर्वी भाषेचे सामान्यीकरण, तपशील काढणे आणि श्रेणी सुचवण्यात मदत करते.',
      },
      {
        id: 'human',
        title: 'मानवी देखरेख',
        description:
          'संवेदनशील आणि अनिश्चित प्रकरणे मानवी पुनरावलोकनासाठी पाठवली जातात; AI स्वतः बंद करू शकत नाही.',
      },
      {
        id: 'transparency',
        title: 'पारदर्शक तक्रार चक्र',
        description:
          'प्रत्येक टप्प्यावरील स्थिती इतिहास, धोरण नियम आणि ऑडिट नोंदी स्पष्टपणे पहा.',
      },
    ],
  },
  howItWorks: {
    title: 'हे कसे कार्य करते',
    subtitle: 'नागरिकांना माहिती देणारी आणि मानवी निर्णयाला महत्त्व देणारी सात-टप्प्यांची प्रक्रिया.',
    viewAll: 'तक्रार सुरू करा',
    steps: [
      {
        step: 1,
        title: 'नागरिक तक्रार नोंदवतो',
        description: 'इंग्रजी, हिन्दी किंवा मराठीत मजकूर किंवा व्हॉइस ट्रान्सक्रिप्टद्वारे समस्या मांडा.',
      },
      {
        step: 2,
        title: 'AI तक्रारीचे विश्लेषण करतो',
        description: 'मुख्य तपशील काढतो आणि उपलब्ध श्रेणी यादीतून योग्य श्रेणी सुचवतो.',
      },
      {
        step: 3,
        title: 'आवश्यकतेनुसार स्पष्टीकरण',
        description: 'परिसर किंवा उरलेला तपशील मागवला जातो आणि पुष्टी घेतली जाते.',
      },
      {
        step: 4,
        title: 'आवश्यकतेनुसार मानवी पुनरावलोकन',
        description: 'संवेदनशील किंवा कमी विश्वासार्ह प्रकरणे अधिकृत समीक्षकाकडे जातात.',
      },
      {
        step: 5,
        title: 'विभाग / अधिकारी कार्यवाही',
        description: 'नेमलेला विभाग किंवा अधिकारी अधिकृत स्थिती अद्यतन नोंदवतो.',
      },
      {
        step: 6,
        title: 'नागरिक प्रगती पाहतो',
        description: 'संदर्भ क्रमांकाद्वारे स्थिती बदल आणि सिम्युलेटेड पोर्टल सूचना पहा.',
      },
      {
        step: 7,
        title: 'निवारण व पुढील कार्यवाही',
        description: 'पुनरावलोकनानंतर पूर्ण स्थिती इतिहासासह प्रकरण बंद होते.',
      },
    ],
  },
  services: {
    title: 'नागरिक सेवा',
    subtitle: 'उपलब्ध नागरिक सेवांचा थेट वापर करा.',
    items: [
      {
        id: 'submit',
        title: 'तक्रार नोंदवा',
        description: 'बहुभाषिक मसुदा तयार करा, तपशील तपासा आणि पुष्टी करून सादर करा.',
        cta: 'फॉर्म उघडा',
        to: '/submit',
      },
      {
        id: 'track',
        title: 'तक्रार स्थिती पहा',
        description: 'संदर्भ क्रमांकाद्वारे सद्यस्थिती, कालमर्यादा आणि इतिहास पहा.',
        cta: 'स्थिती पहा',
        to: '/track',
      },
      {
        id: 'history',
        title: 'तक्रार इतिहास पहा',
        description: 'तुमच्या सक्रिय नागरिक सत्रात नोंदवलेल्या तक्रारींचा इतिहास पहा.',
        cta: 'नागरिक पोर्टल',
        to: '/citizen',
      },
      {
        id: 'notifications',
        title: 'सूचना मिळवा',
        description: 'पोर्टलमध्ये सिम्युलेटेड स्थिती सूचना पहा (SMS/ईमेल उपलब्ध नाही).',
        cta: 'ट्रॅकिंग उघडा',
        to: '/track',
      },
      {
        id: 'support',
        title: 'मदत आणि सहाय्य',
        description: 'वापर मार्गदर्शन, सुगम्यता मदत, प्रश्न आणि तांत्रिक अडचण फॉर्म.',
        cta: 'मदत घ्या',
        to: '/help',
      },
    ],
  },
  categories: {
    title: 'तक्रार श्रेणी',
    subtitle: 'थेट बॅकएंड API (GET /api/categories) मधून लोड केल्या जातात. कोणतीही बनावट श्रेणी नाही.',
    loading: 'बॅकएंड API मधून श्रेणी लोड होत आहेत...',
    errorTitle: 'थेट तक्रार श्रेणी लोड झाल्या नाहीत',
    errorBody:
      'बॅकएंड API (/api/categories) शी संपर्क होऊ शकला नाही किंवा त्रुटी आली. श्रेणी फक्त जोडलेल्या FastAPI सर्व्हरमधूनच दाखवल्या जातात.',
    retry: 'पुन्हा प्रयत्न करा',
    emptyTitle: 'कोणत्याही श्रेणी आढळल्या नाहीत',
    emptyBody: 'बॅकएंडने प्रतिसाद दिला, पण सध्या कोणतीही श्रेणी नोंद कॉन्फिगर केलेली नाही.',
    liveSourceBadge: '/api/categories मधून थेट',
    subcategoriesSuffix: 'उप-श्रेणी',
    slaPrefix: 'SLA:',
    slaDaysSuffix: 'दिवस',
    sensitiveTag: 'मानवी पुनरावलोकन संरक्षित',
    fileInCategory: 'तक्रार नोंदवा',
    showingCount: 'जोडलेल्या बॅकएंडमधून लोड श्रेणी:',
    viewAllToggle: 'सर्व श्रेणी दाखवा',
    showLessToggle: 'कमी दाखवा',
  },
  aboutCard: {
    title: 'MASTERmind AI बद्दल',
    body: 'MASTERmind AI हे पारदर्शक ट्रॅकिंग, बहुभाषिक नोंदणी आणि जबाबदार मानवी देखरेखीसाठी तयार केलेले AI-सहाय्यित सार्वजनिक तक्रार व्यवस्थापन व्यासपीठ आहे.',
    learnMore: 'अधिक जाणून घ्या',
  },
  transparency: {
    title: 'पारदर्शकता आणि गोपनीयता',
    subtitle: 'AI ची भूमिका, मानवी देखरेख आणि सत्र गोपनीयतेची स्पष्ट माहिती.',
    aiTitle: 'AI सहाय्य आणि मानवी देखरेख',
    aiPoints: [
      'AI फक्त बहुभाषिक मजकूर सामान्यीकरण, तपशील काढणे आणि श्रेणी सुचवण्यात मदत करतो.',
      'नागरिकाच्या स्पष्ट पुष्टीशिवाय कोणतीही तक्रार नोंदवली जात नाही.',
      'संवेदनशील आणि ओळख-संरक्षित प्रकरणे AI स्वतः बंद करू शकत नाही; ती मानवी समीक्षकाकडे पाठवली जातात.',
      'ऐतिहासिक उदाहरणे केवळ संदर्भासाठी असतात आणि धोरण नियमांपेक्षा मोठी नसतात.',
    ],
    privacyTitle: 'गोपनीयता आणि सत्र पद्धत',
    privacyPoints: [
      'नागरिक प्रवेश POST /api/auth/citizen-session द्वारे तात्पुरते, अनामिक सत्र देतो — ही कायमस्वरूपी खाते नोंदणी नाही.',
      'स्टाफ पोर्टलसाठी POST /api/auth/login द्वारे अधिकृत ओळखपत्र आवश्यक आहे.',
      'ओळख-संरक्षित प्रकरणांमध्ये स्थान तपशील सामान्य API प्रतिसादात लपवला जातो.',
      'सूचना पोर्टलमध्ये सिम्युलेटेड नोंदी म्हणून जतन केल्या जातात — बाहेरील SMS किंवा ईमेल पाठवले जात नाहीत.',
    ],
    noCertClaimNote:
      'सुरक्षा सूचना: कृपया या वेब फॉर्मद्वारे पासवर्ड, आर्थिक तपशील किंवा तातडीच्या आपत्कालीन सुरक्षा विनंत्या पाठवू नका. येथे कोणत्याही तृतीय-पक्ष प्रमाणनाचा दावा केला जात नाही.',
  },
  faqs: {
    title: 'नेहमीचे प्रश्न (FAQs)',
    subtitle: 'MASTERmind AI बद्दल प्रमुख उत्तरे.',
    items: [
      {
        id: 'faq-submit',
        question: 'तक्रार कशी नोंदवावी?',
        answer:
          '"तक्रार नोंदवा" निवडा, इंग्रजी/हिन्दी/मराठीत समस्या लिहा, AI मसुदा तपासा, आवश्यक असल्यास स्पष्टीकरण द्या आणि पुष्टी करून सादर करा.',
      },
      {
        id: 'faq-account',
        question: 'कायमस्वरूपी नागरिक खाते तयार करणे आवश्यक आहे का?',
        answer:
          'नाही. सध्याचा बॅकएंड POST /api/auth/citizen-session द्वारे तात्पुरते अनामिक सत्र तयार करतो. कायमस्वरूपी नागरिक नोंदणी उपलब्ध नाही.',
      },
      {
        id: 'faq-track',
        question: 'तक्रारीची स्थिती कशी पहावी?',
        answer:
          'तक्रार सादर केल्यानंतर मिळालेला संदर्भ क्रमांक "तक्रार स्थिती पहा" पृष्ठावर टाका. थेट बॅकएंडमध्ये अनामिक सत्र फक्त स्वतःच्या तक्रारी पाहू शकते.',
      },
      {
        id: 'faq-ai',
        question: 'AI तक्रार स्वतःहून बंद करू शकतो का?',
        answer:
          'संवेदनशील किंवा ओळख-संरक्षित प्रकरणे AI स्वतः बंद करू शकत नाही; ती अधिकृत मानवी समीक्षकाकडे पाठवली जातात.',
      },
      {
        id: 'faq-categories',
        question: 'बॅकएंड बंद असताना श्रेणी का दिसत नाहीत?',
        answer:
          'हे पृष्ठ फक्त थेट FastAPI एंडपॉइंट (GET /api/categories) मधून येणाऱ्या श्रेणी दाखवते आणि बनावट डेटा तयार करत नाही.',
      },
      {
        id: 'faq-privacy',
        question: 'खरे SMS किंवा ईमेल सूचना पाठवल्या जातात का?',
        answer:
          'नाही. सूचना नोंदी तुमच्या ट्रॅकिंग टाइमलाइनमध्ये सिम्युलेटेड पोर्टल नोंदी म्हणून जतन केल्या जातात; बाहेरील SMS किंवा ईमेल पाठवले जात नाहीत.',
      },
    ],
  },
  contact: {
    title: 'मदत आणि संपर्क',
    subtitle: 'सहाय्य पर्याय आणि तांत्रिक अडचण नोंदणी.',
    contactTitle: 'प्रकल्प संपर्क',
    contactUnconfigured:
      'सध्या कोणताही सार्वजनिक संपर्क ईमेल किंवा हेल्पलाइन कॉन्फिगर केलेली नाही.',
    contactConfiguredPrefix: 'कॉन्फिगर संपर्क:',
    issueTitle: 'तांत्रिक अडचण कळवा',
    issueDesc: 'तांत्रिक अडचणीचा तपशील स्थानिक पातळीवर तपासा.',
    issueCta: 'अडचण फॉर्म उघडा',
    feedbackTitle: 'अभिप्राय द्या',
    feedbackDesc: 'वापर सुलभता, स्पष्टता किंवा सुगम्यतेबद्दल अभिप्राय नोंदवा.',
    feedbackCta: 'अभिप्राय फॉर्म उघडा',
    modalClose: 'संवाद बंद करा',
    feedbackModalTitle: 'अभिप्राय फॉर्म',
    issueModalTitle: 'तांत्रिक अडचण नोंद',
    modalHonestyBanner:
      'बॅकएंड सूचना: सध्याच्या FastAPI बॅकएंडमध्ये अभिप्राय किंवा तांत्रिक अडचण पाठवण्याचा API एंडपॉइंट नाही. हा फॉर्म फक्त स्थानिक तपासणी करतो.',
    fieldName: 'तुमचे नाव (ऐच्छिक)',
    fieldNamePlaceholder: 'तुमचे नाव लिहा',
    fieldSubject: 'विषय / पृष्ठ भाग',
    fieldSubjectPlaceholder: 'उदा., नेव्हिगेशन, श्रेणी, सुगम्यता',
    fieldMessage: 'तपशील',
    fieldMessagePlaceholder: 'तुमचा अभिप्राय किंवा तांत्रिक अडचण लिहा (किमान १० अक्षरे)...',
    validateBtn: 'नोंद तपासा',
    validationNameRequired: 'नाव लिहिल्यास किमान २ अक्षरे असणे आवश्यक आहे.',
    validationMessageMin: 'कृपया किमान १० अक्षरांत तपशील लिहा.',
    validatedNotice:
      'तुमची नोंद स्थानिक तपासणीत वैध ठरली. बॅकएंड एंडपॉइंट नसल्यामुळे सर्व्हरवर काहीही पाठवले गेले नाही.',
  },
  footer: {
    platformHeading: 'प्लॅटफॉर्म',
    resourcesHeading: 'संसाधने',
    policiesHeading: 'धोरणे',
    portalsHeading: 'पोर्टल प्रवेश',
    links: {
      about: 'परिचय',
      howItWorks: 'हे कसे कार्य करते',
      services: 'सेवा',
      categories: 'तक्रार श्रेणी',
      faqs: 'नेहमीचे प्रश्न',
      help: 'मदत',
      sitemap: 'साइटमॅप',
      privacy: 'गोपनीयता',
      terms: 'नियम आणि अटी',
      accessibility: 'सुगम्यता',
      login: 'लॉगिन',
      citizenPortal: 'नागरिक पोर्टल',
      officerPortal: 'अधिकारी पोर्टल',
      reviewerPortal: 'मानवी समीक्षक पोर्टल',
      supervisorPortal: 'पर्यवेक्षक पोर्टल',
    },
    staffNote: 'स्टाफ पोर्टलसाठी अधिकृत बॅकएंड ओळखपत्र आवश्यक आहे.',
    bottomLeft: 'MASTERmind AI · सार्वजनिक तक्रार व्यवस्थापन',
    bottomRight: 'तक्रारीपासून सत्यापित निवारणापर्यंत.',
  },
  login: {
    pageTitle: 'लॉगिन आणि सत्र प्रवेश',
    pageSubtitle:
      'तक्रार नोंदवण्यासाठी/पाहण्यासाठी अनामिक नागरिक सत्र सुरू करा किंवा अधिकृत स्टाफ ओळखपत्राने लॉगिन करा.',
    backToHome: 'मुख्यपृष्ठावर परत जा',
    backendStatusLabel: 'बॅकएंड API स्थिती:',
    backendOnlineDev: 'जोडलेले (डेव्हलपमेंट मोड)',
    backendOnlineProd: 'जोडलेले (प्रोडक्शन ऑथ मोड)',
    backendOffline: 'ऑफलाइन / संपर्क नाही',
    citizenCardTitle: 'नागरिक प्रवेश',
    citizenCardBadge: 'अनामिक सत्र',
    citizenCardBody:
      'POST /api/auth/citizen-session द्वारे तात्पुरते अनामिक नागरिक सत्र सुरू करा.',
    citizenSessionNote:
      'ही कायमस्वरूपी खाते नोंदणी नाही. सत्र टोकन फक्त या ब्राउझर टॅबमध्ये जतन होते.',
    citizenStartBtn: 'तात्पुरते नागरिक सत्र सुरू करा',
    citizenStartingBtn: 'सत्र तयार होत आहे...',
    citizenActiveTitle: 'सक्रिय अनामिक नागरिक सत्र',
    citizenGoSubmit: 'तक्रार नोंदवा',
    citizenGoTrack: 'तक्रार स्थिती पहा',
    citizenNoRegisterNote:
      'सध्याचा बॅकएंड API कायमस्वरूपी नागरिक खाते नोंदणीला समर्थन देत नाही.',
    staffCardTitle: 'अधिकृत स्टाफ लॉगिन',
    staffCardBadge: 'ओळखपत्र आवश्यक',
    staffCardBody:
      'POST /api/auth/login द्वारे अधिकारी, मानवी समीक्षक किंवा पर्यवेक्षक म्हणून लॉगिन करा.',
    roleLabel: 'नेमलेली स्टाफ भूमिका',
    roleOfficer: 'अधिकारी',
    roleReviewer: 'मानवी समीक्षक',
    roleSupervisor: 'पर्यवेक्षक',
    usernameLabel: 'स्टाफ वापरकर्ता नाव',
    usernamePlaceholder: 'कॉन्फिगर वापरकर्ता नाव लिहा',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholder: 'कॉन्फिगर पासवर्ड लिहा',
    submitStaffBtn: 'लॉगिन करा',
    submittingStaffBtn: 'तपासत आहे...',
    validationRequired: 'कृपया वापरकर्ता नाव आणि पासवर्ड दोन्ही लिहा.',
    staffSignedInTitle: 'लॉगिन भूमिका:',
    openPortalBtn: 'संबंधित पोर्टल उघडा',
    signOutBtn: 'लॉगआउट',
    noPublicRoleNote:
      'सार्वजनिक वापरकर्ते स्वतः विशेषाधिकार भूमिका निवडू किंवा नोंदवू शकत नाहीत. ओळखपत्र बॅकएंडकडून तपासले जाते.',
  },
  citizenPortal: {
    pageTitle: 'नागरिक पोर्टल',
    pageSubtitle: 'या तात्पुरत्या ब्राउझर सत्रासाठी उपलब्ध नागरिक सेवा.',
    sessionCardTitle: 'सध्याचे नागरिक सत्र',
    sessionActive: 'अनामिक सत्र सक्रिय आहे',
    sessionInactive: 'अद्याप सक्रिय नागरिक सत्र नाही',
    sessionStartCta: 'लॉगिन पृष्ठावरून सत्र सुरू करा',
    sessionScopeNote:
      '/api/auth/citizen-session द्वारे दिलेले सत्र तात्पुरते व अनामिक असते — हे कायमस्वरूपी खाते नाही.',
    actionsTitle: 'उपलब्ध नागरिक कृती',
  },
};

export const LANDING_COPY: Record<SupportedLanguage, LandingCopy> = {
  en: enLanding,
  hi: hiLanding,
  mr: mrLanding,
};
