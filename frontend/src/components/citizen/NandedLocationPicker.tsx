import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LocateFixed,
  Map,
  MapPin,
  Search,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_DISTRICT_MAP_REFERENCE_URL } from '../../data/nandedServices';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { USP_COPY } from '../../i18n/uspCopy';
import {
  geocodeAndValidateNandedPlace,
  NANDED_BOUNDARY_GEOJSON,
  NANDED_DEFAULT_CENTER,
  validateCoordsInNanded,
  type GeocodedCandidate,
  type LocationValidationStatus,
} from '../../services/nandedGeoValidator';

export interface LocationValue {
  area: string;
  wardOrVillage: string;
  landmark: string;
  taluka: string;
  coords: { lat: number; lng: number } | null;
  accuracyMeters?: number | null;
  validationStatus?: LocationValidationStatus;
  distanceToBoundaryMeters?: number | null;
}

interface NandedLocationPickerProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
}

export function NandedLocationPicker({ value, onChange }: NandedLocationPickerProps) {
  const { language } = useLanguage();
  const base = NANDED_CITIZEN_COPY[language].submit.step3;
  const usp = USP_COPY[language].location;

  const [showMap, setShowMap] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'denied' | 'error'>('idle');
  const [candidates, setCandidates] = useState<GeocodedCandidate[]>([]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const status: LocationValidationStatus = value.validationStatus ?? 'unverified';

  const applyCoords = (lat: number, lng: number, accuracyMeters: number | null = null) => {
    const result = validateCoordsInNanded(lat, lng, accuracyMeters);
    setCandidates([]);
    onChangeRef.current({
      ...valueRef.current,
      coords: {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      },
      accuracyMeters: result.accuracyMeters,
      validationStatus: result.status,
      distanceToBoundaryMeters: result.distanceToBoundaryMeters,
    });
  };

  // Initialize Leaflet interactive map with authoritative Nanded district polygon
  useEffect(() => {
    if (!showMap || !mapContainerRef.current) return;

    const container = mapContainerRef.current;
    // Guard against double initialization (e.g. React StrictMode)
    if (mapRef.current) return;

    const map = L.map(container, {
      center: valueRef.current.coords
        ? [valueRef.current.coords.lat, valueRef.current.coords.lng]
        : NANDED_DEFAULT_CENTER,
      zoom: valueRef.current.coords ? 12 : 9,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const boundaryLayer = L.geoJSON(NANDED_BOUNDARY_GEOJSON, {
      style: {
        color: '#0E7478',
        weight: 2.5,
        fillColor: '#0E7478',
        fillOpacity: 0.08,
      },
    }).addTo(map);

    if (!valueRef.current.coords) {
      map.fitBounds(boundaryLayer.getBounds(), { padding: [14, 14] });
    }

    map.on('click', (ev: L.LeafletMouseEvent) => {
      setGpsStatus('idle');
      applyCoords(ev.latlng.lat, ev.latlng.lng, null);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [showMap]);

  // Keep pin marker synchronized with selected coordinates & validation state
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!value.coords) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const pinColor =
      status === 'valid'
        ? '#0E7478'
        : status === 'outside'
          ? '#DC2626'
          : '#D97706';

    if (markerRef.current) {
      markerRef.current.setLatLng([value.coords.lat, value.coords.lng]);
      markerRef.current.setStyle({ color: pinColor, fillColor: pinColor });
    } else {
      markerRef.current = L.circleMarker([value.coords.lat, value.coords.lng], {
        radius: 9,
        color: pinColor,
        weight: 3,
        fillColor: pinColor,
        fillOpacity: 0.85,
      }).addTo(map);
    }

    map.panTo([value.coords.lat, value.coords.lng]);
  }, [value.coords, status]);

  const handleManualVerify = async () => {
    const parts = [
      value.area.trim(),
      value.wardOrVillage.trim(),
      value.landmark.trim(),
      value.taluka.trim(),
      'Maharashtra',
      'India',
    ].filter((p) => p.length > 0);

    // Search with entered text (do NOT blindly append "Nanded" so outside cities like Pune get rejected accurately)
    if (!value.area.trim() && !value.wardOrVillage.trim() && !value.taluka.trim()) {
      return;
    }

    setVerifying(true);
    setGpsStatus('idle');
    setCandidates([]);
    try {
      const response = await geocodeAndValidateNandedPlace(parts.join(', '));
      if (response.outcome === 'verified' && response.selected) {
        const sel = response.selected;
        onChange({
          ...value,
          coords: { lat: Number(sel.lat.toFixed(6)), lng: Number(sel.lng.toFixed(6)) },
          accuracyMeters: null,
          validationStatus: 'valid',
          distanceToBoundaryMeters: sel.validation.distanceToBoundaryMeters,
        });
      } else if (response.outcome === 'outside') {
        const first = response.candidates[0];
        onChange({
          ...value,
          coords: first
            ? { lat: Number(first.lat.toFixed(6)), lng: Number(first.lng.toFixed(6)) }
            : null,
          accuracyMeters: null,
          validationStatus: 'outside',
          distanceToBoundaryMeters: first?.validation.distanceToBoundaryMeters ?? null,
        });
      } else if (response.outcome === 'ambiguous') {
        setCandidates(response.candidates);
        onChange({
          ...value,
          validationStatus: 'ambiguous',
        });
      } else {
        onChange({
          ...value,
          validationStatus: 'unverified',
        });
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSelectCandidate = (cand: GeocodedCandidate) => {
    setCandidates([]);
    onChange({
      ...value,
      coords: { lat: Number(cand.lat.toFixed(6)), lng: Number(cand.lng.toFixed(6)) },
      accuracyMeters: null,
      validationStatus: cand.validation.status,
      distanceToBoundaryMeters: cand.validation.distanceToBoundaryMeters,
    });
  };

  const handleUseGps = () => {
    setCandidates([]);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus('idle');
        applyCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy ?? null);
      },
      (err) => {
        setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const resetValidationOnEdit = (partial: Partial<LocationValue>) => {
    setCandidates([]);
    onChange({
      ...value,
      ...partial,
      validationStatus: value.coords ? value.validationStatus : 'unverified',
    });
  };

  return (
    <div className="space-y-5">
      {/* Structured District / Taluka / Locality / Ward / Landmark Fields */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="nanded-loc-district"
            className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
          >
            {usp.districtLabel}
          </label>
          <input
            id="nanded-loc-district"
            type="text"
            readOnly
            value={usp.districtValue}
            className="w-full cursor-default rounded-xl border border-[#DDE3E6] bg-[#F1F5F6] px-4 py-2.5 text-sm font-semibold text-[#0F354D]"
          />
        </div>

        <div>
          <label
            htmlFor="nanded-loc-taluka"
            className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
          >
            {base.talukaLabel}
          </label>
          <input
            id="nanded-loc-taluka"
            type="text"
            value={value.taluka}
            onChange={(e) => resetValidationOnEdit({ taluka: e.target.value })}
            placeholder={base.talukaPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="nanded-loc-area"
            className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
          >
            {base.areaLabel} <span className="text-rose-600">*</span>
          </label>
          <input
            id="nanded-loc-area"
            type="text"
            value={value.area}
            onChange={(e) => resetValidationOnEdit({ area: e.target.value })}
            placeholder={base.areaPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="nanded-loc-ward"
            className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
          >
            {usp.wardLabel}
          </label>
          <input
            id="nanded-loc-ward"
            type="text"
            value={value.wardOrVillage}
            onChange={(e) => resetValidationOnEdit({ wardOrVillage: e.target.value })}
            placeholder={usp.wardPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="nanded-loc-landmark"
            className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
          >
            {base.landmarkLabel}
          </label>
          <input
            id="nanded-loc-landmark"
            type="text"
            value={value.landmark}
            onChange={(e) => onChange({ ...value, landmark: e.target.value })}
            placeholder={base.landmarkPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
          />
        </div>
      </div>

      {/* Verify Manual Location & Optional GPS Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleManualVerify()}
          disabled={verifying || (!value.area.trim() && !value.wardOrVillage.trim() && !value.taluka.trim())}
          className="hc-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0E7478] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B5D60] disabled:opacity-50"
        >
          {verifying ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{verifying ? usp.verifyingBtn : usp.verifyBtn}</span>
        </button>

        <button
          type="button"
          onClick={handleUseGps}
          disabled={gpsStatus === 'loading'}
          className="hc-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#0E7478]/40 bg-white px-4 py-2 text-xs font-semibold text-[#0E7478] transition-colors hover:bg-[#EAF4F5]"
        >
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
          <span>{gpsStatus === 'loading' ? usp.verifyingBtn : base.useLocationBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowMap((prev) => !prev)}
          className="hc-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-4 py-2 text-xs font-semibold text-[#0F354D] transition-colors hover:bg-[#EEF2F4]"
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          <span>{showMap ? base.mapToggleHide : base.mapToggleOpen}</span>
        </button>
      </div>

      <p className="hc-muted text-xs text-[#556977]">{usp.manualHint}</p>

      {/* GPS Permission Denial / Error */}
      {gpsStatus === 'denied' ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{usp.gpsDenied}</span>
        </div>
      ) : gpsStatus === 'error' ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{base.locationFailed}</span>
        </div>
      ) : null}

      {/* Validation Status Banner */}
      {status === 'valid' ? (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <p className="font-bold">{usp.validMessage}</p>
            {value.coords ? (
              <p className="mt-0.5 font-mono text-[11px] text-emerald-800">
                {value.coords.lat}, {value.coords.lng}
                {value.accuracyMeters ? ` · ${usp.accuracyPrefix} ±${value.accuracyMeters}m` : ''}
                {value.distanceToBoundaryMeters != null
                  ? ` · ${usp.boundaryDistPrefix} ${(value.distanceToBoundaryMeters / 1000).toFixed(1)} km`
                  : ''}
              </p>
            ) : null}
          </div>
        </div>
      ) : status === 'outside' ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
          <div>
            <p className="font-bold">{usp.outsideMessage}</p>
            {value.coords ? (
              <p className="mt-0.5 font-mono text-[11px] text-rose-800">
                {value.coords.lat}, {value.coords.lng}
              </p>
            ) : null}
          </div>
        </div>
      ) : status === 'poor_accuracy' ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-bold">{usp.poorAccuracyMessage}</p>
            {value.accuracyMeters ? (
              <p className="mt-0.5 text-[11px] text-amber-900">
                {usp.accuracyPrefix} ±{value.accuracyMeters}m
              </p>
            ) : null}
          </div>
        </div>
      ) : status === 'uncertain_boundary' ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-bold">{usp.boundaryUncertainMessage}</p>
            {value.distanceToBoundaryMeters != null ? (
              <p className="mt-0.5 text-[11px] text-amber-900">
                {usp.boundaryDistPrefix} {value.distanceToBoundaryMeters}m
                {value.accuracyMeters ? ` · ${usp.accuracyPrefix} ±${value.accuracyMeters}m` : ''}
              </p>
            ) : null}
          </div>
        </div>
      ) : status === 'ambiguous' ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{usp.ambiguousMessage}</span>
        </div>
      ) : null}

      {/* Disambiguation Candidates */}
      {candidates.length > 0 ? (
        <div className="rounded-xl border border-[#CBD6DC] bg-white p-4">
          <p className="text-xs font-bold text-[#0F354D]">{usp.chooseCandidateTitle}</p>
          <ul className="mt-2.5 space-y-2">
            {candidates.map((cand) => {
              const inside = cand.validation.insidePolygon;
              return (
                <li key={cand.placeId}>
                  <button
                    type="button"
                    onClick={() => handleSelectCandidate(cand)}
                    className="flex w-full items-start justify-between gap-2 rounded-lg border border-[#DDE3E6] px-3 py-2 text-left text-xs transition-colors hover:border-[#0E7478] hover:bg-[#EAF4F5]"
                  >
                    <span className="text-[#1A2B36]">{cand.displayName}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        inside ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {inside ? usp.insideTag : usp.outsideTag}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* Interactive Leaflet Map with Authoritative Nanded District Polygon */}
      {showMap ? (
        <div className="hc-surface-alt overflow-hidden rounded-2xl border border-[#DDE3E6] bg-[#F4F8F9]">
          <div className="flex items-center justify-between gap-2 border-b border-[#DDE3E6] bg-white px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F354D]">
              <Map className="h-4 w-4 shrink-0 text-[#0E7478]" aria-hidden="true" />
              <span>{usp.tapMapHint}</span>
            </div>
          </div>
          <div
            ref={mapContainerRef}
            className="h-72 w-full sm:h-80"
            aria-label="Interactive Nanded district boundary map"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDE3E6] bg-white px-4 py-2 text-[11px] text-[#556977]">
            <span>{usp.attribution}</span>
            <a
              href={NANDED_DISTRICT_MAP_REFERENCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hc-accent inline-flex items-center gap-1 font-semibold text-[#0E7478] hover:underline"
            >
              <span>{base.officialMapLink}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : null}

      <p className="hc-muted text-[11px] leading-relaxed text-[#647885]">
        {usp.backendPendingNote}
      </p>
    </div>
  );
}
