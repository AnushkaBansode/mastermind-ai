import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { lineString, point } from '@turf/helpers';
import pointToLineDistance from '@turf/point-to-line-distance';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import rawNandedGeoJson from '../data/nandedBoundary.json';

/**
 * Authoritative Nanded District administrative boundary polygon
 * Source: OpenStreetMap administrative boundary Relation 1991143
 * URL: https://www.openstreetmap.org/relation/1991143
 * Licence: Open Database License (ODbL 1.0) — © OpenStreetMap contributors
 *
 * Uses exact 5,928-vertex GeoJSON polygon geometry.
 * Never uses bounding boxes, district-center radius checks, or invented coordinates.
 */

export const NANDED_BOUNDARY_META = {
  name: 'Nanded, Maharashtra, India',
  source: 'OpenStreetMap Nominatim Administrative Boundary',
  osmType: 'relation',
  osmId: 1991143,
  osmUrl: 'https://www.openstreetmap.org/relation/1991143',
  licence: 'ODbL 1.0',
  attribution: '© OpenStreetMap contributors',
  vertexCount: 5928,
} as const;

export const NANDED_BOUNDARY_GEOJSON = rawNandedGeoJson as unknown as FeatureCollection<Polygon>;
const NANDED_POLYGON_FEATURE = NANDED_BOUNDARY_GEOJSON.features[0] as Feature<Polygon>;
const NANDED_OUTER_RING = lineString(NANDED_POLYGON_FEATURE.geometry.coordinates[0]);

export const NANDED_BBOX: [number, number, number, number] = [
  76.9307756,
  18.2634144,
  78.3652486,
  19.9250349,
];

export const NANDED_DEFAULT_CENTER: [number, number] = [19.1538, 77.3105];

export type LocationValidationStatus =
  | 'unverified'
  | 'valid'
  | 'outside'
  | 'uncertain_boundary'
  | 'poor_accuracy'
  | 'ambiguous';

export interface CoordValidationResult {
  status: Exclude<LocationValidationStatus, 'unverified' | 'ambiguous'>;
  insidePolygon: boolean;
  distanceToBoundaryMeters: number;
  accuracyMeters: number | null;
}

const POOR_GPS_ACCURACY_THRESHOLD_METERS = 1000;
const MINIMUM_BOUNDARY_BUFFER_METERS = 50;

/**
 * Exact point-in-polygon validation against the authoritative Nanded district boundary.
 * Uses Turf's planar ray-casting + geodesic distance to the outer boundary ring.
 */
export function validateCoordsInNanded(
  lat: number,
  lng: number,
  accuracyMeters: number | null = null
): CoordValidationResult {
  const pt = point([lng, lat]);
  const inside = booleanPointInPolygon(pt, NANDED_POLYGON_FEATURE);
  const distMeters = Math.round(
    pointToLineDistance(pt, NANDED_OUTER_RING, { units: 'meters' })
  );

  if (accuracyMeters !== null && accuracyMeters > POOR_GPS_ACCURACY_THRESHOLD_METERS) {
    return {
      status: 'poor_accuracy',
      insidePolygon: inside,
      distanceToBoundaryMeters: distMeters,
      accuracyMeters: Math.round(accuracyMeters),
    };
  }

  const effectiveBuffer = Math.max(
    accuracyMeters ?? 0,
    MINIMUM_BOUNDARY_BUFFER_METERS
  );

  // If the GPS uncertainty circle crosses the district border (or pin is virtually on the line)
  if (distMeters <= effectiveBuffer) {
    return {
      status: 'uncertain_boundary',
      insidePolygon: inside,
      distanceToBoundaryMeters: distMeters,
      accuracyMeters: accuracyMeters !== null ? Math.round(accuracyMeters) : null,
    };
  }

  return {
    status: inside ? 'valid' : 'outside',
    insidePolygon: inside,
    distanceToBoundaryMeters: distMeters,
    accuracyMeters: accuracyMeters !== null ? Math.round(accuracyMeters) : null,
  };
}

export interface GeocodedCandidate {
  placeId: number;
  displayName: string;
  lat: number;
  lng: number;
  validation: CoordValidationResult;
}

export interface GeocodeValidationResponse {
  outcome: 'verified' | 'outside' | 'ambiguous' | 'unverified';
  candidates: GeocodedCandidate[];
  selected?: GeocodedCandidate;
}

/**
 * Resolves a manually entered locality, village, taluka, or landmark via OpenStreetMap
 * Nominatim (scoped to India, NOT restricted to Nanded viewbox so outside places like
 * Pune/Mumbai/Hyderabad are accurately resolved and rejected).
 *
 * Every resolved coordinate is validated strictly against the Nanded polygon.
 */
export async function geocodeAndValidateNandedPlace(
  rawQuery: string,
  signal?: AbortSignal
): Promise<GeocodeValidationResponse> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return { outcome: 'unverified', candidates: [] };
  }

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(query)}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { outcome: 'unverified', candidates: [] };
    }

    const rows = (await response.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }>;

    if (!Array.isArray(rows) || rows.length === 0) {
      return { outcome: 'unverified', candidates: [] };
    }

    const candidates: GeocodedCandidate[] = rows
      .map((row) => {
        const lat = Number.parseFloat(row.lat);
        const lng = Number.parseFloat(row.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return {
          placeId: row.place_id,
          displayName: row.display_name,
          lat,
          lng,
          validation: validateCoordsInNanded(lat, lng, null),
        };
      })
      .filter((item): item is GeocodedCandidate => item !== null);

    if (candidates.length === 0) {
      return { outcome: 'unverified', candidates: [] };
    }

    const validMatches = candidates.filter((c) => c.validation.status === 'valid');
    const outsideMatches = candidates.filter((c) => c.validation.status === 'outside');

    // Every resolved candidate is strictly outside Nanded
    if (validMatches.length === 0 && outsideMatches.length === candidates.length) {
      return { outcome: 'outside', candidates };
    }

    // Exactly one clear match inside Nanded and zero conflicting outside candidates
    if (validMatches.length === 1 && candidates.length === 1) {
      return { outcome: 'verified', candidates, selected: validMatches[0] };
    }

    // Multiple distinct matches (e.g., ambiguous village name across districts) — require citizen choice
    return { outcome: 'ambiguous', candidates };
  } catch {
    return { outcome: 'unverified', candidates: [] };
  }
}
