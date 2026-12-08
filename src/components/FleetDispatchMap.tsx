import React, { useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMapCanvas,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Booking, Branch, Driver, Vehicle } from '../types';
import { computeGpsStaleness } from '../services/dispatchEngine';
import { AlertTriangle, Building2, Car, MapPin, Navigation, RefreshCw } from 'lucide-react';

interface FleetDispatchMapProps {
  vehicles: Vehicle[];
  branches: Branch[];
  drivers: Driver[];
  selectedBooking?: Booking | null;
  selectedVehicleId?: string;
  onSelectVehicle?: (vehicleId: string) => void;
  quotaExceeded?: boolean;
}

const KIGALI_CENTER = { lat: -1.9536, lng: 30.0606 };

interface VehiclePinItemProps {
  vehicle: Vehicle;
  driver?: Driver;
  isSelected: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onSelectVehicle?: (vehicleId: string) => void;
}

const VehiclePinItem: React.FC<VehiclePinItemProps> = ({
  vehicle,
  driver,
  isSelected,
  isOpen,
  onToggle,
  onSelectVehicle,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const staleness = computeGpsStaleness(vehicle.location_updated_at);

  if (typeof vehicle.lat !== 'number' || typeof vehicle.lng !== 'number') {
    return null;
  }

  const bgColor =
    vehicle.status === 'Maintenance'
      ? '#E11D48'
      : vehicle.status === 'Booked'
      ? '#2563EB'
      : isSelected
      ? '#047857'
      : '#10B981';

  const borderColor = isSelected ? '#111827' : '#FFFFFF';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: vehicle.lat, lng: vehicle.lng }}
        onClick={() => {
          onToggle();
          onSelectVehicle?.(vehicle.id);
        }}
        title={`${vehicle.model_name} (${vehicle.plate_number})`}
      >
        <Pin background={bgColor} borderColor={borderColor} glyphColor="#FFFFFF" scale={isSelected ? 1.15 : 1} />
      </AdvancedMarker>

      {isOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={onToggle}>
          <div className="p-1 min-w-[205px] text-slate-900 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-xs">{vehicle.model_name}</span>
              <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                {vehicle.plate_number}
              </span>
            </div>
            <div className="text-[11px] text-slate-600">
              Status: <span className="font-semibold">{vehicle.status}</span> · {vehicle.location}
            </div>
            {driver && (
              <div className="text-[11px] text-slate-600">
                Driver: <span className="font-medium text-slate-800">{driver.name}</span> ({driver.shift_status || driver.status})
              </div>
            )}
            <div
              className={`text-[11px] font-medium ${
                staleness.isStale ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {staleness.label} {staleness.isStale ? '(Stale >30m)' : ''}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface BranchPinItemProps {
  branch: Branch;
  isOpen: boolean;
  onToggle: () => void;
}

const BranchPinItem: React.FC<BranchPinItemProps> = ({ branch, isOpen, onToggle }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: branch.lat, lng: branch.lng }}
        onClick={onToggle}
        title={`Branch: ${branch.name}`}
      >
        <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#F8FAFC" scale={0.9} />
      </AdvancedMarker>
      {isOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={onToggle}>
          <div className="p-1 min-w-[180px] text-slate-900 space-y-1">
            <div className="font-bold text-xs">{branch.name}</div>
            <div className="text-[11px] text-slate-600">{branch.address}</div>
            <div className="text-[11px] text-slate-500">
              Zones: {branch.service_zones.join(', ')}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface PickupPinItemProps {
  booking: Booking;
  isOpen: boolean;
  onToggle: () => void;
}

const PickupPinItem: React.FC<PickupPinItemProps> = ({ booking, isOpen, onToggle }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (typeof booking.pickup_lat !== 'number' || typeof booking.pickup_lng !== 'number') {
    return null;
  }
  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: booking.pickup_lat, lng: booking.pickup_lng }}
        onClick={onToggle}
        title={`Pickup: ${booking.client_name}`}
      >
        <Pin background="#D97706" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.15} />
      </AdvancedMarker>
      {isOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={onToggle}>
          <div className="p-1 min-w-[190px] text-slate-900 space-y-1">
            <div className="font-bold text-xs">Pickup · #{booking.id}</div>
            <div className="text-[11px] text-slate-700">{booking.client_name}</div>
            <div className="text-[11px] text-slate-600">
              {booking.pickup_location || booking.destination}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const FleetDispatchMap: React.FC<FleetDispatchMapProps> = ({
  vehicles,
  branches,
  drivers,
  selectedBooking,
  selectedVehicleId,
  onSelectVehicle,
  quotaExceeded = false,
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [openMarkerKey, setOpenMarkerKey] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'google' | 'schematic'>(
    apiKey && !quotaExceeded ? 'google' : 'schematic'
  );

  const vehiclesWithCoords = useMemo(
    () => vehicles.filter((v) => typeof v.lat === 'number' && typeof v.lng === 'number'),
    [vehicles]
  );

  const staleCount = useMemo(
    () => vehicles.filter((v) => computeGpsStaleness(v.location_updated_at).isStale).length,
    [vehicles]
  );

  const shouldRenderGoogle = Boolean(apiKey) && !quotaExceeded && mapMode === 'google';

  const mapCenter = useMemo(() => {
    if (
      selectedBooking &&
      typeof selectedBooking.pickup_lat === 'number' &&
      typeof selectedBooking.pickup_lng === 'number'
    ) {
      return { lat: selectedBooking.pickup_lat, lng: selectedBooking.pickup_lng };
    }
    return KIGALI_CENTER;
  }, [selectedBooking]);

  const toSchematicXY = (lat: number, lng: number) => {
    // Kigali & Rwanda corridor bounds approx lat -2.6 to -1.3, lng 29.1 to 30.8
    const minLat = -2.45;
    const maxLat = -1.45;
    const minLng = 29.2;
    const maxLng = 30.65;
    const xPct = Math.min(92, Math.max(8, ((lng - minLng) / (maxLng - minLng)) * 100));
    const yPct = Math.min(88, Math.max(12, (1 - (lat - minLat) / (maxLat - minLat)) * 100));
    return { xPct, yPct };
  };

  return (
    <div className="bg-white dark:bg-[#1a2438] border border-slate-200/80 dark:border-slate-700/75 rounded-2xl overflow-hidden kf-card">
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-slate-700/75 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Navigation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Live Fleet Map
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {vehiclesWithCoords.length} tracked units · {branches.length} branches
              {staleCount > 0 ? ` · ${staleCount} stale GPS (>30m)` : ' · All GPS fresh'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" /> Booked
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Maintenance
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" /> Pickup
          </span>

          {apiKey && !quotaExceeded && (
            <button
              type="button"
              onClick={() => setMapMode((prev) => (prev === 'google' ? 'schematic' : 'google'))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#151e30] text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{mapMode === 'google' ? 'Sector Grid' : 'Google Map'}</span>
            </button>
          )}
        </div>
      </div>

      {shouldRenderGoogle ? (
        <div className="w-full h-[340px] sm:h-[380px] relative">
          <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="RW">
            <GoogleMapCanvas
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={mapCenter}
              defaultZoom={11}
              gestureHandling="greedy"
              disableDefaultUI={false}
              style={{ width: '100%', height: '100%' }}
            >
              {branches.map((br) => (
                <BranchPinItem
                  key={br.id}
                  branch={br}
                  isOpen={openMarkerKey === `br:${br.id}`}
                  onToggle={() =>
                    setOpenMarkerKey((prev) => (prev === `br:${br.id}` ? null : `br:${br.id}`))
                  }
                />
              ))}

              {selectedBooking && (
                <PickupPinItem
                  booking={selectedBooking}
                  isOpen={openMarkerKey === `pk:${selectedBooking.id}`}
                  onToggle={() =>
                    setOpenMarkerKey((prev) =>
                      prev === `pk:${selectedBooking.id}` ? null : `pk:${selectedBooking.id}`
                    )
                  }
                />
              )}

              {vehiclesWithCoords.map((veh) => {
                const drv = drivers.find(
                  (d) => d.id === veh.assigned_driver_id || d.assigned_vehicle_id === veh.id
                );
                return (
                  <VehiclePinItem
                    key={veh.id}
                    vehicle={veh}
                    driver={drv}
                    isSelected={veh.id === selectedVehicleId}
                    isOpen={openMarkerKey === `veh:${veh.id}`}
                    onToggle={() =>
                      setOpenMarkerKey((prev) => (prev === `veh:${veh.id}` ? null : `veh:${veh.id}`))
                    }
                    onSelectVehicle={onSelectVehicle}
                  />
                );
              })}
            </GoogleMapCanvas>
          </APIProvider>
        </div>
      ) : (
        <div className="w-full h-[340px] sm:h-[380px] relative bg-slate-100 dark:bg-[#111927] overflow-hidden p-4">
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full opacity-40 dark:opacity-25 pointer-events-none"
            viewBox="0 0 800 380"
            preserveAspectRatio="none"
          >
            <defs>
              <pattern id="dispatch-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" strokeWidth="0.6" className="text-slate-300 dark:text-slate-700" />
              </pattern>
            </defs>
            <rect width="800" height="380" fill="url(#dispatch-grid)" />
            <path d="M 40 240 Q 280 200 450 185 T 740 150" fill="none" stroke="#10B981" strokeWidth="2.5" strokeDasharray="6 6" />
            <path d="M 450 185 Q 420 120 350 65" fill="none" stroke="#64748B" strokeWidth="1.5" strokeDasharray="4 4" />
          </svg>

          {(quotaExceeded || !apiKey) && (
            <div className="relative z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {quotaExceeded
                  ? 'Google Maps demo quota exceeded — showing live Rwanda coordinate grid.'
                  : 'Google Maps API key not configured — showing live Rwanda coordinate grid.'}
              </span>
            </div>
          )}

          {/* Branch Pins */}
          {branches.map((br) => {
            const { xPct, yPct } = toSchematicXY(br.lat, br.lng);
            return (
              <div
                key={br.id}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              >
                <div className="px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold flex items-center gap-1 shadow-sm whitespace-nowrap">
                  <Building2 className="w-3 h-3" />
                  <span>{br.city}</span>
                </div>
              </div>
            );
          })}

          {/* Pickup Pin */}
          {selectedBooking &&
            typeof selectedBooking.pickup_lat === 'number' &&
            typeof selectedBooking.pickup_lng === 'number' && (() => {
              const { xPct, yPct } = toSchematicXY(
                selectedBooking.pickup_lat!,
                selectedBooking.pickup_lng!
              );
              return (
                <div
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                >
                  <div className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-md whitespace-nowrap">
                    <MapPin className="w-3 h-3" />
                    <span>Pickup #{selectedBooking.id}</span>
                  </div>
                </div>
              );
            })()}

          {/* Vehicle Pins */}
          {vehiclesWithCoords.map((veh) => {
            const { xPct, yPct } = toSchematicXY(veh.lat!, veh.lng!);
            const isSelected = veh.id === selectedVehicleId;
            const staleness = computeGpsStaleness(veh.location_updated_at);
            const pinColor =
              veh.status === 'Maintenance'
                ? 'bg-rose-600 text-white border-white'
                : veh.status === 'Booked'
                ? 'bg-blue-600 text-white border-white'
                : 'bg-emerald-600 text-white border-white';

            return (
              <button
                key={veh.id}
                type="button"
                onClick={() => onSelectVehicle?.(veh.id)}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 px-2 py-1 rounded-lg border text-[11px] font-mono font-semibold flex items-center gap-1 shadow-sm cursor-pointer transition-transform ${pinColor} ${
                  isSelected ? 'ring-2 ring-slate-900 dark:ring-white scale-110 z-30' : 'hover:scale-105'
                }`}
                title={`${veh.model_name} (${veh.plate_number}) — ${staleness.label}`}
              >
                <Car className="w-3 h-3 shrink-0" />
                <span>{veh.plate_number}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Explicit Reported Positions Strip */}
      <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-[#151e30] border-t border-slate-200/80 dark:border-slate-700/75 flex items-center gap-2 overflow-x-auto text-xs">
        {vehicles.slice(0, 8).map((v) => {
          const staleness = computeGpsStaleness(v.location_updated_at);
          const isSelected = v.id === selectedVehicleId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVehicle?.(v.id)}
              className={`px-2.5 py-1.5 rounded-lg border shrink-0 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'accent-tint accent-border font-semibold'
                  : 'bg-white dark:bg-[#1a2438] border-slate-200/80 dark:border-slate-700/75 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {v.plate_number}
                </span>
                <span
                  className={`text-[10px] font-medium ${
                    staleness.isStale
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {staleness.label}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                {v.location}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
