import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  MapPin,
  AlertOctagon,
  Clock,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  Radio,
  RefreshCw,
  Send,
  MessageSquare,
  FileCheck,
  WifiOff,
} from 'lucide-react';
import { EmergencyCategory, SOSPayload, Incident, User } from '../types/api';
import { apiService } from '../services/api';
import { geolocationService } from '../services/geolocation';
import { useNetworkStatus } from './OfflineBanner';

interface SOSEmergencyViewProps {
  currentUser: User;
  onSOSCreated: (newIncident: Incident) => void;
  activeIncident: Incident | null;
  onSelectIncident: (incident: Incident) => void;
}

export const SOSEmergencyView: React.FC<SOSEmergencyViewProps> = ({
  currentUser,
  onSOSCreated,
  activeIncident,
  onSelectIncident,
}) => {
  const [category, setCategory] = useState<EmergencyCategory>('MEDICAL');
  const [message, setMessage] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<string>('Not requested');
  const [locationLoading, setLocationLoading] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isOnline = useNetworkStatus();

  const categories: Array<{ id: EmergencyCategory; label: string; desc: string; icon: string }> = [
    { id: 'MEDICAL', label: 'Medical Emergency', desc: 'Heart attack, stroke, acute breathlessness, seizure', icon: '🚑' },
    { id: 'FALL_ACCIDENT', label: 'Fall or Accident', desc: 'Elderly slip, physical injury, immobility', icon: '⚠️' },
    { id: 'PERSONAL_SAFETY', label: 'Personal Safety', desc: 'Immediate physical threat, harassment, elevator trap', icon: '🛡️' },
    { id: 'FIRE_HAZARD', label: 'Fire or Gas Hazard', desc: 'Smoke detected, LPG cylinder leak, electrical spark', icon: '🔥' },
    { id: 'SECURITY_CONCERN', label: 'Security Concern', desc: 'Intrusion, unauthorized access, suspicious behavior', icon: '🚨' },
    { id: 'GENERAL_ASSISTANCE', label: 'General Assistance', desc: 'Urgent mobility or vital caregiver assistance', icon: '🤝' },
  ];

  // Request actual device location via Geolocation Service
  const handleAcquireLocation = async () => {
    setLocationLoading(true);
    setLocationStatus('Acquiring real device location...');

    const res = await geolocationService.requestDeviceLocation({ timeout: 6000 });
    setLocationLoading(false);

    if (res.success && res.coords) {
      setCoords({
        latitude: res.coords.latitude,
        longitude: res.coords.longitude,
        accuracy: res.coords.accuracy,
      });
      setLocationStatus(`Acquired (±${Math.round(res.coords.accuracy)}m accuracy)`);
    } else {
      // Check for recent verified coordinates from resident onboarding setup
      const lastKnown = geolocationService.getLastKnownCoordinates();
      if (lastKnown) {
        setCoords({
          latitude: lastKnown.latitude,
          longitude: lastKnown.longitude,
          accuracy: lastKnown.accuracy,
        });
        setLocationStatus(`Using verified location (±${Math.round(lastKnown.accuracy)}m accuracy)`);
      } else {
        setLocationStatus(`${res.message} Proceeding without GPS.`);
      }
    }
  };

  useEffect(() => {
    // Attempt location acquisition on mount
    handleAcquireLocation();
  }, []);

  const handleConfirmAndTrigger = async () => {
    if (!isOnline) {
      setErrorMessage(
        'Offline Mode: Emergency SOS requires an active network connection and cannot be dispatched offline. Please dial 112 or 100 directly.'
      );
      setShowConfirmModal(false);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setShowConfirmModal(false);

    const payload: SOSPayload = {
      category,
      message: message.trim(),
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      accuracy_meters: coords?.accuracy ?? null,
    };

    const res = await apiService.triggerSOS(payload);
    setSubmitting(false);

    if (res.success && res.incident) {
      onSOSCreated(res.incident);
    } else {
      setErrorMessage(res.error || 'Failed to trigger emergency alert. Please check connection and retry.');
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Emergency SOS Activation</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Triggering an alert notifies your primary guardian, secondary guardian, gate security, and on-duty responders at{' '}
              <strong className="text-slate-700 dark:text-slate-300">{currentUser.society_name || 'Palm Meadows'}</strong>.
            </p>
          </div>
          <div className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0">
            Unit: {currentUser.flat_number || 'Flat 402'}
          </div>
        </div>
      </div>

      {/* Active Incident Card (if already active) */}
      {activeIncident && (activeIncident.status === 'OPEN' || activeIncident.status === 'ACTIVE_RESPONSE') && (
        <div className="bg-red-50 dark:bg-red-950/40 border-2 border-red-500 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-5 h-5 text-red-600 animate-pulse" />
              <span className="font-bold text-red-900 dark:text-red-200 text-sm">
                Active Alert #{activeIncident.id} ({activeIncident.category_display})
              </span>
            </div>
            <span className="text-xs font-bold uppercase tracking-wider bg-red-600 text-white px-2.5 py-1 rounded-full">
              {activeIncident.status_display}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-red-200 dark:border-red-900/60 text-xs text-slate-700 dark:text-slate-200 space-y-2">
            <p>
              <strong>Message:</strong> {activeIncident.message || 'No additional note provided.'}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              <strong>Escalation Stage:</strong> {activeIncident.stage_display}
            </p>
            {activeIncident.responder_name ? (
              <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                <strong>Assigned Responder:</strong> {activeIncident.responder_name} ({activeIncident.responder_role})
              </p>
            ) : (
              <p className="text-amber-700 dark:text-amber-400 font-medium">Awaiting first responder acknowledgment...</p>
            )}
          </div>

          <button
            onClick={() => onSelectIncident(activeIncident)}
            className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Open Incident Command &amp; Live Chat
          </button>
        </div>
      )}

      {/* SOS Form Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        {/* Error Alert */}
        {errorMessage && (
          <div className="p-4 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-xl flex items-start gap-3 text-red-800 dark:text-red-300 text-xs">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Alert Submission Error</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* 1. Category Selector */}
        <div>
          <label className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider block mb-3">
            1. Select Emergency Type
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => {
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`text-left p-4 rounded-xl border text-xs transition-all flex items-start gap-3 cursor-pointer ${
                    isSelected
                      ? 'border-red-600 bg-red-50/70 dark:bg-red-950/50 text-slate-900 dark:text-white shadow-sm ring-1 ring-red-600'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="text-2xl shrink-0">{cat.icon}</span>
                  <div>
                    <p className={`font-bold ${isSelected ? 'text-red-950 dark:text-red-300' : 'text-slate-900 dark:text-slate-100'}`}>{cat.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{cat.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Optional Situation Note */}
        <div>
          <label className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider block mb-2">
            2. Situation Note or Floor/Door Details (Optional)
          </label>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="e.g. Severe chest pain, front door unlocked, inhaler in kitchen"
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white dark:focus:bg-slate-800"
          />
        </div>

        {/* 3. Location & GPS Status */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300">
            <MapPin className="w-4 h-4 text-red-600 shrink-0" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">GPS Location Status:</p>
              <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                {coords ? `${coords.latitude}° N, ${coords.longitude}° E (${locationStatus})` : locationStatus}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAcquireLocation}
            disabled={locationLoading}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shrink-0 cursor-pointer"
          >
            {locationLoading ? 'Acquiring...' : 'Refresh Location'}
          </button>
        </div>

        {/* 4. Activation Button */}
        <div className="pt-2">
          {!isOnline && (
            <div className="mb-3 p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Offline Notice:</strong> Emergency SOS broadcasting is disabled because your device is offline.
                Please contact society gate security or dial 112 / 100 directly.
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            disabled={submitting || !isOnline}
            className={`w-full py-4 text-white font-black text-lg uppercase tracking-wider rounded-xl shadow-lg flex items-center justify-center gap-3 transition-transform ${
              !isOnline
                ? 'bg-slate-400 cursor-not-allowed opacity-60'
                : 'bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:opacity-50 cursor-pointer'
            }`}
          >
            <ShieldAlert className="w-6 h-6 animate-pulse" />
            <span>
              {submitting
                ? 'Triggering Emergency Alert...'
                : !isOnline
                ? 'Offline: Emergency SOS Disabled'
                : 'Activate Emergency SOS'}
            </span>
          </button>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center mt-2">
            Dispatches immediately &bull; Acknowledgment response window starts at 120 seconds
          </p>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertOctagon className="w-7 h-7" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Confirm SOS Emergency Alert</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Are you sure you want to broadcast an emergency alert for{' '}
                <strong className="text-slate-800 dark:text-slate-200">{categories.find((c) => c.id === category)?.label}</strong>?
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p>
                <strong className="text-slate-700 dark:text-slate-200">Location:</strong> {currentUser.flat_number || 'Palm Meadows'}
              </p>
              {coords && (
                <p>
                  <strong className="text-slate-700 dark:text-slate-200">GPS:</strong> {coords.latitude}, {coords.longitude}
                </p>
              )}
              {message && (
                <p>
                  <strong className="text-slate-700 dark:text-slate-200">Note:</strong> {message}
                </p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAndTrigger}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md cursor-pointer"
              >
                Yes, Send Alert Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
