import type { SupportedLanguage } from '../types/grievance';

export interface CategoryItem {
  category_id: string;
  category: string;
  subcategory: string;
  responsible_department_id: string;
  responsible_department: string;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  default_priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  auto_resolution_allowed: boolean;
}

export interface CategoryGroup {
  key: string;
  name: Record<SupportedLanguage, string>;
  iconKey:
    | 'road'
    | 'water'
    | 'waste'
    | 'drainage'
    | 'electricity'
    | 'health'
    | 'revenue'
    | 'rural'
    | 'municipal'
    | 'womenChild'
    | 'welfare'
    | 'education'
    | 'transport'
    | 'agriculture'
    | 'veterinary'
    | 'food'
    | 'safety'
    | 'disaster'
    | 'coordination';
  subcategories: CategoryItem[];
  hasSensitive: boolean;
}

/**
 * Exact 19 categories and 30 subcategories from data/raw/grievance_category_master.csv
 * (C001–C030). Identifiers match the backend Category Master verbatim.
 */
export const NANDED_CATEGORY_MASTER: CategoryItem[] = [
  { category_id: 'C001', category: 'Roads and Infrastructure', subcategory: 'Potholes / damaged roads', responsible_department_id: 'D001', responsible_department: 'Public Works Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C002', category: 'Roads and Infrastructure', subcategory: 'Footpath / sidewalk damage', responsible_department_id: 'D001', responsible_department: 'Public Works Department', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C003', category: 'Water Supply', subcategory: 'Pipeline leakage', responsible_department_id: 'D002', responsible_department: 'Water Supply Department', sla_days: 3, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C004', category: 'Water Supply', subcategory: 'Irregular water supply', responsible_department_id: 'D002', responsible_department: 'Water Supply Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C005', category: 'Water Supply', subcategory: 'Water quality concern', responsible_department_id: 'D002', responsible_department: 'Water Supply Department', sla_days: 2, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C006', category: 'Sanitation and Waste', subcategory: 'Missed waste collection', responsible_department_id: 'D003', responsible_department: 'Sanitation Department', sla_days: 2, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C007', category: 'Sanitation and Waste', subcategory: 'Open dumping / litter', responsible_department_id: 'D003', responsible_department: 'Sanitation Department', sla_days: 4, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C008', category: 'Drainage and Flooding', subcategory: 'Blocked drainage', responsible_department_id: 'D003', responsible_department: 'Sanitation Department', sla_days: 2, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C009', category: 'Street Lighting and Electricity', subcategory: 'Streetlight not working', responsible_department_id: 'D005', responsible_department: 'Electricity Distribution Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C010', category: 'Street Lighting and Electricity', subcategory: 'Exposed wire / electrical hazard', responsible_department_id: 'D005', responsible_department: 'Electricity Distribution Department', sla_days: 1, sensitive: true, identity_hiding: true, default_priority: 'CRITICAL', auto_resolution_allowed: false },
  { category_id: 'C011', category: 'Public Health Services', subcategory: 'Public health centre facility issue', responsible_department_id: 'D004', responsible_department: 'Public Health Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C012', category: 'Public Health Services', subcategory: 'Unsafe public sanitation condition', responsible_department_id: 'D004', responsible_department: 'Public Health Department', sla_days: 2, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C030', category: 'Public Health Services', subcategory: 'Confidential medical-service access concern', responsible_department_id: 'D004', responsible_department: 'Public Health Department', sla_days: 3, sensitive: true, identity_hiding: true, default_priority: 'HIGH', auto_resolution_allowed: false },
  { category_id: 'C013', category: 'Revenue and Land Records', subcategory: 'Delayed certificate / record service', responsible_department_id: 'D006', responsible_department: 'Revenue Department', sla_days: 10, sensitive: false, identity_hiding: false, default_priority: 'LOW', auto_resolution_allowed: true },
  { category_id: 'C014', category: 'Revenue and Land Records', subcategory: 'Land record correction request', responsible_department_id: 'D006', responsible_department: 'Revenue Department', sla_days: 15, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C015', category: 'Rural Civic Services', subcategory: 'Gram panchayat service issue', responsible_department_id: 'D007', responsible_department: 'Rural Development Department', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C016', category: 'Municipal Civic Services', subcategory: 'Public park / public space maintenance', responsible_department_id: 'D008', responsible_department: 'Municipal Administration', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'LOW', auto_resolution_allowed: true },
  { category_id: 'C017', category: 'Women and Child Welfare', subcategory: 'Women safety / harassment concern', responsible_department_id: 'D017', responsible_department: 'District Women Support Cell', sla_days: 1, sensitive: true, identity_hiding: true, default_priority: 'CRITICAL', auto_resolution_allowed: false },
  { category_id: 'C018', category: 'Women and Child Welfare', subcategory: 'Child safety / protection concern', responsible_department_id: 'D018', responsible_department: 'District Child Protection Unit', sla_days: 1, sensitive: true, identity_hiding: true, default_priority: 'CRITICAL', auto_resolution_allowed: false },
  { category_id: 'C019', category: 'Social Welfare', subcategory: 'Welfare scheme application delay', responsible_department_id: 'D010', responsible_department: 'Social Justice Department', sla_days: 10, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C020', category: 'Education', subcategory: 'Government school infrastructure issue', responsible_department_id: 'D011', responsible_department: 'Education Department', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C021', category: 'Transport', subcategory: 'Bus stop / public transport facility issue', responsible_department_id: 'D012', responsible_department: 'Transport Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C022', category: 'Agriculture', subcategory: 'Agricultural extension service request', responsible_department_id: 'D013', responsible_department: 'Agriculture Department', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C023', category: 'Agriculture', subcategory: 'Irrigation support / canal maintenance', responsible_department_id: 'D013', responsible_department: 'Agriculture Department', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
  { category_id: 'C024', category: 'Animal Husbandry', subcategory: 'Veterinary service access issue', responsible_department_id: 'D014', responsible_department: 'Animal Husbandry Department', sla_days: 3, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C025', category: 'Food and Civil Supplies', subcategory: 'Ration shop service grievance', responsible_department_id: 'D015', responsible_department: 'Food and Civil Supplies Department', sla_days: 7, sensitive: false, identity_hiding: false, default_priority: 'MEDIUM', auto_resolution_allowed: true },
  { category_id: 'C026', category: 'Public Safety', subcategory: 'Threat / immediate public safety concern', responsible_department_id: 'D016', responsible_department: 'Police / Public Safety Liaison', sla_days: 1, sensitive: true, identity_hiding: true, default_priority: 'CRITICAL', auto_resolution_allowed: false },
  { category_id: 'C027', category: 'Disaster Management', subcategory: 'Localised flooding / storm damage', responsible_department_id: 'D019', responsible_department: 'Disaster Management Cell', sla_days: 1, sensitive: false, identity_hiding: false, default_priority: 'CRITICAL', auto_resolution_allowed: true },
  { category_id: 'C028', category: 'District Coordination', subcategory: 'Complaint routed to wrong department', responsible_department_id: 'D020', responsible_department: 'District Grievance Coordination Cell', sla_days: 3, sensitive: false, identity_hiding: false, default_priority: 'LOW', auto_resolution_allowed: true },
  { category_id: 'C029', category: 'District Coordination', subcategory: 'Repeated unresolved civic issue', responsible_department_id: 'D020', responsible_department: 'District Grievance Coordination Cell', sla_days: 5, sensitive: false, identity_hiding: false, default_priority: 'HIGH', auto_resolution_allowed: true },
];

export const CATEGORY_NAME_LABELS: Record<string, Record<SupportedLanguage, string>> = {
  'Roads and Infrastructure': { en: 'Roads and Infrastructure', mr: 'रस्ते व पायाभूत सुविधा', hi: 'सड़कें और बुनियादी ढांचा' },
  'Water Supply': { en: 'Water Supply', mr: 'पाणीपुरवठा', hi: 'जल आपूर्ति' },
  'Sanitation and Waste': { en: 'Sanitation and Waste', mr: 'स्वच्छता व कचरा व्यवस्थापन', hi: 'स्वच्छता और कचरा प्रबंधन' },
  'Drainage and Flooding': { en: 'Drainage and Flooding', mr: 'गटार व पूर परिस्थिती', hi: 'जल निकासी और जलभराव' },
  'Street Lighting and Electricity': { en: 'Street Lighting and Electricity', mr: 'पथदिवे व वीजपुरवठा', hi: 'स्ट्रीट लाइट और बिजली' },
  'Public Health Services': { en: 'Public Health Services', mr: 'सार्वजनिक आरोग्य सेवा', hi: 'सार्वजनिक स्वास्थ्य सेवाएं' },
  'Revenue and Land Records': { en: 'Revenue and Land Records', mr: 'महसूल व भूमी अभिलेख', hi: 'राजस्व और भूमि अभिलेख' },
  'Rural Civic Services': { en: 'Rural Civic Services', mr: 'ग्रामीण नागरी सेवा', hi: 'ग्रामीण नागरिक सेवाएं' },
  'Municipal Civic Services': { en: 'Municipal Civic Services', mr: 'महानगरपालिका नागरी सेवा', hi: 'नगर निगम नागरिक सेवाएं' },
  'Women and Child Welfare': { en: 'Women and Child Welfare', mr: 'महिला व बालकल्याण', hi: 'महिला और बाल कल्याण' },
  'Social Welfare': { en: 'Social Welfare', mr: 'समाजकल्याण', hi: 'सामाजिक कल्याण' },
  Education: { en: 'Education', mr: 'शिक्षण', hi: 'शिक्षा' },
  Transport: { en: 'Transport', mr: 'वाहतूक', hi: 'परिवहन' },
  Agriculture: { en: 'Agriculture', mr: 'कृषी', hi: 'कृषि' },
  'Animal Husbandry': { en: 'Animal Husbandry', mr: 'पशुसंवर्धन', hi: 'पशुपालन' },
  'Food and Civil Supplies': { en: 'Food and Civil Supplies', mr: 'अन्न व नागरी पुरवठा', hi: 'खाद्य एवं नागरिक आपूर्ति' },
  'Public Safety': { en: 'Public Safety', mr: 'सार्वजनिक सुरक्षा', hi: 'सार्वजनिक सुरक्षा' },
  'Disaster Management': { en: 'Disaster Management', mr: 'आपत्ती व्यवस्थापन', hi: 'आपदा प्रबंधन' },
  'District Coordination': { en: 'District Coordination', mr: 'जिल्हा समन्वय', hi: 'जिला समन्वय' },
};

export const SUBCATEGORY_LABELS: Record<string, Record<SupportedLanguage, string>> = {
  C001: { en: 'Potholes / damaged roads', mr: 'खड्डे / खराब रस्ते', hi: 'गड्ढे / क्षतिग्रस्त सड़कें' },
  C002: { en: 'Footpath / sidewalk damage', mr: 'पदपथ / फुटपाथ नुकसान', hi: 'फुटपाथ क्षतिग्रस्त' },
  C003: { en: 'Pipeline leakage', mr: 'पाणी पाईपलाईन गळती', hi: 'पाइपलाइन रिसाव' },
  C004: { en: 'Irregular water supply', mr: 'अनियमित पाणीपुरवठा', hi: 'अनियमित जल आपूर्ति' },
  C005: { en: 'Water quality concern', mr: 'पाण्याच्या गुणवत्तेबाबत तक्रार', hi: 'पानी की गुणवत्ता की समस्या' },
  C006: { en: 'Missed waste collection', mr: 'कचरा संकलन न होणे', hi: 'कचरा संग्रह नहीं हुआ' },
  C007: { en: 'Open dumping / litter', mr: 'उघड्यावर कचरा टाकणे', hi: 'खुले में कचरा फेंकना' },
  C008: { en: 'Blocked drainage', mr: 'तुंबलेली गटार / नाले', hi: 'बंद नाली / जल निकासी' },
  C009: { en: 'Streetlight not working', mr: 'पथदिवा बंद आहे', hi: 'स्ट्रीट लाइट खराब है' },
  C010: { en: 'Exposed wire / electrical hazard', mr: 'उघडी वीज तार / धोका', hi: 'खुला तार / बिजली का खतरा' },
  C011: { en: 'Public health centre facility issue', mr: 'प्राथमिक आरोग्य केंद्रातील समस्या', hi: 'प्राथमिक स्वास्थ्य केंद्र की समस्या' },
  C012: { en: 'Unsafe public sanitation condition', mr: 'असुरक्षित सार्वजनिक स्वच्छता स्थिती', hi: 'असुरक्षित सार्वजनिक स्वच्छता स्थिति' },
  C013: { en: 'Delayed certificate / record service', mr: 'दाखला / अभिलेख मिळण्यात विलंब', hi: 'प्रमाण पत्र / रिकॉर्ड में देरी' },
  C014: { en: 'Land record correction request', mr: 'सातबारा / भूमी अभिलेख दुरुस्ती', hi: 'भूमि अभिलेख सुधार अनुरोध' },
  C015: { en: 'Gram panchayat service issue', mr: 'ग्रामपंचायत सेवा समस्या', hi: 'ग्राम पंचायत सेवा समस्या' },
  C016: { en: 'Public park / public space maintenance', mr: 'उद्यान / सार्वजनिक ठिकाणांची देखभाल', hi: 'सार्वजनिक पार्क / स्थान रखरखाव' },
  C017: { en: 'Women safety / harassment concern', mr: 'महिला सुरक्षा / छळ तक्रार', hi: 'महिला सुरक्षा / उत्पीड़न शिकायत' },
  C018: { en: 'Child safety / protection concern', mr: 'बाल सुरक्षा / संरक्षण तक्रार', hi: 'बाल सुरक्षा / संरक्षण शिकायत' },
  C019: { en: 'Welfare scheme application delay', mr: 'कल्याणकारी योजना अर्जात विलंब', hi: 'कल्याण योजना आवेदन में देरी' },
  C020: { en: 'Government school infrastructure issue', mr: 'सरकारी शाळेतील सुविधांची समस्या', hi: 'सरकारी स्कूल भवन / सुविधा समस्या' },
  C021: { en: 'Bus stop / public transport facility issue', mr: 'बसस्थानक / सार्वजनिक वाहतूक समस्या', hi: 'बस स्टॉप / सार्वजनिक परिवहन समस्या' },
  C022: { en: 'Agricultural extension service request', mr: 'कृषी मार्गदर्शन व सहाय्य विनंती', hi: 'कृषि विस्तार सेवा अनुरोध' },
  C023: { en: 'Irrigation support / canal maintenance', mr: 'सिंचन सहाय्य / कालवा देखभाल', hi: 'सिंचाई सहायता / नहर रखरखाव' },
  C024: { en: 'Veterinary service access issue', mr: 'पशुवैद्यकीय सेवा उपलब्धतेची समस्या', hi: 'पशु चिकित्सा सेवा समस्या' },
  C025: { en: 'Ration shop service grievance', mr: 'रेशन दुकान सेवेबाबत तक्रार', hi: 'राशन दुकान सेवा शिकायत' },
  C026: { en: 'Threat / immediate public safety concern', mr: 'तातडीचा सार्वजनिक सुरक्षेचा धोका', hi: 'तत्काल सार्वजनिक सुरक्षा खतरा' },
  C027: { en: 'Localised flooding / storm damage', mr: 'पाणी साचणे / वादळी नुकसान', hi: 'स्थानीय जलभराव / तूफ़ान नुकसान' },
  C028: { en: 'Complaint routed to wrong department', mr: 'तक्रार चुकीच्या विभागाकडे गेली', hi: 'शिकायत गलत विभाग को भेजी गई' },
  C029: { en: 'Repeated unresolved civic issue', mr: 'वारंवार न सुटलेली नागरी समस्या', hi: 'बार-बार अनसुलझी नागरिक समस्या' },
  C030: { en: 'Confidential medical-service access concern', mr: 'गोपनीय आरोग्य सेवेबाबत तक्रार', hi: 'गोपनीय चिकित्सा सेवा पहुंच समस्या' },
};

const ICON_BY_CATEGORY: Record<string, CategoryGroup['iconKey']> = {
  'Roads and Infrastructure': 'road',
  'Water Supply': 'water',
  'Sanitation and Waste': 'waste',
  'Drainage and Flooding': 'drainage',
  'Street Lighting and Electricity': 'electricity',
  'Public Health Services': 'health',
  'Revenue and Land Records': 'revenue',
  'Rural Civic Services': 'rural',
  'Municipal Civic Services': 'municipal',
  'Women and Child Welfare': 'womenChild',
  'Social Welfare': 'welfare',
  Education: 'education',
  Transport: 'transport',
  Agriculture: 'agriculture',
  'Animal Husbandry': 'veterinary',
  'Food and Civil Supplies': 'food',
  'Public Safety': 'safety',
  'Disaster Management': 'disaster',
  'District Coordination': 'coordination',
};

export function groupCategoryMaster(items: CategoryItem[]): CategoryGroup[] {
  const order: string[] = [];
  const map = new Map<string, CategoryItem[]>();

  for (const item of items) {
    if (!map.has(item.category)) {
      order.push(item.category);
      map.set(item.category, []);
    }
    map.get(item.category)!.push(item);
  }

  return order.map((cat) => {
    const subs = map.get(cat) ?? [];
    return {
      key: cat,
      name: CATEGORY_NAME_LABELS[cat] ?? { en: cat, mr: cat, hi: cat },
      iconKey: ICON_BY_CATEGORY[cat] ?? 'coordination',
      subcategories: subs,
      hasSensitive: subs.some((s) => s.sensitive),
    };
  });
}

export function getLocalizedSubcategory(item: CategoryItem, lang: SupportedLanguage): string {
  return SUBCATEGORY_LABELS[item.category_id]?.[lang] ?? item.subcategory;
}

export function isEmergencyOrSensitiveCategory(item: CategoryItem | null): boolean {
  if (!item) return false;
  return item.sensitive || ['C010', 'C017', 'C018', 'C026', 'C030'].includes(item.category_id);
}
