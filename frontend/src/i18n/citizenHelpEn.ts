export type FaqCategoryId =
  | 'gettingStarted'
  | 'accountsLogin'
  | 'submission'
  | 'tracking'
  | 'aiClassification'
  | 'departments'
  | 'humanReview'
  | 'resolutionSla'
  | 'privacySecurity'
  | 'technicalProblems';

export interface CitizenAssistanceStep {
  id: string;
  title: string;
  summary: string;
  actionLabel?: string;
  actionTo?: string;
}

export interface CitizenFaqItem {
  id: string;
  category: FaqCategoryId;
  question: string;
  answer: string;
}

export interface CitizenHelpDictionary {
  pageTitle: string;
  pageSubtitle: string;
  backToHome: string;
  prototypeBanner: string;
  guideHeading: string;
  guideSubtitle: string;
  steps: CitizenAssistanceStep[];
  supportHeading: string;
  supportBody: string;
  supportLinks: {
    registerGrievance: string;
    trackGrievance: string;
    createAccount: string;
    forgotPassword: string;
  };
  faqHeading: string;
  faqSubtitle: string;
  searchLabel: string;
  searchPlaceholder: string;
  clearSearch: string;
  allCategoriesLabel: string;
  expandAllLabel: string;
  collapseAllLabel: string;
  resultsCountSuffix: string;
  emptySearchTitle: string;
  emptySearchBody: string;
  resetFiltersBtn: string;
  categories: Record<FaqCategoryId, string>;
  faqs: CitizenFaqItem[];
}

export const citizenHelpEn: CitizenHelpDictionary = {
  pageTitle: 'Citizen Assistance & Frequently Asked Questions',
  pageSubtitle:
    'Simple step-by-step guidance to submit, track, and understand how civic complaints are handled in Nanded District.',
  backToHome: 'Back to Sign-In',
  prototypeBanner:
    'Transparency Notice: MASTERmind AI is prototype grievance redressal software for Nanded District workflows. Notifications are simulated inside the portal, and automated email verification awaits SMTP setup.',
  guideHeading: 'How Citizens Use This Portal',
  guideSubtitle: 'Follow these plain steps from filing a complaint to tracking its progress.',
  steps: [
    {
      id: 'start-access',
      title: '1. Choose Instant Citizen Session or Account Login',
      summary:
        'Click "Continue as Citizen" on the home page to start right away without filling a long registration form. You can also register an email account, though password login remains pending until email verification is enabled.',
      actionLabel: 'Go to Citizen Sign-In',
      actionTo: '/',
    },
    {
      id: 'submit-complaint',
      title: '2. Describe Your Issue Clearly (Text or Voice)',
      summary:
        'Write or speak naturally in Marathi, Hindi, English, or mixed language. Mention what happened, where in Nanded it occurred (taluka and locality), when it started, and how urgent it is. File/photo uploads are not enabled yet, so include important evidence details in text.',
      actionLabel: 'File a Grievance',
      actionTo: '/citizen/register-grievance',
    },
    {
      id: 'review-confirm',
      title: '3. Check AI Summary & Confirm Before Submission',
      summary:
        'The assistant turns your words into a structured draft and may ask a quick follow-up question if details are missing. Always review and edit your draft before pressing Confirm—nothing is submitted until you confirm.',
    },
    {
      id: 'routing-departments',
      title: '4. Validated Classification & Department Routing',
      summary:
        'Your confirmed complaint is matched against 30 official categories and 20 Nanded departments. Low-confidence or sensitive cases are automatically held for Human Review rather than rushed.',
    },
    {
      id: 'track-progress',
      title: '5. Save Your GRV Tracking Number & Watch Status',
      summary:
        'After confirmation, copy or write down your unique GRV reference number. Use Track Grievance to check department status, SLA countdown, and plain-language AI reasons. Alerts appear inside the portal notice box (simulated, not live SMS/WhatsApp).',
      actionLabel: 'Track a Grievance',
      actionTo: '/citizen/track-grievance',
    },
    {
      id: 'delays-support',
      title: '6. Understand Delays, Sensitive Safeguards & Help',
      summary:
        'Deadlines are tracked continuously; overdue or high-risk complaints trigger supervisor escalation alerts inside the staff dashboards. Sensitive cases always require authorized human approval before closure.',
      actionLabel: 'Account Registration',
      actionTo: '/register',
    },
  ],
  supportHeading: 'Helpful Portal Shortcuts & Support Guidance',
  supportBody:
    'No separate telephone helpline or live chat agent is configured on this prototype. Use the direct portal tools below based on what you need:',
  supportLinks: {
    registerGrievance: 'Register New Grievance',
    trackGrievance: 'Track Existing Grievance',
    createAccount: 'Create Citizen Account',
    forgotPassword: 'Password Recovery Help',
  },
  faqHeading: 'Frequently Asked Questions',
  faqSubtitle: 'Search by keyword or filter by topic below.',
  searchLabel: 'Search citizen FAQs',
  searchPlaceholder: 'Search questions (e.g. Marathi, tracking, sensitive, delay)...',
  clearSearch: 'Clear search',
  allCategoriesLabel: 'All Topics',
  expandAllLabel: 'Expand All',
  collapseAllLabel: 'Collapse All',
  resultsCountSuffix: 'question(s) shown',
  emptySearchTitle: 'No matching questions found',
  emptySearchBody:
    'Try a shorter word (like "Marathi", "GRV", "password", or "review") or switch back to All Topics.',
  resetFiltersBtn: 'Reset Filters',
  categories: {
    gettingStarted: 'Getting Started',
    accountsLogin: 'Citizen Accounts & Login',
    submission: 'Grievance Submission',
    tracking: 'Grievance Tracking',
    aiClassification: 'AI & Classification',
    departments: 'Department Assignment',
    humanReview: 'Human Review',
    resolutionSla: 'Resolution & SLA',
    privacySecurity: 'Privacy & Security',
    technicalProblems: 'Technical Problems',
  },
  faqs: [
    {
      id: 'faq-what-is',
      category: 'gettingStarted',
      question: 'What is MASTERmind AI?',
      answer:
        'MASTERmind AI is a prototype civic grievance redressal web portal built for Nanded District workflows. It helps citizens submit complaints in English, Marathi, or Hindi and helps staff route, track, review, and resolve cases transparently.',
    },
    {
      id: 'faq-official',
      category: 'gettingStarted',
      question: 'Is this an officially deployed government municipal portal?',
      answer:
        'No. MASTERmind AI is prototype civic software demonstrating Nanded District grievance workflows. Do not treat portal outputs as an officially gazetted government helpline.',
    },
    {
      id: 'faq-reg-compulsory',
      category: 'accountsLogin',
      question: 'Is registration compulsory to submit or track a grievance?',
      answer:
        'No. On the home Sign-In card, click "Continue as Citizen" to obtain an immediate session token. You can submit grievances and track your active session complaints right away.',
    },
    {
      id: 'faq-pending-verify',
      category: 'accountsLogin',
      question: 'Why does a newly registered email account show "Pending Verification"?',
      answer:
        'When you register with email and password, your account is securely saved in PostgreSQL with status PENDING_VERIFICATION because live SMTP/OTP email verification is not configured on this server yet. Until verification is completed, use "Continue as Citizen" to file and track grievances.',
    },
    {
      id: 'faq-forgot-pw',
      category: 'accountsLogin',
      question: 'How does Forgot Password work for citizens?',
      answer:
        'The backend supports secure single-use password reset tokens and reset confirmation on Forgot Password, but automated reset emails depend on configuring live SMTP credentials. Citizens cannot reset official staff credentials from self-service.',
    },
    {
      id: 'faq-languages',
      category: 'submission',
      question: 'Can I submit a grievance in Marathi or Hindi?',
      answer:
        'Yes. You can write or speak in Marathi, Hindi, English, or code-mixed sentences (for example Marathi + English words). Your original text is always preserved alongside the English summary.',
    },
    {
      id: 'faq-what-info',
      category: 'submission',
      question: 'What details should I include when submitting a complaint?',
      answer:
        'Include the core problem, Nanded taluka/locality or landmark, approximate date or duration, and urgency level. If anything essential is missing, the clarification assistant asks brief follow-up questions before submission.',
    },
    {
      id: 'faq-uploads',
      category: 'submission',
      question: 'Can I upload photos, PDFs, or documents as evidence?',
      answer:
        'No. File and image attachment storage is not enabled on the backend yet. Please describe any supporting details or reference numbers directly inside your grievance text.',
    },
    {
      id: 'faq-edit',
      category: 'submission',
      question: 'Can I edit my grievance after submitting it?',
      answer:
        'During intake, you can review and edit the structured fields before confirming submission, and you can answer clarification prompts afterward. Once confirmed, official records and timelines are preserved for audit integrity.',
    },
    {
      id: 'faq-how-track',
      category: 'tracking',
      question: 'How do I track my submitted grievance?',
      answer:
        'Open Track Grievance from your Citizen Portal or use the GRV reference ID generated at confirmation (for example GRV-2026-...). You can view current status, SLA remaining time, category reasons, and timeline history.',
    },
    {
      id: 'faq-duplicate',
      category: 'tracking',
      question: 'What happens if I or another citizen submit a similar complaint twice?',
      answer:
        'Related complaints from the same area and timeframe may be linked under a shared Incident Group for faster coordination, while every citizen keeps their own unique tracking ID and independent updates.',
    },
    {
      id: 'faq-sms-alerts',
      category: 'tracking',
      question: 'Will I receive real SMS, email, or WhatsApp notifications?',
      answer:
        'No. Portal notification entries currently use an internal [SIMULATED] notification sink visible inside the application. Real external SMS, WhatsApp, or email alerts are not dispatched.',
    },
    {
      id: 'faq-dept-assign',
      category: 'departments',
      question: 'How is my grievance assigned to a Nanded department?',
      answer:
        'After understanding your complaint, the workflow matches it strictly against the 30 official grievance categories and 20 Nanded departments in the database. Every assignment includes a plain-language reason.',
    },
    {
      id: 'faq-ai-reject',
      category: 'aiClassification',
      question: 'Can AI reject, delete, or close my complaint automatically?',
      answer:
        'No. AI only assists with understanding, classification, precedent lookup, and SLA risk estimation. AI cannot delete your complaint or close sensitive/low-confidence cases autonomously.',
    },
    {
      id: 'faq-human-review',
      category: 'humanReview',
      question: 'What happens if my grievance is marked sensitive or low-confidence?',
      answer:
        'Deterministic safety rules automatically lock the case for mandatory Human Review. Ordinary officers and automated AI steps cannot resolve or close it until an authorized Human Reviewer or Supervisor records formal approval.',
    },
    {
      id: 'faq-sla-delay',
      category: 'resolutionSla',
      question: 'What happens if my grievance approaches or passes its SLA deadline?',
      answer:
        'Track Grievance displays remaining time or an overdue badge clearly. Background SLA checks flag high-risk and breached complaints as escalation alerts for Department Supervisors and the District Collector dashboard.',
    },
    {
      id: 'faq-guarantees',
      category: 'resolutionSla',
      question: 'Are resolution times guaranteed, or can I file a formal online appeal?',
      answer:
        'No fixed outcome or resolution time is guaranteed, and SLA risk models were trained on synthetic historical baseline data. Post-resolution citizen feedback ratings and appeal endpoints are not enabled on the backend yet.',
    },
    {
      id: 'faq-privacy',
      category: 'privacySecurity',
      question: 'Are my personal details and confidential complaints protected?',
      answer:
        'Yes. Citizen tracking is strictly scoped to your session, internal staff notes/traces are hidden from public citizen views, PII redaction runs before eligible external AI calls, and sensitive or identity-hiding complaints restrict external tracing and mask text from unauthorized roles.',
    },
    {
      id: 'faq-portal-down',
      category: 'technicalProblems',
      question: 'What should I do if a page fails to load or my session resets?',
      answer:
        'Check your internet connection, return to the home page, and click "Continue as Citizen" to start a fresh verified session token. If you already saved a GRV reference ID, re-open Track Grievance and look up that reference.',
    },
    {
      id: 'faq-voice-mic',
      category: 'technicalProblems',
      question: 'What if voice recording does not work on my browser or phone?',
      answer:
        'Check browser microphone permissions when prompted, or upload a supported audio clip. If speech transcription is unavailable on your device, you can type your complaint directly in English, Marathi, or Hindi text.',
    },
  ],
};
