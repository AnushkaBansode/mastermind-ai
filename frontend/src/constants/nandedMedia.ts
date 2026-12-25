export interface NandedAssetMeta {
  src: string;
  alt: string;
  title: string;
  credit: string;
  license: string;
  sourceUrl: string;
}

export const NANDED_ASSETS: Record<
  | 'landingHero'
  | 'landingNightSection'
  | 'heritageComplex'
  | 'godavariTrikut'
  | 'stationPanorama'
  | 'tarodaNaka'
  | 'bafnaPoint'
  | 'srtmuAdmin'
  | 'districtMap',
  NandedAssetMeta
> = {
  landingHero: {
    src: '/assets/nanded/landing/hazur-sahib-sunset.jpg',
    alt: 'Evening sunset view of Takht Sachkhand Sri Hazur Sahib in Nanded, Maharashtra',
    title: 'Takht Sachkhand Sri Hazur Sahib, Nanded (Evening)',
    credit: 'Provided by Project Author (Nanded Civic Portal Asset)',
    license: 'Project Provided Asset',
    sourceUrl: '/assets/nanded/landing/hazur-sahib-sunset.jpg',
  },
  landingNightSection: {
    src: '/assets/nanded/landing/hazur-sahib-night.jpg',
    alt: 'Illuminated night view of Takht Sri Hazur Sahib Gurudwara in Nanded, Maharashtra',
    title: 'Takht Sri Hazur Sahib, Nanded (Night)',
    credit: 'Provided by Project Author (Gurudwara Hazur Sahib)',
    license: 'Project Provided Asset',
    sourceUrl: '/assets/nanded/landing/hazur-sahib-night.jpg',
  },
  heritageComplex: {
    src: '/assets/nanded/heritage/hazur-sahib-complex.jpg',
    alt: 'Main shrine courtyard of Takht Sri Hazoor Sahib Gurudwara in Nanded',
    title: 'Takht Sri Hazoor Sahib Architectural Complex',
    credit: 'Wikimedia Commons Contributor',
    license: 'Public Domain',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Takht_Shri_Hazoor_Sahib_Gurudwara_Nanded.JPG',
  },
  godavariTrikut: {
    src: '/assets/nanded/godavari/godavari-trikut-nanded.jpg',
    alt: 'Godavari River flowing beside Trikut Ghat in Nanded, Maharashtra',
    title: 'Godavari River at Trikut, Nanded',
    credit: 'Akshaythetepatil (Wikimedia Commons)',
    license: 'CC BY-SA 4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Godavari_river,_Trikut,_Nanded.jpg',
  },
  stationPanorama: {
    src: '/assets/nanded/civic/nanded-station-panorama.jpg',
    alt: 'Panoramic civic view of Hazur Sahib Nanded railway transit hub',
    title: 'Hazur Sahib Nanded Civic Transit Panorama',
    credit: 'Wikimedia Commons Contributor',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Nanded_Railway_Station_-_panoramic_view.jpg',
  },
  tarodaNaka: {
    src: '/assets/nanded/infrastructure/taroda-naka-nanded.jpg',
    alt: 'Urban arterial road junction at Taroda Naka Square in Nanded city',
    title: 'Taroda Naka Urban Junction, Nanded',
    credit: 'Panoramio / Wikimedia Commons',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Taroda_Naka_Square_(NANDED)_-_panoramio.jpg',
  },
  bafnaPoint: {
    src: '/assets/nanded/infrastructure/bafna-point-nanded.jpg',
    alt: 'Bafna T-Point civic roadway in Nanded District, Maharashtra',
    title: 'Bafna T-Point Roadway, Nanded',
    credit: 'Panoramio / Wikimedia Commons',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bafna_T_-_Point_NANDED_-_panoramio.jpg',
  },
  srtmuAdmin: {
    src: '/assets/nanded/administration/srtmu-nanded-campus.jpg',
    alt: 'Institutional administrative building at SRTM University campus in Nanded',
    title: 'SRTM University Institutional Campus, Nanded',
    credit: 'Wikimedia Commons Contributor',
    license: 'CC BY-SA 4.0',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:School_of_Computational_Sciences,_SRTMU_Nanded_Front_View.jpg',
  },
  districtMap: {
    src: '/assets/nanded/district/nanded-maharashtra-map.png',
    alt: 'Geographical locator map of Nanded District within Maharashtra, India',
    title: 'Nanded District Locator Map (Maharashtra)',
    credit: 'Chumwa / Wikimedia Commons',
    license: 'CC BY-SA 3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Nanded_in_Maharashtra_(India).svg',
  },
};

export const NANDED_TALUKAS: readonly string[] = [
  'Nanded',
  'Ardhapur',
  'Bhokar',
  'Biloli',
  'Degloor',
  'Dharmabad',
  'Hadgaon',
  'Himayatnagar',
  'Kandhar',
  'Kinwat',
  'Loha',
  'Mahur',
  'Mudkhed',
  'Mukhed',
  'Naigaon',
  'Umri',
] as const;
