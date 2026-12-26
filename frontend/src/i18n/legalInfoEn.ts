export interface LegalInfoSection {
  id: string;
  title: string;
  body: string;
}

export interface LegalPageDictionary {
  pageTitle: string;
  pageSubtitle: string;
  lastUpdated: string;
  prototypeNotice: string;
  sections: LegalInfoSection[];
}

export interface LegalInfoDictionary {
  navBackToSignIn: string;
  navHelpLink: string;
  navGrievanceHelpLink: string;
  quickLinksHeading: string;
  privacyLinkLabel: string;
  termsLinkLabel: string;
  accessibilityLinkLabel: string;
  privacy: LegalPageDictionary;
  terms: LegalPageDictionary;
  accessibility: LegalPageDictionary;
}

export const legalInfoEn: LegalInfoDictionary = {
  navBackToSignIn: 'Back to Sign-In',
  navHelpLink: 'Citizen Assistance & FAQs',
  navGrievanceHelpLink: 'Grievance Submission Help',
  quickLinksHeading: 'Related Policy & Help Pages',
  privacyLinkLabel: 'Privacy Policy',
  termsLinkLabel: 'Terms of Use',
  accessibilityLinkLabel: 'Accessibility Statement',
  privacy: {
    pageTitle: 'Privacy Policy',
    pageSubtitle:
      'Transparent explanation of what data MASTERmind AI collects, how it is processed, and how citizen privacy is safeguarded.',
    lastUpdated: 'Last Updated: 25 December 2026',
    prototypeNotice:
      'Prototype Status Notice: MASTERmind AI is a civic grievance redressal software prototype built for Nanded District workflows. It is not an officially deployed or government-authorised municipal portal.',
    sections: [
      {
        id: 'privacy-a',
        title: 'A. Introduction',
        body: 'MASTERmind AI enables citizens to submit and track civic complaints in English, Marathi, and Hindi while helping authorized personnel triage and resolve cases. This Privacy Policy describes how personal, grievance, and session information is handled in the actual implemented application.',
      },
      {
        id: 'privacy-b',
        title: 'B. Information We Collect',
        body: 'When using anonymous Citizen Sessions ("Continue as Citizen"), only a generated session identifier (`cit-*` / `sess-*`), selected language preference, and grievances you confirm are stored—no registration profile is required. When creating a registered citizen account, we collect your full name, normalized email address, optional 10-digit mobile number, salted password hash, preferred language, and privacy-consent timestamp. For grievances, we store your original complaint text, normalized English text, AI summary, Nanded taluka, locality, optional landmark details, urgency, and category/department routing. Technical audit events log action codes, timestamps, actor identifiers, and rule codes without storing plaintext passwords or raw reset tokens. Raw audio from voice intake is transcribed without permanent audio file storage, and document/image upload storage is not enabled.',
      },
      {
        id: 'privacy-c',
        title: 'C. How Information Is Used',
        body: 'Collected information is used strictly to authenticate citizen or staff sessions, register and track confirmed grievances (`GRV-*`), classify complaints against 30 official categories and 20 Nanded departments, detect related local complaints for shared Incident Groups (preserving each ticket independently), route sensitive or low-confidence cases to Human Review, estimate SLA risk, and maintain security and accountability audit logs.',
      },
      {
        id: 'privacy-d',
        title: 'D. AI Processing and Human Review',
        body: 'Specialised AI agents assist with multilingual understanding, field extraction, clarification questions, classification, precedent lookup, and SLA risk scoring. AI recommendations never guarantee resolution or timelines. Sensitive, identity-hiding, and low-confidence complaints trigger mandatory Human Review by authorized staff and cannot be resolved or closed autonomously by AI.',
      },
      {
        id: 'privacy-e',
        title: 'E. Data Security',
        body: 'Registered citizen and staff passwords are hashed using salted PBKDF2-HMAC-SHA256 (`200,000` iterations) and verified in constant time. Single-use password reset tokens are stored only as SHA-256 hashes. Portal access uses signed HS256 JWT Bearer tokens, backend Role-Based Access Control (RBAC), department-level isolation for officers, encrypted LangGraph workflow checkpoints (`CHECKPOINT_ENCRYPTION_KEY`), text masking for identity-hiding complaints (`identity_hiding=True`), PII redaction before eligible external AI calls, and immutable audit logging. Standard structured grievance fields in the database (such as category, department ID, taluka, and status) rely on server-side access controls rather than per-column encryption of every field.',
      },
      {
        id: 'privacy-f',
        title: 'F. Data Sharing and Notifications',
        body: 'Grievance records are accessible strictly to authorized staff within permitted roles (Officers, Department Supervisors, Human Reviewers, and District Administrators) and to the citizen session that owns or tracks the record, with sensitive text masked from unauthorized roles. In-portal notifications use an internal `[SIMULATED]` notification sink only; live SMS, WhatsApp, or external email notifications are not dispatched without external SMTP/provider setup, and no commercial third-party sharing takes place.',
      },
      {
        id: 'privacy-g',
        title: 'G. Data Retention and User Rights',
        body: 'MASTERmind AI is a prototype system and does not currently enforce automated statutory deletion schedules, self-service account deletion endpoints, or automated data-export APIs. Audit logs remain immutable for accountability. Citizens review and edit intake drafts prior to explicit confirmation, and questions regarding prototype data handling can be raised with the instance administrator through the project governance channel.',
      },
      {
        id: 'privacy-h',
        title: 'H. Browser Storage (Cookies and Local/Session Storage)',
        body: 'This application does not deploy third-party advertising or analytics tracking cookies. In the browser, `localStorage` stores non-secret preferences: selected UI language (`mastermind_lang`), theme mode, and—only when you opt in via Remember Me—your sign-in identifier and role hint (`mastermind_login_hint`, never passwords). Active Bearer JWTs, session IDs, in-progress intake request IDs, and session GRV references stay in `sessionStorage` and are cleared on sign-out.',
      },
      {
        id: 'privacy-i',
        title: 'I. Privacy Contact and Updates',
        body: 'Dedicated Data Protection Officer contact addresses or government grievance phone numbers are not configured in this prototype build. Privacy notices will be updated alongside implementation changes as needed (Policy Version: 25 December 2026).',
      },
    ],
  },
  terms: {
    pageTitle: 'Terms of Use',
    pageSubtitle:
      'Clear usage expectations, scope boundaries, and responsibilities for citizens and staff using the MASTERmind AI prototype.',
    lastUpdated: 'Last Updated: 25 December 2026',
    prototypeNotice:
      'Important Notice: MASTERmind AI is a prototype platform for Nanded District civic workflows. These Terms describe intended prototype usage and do not constitute officially gazetted municipal regulations or a substitute for statutory government grievance channels.',
    sections: [
      {
        id: 'terms-1',
        title: '1. Purpose and Scope of the Platform',
        body: 'MASTERmind AI provides a demonstration and testbed for multilingual citizen grievance intake, explainable AI routing, Human-in-the-Loop review, and departmental SLA tracking tailored to Nanded District scenarios.',
      },
      {
        id: 'terms-2',
        title: '2. Eligibility and Acceptable Use',
        body: 'Public pages and citizen grievance intake are intended for good-faith civic issue reporting and platform testing. Users must not attempt unauthorized privilege escalation, cross-department impersonation, automated scraping, or denial-of-service traffic against authentication or API routes.',
      },
      {
        id: 'terms-3',
        title: '3. Citizen Account Responsibilities',
        body: 'Citizens using registered email accounts are responsible for protecting their passwords and any password-reset links. Note that newly self-registered email accounts start in `PENDING_VERIFICATION` when automated SMTP verification is not configured; instant "Continue as Citizen" sessions let users file and track grievances without email passwords. Staff roles cannot self-register.',
      },
      {
        id: 'terms-4',
        title: '4. Accuracy of Submitted Grievance Information',
        body: 'Citizens should verify AI-extracted descriptions, category selections, taluka, locality, and urgency levels before checking the explicit confirmation box. Accurate local details enable realistic department routing.',
      },
      {
        id: 'terms-5',
        title: '5. Prohibition of False, Abusive, or Malicious Submissions',
        body: 'Submitting fabricated emergencies, abusive language, spam, defamatory claims, or unnecessary private information belonging to third parties (such as Aadhaar numbers, financial credentials, or private health records) is strictly prohibited.',
      },
      {
        id: 'terms-6',
        title: '6. AI-Assisted Classification and Processing',
        body: 'AI agents assist with translation, extraction, category suggestions, precedent retrieval, and SLA risk prediction. Because automated language models can misinterpret ambiguous text, AI outputs are advisory and constrained by deterministic backend policy validation.',
      },
      {
        id: 'terms-7',
        title: '7. Department Assignment and Human Review',
        body: 'Confirmed grievances route against the 30 official categories and 20 departments in PostgreSQL. Sensitive, identity-hiding, and low-confidence cases are automatically gated for Human Review and require authorized Human Reviewer or Supervisor approval before closure.',
      },
      {
        id: 'terms-8',
        title: '8. Grievance Reference IDs and Tracking',
        body: 'Each confirmed submission generates a unique `GRV-...` reference number. Citizens should record this reference ID to follow status updates, timelines, and duplicate incident linkage in Track Grievance.',
      },
      {
        id: 'terms-9',
        title: '9. SLA Targets vs. Guaranteed Resolution',
        body: 'Category Master SLA days and ML risk scores represent operational monitoring targets trained in part on synthetic baseline records. MASTERmind AI does not guarantee resolution outcomes or completion within a specific timeframe.',
      },
      {
        id: 'terms-10',
        title: '10. Simulated Notifications and Prototype Limitations',
        body: 'In-portal notification events are recorded using an internal [SIMULATED] notification sink rather than live SMS or WhatsApp networks. External registration verification emails and password-reset emails operate only when valid SMTP credentials are configured. File uploads and formal online appeal submissions are not currently enabled.',
      },
      {
        id: 'terms-11',
        title: '11. Service Availability and Technical Limitations',
        body: 'As an evolving prototype, portal uptime, database connectivity, and optional external AI or tracing integrations depend on hosting environment availability and rate-limiting controls.',
      },
      {
        id: 'terms-12',
        title: '12. Limitation of Responsibility',
        body: 'The project contributors provide this prototype software "as is" for HackFusion 4.0 and civic workflow evaluation, without legal liability or official governmental warranty for real-world municipal service delivery.',
      },
      {
        id: 'terms-13',
        title: '13. Changes to the Platform and Terms',
        body: 'Features, policy safeguards, and these Terms of Use may be updated as platform milestones progress toward deployment readiness.',
      },
    ],
  },
  accessibility: {
    pageTitle: 'Accessibility Statement',
    pageSubtitle:
      'Our commitment, implemented accessibility capabilities, honest limitations, and support guidance for MASTERmind AI.',
    lastUpdated: 'Last Updated: 25 December 2026',
    prototypeNotice:
      'Transparency Statement: MASTERmind AI strives to support diverse users and low-digital-literacy citizens, but has not yet undergone an independent third-party WCAG 2.1/2.2 or GIGW certification audit.',
    sections: [
      {
        id: 'a11y-a',
        title: 'A. Accessibility Commitment',
        body: 'MASTERmind AI aims to make civic grievance filing, tracking, and help resources clear, calm, and navigable for citizens and staff across varying visual abilities, assistive tools, and levels of digital familiarity.',
      },
      {
        id: 'a11y-b',
        title: 'B. Current Accessibility Features',
        body: 'Implemented features verified in the codebase include: full interface localization in English, Marathi (Unicode Devanagari), and Hindi with `Noto Sans Devanagari` typography and scaled Devanagari sizing; semantic HTML landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`) and logical heading levels; keyboard-navigable controls, accordion toggles (`aria-expanded`, `aria-controls`, `role="region"`), and accessible modals (`role="dialog"`, `aria-modal="true"`, Escape dismissal, and trigger focus restoration); visible focus rings (`focus-visible:outline-2`); explicit `<label>` and screen-reader (`aria-label`, `aria-live="polite"`) announcements; both Midnight Dark and Light theme modes with readable contrast; responsive layouts across mobile, tablet, and desktop screens; and optional voice intake alongside text input.',
      },
      {
        id: 'a11y-c',
        title: 'C. Known Accessibility Limitations',
        body: 'Because this is an active prototype without an external accessibility audit, full WCAG conformance cannot yet be claimed. Specifically: informational modals restore focus on close and move focus into the dialog on open but do not yet implement a full circular `Tab`/`Shift+Tab` focus trap; complex staff data tables and district analytics visualizations have not been comprehensively tested across every mobile screen reader (TalkBack/VoiceOver) and desktop assistive suite; and browser microphone capture compatibility varies across devices (text submission always remains available as an accessible alternative).',
      },
      {
        id: 'a11y-d',
        title: 'D. Accessibility Feedback and Assistance',
        body: 'A dedicated toll-free accessibility helpline or support inbox is not configured on this prototype build. Users encountering navigation or readability difficulties can consult the plain-language guides at Citizen Assistance & FAQs (`/help`) and Grievance Submission Help (`/grievance-help`), switch between English, Marathi, Hindi, or Light/Dark contrast modes from the top navigation controls, or raise feedback through the instance administrator.',
      },
    ],
  },
};
