import type { SupportedLanguage } from '../types/grievance';

export interface VerifiedLocalLink {
  id: string;
  url: string;
  label: Record<SupportedLanguage, string>;
  subtitle: Record<SupportedLanguage, string>;
}

/**
 * Verified official external Nanded district institutions.
 *
 * URLs verified against live government domains:
 * - nanded.gov.in (Nanded District Administration)
 * - nwcmc.gov.in (Nanded Waghala City Municipal Corporation)
 * - zpnanded.maharashtra.gov.in (Zilla Parishad Nanded — official NIC domain)
 * - nandedrange.mahapolice.gov.in (Nanded Range Police — official Maharashtra Police domain)
 */
export const VERIFIED_NANDED_LINKS: VerifiedLocalLink[] = [
  {
    id: 'nanded-admin',
    url: 'https://nanded.gov.in/',
    label: {
      en: 'Nanded District Administration',
      mr: 'नांदेड जिल्हा प्रशासन',
      hi: 'नांदेड़ जिला प्रशासन',
    },
    subtitle: {
      en: 'nanded.gov.in · Official district portal',
      mr: 'nanded.gov.in · अधिकृत जिल्हा पोर्टल',
      hi: 'nanded.gov.in · आधिकारिक जिला पोर्टल',
    },
  },
  {
    id: 'nwcmc',
    url: 'https://nwcmc.gov.in/',
    label: {
      en: 'Nanded Waghala City Municipal Corporation',
      mr: 'नांदेड वाघाळा शहर महानगरपालिका',
      hi: 'नांदेड़ वाघाला शहर महानगरपालिका',
    },
    subtitle: {
      en: 'nwcmc.gov.in · Urban civic services',
      mr: 'nwcmc.gov.in · शहरी नागरी सेवा',
      hi: 'nwcmc.gov.in · शहरी नागरिक सेवाएं',
    },
  },
  {
    id: 'zp-nanded',
    url: 'https://zpnanded.maharashtra.gov.in/',
    label: {
      en: 'Zilla Parishad Nanded',
      mr: 'जिल्हा परिषद नांदेड',
      hi: 'ज़िला परिषद नांदेड़',
    },
    subtitle: {
      en: 'zpnanded.maharashtra.gov.in · Rural administration',
      mr: 'zpnanded.maharashtra.gov.in · ग्रामीण प्रशासन',
      hi: 'zpnanded.maharashtra.gov.in · ग्रामीण प्रशासन',
    },
  },
  {
    id: 'nanded-police',
    url: 'https://www.nandedrange.mahapolice.gov.in/',
    label: {
      en: 'Nanded Range Police (Maharashtra Police)',
      mr: 'नांदेड परिक्षेत्र पोलीस',
      hi: 'नांदेड़ रेंज पुलिस (महाराष्ट्र पुलिस)',
    },
    subtitle: {
      en: 'nandedrange.mahapolice.gov.in · Emergency: 112 / 100',
      mr: 'nandedrange.mahapolice.gov.in · आपत्कालीन: ११२ / १००',
      hi: 'nandedrange.mahapolice.gov.in · आपातकालीन: 112 / 100',
    },
  },
];

export const NANDED_DISTRICT_MAP_REFERENCE_URL =
  'https://nanded.gov.in/en/document-category/district-map/';

/**
 * OpenStreetMap embed centered cleanly on Nanded district region.
 * No invented ward boundaries, village boundaries, or custom fake polygons.
 */
export const NANDED_OSM_EMBED_URL =
  'https://www.openstreetmap.org/export/embed.html?bbox=77.12%2C19.04%2C77.49%2C19.27&layer=mapnik';

export interface ConfigurableLocalityOption {
  id: string;
  name: string;
  taluka?: string;
}

/**
 * Intentionally empty by default so we never invent ward/village boundaries.
 * Can be populated later from a verified district dataset or API response.
 */
export const CONFIGURED_NANDED_LOCALITIES: ConfigurableLocalityOption[] = [];
