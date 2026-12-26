export interface GrievanceHelpStageCard {
  id: string;
  title: string;
  description: string;
  badge?: string;
}

export interface GrievanceHelpDictionary {
  pageTitle: string;
  pageSubtitle: string;
  backToHome: string;
  startSubmissionCta: string;
  startSubmissionNote: string;
  citizenHelpLink: string;
  trackLink: string;
  accuracyBanner: string;
  beforeHeading: string;
  beforeSubtitle: string;
  beforeItems: GrievanceHelpStageCard[];
  stepsHeading: string;
  stepsSubtitle: string;
  steps: GrievanceHelpStageCard[];
  processingHeading: string;
  processingSubtitle: string;
  processingItems: GrievanceHelpStageCard[];
  afterHeading: string;
  afterSubtitle: string;
  afterItems: GrievanceHelpStageCard[];
  mistakesHeading: string;
  mistakesSubtitle: string;
  mistakes: GrievanceHelpStageCard[];
  bottomCtaHeading: string;
  bottomCtaBody: string;
}

export const grievanceHelpEn: GrievanceHelpDictionary = {
  pageTitle: 'Grievance Submission Help & Guide',
  pageSubtitle:
    'Everything you need to know before filing a civic grievance on MASTERmind AI — in plain, practical steps.',
  backToHome: 'Back to Sign-In',
  startSubmissionCta: 'Start Grievance Submission',
  startSubmissionNote:
    'Note: If you have not started a session yet, click "Continue as Citizen" on the Sign-In page first, then open Grievance Registration.',
  citizenHelpLink: 'Citizen Assistance & FAQs',
  trackLink: 'Track Existing Grievance',
  accuracyBanner:
    'Honest Platform Scope: Evidence file uploads, citizen appeal forms, and external SMS/WhatsApp alerts are not active on this prototype. In-portal alerts use a [SIMULATED] notification channel.',
  beforeHeading: 'A. Before Submitting a Grievance',
  beforeSubtitle:
    'Keep these basic details ready so your grievance draft is clear and accurate (no document uploads are required):',
  beforeItems: [
    {
      id: 'prep-description',
      title: 'Clear Description of the Issue',
      description:
        'Describe what is wrong (for example, broken water pipeline, overflowing drain, or street light outage) and how it affects residents.',
    },
    {
      id: 'prep-location',
      title: 'Nanded Locality & Taluka',
      description:
        'Provide the Nanded taluka and specific locality or neighbourhood (locality is required before confirmation). A nearby landmark is optional.',
    },
    {
      id: 'prep-department',
      title: 'Department or Service (If Known)',
      description:
        'Mention the service involved (water supply, roads, sanitation, electricity) if you know it; otherwise MASTERmind AI identifies the relevant department.',
    },
    {
      id: 'prep-date',
      title: 'Approximate Date or Duration',
      description:
        'Note roughly when the issue began or how many days it has continued so officers can understand urgency.',
    },
    {
      id: 'prep-text-details',
      title: 'Important Details Written in Text',
      description:
        'Because image and PDF upload storage is not enabled on the backend yet, write key dates, pole numbers, or complaint details directly in text.',
    },
  ],
  stepsHeading: 'B. Step-by-Step Submission Process',
  stepsSubtitle: 'This 9-step journey matches how the live submission workflow operates:',
  steps: [
    {
      id: 'step-1',
      title: '1. Start a Citizen Session',
      description:
        'On the Sign-In page, click "Continue as Citizen" for an instant session (or log in with a verified citizen account).',
    },
    {
      id: 'step-2',
      title: '2. Open Grievance Submission',
      description:
        'Navigate to Citizen Portal → Register Grievance to begin.',
    },
    {
      id: 'step-3',
      title: '3. Choose Text or Voice Input',
      description:
        'Switch between Text mode and Voice Capture mode depending on whether you prefer typing or speaking.',
    },
    {
      id: 'step-4',
      title: '4. Describe the Issue in Simple Language',
      description:
        'Write or speak naturally in Marathi, Hindi, English, or code-mixed sentences—no formal legal wording needed.',
    },
    {
      id: 'step-5',
      title: '5. Language Support & Clarification',
      description:
        'Your original Marathi, Hindi, or English words are preserved cleanly, and AI may ask a short follow-up question if essential fields are missing.',
    },
    {
      id: 'step-6',
      title: '6. Review & Edit Generated Details',
      description:
        'Inspect the extracted description, suggested category, Nanded taluka, locality, optional landmark, and urgency level, and edit anything inaccurate.',
    },
    {
      id: 'step-7',
      title: '7. Confirm & Submit Explicitly',
      description:
        'Tick the explicit citizen confirmation checkbox and submit. Nothing enters the official queue until you confirm.',
    },
    {
      id: 'step-8',
      title: '8. Receive Your Grievance Reference ID',
      description:
        'Write down or save the unique GRV reference number shown on your confirmation receipt.',
    },
    {
      id: 'step-9',
      title: '9. Track Your Grievance',
      description:
        'Open Track Grievance anytime using your GRV reference ID to view progress, explanations, and timelines.',
    },
  ],
  processingHeading: 'C. How MASTERmind AI Processes Your Grievance',
  processingSubtitle:
    'Specialised backend steps coordinate behind the scenes without ever auto-closing sensitive cases:',
  processingItems: [
    {
      id: 'proc-lang',
      title: 'Language Understanding',
      badge: 'Implemented',
      description:
        'Detects Marathi, Hindi, English, or mixed phrasing while preserving your original complaint verbatim.',
    },
    {
      id: 'proc-extract',
      title: 'Information Extraction',
      badge: 'Implemented',
      description:
        'Extracts description, issue type, location, and urgency into structured fields without inventing missing facts.',
    },
    {
      id: 'proc-classify',
      title: 'Grievance Classification',
      badge: 'Implemented',
      description:
        'Matches the complaint against the 30 official Category Master records stored in PostgreSQL.',
    },
    {
      id: 'proc-dept',
      title: 'Department Assignment',
      badge: 'Implemented',
      description:
        'Routes eligible complaints to the responsible Nanded department among 20 configured departments.',
    },
    {
      id: 'proc-policy',
      title: 'Policy Validation Gate',
      badge: 'Implemented',
      description:
        'Checks confidence scores, sensitivity flags, and identity-hiding rules deterministically before allowing routine triage.',
    },
    {
      id: 'proc-dup',
      title: 'Duplicate Detection & Incident Grouping',
      badge: 'Implemented',
      description:
        'Links semantically and geographically similar complaints to a shared Incident Group while keeping every citizen’s own GRV ID separate.',
    },
    {
      id: 'proc-human',
      title: 'Human Review for Sensitive Cases',
      badge: 'Implemented',
      description:
        'Sensitive, identity-hiding, and low-confidence complaints are locked for mandatory authorized Human Reviewer or Supervisor approval—AI cannot close them.',
    },
    {
      id: 'proc-sla',
      title: 'SLA Monitoring & Escalation Alerts',
      badge: 'Synthetic ML · [SIMULATED] Alerts',
      description:
        'Monitors deadline countdowns using Category Master SLA days and a scikit-learn risk model trained on 800 synthetic historical records; alerts stay in the portal [SIMULATED] sink.',
    },
  ],
  afterHeading: 'D. After Submission',
  afterSubtitle: 'What happens once your confirmed complaint enters the redressal workflow:',
  afterItems: [
    {
      id: 'after-ref',
      title: 'Identifying Your GRV Reference Number',
      description:
        'Your confirmation receipt displays a unique ID starting with GRV-. It is also listed in your current Citizen Session’s Grievance History.',
    },
    {
      id: 'after-status',
      title: 'Tracking Grievance Status',
      description:
        'Track Grievance shows live database status transitions (Submitted, Triaged, Assigned, In Progress, Waiting for Citizen, Human Review, Resolved, Closed) along with plain-language AI reasons.',
    },
    {
      id: 'after-dept',
      title: 'What Department Assignment Means',
      description:
        'Authorized officers in that assigned Nanded department can view the case (masked if identity-hiding) and record official investigation remarks and status updates.',
    },
    {
      id: 'after-hr',
      title: 'When Human Review Is Required',
      description:
        'If flagged sensitive or uncertain, ordinary officers and AI cannot resolve or close it until an authorized Human Reviewer inspects the record and approves action.',
    },
    {
      id: 'after-sla',
      title: 'What an SLA Deadline Means',
      description:
        'An SLA deadline indicates the target turnaround window from Category Master rules so delays become visible to supervisors; it is an operational target, not a legally guaranteed timeline.',
    },
    {
      id: 'after-unresolved',
      title: 'If a Grievance Remains Unresolved',
      description:
        'Check Track Grievance regularly for clarification requests (`WAITING_FOR_CITIZEN`) or department remarks. Automated formal online appeal forms and live helpline call centres are not yet implemented.',
    },
  ],
  mistakesHeading: 'E. Common Submission Mistakes to Avoid',
  mistakesSubtitle: 'Avoid these common pitfalls so your grievance is processed accurately on the first try:',
  mistakes: [
    {
      id: 'mis-vague',
      title: 'Submitting Vague Descriptions',
      description:
        'Avoid short one-line messages like "bad road" without explaining where, what happened, or how urgent it is.',
    },
    {
      id: 'mis-location',
      title: 'Leaving Out or Guessing Location',
      description:
        'Incorrect taluka or missing locality delays departmental routing—always verify the locality field during review.',
    },
    {
      id: 'mis-repeat',
      title: 'Filing the Same Complaint Repeatedly',
      description:
        'Repeated duplicate submissions do not speed up review; check your existing GRV ID in Track Grievance instead.',
    },
    {
      id: 'mis-review',
      title: 'Skipping Review Before Confirming',
      description:
        'Always inspect AI-extracted text, category, and location on the Review step and edit any mistakes before ticking Confirm.',
    },
    {
      id: 'mis-pii',
      title: 'Including Unnecessary Sensitive Details',
      description:
        'Do not share Aadhaar numbers, bank details, or unrelated third-party phone numbers unless essential to describing the civic issue.',
    },
    {
      id: 'mis-close',
      title: 'Closing the Tab Before Getting Your GRV ID',
      description:
        'Wait for the confirmation receipt screen and record your GRV reference number before closing your browser tab.',
    },
  ],
  bottomCtaHeading: 'Ready to Submit or Need More Answers?',
  bottomCtaBody:
    'Proceed to submit a grievance through the guided intake workflow, track an existing GRV ID, or browse full FAQs.',
};
