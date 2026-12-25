import type { SupportedLanguage } from '../types/grievance';

export interface CitizenCopy {
  accessDenied: {
    verifying: string;
    title: string;
    message: string;
    signedInAs: string;
    returnBtn: string;
    signOutBtn: string;
  };
  nav: {
    portalLabel: string;
    dashboard: string;
    submitComplaint: string;
    myComplaints: string;
    notifications: string;
    help: string;
    signOut: string;
    openMenu: string;
    closeMenu: string;
    publicHome: string;
    sessionTag: string;
  };
  dashboard: {
    greeting: string;
    subtitle: string;
    primaryCta: string;
    stats: {
      total: string;
      inProgress: string;
      resolved: string;
      needsAttention: string;
    };
    recentTitle: string;
    viewAllComplaints: string;
    emptyRecentTitle: string;
    emptyRecentBody: string;
    notificationsTitle: string;
    viewAllNotifications: string;
    emptyNotifications: string;
    quickHelpTitle: string;
    quickHelpBody: string;
    quickHelpCta: string;
    sessionNote: string;
    loopTitle: string;
    loopSteps: string[];
  };
  chat: {
    pageTitle: string;
    pageSubtitle: string;
    welcomeMessage: string;
    inputPlaceholder: string;
    sendBtn: string;
    sendingBtn: string;
    voiceBtn: string;
    voiceStopBtn: string;
    voiceHint: string;
    voiceUnsupported: string;
    voiceAudioUploadLabel: string;
    voiceReady: string;
    attachmentNote: string;
    aiDisclaimer: string;
    reviewTitle: string;
    reviewSubtitle: string;
    fields: {
      summary: string;
      category: string;
      department: string;
      sentiment: string;
      sentimentUnavailable: string;
      urgency: string;
      confidence: string;
      locality: string;
      taluka: string;
      duplicates: string;
      noDuplicates: string;
      policyWarning: string;
      humanReviewRequired: string;
    };
    editHint: string;
    confirmCheckbox: string;
    submitFinalBtn: string;
    submittingFinalBtn: string;
    backToChatBtn: string;
    clarificationLabel: string;
    successTitle: string;
    successSubtitle: string;
    successIdLabel: string;
    successSubmittedAt: string;
    successSummary: string;
    successDepartment: string;
    successNextStepsTitle: string;
    successNextStepsBody: string;
    successTrackBtn: string;
    successDashboardBtn: string;
    successNewBtn: string;
    validationEmpty: string;
    validationLocation: string;
    validationConfirm: string;
    resetChatBtn: string;
  };
  complaints: {
    pageTitle: string;
    pageSubtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    addByRefLabel: string;
    addByRefPlaceholder: string;
    addByRefBtn: string;
    addByRefNotFound: string;
    addByRefForbidden: string;
    emptyTitle: string;
    emptyBody: string;
    submitFirstBtn: string;
    table: {
      id: string;
      title: string;
      category: string;
      submitted: string;
      status: string;
      department: string;
      updated: string;
      action: string;
    };
    viewDetails: string;
    sessionScopeNotice: string;
    loadError: string;
    retry: string;
  };
  detail: {
    backToList: string;
    submittedOn: string;
    assignedDepartment: string;
    category: string;
    slaDeadline: string;
    remainingHours: string;
    overdueBy: string;
    escalationActive: string;
    escalationNotice: string;
    protectedBadge: string;
    timelineTitle: string;
    timelineEmpty: string;
    remarksTitle: string;
    summaryTitle: string;
    notFoundTitle: string;
    notFoundBody: string;
    forbiddenTitle: string;
    forbiddenBody: string;
    verification: {
      title: string;
      subtitle: string;
      confirmBtn: string;
      disputeBtn: string;
      disputeReasonLabel: string;
      disputeReasonPlaceholder: string;
      disputeSubmitBtn: string;
      disputeCancelBtn: string;
      disputeValidation: string;
      backendUnavailableTitle: string;
      backendUnavailableConfirm: string;
      backendUnavailableDispute: string;
    };
    aiDetailsToggle: string;
  };
  notifications: {
    pageTitle: string;
    pageSubtitle: string;
    emptyTitle: string;
    emptyBody: string;
    simulatedNote: string;
    viewComplaint: string;
    errorLoad: string;
    retry: string;
  };
  help: {
    pageTitle: string;
    pageSubtitle: string;
    howToSubmitTitle: string;
    howToSubmitBody: string;
    howToTrackTitle: string;
    howToTrackBody: string;
    statusesTitle: string;
    disputeTitle: string;
    disputeBody: string;
    escalationTitle: string;
    escalationBody: string;
    contactTitle: string;
    contactUnconfigured: string;
    contactConfiguredPrefix: string;
  };
}

const enCitizen: CitizenCopy = {
  accessDenied: {
    verifying: 'Verifying your session...',
    title: 'ACCESS DENIED',
    message: 'You do not have permission to access this page.',
    signedInAs: 'Signed in role',
    returnBtn: 'Return to Authorised Dashboard',
    signOutBtn: 'Sign Out',
  },
  nav: {
    portalLabel: 'Citizen Portal',
    dashboard: 'Dashboard',
    submitComplaint: 'Submit Complaint',
    myComplaints: 'My Complaints',
    notifications: 'Notifications',
    help: 'Help & Support',
    signOut: 'Sign Out',
    openMenu: 'Open navigation menu',
    closeMenu: 'Close navigation menu',
    publicHome: 'Public Website',
    sessionTag: 'Citizen Session',
  },
  dashboard: {
    greeting: 'Welcome back',
    subtitle: 'Track your complaints, get updates, or start a new complaint in minutes.',
    primaryCta: 'Submit New Complaint',
    stats: {
      total: 'Total Complaints',
      inProgress: 'In Progress',
      resolved: 'Resolved',
      needsAttention: 'Requires Attention',
    },
    recentTitle: 'Recent Complaints',
    viewAllComplaints: 'View all complaints',
    emptyRecentTitle: 'No complaints in this session yet',
    emptyRecentBody: 'Start a conversation with the assistant to submit your first complaint.',
    notificationsTitle: 'Important Updates',
    viewAllNotifications: 'All notifications',
    emptyNotifications: 'No updates yet. Updates appear here after you submit a complaint.',
    quickHelpTitle: 'Need guidance?',
    quickHelpBody: 'Learn how statuses, verification, disputes, and escalation work.',
    quickHelpCta: 'Open Help & Support',
    sessionNote: 'Complaints shown here are loaded live from the backend for your current anonymous citizen session.',
    loopTitle: 'Resolution Accountability Loop',
    loopSteps: ['Understand', 'Detect Duplicates', 'Apply Policy', 'Route', 'Monitor SLA', 'Escalate', 'Resolve', 'Verify'],
  },
  chat: {
    pageTitle: 'Submit a Complaint',
    pageSubtitle: 'Tell us what happened in plain language. Our assistant will ask simple follow-up questions before you confirm.',
    welcomeMessage:
      'Hello! Please describe your issue in English, Hindi, or Marathi. Include where it happened and when it started if you can.',
    inputPlaceholder: 'Type your complaint or reply here...',
    sendBtn: 'Send',
    sendingBtn: 'Thinking...',
    voiceBtn: 'Voice Input',
    voiceStopBtn: 'Stop Recording',
    voiceHint: 'Record your voice or upload an audio clip in English, Hindi, or Marathi.',
    voiceUnsupported: 'Live microphone recording is unavailable in this browser. You can upload an audio clip or type below.',
    voiceAudioUploadLabel: 'Upload Audio',
    voiceReady: 'Audio ready to send.',
    attachmentNote: 'Document/image attachments are not yet supported by the backend API. Only text and voice audio are supported.',
    aiDisclaimer: 'AI suggestions help structure your complaint and are not verified administrative decisions.',
    reviewTitle: 'Review AI Understanding',
    reviewSubtitle: 'Please check and correct any details below before submitting your complaint.',
    fields: {
      summary: 'Complaint Summary',
      category: 'Suggested Category',
      department: 'Suggested Department',
      sentiment: 'Sentiment',
      sentimentUnavailable: 'Not provided by backend API',
      urgency: 'Urgency',
      confidence: 'Confidence Score',
      locality: 'Locality / Area',
      taluka: 'Taluka / Sub-District',
      duplicates: 'Possible Duplicates',
      noDuplicates: 'No duplicate complaints detected at draft stage.',
      policyWarning: 'Policy & Sensitivity Notice',
      humanReviewRequired: 'Human review required — automated closure is blocked.',
    },
    editHint: 'You can edit the description, area, and urgency before final submission.',
    confirmCheckbox: 'I have reviewed these details and confirm they are accurate to submit.',
    submitFinalBtn: 'Confirm & Submit Complaint',
    submittingFinalBtn: 'Submitting...',
    backToChatBtn: 'Back to Conversation',
    clarificationLabel: 'Assistant follow-up',
    successTitle: 'Complaint Submitted Successfully',
    successSubtitle: 'Your complaint has been saved. Keep your Complaint ID to track progress.',
    successIdLabel: 'Complaint ID',
    successSubmittedAt: 'Submitted',
    successSummary: 'Summary',
    successDepartment: 'Assigned Department',
    successNextStepsTitle: 'Next Steps',
    successNextStepsBody: 'Your complaint will follow policy validation, department action, SLA monitoring, and your verification once resolved.',
    successTrackBtn: 'Track Complaint',
    successDashboardBtn: 'Go to Dashboard',
    successNewBtn: 'Submit Another Complaint',
    validationEmpty: 'Please describe your complaint before sending.',
    validationLocation: 'Please provide the locality or area before confirming.',
    validationConfirm: 'Please tick the confirmation box to submit your complaint.',
    resetChatBtn: 'Start New Conversation',
  },
  complaints: {
    pageTitle: 'My Complaints',
    pageSubtitle: 'Complaints submitted in your active citizen session, loaded live from the backend.',
    searchPlaceholder: 'Search by ID, summary, or category...',
    filterAll: 'All Statuses',
    addByRefLabel: 'Track an existing Complaint ID from this session',
    addByRefPlaceholder: 'Enter Complaint ID (e.g. GRV-...)',
    addByRefBtn: 'Load Complaint',
    addByRefNotFound: 'No complaint found with that ID.',
    addByRefForbidden: 'Access denied: that complaint does not belong to your current citizen session.',
    emptyTitle: 'No matching complaints',
    emptyBody: 'Submit a new complaint or adjust your search and status filter.',
    submitFirstBtn: 'Submit New Complaint',
    table: {
      id: 'Complaint ID',
      title: 'Summary',
      category: 'Category',
      submitted: 'Submitted',
      status: 'Status',
      department: 'Department',
      updated: 'Last Updated',
      action: 'Action',
    },
    viewDetails: 'View Details',
    sessionScopeNotice:
      'Note: Server-side listing of all past citizen complaints requires a dedicated backend endpoint (GET /api/citizen/grievances). Currently this list tracks references from your active session and fetches live details from GET /api/grievances/{id}.',
    loadError: 'Unable to load complaints from the backend.',
    retry: 'Retry',
  },
  detail: {
    backToList: 'Back to My Complaints',
    submittedOn: 'Submitted on',
    assignedDepartment: 'Assigned Department',
    category: 'Category',
    slaDeadline: 'SLA Deadline',
    remainingHours: 'hrs remaining',
    overdueBy: 'Overdue by',
    escalationActive: 'Escalation Active',
    escalationNotice: 'This complaint is nearing or past its SLA deadline and has been flagged for escalation.',
    protectedBadge: 'Identity Protected · Human Review',
    timelineTitle: 'Status Timeline',
    timelineEmpty: 'No status history entries recorded yet.',
    remarksTitle: 'Updates & Remarks',
    summaryTitle: 'Complaint Summary',
    notFoundTitle: 'Complaint Not Found',
    notFoundBody: 'We could not find a complaint with this reference ID.',
    forbiddenTitle: 'ACCESS DENIED',
    forbiddenBody: 'You do not have permission to view this complaint. Citizens can only access their own complaints.',
    verification: {
      title: 'Verify Resolution',
      subtitle: 'An officer marked this complaint as resolved. Please confirm if your issue is truly resolved, or dispute it to request reopening.',
      confirmBtn: 'Confirm Resolution',
      disputeBtn: 'Dispute Resolution',
      disputeReasonLabel: 'Reason for Dispute',
      disputeReasonPlaceholder: 'Explain why the issue is not resolved yet...',
      disputeSubmitBtn: 'Submit Dispute',
      disputeCancelBtn: 'Cancel',
      disputeValidation: 'Please provide a clear reason (at least 10 characters) before disputing.',
      backendUnavailableTitle: 'Backend endpoint required',
      backendUnavailableConfirm:
        'Citizen resolution confirmation is not yet exposed by the backend API (PATCH /api/grievances/{id}/status is restricted to staff roles). No status change was made locally.',
      backendUnavailableDispute:
        'Citizen dispute and automatic reopening require a dedicated backend endpoint (e.g., POST /api/grievances/{id}/dispute). Your reason was validated locally, and server status remains unchanged.',
    },
    aiDetailsToggle: 'Show AI analysis details',
  },
  notifications: {
    pageTitle: 'Notifications',
    pageSubtitle: 'Live status, assignment, clarification, SLA, and escalation updates for your session.',
    emptyTitle: 'No notifications yet',
    emptyBody: 'Updates will appear here once you submit a complaint and actions are recorded.',
    simulatedNote: 'Notifications are stored as simulated in-portal entries. External SMS and email are not enabled.',
    viewComplaint: 'Open Complaint',
    errorLoad: 'Unable to load notifications from the backend.',
    retry: 'Retry',
  },
  help: {
    pageTitle: 'Help & Support',
    pageSubtitle: 'Simple guides explaining how MASTERmind AI handles your complaint from submission to verified resolution.',
    howToSubmitTitle: 'How to Submit a Complaint',
    howToSubmitBody: 'Open "Submit Complaint", describe your issue in English, Hindi, or Marathi (text or voice), answer any follow-up question, review the AI summary, and confirm to receive your Complaint ID.',
    howToTrackTitle: 'How to Track Complaints',
    howToTrackBody: 'Open "My Complaints" and select any complaint to see its department, SLA deadline, and chronological status timeline based strictly on recorded events.',
    statusesTitle: 'Understanding Complaint Statuses',
    disputeTitle: 'How to Dispute a Resolution',
    disputeBody: 'When a complaint is marked Resolved, you can confirm resolution or submit a dispute reason. Live dispute reopening activates as soon as the backend dispute endpoint is connected.',
    escalationTitle: 'How SLA Monitoring & Escalation Work',
    escalationBody: 'Each complaint receives a target SLA deadline from the configured category master. Cases approaching or exceeding their deadline are flagged for proactive escalation.',
    contactTitle: 'Support Contact',
    contactUnconfigured: 'No public contact email or helpline is currently configured.',
    contactConfiguredPrefix: 'Configured contact:',
  },
};

const hiCitizen: CitizenCopy = {
  accessDenied: {
    verifying: 'सत्र सत्यापित हो रहा है...',
    title: 'ACCESS DENIED',
    message: 'आपको इस पृष्ठ तक पहुँचने की अनुमति नहीं है।',
    signedInAs: 'लॉगिन भूमिका',
    returnBtn: 'अधिकृत डैशबोर्ड पर लौटें',
    signOutBtn: 'लॉगआउट',
  },
  nav: {
    portalLabel: 'नागरिक पोर्टल',
    dashboard: 'डैशबोर्ड',
    submitComplaint: 'शिकायत दर्ज करें',
    myComplaints: 'मेरी शिकायतें',
    notifications: 'सूचनाएं',
    help: 'सहायता एवं समर्थन',
    signOut: 'लॉगआउट',
    openMenu: 'नेविगेशन मेनू खोलें',
    closeMenu: 'नेविगेशन मेनू बंद करें',
    publicHome: 'मुख्य वेबसाइट',
    sessionTag: 'नागरिक सत्र',
  },
  dashboard: {
    greeting: 'स्वागत है',
    subtitle: 'अपनी शिकायतों की स्थिति देखें, अपडेट पढ़ें, या नई शिकायत दर्ज करें।',
    primaryCta: 'नई शिकायत दर्ज करें',
    stats: {
      total: 'कुल शिकायतें',
      inProgress: 'प्रगति पर',
      resolved: 'समाधान हो गया',
      needsAttention: 'ध्यान आवश्यक',
    },
    recentTitle: 'हाल की शिकायतें',
    viewAllComplaints: 'सभी शिकायतें देखें',
    emptyRecentTitle: 'इस सत्र में अभी कोई शिकायत नहीं है',
    emptyRecentBody: 'अपनी पहली शिकायत दर्ज करने के लिए सहायक से बातचीत शुरू करें।',
    notificationsTitle: 'महत्वपूर्ण अपडेट',
    viewAllNotifications: 'सभी सूचनाएं',
    emptyNotifications: 'अभी कोई सूचना नहीं है। शिकायत दर्ज होने के बाद अपडेट यहां दिखेंगे।',
    quickHelpTitle: 'मदद चाहिए?',
    quickHelpBody: 'जानें कि स्थिति, सत्यापन, विवाद और एस्केलेशन कैसे काम करते हैं।',
    quickHelpCta: 'सहायता खोलें',
    sessionNote: 'यहां दिखने वाली शिकायतें आपके सक्रिय नागरिक सत्र के लिए सीधे बैकएंड से लोड की जाती हैं।',
    loopTitle: 'समाधान जवाबदेही चक्र',
    loopSteps: ['समझें', 'डुप्लीकेट जांच', 'नीति लागू', 'विभाग रूटिंग', 'SLA निगरानी', 'एस्केलेशन', 'समाधान', 'सत्यापन'],
  },
  chat: {
    pageTitle: 'शिकायत दर्ज करें',
    pageSubtitle: 'अपनी समस्या सरल भाषा में बताएं। पुष्टि से पहले हमारा सहायक आवश्यक स्पष्टीकरण पूछेगा।',
    welcomeMessage:
      'नमस्ते! कृपया अपनी समस्या अंग्रेज़ी, हिन्दी या मराठी में लिखें। यदि संभव हो तो स्थान और समय भी बताएं।',
    inputPlaceholder: 'अपनी शिकायत या उत्तर यहां लिखें...',
    sendBtn: 'भेजें',
    sendingBtn: 'विश्लेषण जारी...',
    voiceBtn: 'वॉइस इनपुट',
    voiceStopBtn: 'रिकॉर्डिंग रोकें',
    voiceHint: 'अंग्रेज़ी, हिन्दी या मराठी में आवाज़ रिकॉर्ड करें या ऑडियो अपलोड करें।',
    voiceUnsupported: 'इस ब्राउज़र में लाइव माइक्रोफ़ोन उपलब्ध नहीं है। आप ऑडियो अपलोड कर सकते हैं या नीचे टाइप करें।',
    voiceAudioUploadLabel: 'ऑडियो अपलोड',
    voiceReady: 'ऑडियो भेजने के लिए तैयार है।',
    attachmentNote: 'दस्तावेज़/छवि अटैचमेंट अभी बैकएंड API में समर्थित नहीं हैं। केवल टेक्स्ट और वॉइस ऑडियो उपलब्ध है।',
    aiDisclaimer: 'AI सुझाव केवल आपकी शिकायत व्यवस्थित करने में मदद करते हैं; ये सत्यापित प्रशासनिक निर्णय नहीं हैं।',
    reviewTitle: 'AI समझ की समीक्षा करें',
    reviewSubtitle: 'अंतिम सबमिशन से पहले नीचे दिए विवरण जांचें और आवश्यकता होने पर सुधारें।',
    fields: {
      summary: 'शिकायत सारांश',
      category: 'सुझाई गई श्रेणी',
      department: 'सुझाया गया विभाग',
      sentiment: 'भावना (Sentiment)',
      sentimentUnavailable: 'बैकएंड API द्वारा प्रदान नहीं किया गया',
      urgency: 'तातडी / प्राथमिकता',
      confidence: 'विश्वास स्कोर',
      locality: 'इलाका / क्षेत्र',
      taluka: 'तालुका / उप-जिला',
      duplicates: 'संभावित डुप्लीकेट',
      noDuplicates: 'ड्राफ्ट चरण में कोई डुप्लीकेट शिकायत नहीं मिली।',
      policyWarning: 'नीति और संवेदनशीलता सूचना',
      humanReviewRequired: 'मानव समीक्षा आवश्यक — AI स्वतः बंद नहीं कर सकता।',
    },
    editHint: 'सबमिट करने से पहले आप विवरण, क्षेत्र और तातडी बदल सकते हैं।',
    confirmCheckbox: 'मैंने विवरण की समीक्षा कर ली है और पुष्टि करता/करती हूँ कि यह सही है।',
    submitFinalBtn: 'पुष्टि करें और सबमिट करें',
    submittingFinalBtn: 'सबमिट हो रहा है...',
    backToChatBtn: 'बातचीत पर लौटें',
    clarificationLabel: 'सहायक का प्रश्न',
    successTitle: 'शिकायत सफलतापूर्वक दर्ज हुई',
    successSubtitle: 'आपकी शिकायत सुरक्षित कर ली गई है। प्रगति देखने के लिए शिकायत आईडी संभाल कर रखें।',
    successIdLabel: 'शिकायत आईडी',
    successSubmittedAt: 'दर्ज समय',
    successSummary: 'सारांश',
    successDepartment: 'आवंटित विभाग',
    successNextStepsTitle: 'अगले चरण',
    successNextStepsBody: 'आपकी शिकायत नीति जांच, विभागीय कार्रवाई, SLA निगरानी और समाधान के बाद आपके सत्यापन से गुजरेगी।',
    successTrackBtn: 'शिकायत ट्रैक करें',
    successDashboardBtn: 'डैशबोर्ड पर जाएं',
    successNewBtn: 'दूसरी शिकायत दर्ज करें',
    validationEmpty: 'कृपया भेजने से पहले अपनी शिकायत लिखें।',
    validationLocation: 'कृपया पुष्टि से पहले इलाका या क्षेत्र दर्ज करें।',
    validationConfirm: 'कृपया सबमिट करने के लिए पुष्टि बॉक्स चुनें।',
    resetChatBtn: 'नई बातचीत शुरू करें',
  },
  complaints: {
    pageTitle: 'मेरी शिकायतें',
    pageSubtitle: 'आपके सक्रिय नागरिक सत्र में दर्ज शिकायतें (बैकएंड से लाइव)।',
    searchPlaceholder: 'आईडी, सारांश या श्रेणी से खोजें...',
    filterAll: 'सभी स्थितियां',
    addByRefLabel: 'इस सत्र की किसी शिकायत आईडी को लोड करें',
    addByRefPlaceholder: 'शिकायत आईडी दर्ज करें (जैसे GRV-...)',
    addByRefBtn: 'शिकायत लोड करें',
    addByRefNotFound: 'इस आईडी से कोई शिकायत नहीं मिली।',
    addByRefForbidden: 'पहुँच अस्वीकृत: यह शिकायत आपके सक्रिय नागरिक सत्र से संबंधित नहीं है।',
    emptyTitle: 'कोई मेल खाने वाली शिकायत नहीं',
    emptyBody: 'नई शिकायत दर्ज करें या खोज व स्थिति फ़िल्टर बदलें।',
    submitFirstBtn: 'नई शिकायत दर्ज करें',
    table: {
      id: 'शिकायत आईडी',
      title: 'सारांश',
      category: 'श्रेणी',
      submitted: 'दर्ज तिथि',
      status: 'स्थिति',
      department: 'विभाग',
      updated: 'अंतिम अपडेट',
      action: 'कार्य',
    },
    viewDetails: 'विवरण देखें',
    sessionScopeNotice:
      'नोट: सभी पुरानी नागरिक शिकायतों की सर्वर सूची के लिए एक समर्पित बैकएंड एंडपॉइंट (GET /api/citizen/grievances) आवश्यक है। वर्तमान में यह सूची आपके सक्रिय सत्र की आईडी का लाइव विवरण लोड करती है।',
    loadError: 'बैकएंड से शिकायतें लोड नहीं हो सकीं।',
    retry: 'पुनः प्रयास करें',
  },
  detail: {
    backToList: 'मेरी शिकायतों पर लौटें',
    submittedOn: 'दर्ज तिथि',
    assignedDepartment: 'आवंटित विभाग',
    category: 'श्रेणी',
    slaDeadline: 'SLA समयसीमा',
    remainingHours: 'घंटे शेष',
    overdueBy: 'समयसीमा से अधिक',
    escalationActive: 'एस्केलेशन सक्रिय',
    escalationNotice: 'यह शिकायत SLA समयसीमा के निकट या उससे अधिक है और एस्केलेशन के लिए चिह्नित है।',
    protectedBadge: 'पहचान संरक्षित · मानव समीक्षा',
    timelineTitle: 'स्थिति समयरेखा',
    timelineEmpty: 'अभी कोई स्थिति इतिहास दर्ज नहीं है।',
    remarksTitle: 'अपडेट और टिप्पणियां',
    summaryTitle: 'शिकायत सारांश',
    notFoundTitle: 'शिकायत नहीं मिली',
    notFoundBody: 'इस संदर्भ आईडी के साथ कोई शिकायत नहीं मिली।',
    forbiddenTitle: 'ACCESS DENIED',
    forbiddenBody: 'आपको इस शिकायत को देखने की अनुमति नहीं है।',
    verification: {
      title: 'समाधान सत्यापित करें',
      subtitle: 'अधिकारी ने इस शिकायत को हल चिह्नित किया है। यदि समस्या हल हो गई हो तो पुष्टि करें, अन्यथा पुनः खोलने के लिए विवाद दर्ज करें।',
      confirmBtn: 'समाधान की पुष्टि करें',
      disputeBtn: 'समाधान पर विवाद करें',
      disputeReasonLabel: 'विवाद का कारण',
      disputeReasonPlaceholder: 'बताएं कि समस्या अभी तक हल क्यों नहीं हुई...',
      disputeSubmitBtn: 'विवाद सबमिट करें',
      disputeCancelBtn: 'रद्द करें',
      disputeValidation: 'कृपया कम से कम 10 अक्षरों में कारण लिखें।',
      backendUnavailableTitle: 'बैकएंड एंडपॉइंट आवश्यक',
      backendUnavailableConfirm:
        'नागरिक समाधान पुष्टि के लिए अभी बैकएंड API उपलब्ध नहीं है। स्थानीय स्थिति में कोई बदलाव नहीं किया गया।',
      backendUnavailableDispute:
        'विवाद और स्वतः पुनः खोलने के लिए समर्पित बैकएंड एंडपॉइंट आवश्यक है। सर्वर स्थिति अपरिवर्तित है।',
    },
    aiDetailsToggle: 'AI विश्लेषण विवरण दिखाएं',
  },
  notifications: {
    pageTitle: 'सूचनाएं',
    pageSubtitle: 'आपके सत्र की शिकायतों के लाइव स्थिति, आवंटन, स्पष्टीकरण और SLA अपडेट।',
    emptyTitle: 'अभी कोई सूचना नहीं है',
    emptyBody: 'शिकायत दर्ज होने और कार्रवाई शुरू होने के बाद अपडेट यहां दिखाई देंगे।',
    simulatedNote: 'सूचनाएं पोर्टल में सिम्युलेटेड प्रविष्टियों के रूप में सहेजी जाती हैं; बाहरी SMS/ईमेल नहीं भेजे जाते।',
    viewComplaint: 'शिकायत खोलें',
    errorLoad: 'सूचनाएं लोड नहीं हो सकीं।',
    retry: 'पुनः प्रयास करें',
  },
  help: {
    pageTitle: 'सहायता एवं समर्थन',
    pageSubtitle: 'जानें कि MASTERmind AI शिकायत दर्ज करने से सत्यापित समाधान तक कैसे काम करता है।',
    howToSubmitTitle: 'शिकायत कैसे दर्ज करें',
    howToSubmitBody: '"शिकायत दर्ज करें" खोलें, अपनी समस्या टेक्स्ट या वॉइस में लिखें, AI सारांश जांचें और पुष्टि करके शिकायत आईडी प्राप्त करें।',
    howToTrackTitle: 'शिकायत कैसे ट्रैक करें',
    howToTrackBody: '"मेरी शिकायतें" खोलें और किसी भी शिकायत पर क्लिक कर वास्तविक स्थिति समयरेखा और SLA देखें।',
    statusesTitle: 'शिकायत स्थितियों का अर्थ',
    disputeTitle: 'समाधान पर विवाद कैसे करें',
    disputeBody: 'जब शिकायत हल चिह्नित हो, तो आप पुष्टि कर सकते हैं या कारण सहित विवाद दर्ज कर सकते हैं।',
    escalationTitle: 'SLA निगरानी और एस्केलेशन',
    escalationBody: 'प्रत्येक शिकायत को श्रेणी मास्टर के अनुसार SLA समयसीमा मिलती है और देरी होने पर उसे एस्केलेट किया जाता है।',
    contactTitle: 'संपर्क जानकारी',
    contactUnconfigured: 'वर्तमान में कोई सार्वजनिक संपर्क ईमेल या हेल्पलाइन कॉन्फ़िगर नहीं है।',
    contactConfiguredPrefix: 'कॉन्फ़िगर संपर्क:',
  },
};

const mrCitizen: CitizenCopy = {
  accessDenied: {
    verifying: 'सत्र तपासले जात आहे...',
    title: 'ACCESS DENIED',
    message: 'तुम्हाला या पृष्ठावर जाण्याची परवानगी नाही.',
    signedInAs: 'लॉगिन भूमिका',
    returnBtn: 'अधिकृत डॅशबोर्डवर परत जा',
    signOutBtn: 'लॉगआउट',
  },
  nav: {
    portalLabel: 'नागरिक पोर्टल',
    dashboard: 'डॅशबोर्ड',
    submitComplaint: 'तक्रार नोंदवा',
    myComplaints: 'माझ्या तक्रारी',
    notifications: 'सूचना',
    help: 'मदत आणि सहाय्य',
    signOut: 'लॉगआउट',
    openMenu: 'नेव्हिगेशन मेनू उघडा',
    closeMenu: 'नेव्हिगेशन मेनू बंद करा',
    publicHome: 'मुख्य वेबसाइट',
    sessionTag: 'नागरिक सत्र',
  },
  dashboard: {
    greeting: 'स्वागत आहे',
    subtitle: 'तुमच्या तक्रारींची स्थिती पहा, अपडेट वाचा किंवा नवीन तक्रार नोंदवा.',
    primaryCta: 'नवीन तक्रार नोंदवा',
    stats: {
      total: 'एकूण तक्रारी',
      inProgress: 'प्रगतीपथावर',
      resolved: 'निवारण झाले',
      needsAttention: 'लक्ष आवश्यक',
    },
    recentTitle: 'अलीकडील तक्रारी',
    viewAllComplaints: 'सर्व तक्रारी पहा',
    emptyRecentTitle: 'या सत्रात अद्याप कोणतीही तक्रार नाही',
    emptyRecentBody: 'तुमची पहिली तक्रार नोंदवण्यासाठी सहाय्यकाशी संवाद सुरू करा.',
    notificationsTitle: 'महत्त्वाचे अपडेट',
    viewAllNotifications: 'सर्व सूचना',
    emptyNotifications: 'अद्याप कोणतीही सूचना नाही. तक्रार नोंदवल्यावर अपडेट येथे दिसतील.',
    quickHelpTitle: 'मदत हवी आहे का?',
    quickHelpBody: 'स्थिती, पडताळणी, आक्षेप आणि एस्केलेशन कसे कार्य करते ते पहा.',
    quickHelpCta: 'मदत उघडा',
    sessionNote: 'येथे दिसणाऱ्या तक्रारी तुमच्या सक्रिय नागरिक सत्रासाठी थेट बॅकएंडमधून लोड केल्या जातात.',
    loopTitle: 'निवारण जबाबदारी चक्र',
    loopSteps: ['समजा', 'डुप्लीकेट तपासणी', 'धोरण लागू', 'विभाग रूटिंग', 'SLA देखरेख', 'एस्केलेशन', 'निवारण', 'पडताळणी'],
  },
  chat: {
    pageTitle: 'तक्रार नोंदवा',
    pageSubtitle: 'तुमची समस्या सोप्या भाषेत सांगा. पुष्टीपूर्वी सहाय्यक आवश्यक स्पष्टीकरण विचारेल.',
    welcomeMessage:
      'नमस्कार! कृपया तुमची समस्या इंग्रजी, हिन्दी किंवा मराठीत लिहा. शक्य असल्यास ठिकाण आणि वेळ नमूद करा.',
    inputPlaceholder: 'तुमची तक्रार किंवा उत्तर येथे लिहा...',
    sendBtn: 'पाठवा',
    sendingBtn: 'विश्लेषण सुरू...',
    voiceBtn: 'व्हॉइस इनपुट',
    voiceStopBtn: 'रेकॉर्डिंग थांबवा',
    voiceHint: 'इंग्रजी, हिन्दी किंवा मराठीत आवाज रेकॉर्ड करा किंवा ऑडिओ अपलोड करा.',
    voiceUnsupported: 'या ब्राउझरमध्ये थेट मायक्रोफोन उपलब्ध नाही. तुम्ही ऑडिओ अपलोड करू शकता किंवा खाली टाइप करा.',
    voiceAudioUploadLabel: 'ऑडिओ अपलोड',
    voiceReady: 'ऑडिओ पाठवण्यासाठी तयार आहे.',
    attachmentNote: 'कागदपत्रे/फोटो जोडणे अद्याप बॅकएंड API मध्ये उपलब्ध नाही. सध्या मजकूर व ऑडिओ समर्थित आहे.',
    aiDisclaimer: 'AI सूचना केवळ तक्रार सुटसुटीत करण्यासाठी आहेत; ते अधिकृत प्रशासकीय निर्णय नाहीत.',
    reviewTitle: 'AI समजुतीची पडताळणी करा',
    reviewSubtitle: 'अंतिम सबमिशनपूर्वी खालील तपशील तपासा आणि गरज असल्यास बदला.',
    fields: {
      summary: 'तक्रार सारांश',
      category: 'सुचवलेली श्रेणी',
      department: 'सुचवलेला विभाग',
      sentiment: 'भावना (Sentiment)',
      sentimentUnavailable: 'बॅकएंड API कडून उपलब्ध नाही',
      urgency: 'तातडी',
      confidence: 'विश्वास स्कोर',
      locality: 'परिसर / क्षेत्र',
      taluka: 'तालुका',
      duplicates: 'संभाव्य डुप्लीकेट',
      noDuplicates: 'मसुदा टप्प्यावर कोणतीही डुप्लीकेट तक्रार आढळली नाही.',
      policyWarning: 'धोरण आणि संवेदनशीलता सूचना',
      humanReviewRequired: 'मानवी पुनरावलोकन आवश्यक — AI स्वतः बंद करू शकत नाही.',
    },
    editHint: 'सादर करण्यापूर्वी तुम्ही वर्णन, परिसर आणि तातडी बदलू शकता.',
    confirmCheckbox: 'मी तपशील तपासला आहे आणि तो अचूक असल्याची पुष्टी करतो/करते.',
    submitFinalBtn: 'पुष्टी करून तक्रार नोंदवा',
    submittingFinalBtn: 'सादर होत आहे...',
    backToChatBtn: 'संवादावर परत जा',
    clarificationLabel: 'सहाय्यकाचा प्रश्न',
    successTitle: 'तक्रार यशस्वीरित्या नोंदवली',
    successSubtitle: 'तुमची तक्रार जतन केली आहे. प्रगती पाहण्यासाठी तक्रार क्रमांक जपून ठेवा.',
    successIdLabel: 'तक्रार क्रमांक',
    successSubmittedAt: 'नोंदणी वेळ',
    successSummary: 'सारांश',
    successDepartment: 'नेमलेला विभाग',
    successNextStepsTitle: 'पुढील टप्पे',
    successNextStepsBody: 'तुमची तक्रार धोरण तपासणी, विभागीय कार्यवाही, SLA देखरेख आणि तुमच्या पडताळणीतून जाईल.',
    successTrackBtn: 'तक्रार स्थिती पहा',
    successDashboardBtn: 'डॅशबोर्डवर जा',
    successNewBtn: 'दुसरी तक्रार नोंदवा',
    validationEmpty: 'कृपया पाठवण्यापूर्वी तक्रार लिहा.',
    validationLocation: 'कृपया पुष्टीपूर्वी परिसर किंवा क्षेत्र लिहा.',
    validationConfirm: 'कृपया सादर करण्यासाठी पुष्टी बॉक्स निवडा.',
    resetChatBtn: 'नवीन संवाद सुरू करा',
  },
  complaints: {
    pageTitle: 'माझ्या तक्रारी',
    pageSubtitle: 'तुमच्या सक्रिय नागरिक सत्रात नोंदवलेल्या तक्रारी (थेट बॅकएंडमधून).',
    searchPlaceholder: 'क्रमांक, सारांश किंवा श्रेणीने शोधा...',
    filterAll: 'सर्व स्थिती',
    addByRefLabel: 'या सत्रातील तक्रार क्रमांक लोड करा',
    addByRefPlaceholder: 'तक्रार क्रमांक टाका (उदा. GRV-...)',
    addByRefBtn: 'तक्रार लोड करा',
    addByRefNotFound: 'या क्रमांकाची कोणतीही तक्रार आढळली नाही.',
    addByRefForbidden: 'प्रवेश नाकारला: ही तक्रार तुमच्या सध्याच्या नागरिक सत्राची नाही.',
    emptyTitle: 'जुळणारी तक्रार नाही',
    emptyBody: 'नवीन तक्रार नोंदवा किंवा शोध व फिल्टर बदला.',
    submitFirstBtn: 'नवीन तक्रार नोंदवा',
    table: {
      id: 'तक्रार क्रमांक',
      title: 'सारांश',
      category: 'श्रेणी',
      submitted: 'नोंदणी दिनांक',
      status: 'स्थिती',
      department: 'विभाग',
      updated: 'अद्यतन दिनांक',
      action: 'कृती',
    },
    viewDetails: 'तपशील पहा',
    sessionScopeNotice:
      'टीप: सर्व जुन्या नागरिक तक्रारींची सर्व्हर यादी मिळवण्यासाठी स्वतंत्र बॅकएंड एंडपॉइंट (GET /api/citizen/grievances) आवश्यक आहे. सध्या ही यादी सक्रिय सत्रातील क्रमांकांचे थेट तपशील लोड करते.',
    loadError: 'बॅकएंडमधून तक्रारी लोड झाल्या नाहीत.',
    retry: 'पुन्हा प्रयत्न करा',
  },
  detail: {
    backToList: 'माझ्या तक्रारींवर परत जा',
    submittedOn: 'नोंदणी दिनांक',
    assignedDepartment: 'नेमलेला विभाग',
    category: 'श्रेणी',
    slaDeadline: 'SLA कालमर्यादा',
    remainingHours: 'तास शिल्लक',
    overdueBy: 'कालमर्यादेपेक्षा जास्त',
    escalationActive: 'एस्केलेशन सक्रिय',
    escalationNotice: 'ही तक्रार SLA कालमर्यादेजवळ किंवा त्यापुढे गेली आहे व एस्केलेशनसाठी चिन्हांकित आहे.',
    protectedBadge: 'ओळख संरक्षित · मानवी पुनरावलोकन',
    timelineTitle: 'स्थिती वेळरेषा',
    timelineEmpty: 'अद्याप कोणत्याही स्थिती नोंदी नाहीत.',
    remarksTitle: 'अपडेट आणि टिप्पण्या',
    summaryTitle: 'तक्रार सारांश',
    notFoundTitle: 'तक्रार आढळली नाही',
    notFoundBody: 'या संदर्भ क्रमांकासह कोणतीही तक्रार आढळली नाही.',
    forbiddenTitle: 'ACCESS DENIED',
    forbiddenBody: 'तुम्हाला ही तक्रार पाहण्याची परवानगी नाही.',
    verification: {
      title: 'निवारण पडताळणी',
      subtitle: 'अधिकाऱ्याने ही तक्रार पूर्ण म्हणून चिन्हांकित केली आहे. समस्या सुटली असल्यास पुष्टी करा किंवा पुन्हा उघडण्यासाठी आक्षेप नोंदवा.',
      confirmBtn: 'निवारणाची पुष्टी करा',
      disputeBtn: 'निवारणावर आक्षेप नोंदवा',
      disputeReasonLabel: 'आक्षेपाचे कारण',
      disputeReasonPlaceholder: 'समस्या अद्याप का सुटली नाही ते लिहा...',
      disputeSubmitBtn: 'आक्षेप सादर करा',
      disputeCancelBtn: 'रद्द करा',
      disputeValidation: 'कृपया किमान १० अक्षरांत कारण लिहा.',
      backendUnavailableTitle: 'बॅकएंड एंडपॉइंट आवश्यक',
      backendUnavailableConfirm:
        'नागरिक निवारण पुष्टीसाठी अद्याप बॅकएंड API उपलब्ध नाही. स्थानिक स्थितीत कोणताही बदल केला नाही.',
      backendUnavailableDispute:
        'आक्षेप व स्वतः पुन्हा उघडण्यासाठी स्वतंत्र बॅकएंड एंडपॉइंट आवश्यक आहे. सर्व्हरवरील स्थिती कायम आहे.',
    },
    aiDetailsToggle: 'AI विश्लेषण तपशील दाखवा',
  },
  notifications: {
    pageTitle: 'सूचना',
    pageSubtitle: 'तुमच्या सत्रातील तक्रारींचे थेट स्थिती, नेमणूक आणि SLA अपडेट.',
    emptyTitle: 'अद्याप कोणतीही सूचना नाही',
    emptyBody: 'तक्रार नोंदवल्यानंतर अपडेट येथे दिसतील.',
    simulatedNote: 'सूचना पोर्टलमध्ये सिम्युलेटेड नोंदी म्हणून जतन केल्या जातात; बाहेरील SMS किंवा ईमेल पाठवले जात नाहीत.',
    viewComplaint: 'तक्रार उघडा',
    errorLoad: 'सूचना लोड झाल्या नाहीत.',
    retry: 'पुन्हा प्रयत्न करा',
  },
  help: {
    pageTitle: 'मदत आणि सहाय्य',
    pageSubtitle: 'MASTERmind AI तक्रारीपासून सत्यापित निवारणापर्यंत कसे कार्य करते ते पहा.',
    howToSubmitTitle: 'तक्रार कशी नोंदवावी',
    howToSubmitBody: '"तक्रार नोंदवा" उघडा, तुमची समस्या मजकूर किंवा व्हॉइसमध्ये लिहा, AI सारांश तपासा आणि पुष्टी करून तक्रार क्रमांक मिळवा.',
    howToTrackTitle: 'तक्रार कशी पहावी',
    howToTrackBody: '"माझ्या तक्रारी" उघडा आणि कोणत्याही तक्रारीवर क्लिक करून प्रत्यक्ष स्थिती वेळरेषा आणि SLA पहा.',
    statusesTitle: 'तक्रार स्थितींचा अर्थ',
    disputeTitle: 'निवारणावर आक्षेप कसा घ्यावा',
    disputeBody: 'तक्रार पूर्ण म्हणून चिन्हांकित झाल्यावर तुम्ही पुष्टी करू शकता किंवा कारणासह आक्षेप नोंदवू शकता.',
    escalationTitle: 'SLA देखरेख आणि एस्केलेशन',
    escalationBody: 'प्रत्येक तक्रारीला श्रेणी मास्टरनुसार SLA कालमर्यादा दिली जाते आणि विलंब झाल्यास ती एस्केलेट केली जाते.',
    contactTitle: 'संपर्क माहिती',
    contactUnconfigured: 'सध्या कोणताही सार्वजनिक संपर्क ईमेल किंवा हेल्पलाइन कॉन्फिगर केलेली नाही.',
    contactConfiguredPrefix: 'कॉन्फिगर संपर्क:',
  },
};

export const CITIZEN_COPY: Record<SupportedLanguage, CitizenCopy> = {
  en: enCitizen,
  hi: hiCitizen,
  mr: mrCitizen,
};
