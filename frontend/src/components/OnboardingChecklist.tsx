import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Shield,
  Phone,
  Building,
  Users,
  MapPin,
  Volume2,
  ChevronDown,
  ChevronUp,
  X,
  ArrowRight,
} from 'lucide-react';
import { User, EmergencyContact } from '../types/api';
import { emergencyAlarm } from '../services/audio';
import { geolocationService, GeolocationState } from '../services/geolocation';

interface OnboardingChecklistProps {
  currentUser: User;
  contacts: EmergencyContact[];
  onNavigateTab: (tab: string) => void;
  onClose?: () => void;
}

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  currentUser,
  contacts,
  onNavigateTab,
  onClose,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [geoState, setGeoState] = useState<GeolocationState>(() => geolocationService.getStoredState());
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoOutcomeMessage, setGeoOutcomeMessage] = useState<string | null>(null);
  const [geoOutcomeError, setGeoOutcomeError] = useState<string | null>(null);
  const [alarmVerified, setAlarmVerified] = useState<boolean>(() => emergencyAlarm.isSirenVerified());
  const [isSirenTesting, setIsSirenTesting] = useState(false);
  const [sirenOutcomeMessage, setSirenOutcomeMessage] = useState<string | null>(null);
  const [sirenOutcomeError, setSirenOutcomeError] = useState<string | null>(null);

  React.useEffect(() => {
    const unsub = emergencyAlarm.onAutoStop(() => {
      setIsSirenTesting(false);
      setAlarmVerified(emergencyAlarm.isSirenVerified());
    });
    return unsub;
  }, []);

  const primaryGuardianContact = contacts.find(
    (c) => c.priority_tier === 'PRIMARY' && Boolean(c.name?.trim()) && Boolean(c.phone_number?.trim())
  ) || (currentUser.primary_guardian?.name && currentUser.primary_guardian?.phone_number ? currentUser.primary_guardian : null);
  const hasPrimaryGuardian = Boolean(primaryGuardianContact);
  const secondaryGuardianContact = contacts.find(
    (c) => c.priority_tier === 'SECONDARY' && Boolean(c.name?.trim()) && Boolean(c.phone_number?.trim())
  ) || (currentUser.secondary_guardian?.name && currentUser.secondary_guardian?.phone_number ? currentUser.secondary_guardian : null);
  const hasSecondaryGuardian = Boolean(secondaryGuardianContact);
  const rosterContacts = contacts.filter(
    (c) => c.priority_tier === 'EMERGENCY' && Boolean(c.name?.trim()) && Boolean(c.phone_number?.trim())
  );
  const hasEmergencyContacts = rosterContacts.length > 0;
  const rawFlatNum =
    currentUser.flat_number ||
    currentUser.resident_profile?.flat_number ||
    currentUser.resident_profile?.flat_details?.flat_number;
  const isFlatValid = Boolean(
    rawFlatNum &&
    typeof rawFlatNum === 'string' &&
    rawFlatNum.trim() !== '' &&
    rawFlatNum.trim() !== '--'
  );
  const validFlatNum = isFlatValid && rawFlatNum ? rawFlatNum.trim() : null;
  const flatDisplayString =
    currentUser.resident_profile?.flat_display ||
    currentUser.flat_display ||
    (validFlatNum
      ? (currentUser.resident_profile?.flat_details?.tower_name
          ? `${currentUser.resident_profile.flat_details.tower_name} - Flat ${validFlatNum}`
          : `Flat ${validFlatNum}`)
      : null);
  const hasFlat = isFlatValid && Boolean(flatDisplayString);
  const hasSociety = !!(currentUser.society_name || currentUser.resident_profile?.society_details?.name);
  const isPhoneVerified = currentUser.is_phone_verified;

  const handleRequestLocation = async () => {
    setGeoLoading(true);
    setGeoOutcomeError(null);
    setGeoOutcomeMessage('Requesting device location from browser...');

    const result = await geolocationService.requestDeviceLocation();
    setGeoLoading(false);

    const updated = geolocationService.getStoredState();
    setGeoState(updated);

    if (result.success && result.coords) {
      setGeoOutcomeMessage(result.message);
      setGeoOutcomeError(null);
    } else {
      setGeoOutcomeError(result.message);
      setGeoOutcomeMessage(null);
    }
  };

  const handleToggleSirenTest = async () => {
    if (isSirenTesting) {
      emergencyAlarm.stopEmergencySiren();
      setIsSirenTesting(false);
      setSirenOutcomeMessage('Siren test stopped.');
      setSirenOutcomeError(null);
      return;
    }

    setIsSirenTesting(true);
    setSirenOutcomeError(null);
    setSirenOutcomeMessage('Playing loud emergency siren test (auto-stops in 3s)...');

    const result = await emergencyAlarm.playEmergencySiren(3.0);
    if (result.success) {
      setAlarmVerified(true);
      setSirenOutcomeMessage('Emergency siren alert played successfully on this device. (Ensure physical device volume is audible).');
      setSirenOutcomeError(null);
    } else {
      setIsSirenTesting(false);
      setSirenOutcomeError(result.message);
      setSirenOutcomeMessage(null);
    }
  };

  const checklistItems = [
    {
      id: 'phone',
      title: 'Verify Mobile Contact',
      description: isPhoneVerified ? 'Mobile number verified with OTP challenge' : 'Complete SMS phone verification for alerts',
      completed: isPhoneVerified,
      action: !isPhoneVerified ? () => onNavigateTab('profile') : undefined,
      actionLabel: 'Verify',
      icon: Phone,
    },
    {
      id: 'society',
      title: 'Confirm Society Membership',
      description: hasSociety ? `Joined ${currentUser.resident_profile?.society_details?.name || currentUser.society_name || 'Society'}` : 'Select registered residential society',
      completed: hasSociety,
      action: !hasSociety ? () => onNavigateTab('profile') : undefined,
      actionLabel: 'Set Society',
      icon: Building,
    },
    {
      id: 'flat',
      title: 'Confirm Block, Tower & Flat Number',
      description: hasFlat ? `Configured: ${flatDisplayString}` : 'Specify tower and unit for responder routing',
      completed: hasFlat,
      action: !hasFlat ? () => onNavigateTab('profile') : undefined,
      actionLabel: 'Set Unit',
      icon: Building,
    },
    {
      id: 'primary_guardian',
      title: 'Link Primary Guardian (Tier 1)',
      description: hasPrimaryGuardian
        ? `Primary caregiver: ${primaryGuardianContact?.name} (${primaryGuardianContact?.phone_number})`
        : 'Action required: Add your primary family contact or caregiver',
      completed: hasPrimaryGuardian,
      action: !hasPrimaryGuardian ? () => onNavigateTab('profile') : undefined,
      actionLabel: 'Add Guardian',
      icon: Shield,
    },
    {
      id: 'secondary_guardian',
      title: 'Configure Secondary Guardian (Tier 2)',
      description: hasSecondaryGuardian
        ? `Fallback caregiver: ${secondaryGuardianContact?.name} (${secondaryGuardianContact?.phone_number})`
        : 'Action required: Add secondary guardian for automated escalation',
      completed: hasSecondaryGuardian,
      action: !hasSecondaryGuardian ? () => onNavigateTab('profile') : undefined,
      actionLabel: 'Add Secondary',
      icon: Shield,
    },
    {
      id: 'contacts',
      title: 'Emergency Contacts Roster',
      description: hasEmergencyContacts
        ? `${rosterContacts.length} emergency contact(s) active in roster`
        : 'Action required: Add neighboring contacts or local physician',
      completed: hasEmergencyContacts,
      action: !hasEmergencyContacts ? () => onNavigateTab('contacts') : undefined,
      actionLabel: 'Add Contact',
      icon: Users,
    },
    {
      id: 'gps',
      title: 'Device Geolocation Permission',
      description: geoState.isGranted && geoState.coords
        ? `GPS active: ${geoState.coords.latitude.toFixed(4)}, ${geoState.coords.longitude.toFixed(4)} (±${Math.round(geoState.coords.accuracy)}m)`
        : geoOutcomeError || (geoState.outcome === 'DENIED' ? 'Location permission was denied. Tap to retry.' : 'Allow browser location access for emergency GPS dispatch'),
      completed: geoState.isGranted && geoState.coords !== null,
      action: handleRequestLocation,
      actionLabel: geoLoading ? 'Checking...' : geoState.isGranted ? 'Test GPS' : 'Allow GPS',
      icon: MapPin,
    },
    {
      id: 'siren',
      title: 'Loud Emergency Siren Verification',
      description: isSirenTesting
        ? 'Siren test active (auto-stops in 3s)...'
        : alarmVerified
        ? 'Audio siren verified on this device'
        : sirenOutcomeError || 'Test browser Web Audio emergency siren permission',
      completed: alarmVerified,
      action: handleToggleSirenTest,
      actionLabel: isSirenTesting ? 'Stop Siren' : alarmVerified ? 'Test Again' : 'Test Siren',
      icon: Volume2,
    },
  ];

  const completedCount = checklistItems.filter((i) => i.completed).length;
  const progressPercent = Math.round((completedCount / checklistItems.length) * 100);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden text-xs">
      <div className="p-4 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-transparent border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-sm">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Resident Onboarding Setup</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                {completedCount} of {checklistItems.length} Complete ({progressPercent}%)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Complete these steps to ensure rapid emergency dispatch. <em>SOS is always active and will not be blocked.</em>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={isExpanded ? 'Collapse' : 'Expand'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 space-y-2.5">
          {geoOutcomeMessage && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{geoOutcomeMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setGeoOutcomeMessage(null)}
                className="text-emerald-500 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {geoOutcomeError && (
            <div className="p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-xl text-[11px] font-semibold text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{geoOutcomeError}</span>
              </div>
              <button
                type="button"
                onClick={() => setGeoOutcomeError(null)}
                className="text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {sirenOutcomeMessage && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{sirenOutcomeMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setSirenOutcomeMessage(null)}
                className="text-emerald-500 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {sirenOutcomeError && (
            <div className="p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-xl text-[11px] font-semibold text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{sirenOutcomeError}</span>
              </div>
              <button
                type="button"
                onClick={() => setSirenOutcomeError(null)}
                className="text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {checklistItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                    item.completed
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/30 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className={`font-bold text-xs truncate ${item.completed ? 'text-emerald-950 dark:text-emerald-200' : 'text-slate-800 dark:text-slate-200'}`}>
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.description}</p>
                    </div>
                  </div>

                  {item.action && (
                    <button
                      type="button"
                      onClick={item.action}
                      className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0 transition-colors shadow-2xs cursor-pointer"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
