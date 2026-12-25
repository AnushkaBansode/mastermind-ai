import { afterEach, describe, expect, it, vi } from 'vitest';
import { USP_COPY } from '../i18n/uspCopy';
import {
  geocodeAndValidateNandedPlace,
  NANDED_BOUNDARY_GEOJSON,
  NANDED_BOUNDARY_META,
  validateCoordsInNanded,
} from '../services/nandedGeoValidator';

describe('Authoritative Nanded District Boundary Validation (OSM R1991143)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('loads the real OpenStreetMap Nanded district polygon (5,928 vertices)', () => {
    expect(NANDED_BOUNDARY_META.osmId).toBe(1991143);
    expect(NANDED_BOUNDARY_META.licence).toBe('ODbL 1.0');
    const coords = NANDED_BOUNDARY_GEOJSON.features[0].geometry.coordinates[0];
    expect(coords.length).toBeGreaterThan(5000);
  });

  it('accepts locations strictly inside Nanded district (urban & rural talukas)', () => {
    expect(validateCoordsInNanded(19.1538, 77.3105).status).toBe('valid'); // Nanded city
    expect(validateCoordsInNanded(18.5499, 77.5750).status).toBe('valid'); // Deglur
    expect(validateCoordsInNanded(19.6290, 78.2030).status).toBe('valid'); // Kinwat
    expect(validateCoordsInNanded(18.7024, 77.3674).status).toBe('valid'); // Mukhed
  });

  it('rejects locations outside Nanded district including neighboring districts', () => {
    expect(validateCoordsInNanded(18.5204, 73.8567).status).toBe('outside'); // Pune
    expect(validateCoordsInNanded(19.0760, 72.8777).status).toBe('outside'); // Mumbai
    expect(validateCoordsInNanded(17.3850, 78.4867).status).toBe('outside'); // Hyderabad
    expect(validateCoordsInNanded(18.4088, 76.5604).status).toBe('outside'); // Latur
    expect(validateCoordsInNanded(19.2608, 76.7748).status).toBe('outside'); // Parbhani
  });

  it('flags poor GPS accuracy (> 1000m) instead of silently accepting', () => {
    const res = validateCoordsInNanded(19.1538, 77.3105, 1800);
    expect(res.status).toBe('poor_accuracy');
  });

  it('flags points whose GPS uncertainty crosses the district border', () => {
    // Point near a vertex on the actual polygon border
    const [borderLng, borderLat] = NANDED_BOUNDARY_GEOJSON.features[0].geometry.coordinates[0][100];
    const res = validateCoordsInNanded(borderLat, borderLng, 300);
    expect(res.status).toBe('uncertain_boundary');
  });

  it('handles manual geocoding: verified, outside, ambiguous, and unverified', async () => {
    // 1. Single verified Nanded match
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { place_id: 1, display_name: 'Vazirabad, Nanded, Maharashtra, India', lat: '19.1605', lon: '77.3095' },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const ok = await geocodeAndValidateNandedPlace('Vazirabad, Nanded');
    expect(ok.outcome).toBe('verified');
    expect(ok.selected?.validation.status).toBe('valid');

    // 2. Outside match (Pune)
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { place_id: 2, display_name: 'Pune, Maharashtra, India', lat: '18.5204', lon: '73.8567' },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const out = await geocodeAndValidateNandedPlace('Pune');
    expect(out.outcome).toBe('outside');

    // 3. Ambiguous multi-candidate match
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { place_id: 3, display_name: 'Station Road, Nanded, Maharashtra, India', lat: '19.1605', lon: '77.3095' },
          { place_id: 4, display_name: 'Station Road, Pune, Maharashtra, India', lat: '18.5289', lon: '73.8744' },
        ]),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const amb = await geocodeAndValidateNandedPlace('Station Road');
    expect(amb.outcome).toBe('ambiguous');
    expect(amb.candidates).toHaveLength(2);

    // 4. Unreachable geocoder
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Network failure');
    }) as unknown as typeof fetch;
    const unv = await geocodeAndValidateNandedPlace('UnknownPlace');
    expect(unv.outcome).toBe('unverified');
  });

  it('provides exact required error and confirmation messages in EN, MR, and HI', () => {
    expect(USP_COPY.en.location.outsideMessage).toBe(
      'Please select a location within Nanded district to submit your complaint.'
    );
    expect(USP_COPY.mr.location.outsideMessage).toBe(
      'कृपया तक्रार नोंदवण्यासाठी नांदेड जिल्ह्यातील ठिकाण निवडा.'
    );
    expect(USP_COPY.hi.location.outsideMessage).toBe(
      'कृपया शिकायत दर्ज करने के लिए नांदेड़ जिले के भीतर का स्थान चुनें।'
    );
    expect(USP_COPY.en.location.validMessage).toBe(
      'Location verified — within Nanded district.'
    );
  });
});
