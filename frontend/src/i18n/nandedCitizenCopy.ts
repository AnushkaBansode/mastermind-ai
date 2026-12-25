import type { SupportedLanguage } from '../types/grievance';

export interface NandedCitizenCopy {
  portalName: string;
  portalSublabel: string;
  nav: {
    dashboard: string;
    submit: string;
    myComplaints: string;
    track: string;
    notifications: string;
    feedbackAppeals: string;
    help: string;
    sessionInfo: string;
    logout: string;
    backToLanding: string;
    openMenu: string;
    closeMenu: string;
    accessibility: string;
    skipToContent: string;
  };
  home: {
    identityBadge: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    primaryCta: string;
    bannerCaption: string;
    summaryTitle: string;
    stats: {
      myComplaints: string;
      pending: string;
      inProgress: string;
      resolved: string;
      actionRequired: string;
    };
    recentTitle: string;
    viewAll: string;
    emptyTitle: string;
    emptyBody: string;
    trackAction: string;
    quickHelpTitle: string;
    quickHelpItems: Array<{ label: string; to: string }>;
    usefulLinksTitle: string;
    usefulLinksSubtitle: string;
    usefulLinksDisclaimer: string;
    externalLinkAria: string;
    emergencyBanner: string;
  };
  submit: {
    pageTitle: string;
    pageSubtitle: string;
    steps: [string, string, string, string, string, string];
    backBtn: string;
    nextBtn: string;
    step1: {
      title: string;
      subtitle: string;
      searchPlaceholder: string;
      notSureTitle: string;
      notSureSubtitle: string;
      selectedLabel: string;
      subcategoriesTitle: string;
      slaSuffix: string;
      sensitiveNote: string;
      emergencyWarningTitle: string;
      emergencyWarningBody: string;
      errorRequired: string;
      liveSyncNote: string;
    };
    step2: {
      title: string;
      subtitle: string;
      descriptionLabel: string;
      descriptionPlaceholder: string;
      examplesTitle: string;
      examples: string[];
      voiceTitle: string;
      voiceStart: string;
      voiceStop: string;
      voiceUpload: string;
      voiceUnsupported: string;
      voiceRecorded: string;
      transcriptLabel: string;
      transcriptPlaceholder: string;
      errorMinLength: string;
    };
    step3: {
      title: string;
      subtitle: string;
      areaLabel: string;
      areaPlaceholder: string;
      wardVillageLabel: string;
      wardVillagePlaceholder: string;
      landmarkLabel: string;
      landmarkPlaceholder: string;
      talukaLabel: string;
      talukaPlaceholder: string;
      mapTitle: string;
      mapNote: string;
      mapToggleOpen: string;
      mapToggleHide: string;
      officialMapLink: string;
      useLocationBtn: string;
      locationCaptured: string;
      locationFailed: string;
      errorAreaRequired: string;
    };
    step4: {
      title: string;
      subtitle: string;
      dropzoneTitle: string;
      dropzoneSubtitle: string;
      chooseFilesBtn: string;
      removeBtn: string;
      emptyNote: string;
      backendNote: string;
    };
    step5: {
      title: string;
      subtitle: string;
      editBtn: string;
      categoryLabel: string;
      descriptionLabel: string;
      locationLabel: string;
      evidenceLabel: string;
      noEvidence: string;
      voiceAttached: string;
      understandingTitle: string;
      understandingFallback: string;
      confirmLabel: string;
      submitBtn: string;
      submittingBtn: string;
      errorConfirm: string;
    };
    step6: {
      title: string;
      subtitle: string;
      refLabel: string;
      submittedAtLabel: string;
      categoryLabel: string;
      departmentLabel: string;
      trackBtn: string;
      dashboardBtn: string;
      anotherBtn: string;
      privacyReminder: string;
    };
  };
  complaints: {
    pageTitle: string;
    pageSubtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    sortNewest: string;
    sortOldest: string;
    lookupLabel: string;
    lookupPlaceholder: string;
    lookupBtn: string;
    lookupNotFound: string;
    lookupForbidden: string;
    emptyTitle: string;
    emptyBody: string;
    submitCta: string;
    columns: {
      ref: string;
      category: string;
      submitted: string;
      status: string;
      updated: string;
      action: string;
    };
    viewDetails: string;
    sessionNote: string;
  };
  track: {
    pageTitle: string;
    pageSubtitle: string;
    searchPlaceholder: string;
    searchBtn: string;
    timelineTitle: string;
    stages: [string, string, string, string, string, string, string];
    emptyTimeline: string;
    noCaseTitle: string;
    noCaseBody: string;
    notFound: string;
    forbidden: string;
    submittedOn: string;
    department: string;
    category: string;
    nextAction: string;
    slaDue: string;
    protectedBadge: string;
    openFeedbackBtn: string;
  };
  notifications: {
    pageTitle: string;
    pageSubtitle: string;
    markAllRead: string;
    markRead: string;
    readTag: string;
    unreadTag: string;
    emptyTitle: string;
    emptyBody: string;
    openComplaint: string;
    simulatedNote: string;
    refreshBtn: string;
  };
  feedback: {
    pageTitle: string;
    pageSubtitle: string;
    selectRefLabel: string;
    selectRefPlaceholder: string;
    questionTitle: string;
    yesBtn: string;
    noBtn: string;
    ratingLabel: string;
    commentsLabel: string;
    commentsPlaceholder: string;
    evidenceLabel: string;
    submitBtn: string;
    validationRef: string;
    validationChoice: string;
    validationReason: string;
    backendPendingTitle: string;
    backendPendingYes: string;
    backendPendingNo: string;
    noResolvedHint: string;
  };
  help: {
    pageTitle: string;
    pageSubtitle: string;
    guides: Array<{ title: string; body: string }>;
    faqTitle: string;
    faqs: Array<{ id: string; question: string; answer: string }>;
    emergencyTitle: string;
    emergencyBody: string;
    privacyTitle: string;
    privacyBody: string;
    contactTitle: string;
    contactUnconfigured: string;
  };
  sessionModal: {
    title: string;
    roleLabel: string;
    sessionIdLabel: string;
    scopeNote: string;
    closeBtn: string;
  };
}

const en: NandedCitizenCopy = {
  portalName: 'MASTERmind AI',
  portalSublabel: 'Nanded Citizen Portal',
  nav: {
    dashboard: 'Dashboard',
    submit: 'Submit a Complaint',
    myComplaints: 'My Complaints',
    track: 'Track Complaint',
    notifications: 'Notifications',
    feedbackAppeals: 'Feedback & Appeals',
    help: 'Help & Support',
    sessionInfo: 'Session Info',
    logout: 'Logout',
    backToLanding: 'Back to Landing Page',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    accessibility: 'Accessibility',
    skipToContent: 'Skip to main content',
  },
  home: {
    identityBadge: 'Designed for citizens of Nanded district',
    welcomeTitle: 'Namaskar! Welcome to your Nanded Citizen Portal.',
    welcomeSubtitle:
      'Have a civic issue? Tell us about it. We are here to help you submit and track your complaint.',
    primaryCta: 'Submit a Complaint',
    bannerCaption: 'Illustrative waterfront scene inspired by the Godavari River in Nanded',
    summaryTitle: 'Your Complaint Summary',
    stats: {
      myComplaints: 'My Complaints',
      pending: 'Pending',
      inProgress: 'In Progress',
      resolved: 'Resolved',
      actionRequired: 'Action Required',
    },
    recentTitle: 'Recent Complaints',
    viewAll: 'View all',
    emptyTitle: 'No complaints submitted yet',
    emptyBody: 'When you report a civic issue, your complaint reference number and live progress will appear here.',
    trackAction: 'Track Complaint',
    quickHelpTitle: 'Quick Help',
    quickHelpItems: [
      { label: 'How to submit a complaint', to: '/citizen/help#submit-guide' },
      { label: 'How to track a complaint', to: '/citizen/help#track-guide' },
      { label: 'What happens after submission', to: '/citizen/help#after-submit' },
      { label: 'How to get help', to: '/citizen/help' },
    ],
    usefulLinksTitle: 'Useful Nanded Services',
    usefulLinksSubtitle: 'Verified external public institution websites',
    usefulLinksDisclaimer:
      'These links open official third-party websites in a new tab. MASTERmind AI is independent and not operated or endorsed by these institutions.',
    externalLinkAria: 'Opens external website in a new tab',
    emergencyBanner:
      'In an immediate danger, electrical hazard, or safety emergency, call 112 or 100 right away rather than waiting for a grievance response.',
  },
  submit: {
    pageTitle: 'Submit a Complaint',
    pageSubtitle: 'Follow these simple steps to report a civic issue in Nanded district.',
    steps: ['Category', 'Describe', 'Location', 'Evidence', 'Review', 'Confirm'],
    backBtn: 'Back',
    nextBtn: 'Continue',
    step1: {
      title: 'What kind of problem are you facing?',
      subtitle: 'Choose a category and specific issue, or select "I\'m not sure" below.',
      searchPlaceholder: 'Search categories (e.g., water, road, ration, streetlight)...',
      notSureTitle: "I'm not sure which category to choose",
      notSureSubtitle: 'Describe the issue in the next step and the system can help suggest the right category.',
      selectedLabel: 'Selected',
      subcategoriesTitle: 'Choose specific issue',
      slaSuffix: 'days target SLA',
      sensitiveNote: 'Protected · Human review required',
      emergencyWarningTitle: 'Safety & Privacy Protection Notice',
      emergencyWarningBody:
        'This category receives special privacy masking and mandatory human review. It will never be closed automatically. For immediate life-safety danger, please call 112 or 100 directly.',
      errorRequired: 'Please select a category and subcategory, or choose "I\'m not sure which category to choose".',
      liveSyncNote: 'Categories follow the official 19-category, 30-subcategory district master schema.',
    },
    step2: {
      title: 'Describe the problem',
      subtitle: 'Write in Marathi, Hindi, or English — or record your voice optionally.',
      descriptionLabel: 'Tell us what happened',
      descriptionPlaceholder: 'Example: Water pipeline is leaking near the main road corner since yesterday morning...',
      examplesTitle: 'Helpful things to include:',
      examples: ['What the problem is', 'When it started', 'How many households or people are affected'],
      voiceTitle: 'Voice input (optional)',
      voiceStart: 'Start Recording',
      voiceStop: 'Stop Recording',
      voiceUpload: 'Upload Audio Clip',
      voiceUnsupported: 'Microphone recording is not available in this browser. You can type below or upload an audio clip.',
      voiceRecorded: 'Voice audio attached. You can also edit the transcript below.',
      transcriptLabel: 'Editable voice transcript (optional)',
      transcriptPlaceholder: 'Type or adjust what you said in Marathi, Hindi, or English...',
      errorMinLength: 'Please describe your issue in at least 10 characters (or attach a voice recording).',
    },
    step3: {
      title: 'Where is the problem located?',
      subtitle: 'Enter your area details manually. Using the map is completely optional.',
      areaLabel: 'Area / Locality',
      areaPlaceholder: 'e.g., Vazirabad, CIDCO, Station Road, village name...',
      wardVillageLabel: 'Ward or Village (optional)',
      wardVillagePlaceholder: 'Enter ward number or gram panchayat / village name',
      landmarkLabel: 'Nearby Landmark (optional)',
      landmarkPlaceholder: 'e.g., Near bus stop, school, water tank...',
      talukaLabel: 'Taluka / Sub-District (optional)',
      talukaPlaceholder: 'e.g., Nanded, Biloli, Deglur, Kinwat, Mukhed...',
      mapTitle: 'Nanded District Map Reference (Optional)',
      mapNote: 'Interactive OpenStreetMap overview of Nanded. Ward and village boundaries are intentionally not drawn here until verified data is integrated.',
      mapToggleOpen: 'Show Interactive Map',
      mapToggleHide: 'Hide Map',
      officialMapLink: 'View Official Nanded District Map (nanded.gov.in)',
      useLocationBtn: 'Use Current GPS Location',
      locationCaptured: 'Location coordinates captured:',
      locationFailed: 'Could not read GPS location. Please type your locality manually above.',
      errorAreaRequired: 'Please enter the area, locality, or village name.',
    },
    step4: {
      title: 'Add supporting evidence (optional)',
      subtitle: 'Photos, short videos, or PDF documents help explain the problem faster.',
      dropzoneTitle: 'Choose photos, videos, or documents',
      dropzoneSubtitle: 'Up to 10 MB per file (JPG, PNG, MP4, WebM, PDF)',
      chooseFilesBtn: 'Browse Files',
      removeBtn: 'Remove',
      emptyNote: 'No files attached yet. You can safely skip this step.',
      backendNote:
        'Note: Current backend intake supports text and voice audio. General image/video/PDF uploads are validated and previewed here, awaiting attachment upload API support.',
    },
    step5: {
      title: 'Review your complaint',
      subtitle: 'Check every detail carefully before submitting. You can edit any section.',
      editBtn: 'Edit',
      categoryLabel: 'Category',
      descriptionLabel: 'Problem Description',
      locationLabel: 'Location',
      evidenceLabel: 'Evidence Attached',
      noEvidence: 'None',
      voiceAttached: 'Voice recording attached',
      understandingTitle: 'What our system understood',
      understandingFallback:
        'Your complaint will be analysed upon submission, checked against policy safeguards, and assigned for appropriate review.',
      confirmLabel: 'I have reviewed the above details and confirm they are accurate to submit.',
      submitBtn: 'Submit Complaint',
      submittingBtn: 'Submitting your complaint...',
      errorConfirm: 'Please confirm that your details are accurate before submitting.',
    },
    step6: {
      title: 'Complaint Submitted Successfully',
      subtitle: 'Please save your reference number below to track progress anytime.',
      refLabel: 'Complaint Reference Number',
      submittedAtLabel: 'Submitted on',
      categoryLabel: 'Category',
      departmentLabel: 'Assigned Department',
      trackBtn: 'Track Complaint',
      dashboardBtn: 'Return to Dashboard',
      anotherBtn: 'Submit Another Complaint',
      privacyReminder:
        'Keep this reference number handy. Sensitive complaints remain protected and require human review.',
    },
  },
  complaints: {
    pageTitle: 'My Complaints',
    pageSubtitle: 'Review and search complaints submitted during your citizen session.',
    searchPlaceholder: 'Search by reference number, category, or keyword...',
    filterAll: 'All Statuses',
    sortNewest: 'Newest first',
    sortOldest: 'Oldest first',
    lookupLabel: 'Have a complaint reference number from this session?',
    lookupPlaceholder: 'Enter reference number (e.g., GRV-...)',
    lookupBtn: 'Find Complaint',
    lookupNotFound: 'No complaint was found with that reference number.',
    lookupForbidden: 'You do not have permission to view that complaint in this session.',
    emptyTitle: 'No complaints found',
    emptyBody: 'Submit a new complaint or adjust your search and filter criteria.',
    submitCta: 'Submit a Complaint',
    columns: {
      ref: 'Reference Number',
      category: 'Category',
      submitted: 'Submitted',
      status: 'Status',
      updated: 'Last Updated',
      action: 'Action',
    },
    viewDetails: 'Track',
    sessionNote:
      'Showing live backend records linked to your active citizen session. Cross-device history requires a server-side citizen list endpoint (GET /api/citizen/grievances).',
  },
  track: {
    pageTitle: 'Track Complaint',
    pageSubtitle: 'Enter your complaint reference number to view verified backend updates.',
    searchPlaceholder: 'Enter reference number (e.g., GRV-...)',
    searchBtn: 'Track',
    timelineTitle: 'Progress Timeline',
    stages: [
      'Complaint Submitted',
      'Complaint Under Review',
      'Complaint Assigned',
      'Department Acknowledged',
      'Work in Progress',
      'Resolution Submitted',
      'Citizen Confirmation',
    ],
    emptyTimeline: 'No status updates have been recorded yet by the backend.',
    noCaseTitle: 'Enter a reference number to start tracking',
    noCaseBody: 'Only events actually recorded by the backend are displayed — no progress or timestamps are invented.',
    notFound: 'No complaint matched this reference number.',
    forbidden: 'Access denied: this complaint does not belong to your current citizen session.',
    submittedOn: 'Submitted on',
    department: 'Department',
    category: 'Category',
    nextAction: 'Next step',
    slaDue: 'Target SLA date',
    protectedBadge: 'Protected · Human review active',
    openFeedbackBtn: 'Confirm or Dispute Resolution',
  },
  notifications: {
    pageTitle: 'Notifications',
    pageSubtitle: 'Updates on registration, assignment, status changes, and requests for information.',
    markAllRead: 'Mark all as read',
    markRead: 'Mark as read',
    readTag: 'Read',
    unreadTag: 'Unread',
    emptyTitle: 'No notifications yet',
    emptyBody: 'Important updates for your submitted complaints will appear here.',
    openComplaint: 'Open Complaint',
    simulatedNote: 'Updates are delivered inside this portal only. External SMS and email alerts are not enabled.',
    refreshBtn: 'Refresh',
  },
  feedback: {
    pageTitle: 'Feedback & Appeals',
    pageSubtitle: 'Confirm whether your resolved complaint has truly been solved, or request reopening.',
    selectRefLabel: 'Select a complaint',
    selectRefPlaceholder: 'Choose a complaint from this session...',
    questionTitle: 'Has your problem been solved?',
    yesBtn: 'Yes, my problem is solved',
    noBtn: 'No, my problem is still there',
    ratingLabel: 'How satisfied are you? (optional)',
    commentsLabel: 'Additional comments or reason',
    commentsPlaceholder: 'Share feedback or explain clearly why the problem is still unresolved...',
    evidenceLabel: 'Supporting evidence (optional)',
    submitBtn: 'Submit Response',
    validationRef: 'Please select a complaint first.',
    validationChoice: 'Please choose whether your problem has been solved.',
    validationReason: 'Please explain why the problem is still there (at least 10 characters).',
    backendPendingTitle: 'Backend integration pending',
    backendPendingYes:
      'Confirmation and feedback submission require a citizen feedback/verification endpoint on the backend. Nothing was changed locally.',
    backendPendingNo:
      'Appeal and automatic reopening require a dedicated backend endpoint (e.g., POST /api/grievances/{id}/dispute). Your complaint status was not modified locally.',
    noResolvedHint: 'No complaints from this session are currently marked Resolved. You can still review how verification works.',
  },
  help: {
    pageTitle: 'Help & Support',
    pageSubtitle: 'Simple answers in plain language to help you use the Nanded Citizen Portal.',
    guides: [
      {
        title: 'How to submit a complaint',
        body: 'Select "Submit a Complaint", pick a category (or choose "I\'m not sure"), describe the issue by text or voice, add your locality, attach optional evidence, review, and submit.',
      },
      {
        title: 'How to track a complaint',
        body: 'Open "Track Complaint" and enter the reference number given after submission. You will see every recorded update from the backend.',
      },
      {
        title: 'Understanding your reference number',
        body: 'Every submitted complaint receives a unique reference ID (issued by the backend). Save it to check updates or ask for status later.',
      },
      {
        title: 'Adding supporting evidence',
        body: 'Clear photos, short videos, or PDFs help teams understand the problem faster. Note that backend attachment upload is pending integration.',
      },
      {
        title: 'Confirming resolution',
        body: 'Once a department marks a complaint resolved, visit "Feedback & Appeals" to confirm if the issue is actually solved.',
      },
      {
        title: 'Reopening & appeals',
        body: 'If an issue remains unsolved, you can submit an appeal reason once the backend dispute endpoint is enabled.',
      },
    ],
    faqTitle: 'Frequently Asked Questions',
    faqs: [
      {
        id: 'h1',
        question: 'Can I submit a complaint in Marathi or Hindi?',
        answer: 'Yes. Switch the language selector at the top anytime to use Marathi, Hindi, or English for both navigation and complaint entry.',
      },
      {
        id: 'h2',
        question: 'Do I have to use the map to enter my location?',
        answer: 'No. The Nanded map is optional. You can type your area, ward or village, and landmark manually.',
      },
      {
        id: 'h3',
        question: 'How are sensitive complaints handled?',
        answer: 'Electrical hazards, confidential medical concerns, women safety, child protection, and immediate public safety threats are marked protected and require human review — they are never auto-closed.',
      },
      {
        id: 'h4',
        question: 'Is this an emergency helpline?',
        answer: 'No. In an immediate life-safety emergency, call 112 or 100 directly instead of waiting for a grievance process.',
      },
    ],
    emergencyTitle: 'Immediate Danger or Emergency',
    emergencyBody:
      'For immediate threats to life, fire, exposed live wires, or urgent safety concerns, please call emergency services (112 / Police 100) right away.',
    privacyTitle: 'Privacy & Data Protection',
    privacyBody:
      'Your citizen access uses a temporary, session-scoped token. Sensitive complaints mask identifying locality details in standard responses and are restricted to authorized human review.',
    contactTitle: 'Support Contact',
    contactUnconfigured: 'No public contact email or helpline is currently configured for this deployment.',
  },
  sessionModal: {
    title: 'Citizen Session Information',
    roleLabel: 'Access Role',
    sessionIdLabel: 'Session ID',
    scopeNote:
      'Your session is temporary and anonymous. It allows you to submit complaints and view records created within this browser session.',
    closeBtn: 'Close',
  },
};

const mr: NandedCitizenCopy = {
  portalName: 'MASTERmind AI',
  portalSublabel: 'नांदेड नागरिक पोर्टल',
  nav: {
    dashboard: 'डॅशबोर्ड',
    submit: 'तक्रार नोंदवा',
    myComplaints: 'माझ्या तक्रारी',
    track: 'तक्रार स्थिती पहा',
    notifications: 'सूचना',
    feedbackAppeals: 'अभिप्राय व अपील',
    help: 'मदत आणि सहाय्य',
    sessionInfo: 'सत्र माहिती',
    logout: 'बाहेर पडा (Logout)',
    backToLanding: 'मुख्यपृष्ठावर परत जा',
    openMenu: 'मेनू उघडा',
    closeMenu: 'मेनू बंद करा',
    accessibility: 'सुगम्यता',
    skipToContent: 'मुख्य मजकुराकडे जा',
  },
  home: {
    identityBadge: 'नांदेड जिल्ह्यातील नागरिकांसाठी तयार',
    welcomeTitle: 'नमस्कार! आपल्या नांदेड नागरिक पोर्टलमध्ये आपले स्वागत आहे.',
    welcomeSubtitle:
      'नागरी समस्या आहे का? आम्हाला सांगा. तुमची तक्रार नोंदवण्यासाठी आणि तिचा पाठपुरावा करण्यासाठी आम्ही मदत करू.',
    primaryCta: 'तक्रार नोंदवा',
    bannerCaption: 'नांदेडमधील गोदावरी नदीकाठापासून प्रेरित प्रातिनिधिक दृश्य',
    summaryTitle: 'तुमच्या तक्रारींचा सारांश',
    stats: {
      myComplaints: 'माझ्या तक्रारी',
      pending: 'प्रलंबित',
      inProgress: 'प्रगतीपथावर',
      resolved: 'निवारण झाले',
      actionRequired: 'कृती आवश्यक',
    },
    recentTitle: 'अलीकडील तक्रारी',
    viewAll: 'सर्व पहा',
    emptyTitle: 'अद्याप कोणतीही तक्रार नोंदवलेली नाही',
    emptyBody: 'तुम्ही नागरी समस्या नोंदवल्यानंतर तुमचा संदर्भ क्रमांक आणि सद्यस्थिती येथे दिसेल.',
    trackAction: 'स्थिती पहा',
    quickHelpTitle: 'त्वरित मदत',
    quickHelpItems: [
      { label: 'तक्रार कशी नोंदवावी', to: '/citizen/help#submit-guide' },
      { label: 'तक्रार स्थिती कशी पहावी', to: '/citizen/help#track-guide' },
      { label: 'तक्रार नोंदवल्यानंतर काय होते', to: '/citizen/help#after-submit' },
      { label: 'मदत कशी मिळवावी', to: '/citizen/help' },
    ],
    usefulLinksTitle: 'उपयुक्त नांदेड सेवा',
    usefulLinksSubtitle: 'सत्यापित बाह्य सरकारी संस्थांची संकेतस्थळे',
    usefulLinksDisclaimer:
      'या लिंक्स संबंधित संस्थांच्या अधिकृत संकेतस्थळांवर नवीन टॅबमध्ये उघडतात. MASTERmind AI ही स्वतंत्र प्रणाली आहे.',
    externalLinkAria: 'नवीन टॅबमध्ये बाह्य संकेतस्थळ उघडेल',
    emergencyBanner:
      'तात्काळ धोका, उघड्या वीज तारा किंवा आपत्कालीन सुरक्षेच्या वेळी तक्रारीची वाट न पाहता त्वरित ११२ किंवा १०० वर संपर्क साधा.',
  },
  submit: {
    pageTitle: 'तक्रार नोंदवा',
    pageSubtitle: 'नांदेड जिल्ह्यातील नागरी समस्या नोंदवण्यासाठी हे सोपे टप्पे पूर्ण करा.',
    steps: ['प्रकार', 'तपशील', 'ठिकाण', 'पुरावे', 'पडताळणी', 'नोंदणी'],
    backBtn: 'मागे',
    nextBtn: 'पुढे जा',
    step1: {
      title: 'तुम्हाला कोणत्या प्रकारची समस्या येत आहे?',
      subtitle: 'प्रकार आणि उप-प्रकार निवडा किंवा खालील "मला खात्री नाही" पर्याय निवडा.',
      searchPlaceholder: 'तक्रारीचा प्रकार शोधा (उदा. पाणी, रस्ता, रेशन, दिवा)...',
      notSureTitle: 'कोणता प्रकार निवडावा याची मला खात्री नाही',
      notSureSubtitle: 'पुढील टप्प्यात तुमची समस्या लिहा; प्रणाली योग्य प्रकार सुचवण्यात मदत करेल.',
      selectedLabel: 'निवडलेले',
      subcategoriesTitle: 'नेमकी समस्या निवडा',
      slaSuffix: 'दिवस अपेक्षित कालमर्यादा',
      sensitiveNote: 'संरक्षित · मानवी पुनरावलोकन आवश्यक',
      emergencyWarningTitle: 'सुरक्षा आणि गोपनीयता सूचना',
      emergencyWarningBody:
        'हा प्रकार विशेष गोपनीयतेसह मानवी पुनरावलोकनासाठी पाठवला जातो आणि आपोआप बंद केला जात नाही. तात्काळ धोक्यासाठी ११२ किंवा १०० वर कॉल करा.',
      errorRequired: 'कृपया एक प्रकार व उप-प्रकार निवडा, किंवा "मला खात्री नाही" निवडा.',
      liveSyncNote: 'सर्व १९ मुख्य प्रकार आणि ३० उप-प्रकार जिल्हा मास्टर यादीनुसार दिले आहेत.',
    },
    step2: {
      title: 'समस्येचे वर्णन करा',
      subtitle: 'मराठी, हिन्दी किंवा इंग्रजीत लिहा — किंवा ऐच्छिकपणे आवाज रेकॉर्ड करा.',
      descriptionLabel: 'नेमके काय झाले ते सांगा',
      descriptionPlaceholder: 'उदाहरण: काल सकाळपासून मुख्य चौकाजवळ पाण्याची पाईपलाईन फुटली आहे...',
      examplesTitle: 'या गोष्टी नमूद केल्यास मदत होईल:',
      examples: ['समस्या काय आहे', 'कधीपासून सुरू आहे', 'किती कुटुंबांना / नागरिकांना त्रास होतो आहे'],
      voiceTitle: 'आवाजाद्वारे नोंदणी (ऐच्छिक)',
      voiceStart: 'रेकॉर्डिंग सुरू करा',
      voiceStop: 'रेकॉर्डिंग थांबवा',
      voiceUpload: 'ऑडिओ फाइल अपलोड करा',
      voiceUnsupported: 'या ब्राउझरमध्ये मायक्रोफोन उपलब्ध नाही. खाली टाइप करा किंवा ऑडिओ अपलोड करा.',
      voiceRecorded: 'आवाज जोडला आहे. तुम्ही खालील मजकूरही दुरुस्त करू शकता.',
      transcriptLabel: 'आवाजाचा मजकूर (दुरुस्त करण्यायोग्य)',
      transcriptPlaceholder: 'मराठी, हिन्दी किंवा इंग्रजीत मजकूर लिहा किंवा बदला...',
      errorMinLength: 'कृपया समस्येबद्दल किमान १० अक्षरे लिहा (किंवा आवाज रेकॉर्ड करा).',
    },
    step3: {
      title: 'समस्या कोणत्या ठिकाणी आहे?',
      subtitle: 'तुमच्या परिसराची माहिती हाताने भरा. नकाशा वापरणे पूर्णपणे ऐच्छिक आहे.',
      areaLabel: 'परिसर / भाग / गाव',
      areaPlaceholder: 'उदा. वजिराबाद, सिडको, स्टेशन रोड, गावाचे नाव...',
      wardVillageLabel: 'वॉर्ड किंवा गाव / ग्रामपंचायत (ऐच्छिक)',
      wardVillagePlaceholder: 'वॉर्ड क्रमांक किंवा गावाचे नाव लिहा',
      landmarkLabel: 'जवळची खूण (ऐच्छिक)',
      landmarkPlaceholder: 'उदा. बसस्थानकाजवळ, शाळेजवळ, पाण्याच्या टाकीजवळ...',
      talukaLabel: 'तालुका (ऐच्छिक)',
      talukaPlaceholder: 'उदा. नांदेड, बिलोली, देगलूर, किनवट, मुखेड...',
      mapTitle: 'नांदेड जिल्हा नकाशा संदर्भ (ऐच्छिक)',
      mapNote: 'नांदेडचा OpenStreetMap संदर्भ नकाशा. सत्यापित डेटाशिवाय कोणतीही अंदाजे वॉर्ड किंवा गाव सीमा येथे दाखवलेली नाही.',
      mapToggleOpen: 'नकाशा दाखवा',
      mapToggleHide: 'नकाशा लपवा',
      officialMapLink: 'अधिकृत नांदेड जिल्हा नकाशा पहा (nanded.gov.in)',
      useLocationBtn: 'सध्याचे GPS ठिकाण घ्या',
      locationCaptured: 'ठिकाणाचे निर्देशांक घेतले:',
      locationFailed: 'GPS ठिकाण मिळू शकले नाही. कृपया वरील ठिकाणी हाताने पत्ता लिहा.',
      errorAreaRequired: 'कृपया परिसर, भाग किंवा गावाचे नाव लिहा.',
    },
    step4: {
      title: 'पुरावे जोडा (ऐच्छिक)',
      subtitle: 'फोटो, छोटे व्हिडिओ किंवा PDF कागदपत्रांमुळे समस्या लवकर समजण्यास मदत होते.',
      dropzoneTitle: 'फोटो, व्हिडिओ किंवा कागदपत्र निवडा',
      dropzoneSubtitle: 'प्रत्येक फाइल कमाल १० MB (JPG, PNG, MP4, WebM, PDF)',
      chooseFilesBtn: 'फाइल निवडा',
      removeBtn: 'काढा',
      emptyNote: 'अद्याप कोणतीही फाइल जोडलेली नाही. तुम्ही हा टप्पा वगळू शकता.',
      backendNote:
        'टीप: सध्याचा बॅकएंड मजकूर आणि ऑडिओ स्वीकारतो. फोटो/व्हिडिओ/PDF फाइल्स येथे तपासल्या जातात; अपलोड API जोडणी बाकी आहे.',
    },
    step5: {
      title: 'तक्रारीची पडताळणी करा',
      subtitle: 'सादर करण्यापूर्वी सर्व माहिती काळजीपूर्वक तपासा. हवे असल्यास बदल करा.',
      editBtn: 'बदला',
      categoryLabel: 'प्रकार',
      descriptionLabel: 'समस्येचा तपशील',
      locationLabel: 'ठिकाण',
      evidenceLabel: 'जोडलेले पुरावे',
      noEvidence: 'काहीही नाही',
      voiceAttached: 'आवाज रेकॉर्डिंग जोडले आहे',
      understandingTitle: 'प्रणालीने काय समजले',
      understandingFallback:
        'सादर केल्यावर तुमच्या तक्रारीचे विश्लेषण, धोरण तपासणी आणि योग्य विभागाकडे नेमणूक केली जाईल.',
      confirmLabel: 'मी वरील सर्व माहिती तपासली असून ती अचूक असल्याची पुष्टी करतो/करते.',
      submitBtn: 'तक्रार सादर करा',
      submittingBtn: 'तक्रार नोंदवली जात आहे...',
      errorConfirm: 'कृपया सादर करण्यापूर्वी पुष्टी चौकटीवर क्लिक करा.',
    },
    step6: {
      title: 'तक्रार यशस्वीरित्या नोंदवली गेली',
      subtitle: 'पुढील स्थिती पाहण्यासाठी खालील संदर्भ क्रमांक जपून ठेवा.',
      refLabel: 'तक्रार संदर्भ क्रमांक',
      submittedAtLabel: 'नोंदणी वेळ',
      categoryLabel: 'प्रकार',
      departmentLabel: 'नेमलेला विभाग',
      trackBtn: 'तक्रार स्थिती पहा',
      dashboardBtn: 'डॅशबोर्डवर परत जा',
      anotherBtn: 'आणखी एक तक्रार नोंदवा',
      privacyReminder:
        'हा संदर्भ क्रमांक जपून ठेवा. संवेदनशील तक्रारी संरक्षित राहतात आणि मानवी देखरेखीखाली तपासल्या जातात.',
    },
  },
  complaints: {
    pageTitle: 'माझ्या तक्रारी',
    pageSubtitle: 'तुमच्या नागरिक सत्रादरम्यान नोंदवलेल्या तक्रारी पहा आणि शोधा.',
    searchPlaceholder: 'संदर्भ क्रमांक, प्रकार किंवा शब्दाने शोधा...',
    filterAll: 'सर्व स्थिती',
    sortNewest: 'नवीन आधी',
    sortOldest: 'जुने आधी',
    lookupLabel: 'या सत्रातील तक्रार संदर्भ क्रमांक आहे का?',
    lookupPlaceholder: 'संदर्भ क्रमांक टाका (उदा. GRV-...)',
    lookupBtn: 'तक्रार शोधा',
    lookupNotFound: 'या संदर्भ क्रमांकाची तक्रार आढळली नाही.',
    lookupForbidden: 'या सत्रातून ती तक्रार पाहण्याची परवानगी नाही.',
    emptyTitle: 'कोणतीही तक्रार आढळली नाही',
    emptyBody: 'नवीन तक्रार नोंदवा किंवा शोध व फिल्टर बदला.',
    submitCta: 'तक्रार नोंदवा',
    columns: {
      ref: 'संदर्भ क्रमांक',
      category: 'प्रकार',
      submitted: 'नोंदणी दिनांक',
      status: 'स्थिती',
      updated: 'अद्यतन दिनांक',
      action: 'कृती',
    },
    viewDetails: 'स्थिती पहा',
    sessionNote:
      'तुमच्या सध्याच्या नागरिक सत्राशी जोडलेल्या बॅकएंड नोंदी दाखवल्या आहेत.',
  },
  track: {
    pageTitle: 'तक्रार स्थिती पहा',
    pageSubtitle: 'प्रत्यक्ष बॅकएंड अपडेट पाहण्यासाठी संदर्भ क्रमांक टाका.',
    searchPlaceholder: 'संदर्भ क्रमांक टाका (उदा. GRV-...)',
    searchBtn: 'शोधा',
    timelineTitle: 'प्रगती वेळरेषा',
    stages: [
      'तक्रार सादर',
      'पुनरावलोकनाखाली',
      'विभाग नेमणूक',
      'विभागाकडून स्वीकृती',
      'काम प्रगतीपथावर',
      'निवारण सादर',
      'नागरिकांची पुष्टी',
    ],
    emptyTimeline: 'अद्याप कोणतेही स्थिती अपडेट नोंदवले गेलेले नाही.',
    noCaseTitle: 'स्थिती पाहण्यासाठी संदर्भ क्रमांक टाका',
    noCaseBody: 'फक्त बॅकएंडमध्ये नोंदवलेल्या खऱ्या नोंदीच येथे दाखवल्या जातात.',
    notFound: 'या संदर्भ क्रमांकाची तक्रार आढळली नाही.',
    forbidden: 'ही तक्रार तुमच्या सध्याच्या सत्राची नाही.',
    submittedOn: 'नोंदणी दिनांक',
    department: 'विभाग',
    category: 'प्रकार',
    nextAction: 'पुढील पाऊल',
    slaDue: 'अपेक्षित SLA दिनांक',
    protectedBadge: 'संरक्षित · मानवी पुनरावलोकन सक्रिय',
    openFeedbackBtn: 'निवारणाची पुष्टी किंवा आक्षेप घ्या',
  },
  notifications: {
    pageTitle: 'सूचना',
    pageSubtitle: 'नोंदणी, नेमणूक, स्थिती बदल आणि अधिक माहितीच्या विनंत्या.',
    markAllRead: 'सर्व वाचले म्हणून चिन्हांकित करा',
    markRead: 'वाचले म्हणून चिन्हांकित करा',
    readTag: 'वाचलेले',
    unreadTag: 'न वाचलेले',
    emptyTitle: 'अद्याप कोणत्याही सूचना नाहीत',
    emptyBody: 'तुमच्या तक्रारींचे महत्त्वाचे अपडेट येथे दिसतील.',
    openComplaint: 'तक्रार उघडा',
    simulatedNote: 'अपडेट केवळ या पोर्टलमध्ये दाखवले जातात. बाह्य SMS/ईमेल सुरू नाहीत.',
    refreshBtn: 'ताजे करा',
  },
  feedback: {
    pageTitle: 'अभिप्राय व अपील',
    pageSubtitle: 'तुमची समस्या खरोखर सुटली आहे का याची पुष्टी करा किंवा पुन्हा उघडण्याची विनंती करा.',
    selectRefLabel: 'तक्रार निवडा',
    selectRefPlaceholder: 'या सत्रातील तक्रार निवडा...',
    questionTitle: 'तुमची समस्या सुटली आहे का?',
    yesBtn: 'होय, माझी समस्या सुटली आहे',
    noBtn: 'नाही, माझी समस्या अजून कायम आहे',
    ratingLabel: 'तुम्ही किती समाधानी आहात? (ऐच्छिक)',
    commentsLabel: 'अधिक टिप्पणी किंवा कारण',
    commentsPlaceholder: 'अभिप्राय लिहा किंवा समस्या का सुटली नाही ते स्पष्ट सांगा...',
    evidenceLabel: 'सहाय्यक पुरावे (ऐच्छिक)',
    submitBtn: 'प्रतिसाद सादर करा',
    validationRef: 'कृपया आधी तक्रार निवडा.',
    validationChoice: 'कृपया समस्या सुटली आहे का ते निवडा.',
    validationReason: 'कृपया किमान १० अक्षरांत कारण लिहा.',
    backendPendingTitle: 'बॅकएंड जोडणी बाकी आहे',
    backendPendingYes:
      'पुष्टी व अभिप्राय सादर करण्यासाठी बॅकएंड API आवश्यक आहे. स्थानिक पातळीवर कोणताही बदल केलेला नाही.',
    backendPendingNo:
      'अपील आणि स्वतः पुन्हा उघडण्यासाठी स्वतंत्र बॅकएंड API आवश्यक आहे. तक्रारीची स्थिती बदललेली नाही.',
    noResolvedHint: 'सध्या या सत्रातील कोणतीही तक्रार पूर्ण म्हणून चिन्हांकित नाही.',
  },
  help: {
    pageTitle: 'मदत आणि सहाय्य',
    pageSubtitle: 'नांदेड नागरिक पोर्टल सहज वापरण्यासाठी सोपी उत्तरे.',
    guides: [
      { title: 'तक्रार कशी नोंदवावी', body: '"तक्रार नोंदवा" उघडा, प्रकार निवडा, तपशील व ठिकाण भरा, पडताळणी करा आणि सादर करा.' },
      { title: 'तक्रार स्थिती कशी पहावी', body: '"तक्रार स्थिती पहा" मध्ये संदर्भ क्रमांक टाकून प्रत्यक्ष बॅकएंड अपडेट पहा.' },
      { title: 'संदर्भ क्रमांक म्हणजे काय', body: 'प्रत्येक तक्रारीला एक अद्वितीय क्रमांक मिळतो; पुढील पाठपुराव्यासाठी तो जपून ठेवा.' },
      { title: 'पुरावे जोडणे', body: 'फोटो किंवा कागदपत्रे समस्येची स्पष्ट माहिती देतात. बॅकएंड अपलोड जोडणी प्रगतीपथावर आहे.' },
      { title: 'निवारणाची पुष्टी', body: 'तक्रार पूर्ण झाल्यावर "अभिप्राय व अपील" मध्ये जाऊन तुमची खात्री नोंदवा.' },
      { title: 'पुन्हा उघडणे व अपील', body: 'समस्या सुटली नसल्यास बॅकएंड अपील API सुरू झाल्यावर कारणासह विनंती करता येईल.' },
    ],
    faqTitle: 'नेहमीचे प्रश्न',
    faqs: [
      { id: 'h1', question: 'मी मराठीत तक्रार नोंदवू शकतो का?', answer: 'होय. वर दिलेल्या भाषा निवडकातून तुम्ही मराठी, हिन्दी किंवा इंग्रजी कधीही निवडू शकता.' },
      { id: 'h2', question: 'ठिकाणासाठी नकाशा वापरणे बंधनकारक आहे का?', answer: 'नाही. नकाशा ऐच्छिक आहे; तुम्ही तुमचा परिसर व गाव हाताने लिहू शकता.' },
      { id: 'h3', question: 'संवेदनशील तक्रारींची काळजी कशी घेतली जाते?', answer: 'वीज धोका, गोपनीय आरोग्य सेवा, महिला/बाल सुरक्षा व तात्काळ धोका या तक्रारी संरक्षित असतात व मानवी देखरेखीत तपासल्या जातात.' },
      { id: 'h4', question: 'ही आपत्कालीन हेल्पलाइन आहे का?', answer: 'नाही. तात्काळ जीवित धोक्याच्या वेळी थेट ११२ किंवा १०० वर कॉल करा.' },
    ],
    emergencyTitle: 'तात्काळ धोका किंवा आपत्कालीन स्थिती',
    emergencyBody: 'आग, उघडी वीज तार किंवा जीवित धोक्यासाठी त्वरित आपत्कालीन सेवांना (११२ / पोलीस १००) कॉल करा.',
    privacyTitle: 'गोपनीयता आणि डेटा संरक्षण',
    privacyBody: 'तुमचा नागरिक प्रवेश तात्पुरत्या सत्राद्वारे सुरक्षित राहतो. संवेदनशील तक्रारींमध्ये ओळख संरक्षित ठेवली जाते.',
    contactTitle: 'संपर्क माहिती',
    contactUnconfigured: 'सध्या कोणताही सार्वजनिक संपर्क ईमेल किंवा हेल्पलाइन कॉन्फिगर केलेली नाही.',
  },
  sessionModal: {
    title: 'नागरिक सत्र माहिती',
    roleLabel: 'प्रवेश भूमिका',
    sessionIdLabel: 'सत्र आयडी',
    scopeNote: 'तुमचे सत्र तात्पुरते व अनामिक आहे. या सत्रात तयार केलेल्या तक्रारी तुम्ही येथे पाहू शकता.',
    closeBtn: 'बंद करा',
  },
};

const hi: NandedCitizenCopy = {
  portalName: 'MASTERmind AI',
  portalSublabel: 'नांदेड़ नागरिक पोर्टल',
  nav: {
    dashboard: 'डैशबोर्ड',
    submit: 'शिकायत दर्ज करें',
    myComplaints: 'मेरी शिकायतें',
    track: 'शिकायत ट्रैक करें',
    notifications: 'सूचनाएं',
    feedbackAppeals: 'फ़ीडबैक व अपील',
    help: 'सहायता एवं समर्थन',
    sessionInfo: 'सत्र जानकारी',
    logout: 'लॉगआउट',
    backToLanding: 'मुख्य पृष्ठ पर लौटें',
    openMenu: 'मेनू खोलें',
    closeMenu: 'मेनू बंद करें',
    accessibility: 'सुगम्यता',
    skipToContent: 'मुख्य सामग्री पर जाएं',
  },
  home: {
    identityBadge: 'नांदेड़ ज़िले के नागरिकों के लिए निर्मित',
    welcomeTitle: 'नमस्कार! आपके नांदेड़ नागरिक पोर्टल में आपका स्वागत है।',
    welcomeSubtitle:
      'क्या कोई नागरिक समस्या है? हमें बताएं। हम आपकी शिकायत दर्ज करने और ट्रैक करने में सहायता के लिए यहां हैं।',
    primaryCta: 'शिकायत दर्ज करें',
    bannerCaption: 'नांदेड़ में गोदावरी नदी तट से प्रेरित प्रातिनिधिक दृश्य',
    summaryTitle: 'आपकी शिकायतों का सारांश',
    stats: {
      myComplaints: 'मेरी शिकायतें',
      pending: 'लंबित',
      inProgress: 'प्रगति पर',
      resolved: 'समाधान हो गया',
      actionRequired: 'कार्रवाई आवश्यक',
    },
    recentTitle: 'हाल की शिकायतें',
    viewAll: 'सभी देखें',
    emptyTitle: 'अभी कोई शिकायत दर्ज नहीं है',
    emptyBody: 'जब आप कोई समस्या दर्ज करेंगे, तो उसका संदर्भ क्रमांक और लाइव स्थिति यहां दिखेगी।',
    trackAction: 'ट्रैक करें',
    quickHelpTitle: 'त्वरित सहायता',
    quickHelpItems: [
      { label: 'शिकायत कैसे दर्ज करें', to: '/citizen/help#submit-guide' },
      { label: 'शिकायत कैसे ट्रैक करें', to: '/citizen/help#track-guide' },
      { label: 'सबमिशन के बाद क्या होता है', to: '/citizen/help#after-submit' },
      { label: 'सहायता कैसे पाएं', to: '/citizen/help' },
    ],
    usefulLinksTitle: 'उपयोगी नांदेड़ सेवाएं',
    usefulLinksSubtitle: 'सत्यापित बाहरी सरकारी संस्थानों की वेबसाइटें',
    usefulLinksDisclaimer:
      'ये लिंक संबंधित संस्थानों की आधिकारिक वेबसाइटों को नए टैब में खोलते हैं। MASTERmind AI एक स्वतंत्र मंच है।',
    externalLinkAria: 'नए टैब में बाहरी वेबसाइट खुलेगी',
    emergencyBanner:
      'तत्काल खतरे, खुले बिजली के तार या आपातकालीन सुरक्षा स्थिति में शिकायत की प्रतीक्षा किए बिना सीधे 112 या 100 पर कॉल करें।',
  },
  submit: {
    pageTitle: 'शिकायत दर्ज करें',
    pageSubtitle: 'नांदेड़ ज़िले में नागरिक समस्या दर्ज करने के लिए ये आसान चरण पूरे करें।',
    steps: ['श्रेणी', 'विवरण', 'स्थान', 'प्रमाण', 'समीक्षा', 'पुष्टि'],
    backBtn: 'पिछला',
    nextBtn: 'आगे बढ़ें',
    step1: {
      title: 'आपको किस प्रकार की समस्या है?',
      subtitle: 'श्रेणी और उप-श्रेणी चुनें, या नीचे "मुझे निश्चित नहीं है" चुनें।',
      searchPlaceholder: 'श्रेणी खोजें (जैसे पानी, सड़क, राशन, लाइट)...',
      notSureTitle: 'मुझे निश्चित नहीं है कि कौन सी श्रेणी चुनूं',
      notSureSubtitle: 'अगले चरण में अपनी समस्या लिखें; प्रणाली सही श्रेणी सुझाने में मदद करेगी।',
      selectedLabel: 'चयनित',
      subcategoriesTitle: 'विशिष्ट समस्या चुनें',
      slaSuffix: 'दिन अपेक्षित समयसीमा',
      sensitiveNote: 'संरक्षित · मानव समीक्षा आवश्यक',
      emergencyWarningTitle: 'सुरक्षा एवं गोपनीयता सूचना',
      emergencyWarningBody:
        'यह श्रेणी विशेष गोपनीयता और अनिवार्य मानव समीक्षा के अंतर्गत आती है और स्वतः बंद नहीं होती। तत्काल खतरे में 112 या 100 पर कॉल करें।',
      errorRequired: 'कृपया एक श्रेणी और उप-श्रेणी चुनें, या "मुझे निश्चित नहीं है" चुनें।',
      liveSyncNote: 'सभी 19 मुख्य श्रेणियां और 30 उप-श्रेणियां ज़िला मास्टर सूची के अनुसार हैं।',
    },
    step2: {
      title: 'समस्या का विवरण दें',
      subtitle: 'मराठी, हिन्दी या अंग्रेज़ी में लिखें — या ऐच्छिक रूप से आवाज़ रिकॉर्ड करें।',
      descriptionLabel: 'बताएं कि क्या हुआ',
      descriptionPlaceholder: 'उदाहरण: कल सुबह से मुख्य चौराहे के पास पानी की पाइपलाइन लीक हो रही है...',
      examplesTitle: 'ये जानकारी देना सहायक रहेगा:',
      examples: ['समस्या क्या है', 'कब से शुरू हुई', 'कितने लोग/परिवार प्रभावित हैं'],
      voiceTitle: 'वॉइस इनपुट (ऐच्छिक)',
      voiceStart: 'रिकॉर्डिंग शुरू करें',
      voiceStop: 'रिकॉर्डिंग रोकें',
      voiceUpload: 'ऑडियो अपलोड करें',
      voiceUnsupported: 'इस ब्राउज़र में माइक्रोफ़ोन उपलब्ध नहीं है। नीचे टाइप करें या ऑडियो अपलोड करें।',
      voiceRecorded: 'ऑडियो संलग्न है। आप नीचे ट्रांसक्रिप्ट संपादित कर सकते हैं।',
      transcriptLabel: 'संपादन योग्य वॉइस ट्रांसक्रिप्ट',
      transcriptPlaceholder: 'मराठी, हिन्दी या अंग्रेज़ी में लिखें या सुधारें...',
      errorMinLength: 'कृपया कम से कम 10 अक्षरों में समस्या का विवरण दें (या ऑडियो जोड़ें)।',
    },
    step3: {
      title: 'समस्या किस स्थान पर है?',
      subtitle: 'अपने क्षेत्र का विवरण स्वयं लिखें। नक्शे का उपयोग पूरी तरह ऐच्छिक है।',
      areaLabel: 'क्षेत्र / इलाका / गांव',
      areaPlaceholder: 'जैसे वज़ीराबाद, सिडको, स्टेशन रोड, गांव का नाम...',
      wardVillageLabel: 'वार्ड या गांव (ऐच्छिक)',
      wardVillagePlaceholder: 'वार्ड क्रमांक या ग्राम पंचायत / गांव का नाम',
      landmarkLabel: 'नज़दीकी पहचान (ऐच्छिक)',
      landmarkPlaceholder: 'जैसे बस स्टॉप, स्कूल या पानी की टंकी के पास...',
      talukaLabel: 'तालुका (ऐच्छिक)',
      talukaPlaceholder: 'जैसे नांदेड़, बिलोली, देगलूर, किनवट, मुखेड...',
      mapTitle: 'नांदेड़ ज़िला नक्शा संदर्भ (ऐच्छिक)',
      mapNote: 'नांदेड़ का OpenStreetMap दृश्य। सत्यापित डेटा के बिना कोई मनगढ़ंत वार्ड या गांव सीमा नहीं दिखाई गई है।',
      mapToggleOpen: 'नक्शा दिखाएं',
      mapToggleHide: 'नक्शा छिपाएं',
      officialMapLink: 'आधिकारिक नांदेड़ ज़िला नक्शा देखें (nanded.gov.in)',
      useLocationBtn: 'वर्तमान GPS स्थान लें',
      locationCaptured: 'स्थान निर्देशांक प्राप्त:',
      locationFailed: 'GPS स्थान नहीं मिल सका। कृपया ऊपर क्षेत्र स्वयं लिखें।',
      errorAreaRequired: 'कृपया क्षेत्र, इलाका या गांव का नाम दर्ज करें।',
    },
    step4: {
      title: 'सहायक प्रमाण जोड़ें (ऐच्छिक)',
      subtitle: 'फोटो, छोटे वीडियो या PDF दस्तावेज़ समस्या को तेज़ी से समझने में मदद करते हैं।',
      dropzoneTitle: 'फोटो, वीडियो या दस्तावेज़ चुनें',
      dropzoneSubtitle: 'प्रत्येक फ़ाइल अधिकतम 10 MB (JPG, PNG, MP4, WebM, PDF)',
      chooseFilesBtn: 'फ़ाइल चुनें',
      removeBtn: 'हटाएं',
      emptyNote: 'अभी कोई फ़ाइल नहीं जुड़ी है। आप इस चरण को छोड़ सकते हैं।',
      backendNote:
        'नोट: वर्तमान बैकएंड टेक्स्ट और ऑडियो स्वीकार करता है। फोटो/वीडियो/PDF यहां जांचे जाते हैं; अपलोड API जुड़ना शेष है।',
    },
    step5: {
      title: 'शिकायत की समीक्षा करें',
      subtitle: 'सबमिट करने से पहले सभी विवरण ध्यान से जांचें और आवश्यकता होने पर बदलें।',
      editBtn: 'संपादित करें',
      categoryLabel: 'श्रेणी',
      descriptionLabel: 'समस्या विवरण',
      locationLabel: 'स्थान',
      evidenceLabel: 'संलग्न प्रमाण',
      noEvidence: 'कोई नहीं',
      voiceAttached: 'वॉइस रिकॉर्डिंग संलग्न',
      understandingTitle: 'प्रणाली ने क्या समझा',
      understandingFallback:
        'सबमिशन के बाद आपकी शिकायत का विश्लेषण, नीति जांच और उपयुक्त विभाग को आवंटन किया जाएगा।',
      confirmLabel: 'मैंने सभी विवरण जांच लिए हैं और पुष्टि करता/करती हूँ कि वे सही हैं।',
      submitBtn: 'शिकायत सबमिट करें',
      submittingBtn: 'शिकायत दर्ज हो रही है...',
      errorConfirm: 'कृपया सबमिट करने से पहले पुष्टि बॉक्स चुनें।',
    },
    step6: {
      title: 'शिकायत सफलतापूर्वक दर्ज हुई',
      subtitle: 'प्रगति देखने के लिए नीचे दिया संदर्भ क्रमांक सुरक्षित रखें।',
      refLabel: 'शिकायत संदर्भ क्रमांक',
      submittedAtLabel: 'दर्ज तिथि/समय',
      categoryLabel: 'श्रेणी',
      departmentLabel: 'आवंटित विभाग',
      trackBtn: 'शिकायत ट्रैक करें',
      dashboardBtn: 'डैशबोर्ड पर लौटें',
      anotherBtn: 'एक और शिकायत दर्ज करें',
      privacyReminder:
        'इस संदर्भ क्रमांक को संभाल कर रखें। संवेदनशील शिकायतें संरक्षित रहती हैं और मानव समीक्षा के अधीन होती हैं।',
    },
  },
  complaints: {
    pageTitle: 'मेरी शिकायतें',
    pageSubtitle: 'आपके सक्रिय नागरिक सत्र में दर्ज शिकायतें देखें और खोजें।',
    searchPlaceholder: 'संदर्भ क्रमांक, श्रेणी या शब्द से खोजें...',
    filterAll: 'सभी स्थितियां',
    sortNewest: 'नई पहले',
    sortOldest: 'पुरानी पहले',
    lookupLabel: 'क्या इस सत्र का कोई संदर्भ क्रमांक है?',
    lookupPlaceholder: 'संदर्भ क्रमांक दर्ज करें (जैसे GRV-...)',
    lookupBtn: 'शिकायत खोजें',
    lookupNotFound: 'इस संदर्भ क्रमांक की कोई शिकायत नहीं मिली।',
    lookupForbidden: 'इस सत्र में वह शिकायत देखने की अनुमति नहीं है।',
    emptyTitle: 'कोई शिकायत नहीं मिली',
    emptyBody: 'नई शिकायत दर्ज करें या खोज व फ़िल्टर बदलें।',
    submitCta: 'शिकायत दर्ज करें',
    columns: {
      ref: 'संदर्भ क्रमांक',
      category: 'श्रेणी',
      submitted: 'दर्ज तिथि',
      status: 'स्थिति',
      updated: 'अंतिम अपडेट',
      action: 'कार्य',
    },
    viewDetails: 'ट्रैक करें',
    sessionNote: 'आपके सक्रिय नागरिक सत्र से जुड़े लाइव बैकएंड रिकॉर्ड दिखाए जा रहे हैं।',
  },
  track: {
    pageTitle: 'शिकायत ट्रैक करें',
    pageSubtitle: 'वास्तविक बैकएंड अपडेट देखने के लिए संदर्भ क्रमांक दर्ज करें।',
    searchPlaceholder: 'संदर्भ क्रमांक दर्ज करें (जैसे GRV-...)',
    searchBtn: 'ट्रैक करें',
    timelineTitle: 'प्रगति समयरेखा',
    stages: [
      'शिकायत दर्ज',
      'समीक्षा अधीन',
      'विभाग आवंटित',
      'विभाग स्वीकृत',
      'कार्य प्रगति पर',
      'समाधान प्रस्तुत',
      'नागरिक पुष्टि',
    ],
    emptyTimeline: 'अभी बैकएंड पर कोई स्थिति अपडेट दर्ज नहीं है।',
    noCaseTitle: 'ट्रैक करने के लिए संदर्भ क्रमांक दर्ज करें',
    noCaseBody: 'केवल वास्तव में दर्ज किए गए बैकएंड अपडेट दिखाए जाते हैं।',
    notFound: 'इस संदर्भ क्रमांक की शिकायत नहीं मिली।',
    forbidden: 'यह शिकायत आपके वर्तमान सत्र से संबंधित नहीं है।',
    submittedOn: 'दर्ज तिथि',
    department: 'विभाग',
    category: 'श्रेणी',
    nextAction: 'अगला कदम',
    slaDue: 'अपेक्षित SLA तिथि',
    protectedBadge: 'संरक्षित · मानव समीक्षा सक्रिय',
    openFeedbackBtn: 'समाधान की पुष्टि या अपील करें',
  },
  notifications: {
    pageTitle: 'सूचनाएं',
    pageSubtitle: 'पंजीकरण, आवंटन, स्थिति अपडेट और अतिरिक्त जानकारी के अनुरोध।',
    markAllRead: 'सभी को पढ़ा चिह्नित करें',
    markRead: 'पढ़ा चिह्नित करें',
    readTag: 'पढ़ा गया',
    unreadTag: 'नया',
    emptyTitle: 'अभी कोई सूचना नहीं है',
    emptyBody: 'आपकी शिकायतों से जुड़े महत्वपूर्ण अपडेट यहां दिखाई देंगे।',
    openComplaint: 'शिकायत खोलें',
    simulatedNote: 'अपडेट केवल इस पोर्टल में दिखाए जाते हैं। बाहरी SMS/ईमेल सक्षम नहीं हैं।',
    refreshBtn: 'रीफ्रेश करें',
  },
  feedback: {
    pageTitle: 'फ़ीडबैक व अपील',
    pageSubtitle: 'पुष्टि करें कि आपकी समस्या हल हो गई है या पुनः खोलने का अनुरोध करें।',
    selectRefLabel: 'शिकायत चुनें',
    selectRefPlaceholder: 'इस सत्र की शिकायत चुनें...',
    questionTitle: 'क्या आपकी समस्या हल हो गई है?',
    yesBtn: 'हां, मेरी समस्या हल हो गई है',
    noBtn: 'नहीं, मेरी समस्या अभी भी बनी हुई है',
    ratingLabel: 'आप कितने संतुष्ट हैं? (ऐच्छिक)',
    commentsLabel: 'अतिरिक्त टिप्पणी या कारण',
    commentsPlaceholder: 'अपना फ़ीडबैक दें या बताएं कि समस्या क्यों हल नहीं हुई...',
    evidenceLabel: 'सहायक प्रमाण (ऐच्छिक)',
    submitBtn: 'प्रतिक्रिया भेजें',
    validationRef: 'कृपया पहले एक शिकायत चुनें।',
    validationChoice: 'कृपया चुनें कि आपकी समस्या हल हुई या नहीं।',
    validationReason: 'कृपया कम से कम 10 अक्षरों में कारण लिखें।',
    backendPendingTitle: 'बैकएंड एकीकरण शेष है',
    backendPendingYes:
      'पुष्टि और फ़ीडबैक जमा करने के लिए बैकएंड API आवश्यक है। स्थानीय रूप से कोई परिवर्तन नहीं किया गया।',
    backendPendingNo:
      'अपील और स्वतः पुनः खोलने के लिए बैकएंड API आवश्यक है। शिकायत की स्थिति बदली नहीं गई है।',
    noResolvedHint: 'इस सत्र में अभी कोई शिकायत हल चिह्नित नहीं है।',
  },
  help: {
    pageTitle: 'सहायता एवं समर्थन',
    pageSubtitle: 'नांदेड़ नागरिक पोर्टल का उपयोग करने के लिए सरल जानकारी।',
    guides: [
      { title: 'शिकायत कैसे दर्ज करें', body: '"शिकायत दर्ज करें" खोलें, श्रेणी चुनें, विवरण व स्थान भरें, समीक्षा करें और सबमिट करें।' },
      { title: 'शिकायत कैसे ट्रैक करें', body: '"शिकायत ट्रैक करें" में संदर्भ क्रमांक डालकर वास्तविक बैकएंड अपडेट देखें।' },
      { title: 'संदर्भ क्रमांक क्या है', body: 'हर दर्ज शिकायत को एक अद्वितीय संदर्भ आईडी मिलती है; इसे भविष्य के लिए सहेजें।' },
      { title: 'प्रमाण जोड़ना', body: 'फोटो या PDF से टीम को समस्या समझने में आसानी होती है। अपलोड API जुड़ना शेष है।' },
      { title: 'समाधान की पुष्टि', body: 'समाधान होने पर "फ़ीडबैक व अपील" में अपनी पुष्टि दर्ज करें।' },
      { title: 'पुनः खोलना और अपील', body: 'समस्या अनसुलझी रहने पर बैकएंड अपील API उपलब्ध होने पर कारण सहित अनुरोध कर सकते हैं।' },
    ],
    faqTitle: 'सामान्य प्रश्न',
    faqs: [
      { id: 'h1', question: 'क्या मैं हिन्दी या मराठी में शिकायत दर्ज कर सकता हूँ?', answer: 'हां। शीर्ष भाषा विकल्प से मराठी, हिन्दी या अंग्रेज़ी कभी भी चुनें।' },
      { id: 'h2', question: 'क्या स्थान के लिए नक्शा आवश्यक है?', answer: 'नहीं। नक्शा ऐच्छिक है; आप क्षेत्र और गांव का नाम स्वयं लिख सकते हैं।' },
      { id: 'h3', question: 'संवेदनशील शिकायतें कैसे संभाली जाती हैं?', answer: 'बिजली खतरा, गोपनीय चिकित्सा, महिला/बाल सुरक्षा व तात्काळ खतरे संरक्षित रहते हैं और मानव समीक्षा में जाते हैं।' },
      { id: 'h4', question: 'क्या यह आपातकालीन हेल्पलाइन है?', answer: 'नहीं। तत्काल खतरे की स्थिति में सीधे 112 या 100 पर कॉल करें।' },
    ],
    emergencyTitle: 'तत्काल खतरा या आपात स्थिति',
    emergencyBody: 'आग, खुले बिजली के तार या तत्काल सुरक्षा खतरे में सीधे 112 या पुलिस 100 पर कॉल करें।',
    privacyTitle: 'गोपनीयता एवं डेटा सुरक्षा',
    privacyBody: 'आपकी नागरिक पहुँच अस्थायी सत्र द्वारा सुरक्षित है। संवेदनशील शिकायतों में पहचान संरक्षित रखी जाती है।',
    contactTitle: 'संपर्क जानकारी',
    contactUnconfigured: 'वर्तमान में कोई सार्वजनिक संपर्क ईमेल या हेल्पलाइन कॉन्फ़िगर नहीं है।',
  },
  sessionModal: {
    title: 'नागरिक सत्र जानकारी',
    roleLabel: 'प्रवेश भूमिका',
    sessionIdLabel: 'सत्र आईडी',
    scopeNote: 'आपका सत्र अस्थायी और अनामिक है। आप इस सत्र में दर्ज शिकायतें यहां देख सकते हैं।',
    closeBtn: 'बंद करें',
  },
};

export const NANDED_CITIZEN_COPY: Record<SupportedLanguage, NandedCitizenCopy> = {
  en,
  mr,
  hi,
};
