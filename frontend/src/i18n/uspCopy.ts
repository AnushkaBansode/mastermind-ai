import type { SupportedLanguage } from '../types/grievance';

export interface UspCopy {
  location: {
    districtLabel: string;
    districtValue: string;
    wardLabel: string;
    wardPlaceholder: string;
    verifyBtn: string;
    verifyingBtn: string;
    validMessage: string;
    outsideMessage: string;
    ambiguousMessage: string;
    unverifiedMessage: string;
    poorAccuracyMessage: string;
    boundaryUncertainMessage: string;
    accuracyPrefix: string;
    boundaryDistPrefix: string;
    chooseCandidateTitle: string;
    insideTag: string;
    outsideTag: string;
    manualHint: string;
    tapMapHint: string;
    backendPendingNote: string;
    attribution: string;
    requiredToContinue: string;
    gpsDenied: string;
  };
  voice: {
    liveDictateStart: string;
    liveDictateStop: string;
    listeningNow: string;
    unsupported: string;
    permissionDenied: string;
    noSpeech: string;
    networkError: string;
    languageHintPrefix: string;
    editTip: string;
    langNames: Record<SupportedLanguage, string>;
  };
  tracking: {
    plainStages: {
      DRAFT: { title: string; meaning: string };
      SUBMITTED: { title: string; meaning: string };
      TRIAGED: { title: string; meaning: string };
      ASSIGNED: { title: string; meaning: string };
      IN_PROGRESS: { title: string; meaning: string };
      WAITING_FOR_CITIZEN: { title: string; meaning: string };
      HUMAN_REVIEW: { title: string; meaning: string };
      RESOLVED: { title: string; meaning: string };
      CLOSED: { title: string; meaning: string };
    };
    actionRequiredLabel: string;
    actionWaitingCitizen: string;
    actionVerifyResolution: string;
    noUpdateYet: string;
    backendEventLabel: string;
  };
}

const en: UspCopy = {
  location: {
    districtLabel: 'District (verified jurisdiction)',
    districtValue: 'Nanded, Maharashtra',
    wardLabel: 'Ward (where applicable)',
    wardPlaceholder: 'Enter ward number if in urban area',
    verifyBtn: 'Verify Entered Location',
    verifyingBtn: 'Checking boundary...',
    validMessage: 'Location verified — within Nanded district.',
    outsideMessage: 'Please select a location within Nanded district to submit your complaint.',
    ambiguousMessage:
      'Multiple places matched your entry. Please choose the exact place below or place a pin on the map.',
    unverifiedMessage:
      'We could not verify this location within Nanded district. Please refine the name or place a pin on the map.',
    poorAccuracyMessage:
      'GPS accuracy is too low to verify whether this spot is inside Nanded district. Please move the pin or enter a verified locality.',
    boundaryUncertainMessage:
      'This location is very close to the Nanded district border. Please zoom in and adjust the pin precisely to confirm.',
    accuracyPrefix: 'GPS accuracy:',
    boundaryDistPrefix: 'Distance to border:',
    chooseCandidateTitle: 'Matching places found — select one:',
    insideTag: 'Within Nanded',
    outsideTag: 'Outside Nanded',
    manualHint:
      'Enter your locality, village, or taluka and click "Verify Entered Location", or place a pin on the map below.',
    tapMapHint: 'Tap anywhere on the map or drag the pin. Only points inside the teal Nanded boundary are accepted.',
    backendPendingNote:
      'Note: Frontend validates against the official OpenStreetMap Nanded boundary polygon (Relation 1991143). Independent backend boundary validation is pending backend integration.',
    attribution: 'Boundary: © OpenStreetMap contributors (Relation 1991143, ODbL 1.0)',
    requiredToContinue:
      'Please verify a location inside Nanded district before continuing.',
    gpsDenied:
      'Location permission was denied. You can still type your locality manually or place a pin on the map.',
  },
  voice: {
    liveDictateStart: 'Speak to Type',
    liveDictateStop: 'Stop Listening',
    listeningNow: 'Listening… speak clearly into your microphone.',
    unsupported:
      'Live speech-to-text is not supported in this browser. You can record audio, upload a clip, or type normally.',
    permissionDenied:
      'Microphone access was denied. Please allow microphone permission in browser settings, or type your complaint below.',
    noSpeech: 'No speech was heard. Please try speaking again or type your complaint below.',
    networkError: 'Speech recognition encountered a network error. Please try again or type below.',
    languageHintPrefix: 'Speech language:',
    editTip: 'You can review and edit the transcribed text below before moving ahead.',
    langNames: {
      en: 'English (India)',
      mr: 'Marathi (India)',
      hi: 'Hindi (India)',
    },
  },
  tracking: {
    plainStages: {
      DRAFT: {
        title: 'Complaint Draft',
        meaning: 'Waiting for your review and confirmation before it is submitted.',
      },
      SUBMITTED: {
        title: 'Complaint Received',
        meaning: 'Your complaint has been recorded safely with a unique reference number.',
      },
      TRIAGED: {
        title: 'Under Review',
        meaning: 'Details were reviewed to route your complaint to the right team.',
      },
      ASSIGNED: {
        title: 'Assigned to Department',
        meaning: 'Your complaint has been sent to the responsible department for action.',
      },
      IN_PROGRESS: {
        title: 'Work in Progress',
        meaning: 'The concerned department has started working on your issue.',
      },
      WAITING_FOR_CITIZEN: {
        title: 'Citizen Confirmation Required',
        meaning: 'Additional details or a response from you are needed to move forward.',
      },
      HUMAN_REVIEW: {
        title: 'Under Human Review',
        meaning: 'A human reviewer is carefully examining this protected or sensitive case.',
      },
      RESOLVED: {
        title: 'Resolution Submitted',
        meaning: 'An update marked this complaint resolved. Please confirm if the issue is solved.',
      },
      CLOSED: {
        title: 'Complaint Closed',
        meaning: 'This complaint record is closed.',
      },
    },
    actionRequiredLabel: 'Action required from you',
    actionWaitingCitizen: 'Please review the update note and respond if additional information is requested.',
    actionVerifyResolution: 'Please confirm in Feedback & Appeals whether your problem has truly been solved.',
    noUpdateYet: 'No recorded progress update is available from the backend yet. Please check back later.',
    backendEventLabel: 'Recorded update',
  },
};

const mr: UspCopy = {
  location: {
    districtLabel: 'जिल्हा (सत्यापित कार्यक्षेत्र)',
    districtValue: 'नांदेड, महाराष्ट्र',
    wardLabel: 'वॉर्ड (लागू असल्यास)',
    wardPlaceholder: 'शहरी भागासाठी वॉर्ड क्रमांक लिहा',
    verifyBtn: 'नोंदवलेले ठिकाण तपासा',
    verifyingBtn: 'सीमा तपासत आहे...',
    validMessage: 'ठिकाण सत्यापित झाले — नांदेड जिल्ह्यामध्ये आहे.',
    outsideMessage: 'कृपया तक्रार नोंदवण्यासाठी नांदेड जिल्ह्यातील ठिकाण निवडा.',
    ambiguousMessage:
      'अनेक ठिकाणे जुळली आहेत. कृपया खालीलपैकी अचूक ठिकाण निवडा किंवा नकाशावर पिन ठेवा.',
    unverifiedMessage:
      'हे ठिकाण नांदेड जिल्ह्यात असल्याचे तपासता आले नाही. कृपया नाव सुधारा किंवा नकाशावर पिन ठेवा.',
    poorAccuracyMessage:
      'GPS अचूकता खूप कमी आहे. कृपया नकाशावर पिन अचूक ठेवा किंवा परिसर हाताने पडताळा.',
    boundaryUncertainMessage:
      'हे ठिकाण नांदेड जिल्ह्याच्या सीमेजवळ आहे. कृपया नकाशा झूम करून पिन अचूक ठेवा.',
    accuracyPrefix: 'GPS अचूकता:',
    boundaryDistPrefix: 'सीमेपासून अंतर:',
    chooseCandidateTitle: 'जुळणारी ठिकाणे — एक निवडा:',
    insideTag: 'नांदेडमध्ये',
    outsideTag: 'नांदेडबाहेर',
    manualHint:
      'परिसर, गाव किंवा तालुका लिहून "नोंदवलेले ठिकाण तपासा" दाबा किंवा खालील नकाशावर पिन ठेवा.',
    tapMapHint: 'नकाशावर कुठेही क्लिक करा किंवा पिन हलवा. फक्त नांदेडच्या सीमेमधील ठिकाणे स्वीकारली जातात.',
    backendPendingNote:
      'टीप: फ्रंटएंड OpenStreetMap च्या अधिकृत नांदेड सीमेवर (Relation 1991143) तपासणी करते. बॅकएंडवरील स्वतंत्र तपासणी प्रगतीपथावर आहे.',
    attribution: 'सीमा: © OpenStreetMap contributors (Relation 1991143, ODbL 1.0)',
    requiredToContinue:
      'पुढे जाण्यासाठी कृपया नांदेड जिल्ह्यातील सत्यापित ठिकाण निवडा.',
    gpsDenied:
      'स्थान परवानगी नाकारली गेली. तुम्ही तुमचे ठिकाण हाताने लिहू शकता किंवा नकाशावर पिन ठेवू शकता.',
  },
  voice: {
    liveDictateStart: 'बोलून लिहा',
    liveDictateStop: 'ऐकणे थांबवा',
    listeningNow: 'ऐकत आहे… कृपया स्पष्टपणे बोला.',
    unsupported:
      'या ब्राउझरमध्ये थेट बोलून मजकूर तयार करण्याची सुविधा उपलब्ध नाही. तुम्ही ऑडिओ रेकॉर्ड/अपलोड करू शकता किंवा टाइप करा.',
    permissionDenied:
      'मायक्रोफोन परवानगी नाकारली आहे. ब्राउझर सेटिंगमध्ये परवानगी द्या किंवा खाली टाइप करा.',
    noSpeech: 'कोणताही आवाज ऐकू आला नाही. पुन्हा प्रयत्न करा किंवा खाली टाइप करा.',
    networkError: 'नेटवर्क त्रुटी आली. कृपया पुन्हा प्रयत्न करा किंवा खाली टाइप करा.',
    languageHintPrefix: 'भाषेची निवड:',
    editTip: 'पुढे जाण्यापूर्वी तुम्ही तयार झालेला मजकूर तपासू आणि दुरुस्त करू शकता.',
    langNames: {
      en: 'इंग्रजी (भारत)',
      mr: 'मराठी (भारत)',
      hi: 'हिन्दी (भारत)',
    },
  },
  tracking: {
    plainStages: {
      DRAFT: { title: 'मसुदा', meaning: 'सादर करण्यापूर्वी तुमच्या पडताळणीची प्रतीक्षा.' },
      SUBMITTED: { title: 'तक्रार प्राप्त झाली', meaning: 'तुमची तक्रार सुरक्षितपणे संदर्भ क्रमांकासह नोंदवली गेली.' },
      TRIAGED: { title: 'पुनरावलोकनाखाली', meaning: 'योग्य विभागाकडे पाठवण्यासाठी तपशील तपासले गेले.' },
      ASSIGNED: { title: 'विभागाकडे सोपवली', meaning: 'कार्यवाहीसाठी संबंधित विभागाकडे तक्रार पाठवली गेली.' },
      IN_PROGRESS: { title: 'काम प्रगतीपथावर', meaning: 'संबंधित विभागाने समस्येवर काम सुरू केले आहे.' },
      WAITING_FOR_CITIZEN: { title: 'नागरिकांची पुष्टी आवश्यक', meaning: 'पुढे जाण्यासाठी तुमच्याकडून अधिक माहिती किंवा प्रतिसाद हवा आहे.' },
      HUMAN_REVIEW: { title: 'मानवी पुनरावलोकनाखाली', meaning: 'हे संरक्षित प्रकरण मानवी समीक्षकाकडून काळजीपूर्वक तपासले जात आहे.' },
      RESOLVED: { title: 'निवारण सादर झाले', meaning: 'तक्रार सुटल्याचे अपडेट आले आहे. कृपया समस्येचे खरे निवारण झाले का ते तपासा.' },
      CLOSED: { title: 'तक्रार बंद', meaning: 'या तक्रारीची नोंद बंद केली आहे.' },
    },
    actionRequiredLabel: 'तुमची पुढील कृती',
    actionWaitingCitizen: 'कृपया टीप वाचून आवश्यक माहिती द्या.',
    actionVerifyResolution: 'कृपया "अभिप्राय व अपील" मध्ये समस्या खरोखर सुटली आहे का याची पुष्टी करा.',
    noUpdateYet: 'अद्याप बॅकएंडकडून कोणतेही प्रगती अपडेट उपलब्ध नाही.',
    backendEventLabel: 'नोंदवलेले अपडेट',
  },
};

const hi: UspCopy = {
  location: {
    districtLabel: 'ज़िला (सत्यापित कार्यक्षेत्र)',
    districtValue: 'नांदेड़, महाराष्ट्र',
    wardLabel: 'वार्ड (जहां लागू हो)',
    wardPlaceholder: 'शहरी क्षेत्र के लिए वार्ड क्रमांक लिखें',
    verifyBtn: 'दर्ज स्थान सत्यापित करें',
    verifyingBtn: 'सीमा जांच हो रही है...',
    validMessage: 'स्थान सत्यापित — नांदेड़ ज़िले के भीतर है।',
    outsideMessage: 'कृपया शिकायत दर्ज करने के लिए नांदेड़ जिले के भीतर का स्थान चुनें।',
    ambiguousMessage:
      'एक से अधिक स्थान मेल खाए हैं। कृपया नीचे से सटीक स्थान चुनें या नक्शे पर पिन लगाएं।',
    unverifiedMessage:
      'यह स्थान नांदेड़ ज़िले के भीतर सत्यापित नहीं हो सका। कृपया नाम सुधारें या नक्शे पर पिन लगाएं।',
    poorAccuracyMessage:
      'GPS सटीकता बहुत कम है। कृपया पिन को सही जगह ले जाएं या अपना क्षेत्र सत्यापित करें।',
    boundaryUncertainMessage:
      'यह स्थान नांदेड़ ज़िले की सीमा के बहुत करीब है। कृपया नक्शा ज़ूम करके पिन ठीक से सेट करें।',
    accuracyPrefix: 'GPS सटीकता:',
    boundaryDistPrefix: 'सीमा से दूरी:',
    chooseCandidateTitle: 'मेल खाने वाले स्थान — एक चुनें:',
    insideTag: 'नांदेड़ के भीतर',
    outsideTag: 'नांदेड़ के बाहर',
    manualHint:
      'अपना क्षेत्र, गांव या तालुका लिखकर "दर्ज स्थान सत्यापित करें" दबाएं, या नीचे नक्शे पर पिन लगाएं।',
    tapMapHint: 'नक्शे पर कहीं भी क्लिक करें या पिन खींचें। केवल नांदेड़ सीमा के भीतर के स्थान स्वीकार किए जाते हैं।',
    backendPendingNote:
      'नोट: फ्रंटएंड OpenStreetMap की आधिकारिक नांदेड़ सीमा (Relation 1991143) से जांच करता है। स्वतंत्र बैकएंड जांच शेष है।',
    attribution: 'सीमा: © OpenStreetMap contributors (Relation 1991143, ODbL 1.0)',
    requiredToContinue:
      'आगे बढ़ने के लिए कृपया नांदेड़ ज़िले के भीतर सत्यापित स्थान चुनें।',
    gpsDenied:
      'स्थान अनुमति अस्वीकार कर दी गई। आप क्षेत्र स्वयं लिख सकते हैं या नक्शे पर पिन लगा सकते हैं।',
  },
  voice: {
    liveDictateStart: 'बोलकर लिखें',
    liveDictateStop: 'सुनना बंद करें',
    listeningNow: 'सुन रहा है… कृपया स्पष्ट रूप से बोलें।',
    unsupported:
      'इस ब्राउज़र में लाइव स्पीच-टू-टेक्स्ट समर्थित नहीं है। आप ऑडियो रिकॉर्ड/अपलोड कर सकते हैं या टाइप करें।',
    permissionDenied:
      'माइक्रोफ़ोन अनुमति अस्वीकार है। कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।',
    noSpeech: 'कोई आवाज़ सुनाई नहीं दी। पुनः प्रयास करें या नीचे टाइप करें।',
    networkError: 'नेटवर्क त्रुटि आई। कृपया पुनः प्रयास करें या नीचे टाइप करें।',
    languageHintPrefix: 'भाषा चयन:',
    editTip: 'आगे बढ़ने से पहले आप तैयार किए गए टेक्स्ट को देख और सुधार सकते हैं।',
    langNames: {
      en: 'अंग्रेज़ी (भारत)',
      mr: 'मराठी (भारत)',
      hi: 'हिन्दी (भारत)',
    },
  },
  tracking: {
    plainStages: {
      DRAFT: { title: 'ड्राफ्ट', meaning: 'सबमिट करने से पहले आपकी समीक्षा की प्रतीक्षा।' },
      SUBMITTED: { title: 'शिकायत प्राप्त हुई', meaning: 'आपकी शिकायत एक अद्वितीय संदर्भ क्रमांक के साथ दर्ज हो गई है।' },
      TRIAGED: { title: 'समीक्षा के अधीन', meaning: 'सही विभाग को भेजने के लिए विवरण जांचे गए।' },
      ASSIGNED: { title: 'विभाग को आवंटित', meaning: 'कार्रवाई के लिए संबंधित विभाग को शिकायत भेजी गई।' },
      IN_PROGRESS: { title: 'कार्य प्रगति पर', meaning: 'संबंधित विभाग ने समस्या पर काम शुरू कर दिया है।' },
      WAITING_FOR_CITIZEN: { title: 'नागरिक पुष्टि आवश्यक', meaning: 'आगे बढ़ने के लिए आपकी ओर से जानकारी या उत्तर आवश्यक है।' },
      HUMAN_REVIEW: { title: 'मानव समीक्षा के अधीन', meaning: 'यह संरक्षित मामला मानव समीक्षक द्वारा ध्यान से देखा जा रहा है।' },
      RESOLVED: { title: 'समाधान प्रस्तुत', meaning: 'अद्यतन में समस्या को हल चिह्नित किया गया है। कृपया पुष्टि करें।' },
      CLOSED: { title: 'शिकायत बंद', meaning: 'यह शिकायत रिकॉर्ड बंद कर दिया गया है।' },
    },
    actionRequiredLabel: 'आपकी ओर से आवश्यक कार्रवाई',
    actionWaitingCitizen: 'कृपया टिप्पणी पढ़ें और आवश्यक जानकारी प्रदान करें।',
    actionVerifyResolution: 'कृपया "फ़ीडबैक व अपील" में पुष्टि करें कि आपकी समस्या वास्तव में हल हुई या नहीं।',
    noUpdateYet: 'बैकएंड पर अभी कोई प्रगती अपडेट दर्ज नहीं है।',
    backendEventLabel: 'दर्ज अपडेट',
  },
};

export const USP_COPY: Record<SupportedLanguage, UspCopy> = { en, mr, hi };
