import React, { useState, useEffect } from 'react';
import {
  User as UserIcon,
  Building,
  Heart,
  Shield,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Phone,
  PhoneCall,
  Mail,
  Home,
  Edit2,
  UserPlus,
  Users,
  MapPin,
  Navigation,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { User, Tower, Flat, EmergencyContact } from '../types/api';
import { apiService } from '../services/api';
import { geolocationService, GeolocationState } from '../services/geolocation';
import { emergencyAlarm } from '../services/audio';

interface ProfileViewProps {
  currentUser: User;
  onUpdateUser: (updatedUser: User) => void;
  contacts?: EmergencyContact[];
  onContactsUpdated?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  onUpdateUser,
  contacts = [],
  onContactsUpdated,
}) => {
  const [medicalNotes, setMedicalNotes] = useState(
    currentUser.resident_profile?.critical_medical_notes ||
      'Cardiac history: Stent placed in 2024. Needs wheelchair/elevator support in power outage.'
  );
  const [bloodGroup, setBloodGroup] = useState(currentUser.resident_profile?.blood_group || 'O+');
  const [isSeniorCitizen, setIsSeniorCitizen] = useState(currentUser.resident_profile?.is_senior_citizen ?? true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Residential Unit Configuration
  const configuredFlat =
    currentUser.resident_profile?.flat_display ||
    currentUser.flat_display ||
    (currentUser.flat_number && currentUser.flat_number !== '--'
      ? `Flat ${currentUser.flat_number}`
      : null);
  const isUnitConfigured = Boolean(configuredFlat);

  const [isEditingUnit, setIsEditingUnit] = useState(!isUnitConfigured);
  const [unitFlatNumber, setUnitFlatNumber] = useState(
    currentUser.flat_number && currentUser.flat_number !== '--'
      ? currentUser.flat_number
      : (currentUser.resident_profile?.flat_details?.flat_number && currentUser.resident_profile.flat_details.flat_number !== '--'
          ? currentUser.resident_profile.flat_details.flat_number
          : '')
  );
  const [selectedTowerId, setSelectedTowerId] = useState<number | undefined>(
    currentUser.resident_profile?.flat_details?.tower
  );
  const [towers, setTowers] = useState<Tower[]>([]);
  const [availableFlats, setAvailableFlats] = useState<Flat[]>([]);
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitError, setUnitError] = useState<string | null>(null);
  const [unitSuccess, setUnitSuccess] = useState<string | null>(null);

  // Load towers for society
  useEffect(() => {
    const socId = currentUser.resident_profile?.society;
    if (socId) {
      apiService.getTowers(socId).then((t) => {
        setTowers(t);
        if (t.length > 0 && !selectedTowerId) {
          setSelectedTowerId(t[0].id);
        }
      });
    }
  }, [currentUser.resident_profile?.society]);

  // Load existing flats for tower
  useEffect(() => {
    const socId = currentUser.resident_profile?.society;
    if (socId && selectedTowerId) {
      apiService.getFlats(socId, selectedTowerId).then((flats) => {
        setAvailableFlats(flats.filter((f) => f.flat_number && f.flat_number !== '--'));
      });
    }
  }, [currentUser.resident_profile?.society, selectedTowerId]);

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNum = unitFlatNumber.trim();
    if (!cleanNum || cleanNum === '--') {
      setUnitError('Please enter a valid flat or unit number (e.g. 402, 12B). It cannot be empty or "--".');
      return;
    }

    setUnitLoading(true);
    setUnitError(null);
    setUnitSuccess(null);

    const matchedFlat = availableFlats.find(
      (f) => f.flat_number && f.flat_number.trim().toLowerCase() === cleanNum.toLowerCase()
    );

    const res = await apiService.updateProfile({
      resident_profile: {
        flat_number: cleanNum,
        tower_id: selectedTowerId,
        ...(matchedFlat ? { flat_id: matchedFlat.id } : {}),
      } as any,
    });

    setUnitLoading(false);
    if (res.success && res.user) {
      onUpdateUser(res.user);
      setUnitSuccess('Residential unit confirmed and updated successfully.');
      setIsEditingUnit(false);
      setTimeout(() => setUnitSuccess(null), 4000);
    } else {
      setUnitError(res.error || 'Failed to update residential unit.');
    }
  };

  // Primary Guardian (Tier 1) Configuration
  const primaryGuardian =
    contacts.find(
      (c) => c.priority_tier === 'PRIMARY' && Boolean(c.name?.trim()) && Boolean(c.phone_number?.trim())
    ) || currentUser.primary_guardian || null;

  const isGuardianConfigured = Boolean(primaryGuardian);
  const [isEditingGuardian, setIsEditingGuardian] = useState(!isGuardianConfigured);
  const [guardianName, setGuardianName] = useState(primaryGuardian?.name || '');
  const [guardianPhone, setGuardianPhone] = useState(primaryGuardian?.phone_number || '');
  const [guardianRelationship, setGuardianRelationship] = useState(primaryGuardian?.relationship || 'Spouse');
  const [guardianEmail, setGuardianEmail] = useState(primaryGuardian?.email || '');
  const [guardianLoading, setGuardianLoading] = useState(false);
  const [guardianSuccess, setGuardianSuccess] = useState<string | null>(null);
  const [guardianError, setGuardianError] = useState<string | null>(null);

  useEffect(() => {
    if (primaryGuardian) {
      setGuardianName(primaryGuardian.name || '');
      setGuardianPhone(primaryGuardian.phone_number || '');
      setGuardianRelationship(primaryGuardian.relationship || 'Spouse');
      setGuardianEmail(primaryGuardian.email || '');
    }
  }, [primaryGuardian?.id, primaryGuardian?.name, primaryGuardian?.phone_number]);

  const handleSaveGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guardianName.trim();
    const cleanPhone = guardianPhone.trim();

    if (!cleanName) {
      setGuardianError('Please enter the primary guardian full name.');
      setGuardianSuccess(null);
      return;
    }
    if (!cleanPhone) {
      setGuardianError('Please enter a valid primary contact phone number.');
      setGuardianSuccess(null);
      return;
    }

    const normalizedPhone = cleanPhone.replace(/[\s\-]/g, '');
    if (!/^\+?1?\d{9,15}$/.test(normalizedPhone)) {
      setGuardianError('Phone number must be formatted with 9-15 digits (e.g. +919876543210 or 9876543210).');
      setGuardianSuccess(null);
      return;
    }

    setGuardianLoading(true);
    setGuardianError(null);
    setGuardianSuccess(null);

    // Identify existing primary contact to prevent duplicate creation
    const existingContact =
      (primaryGuardian?.id ? primaryGuardian : null) ||
      contacts.find((c) => c.priority_tier === 'PRIMARY');

    let saveResult: { success: boolean; contact?: EmergencyContact; error?: string };

    try {
      if (existingContact?.id) {
        // Edit existing primary guardian in-place
        saveResult = await apiService.updateEmergencyContact(existingContact.id, {
          name: cleanName,
          phone_number: normalizedPhone,
          relationship: guardianRelationship.trim() || 'Primary Caregiver',
          email: guardianEmail.trim() || undefined,
          priority_tier: 'PRIMARY',
        });
      } else {
        // Create new primary guardian contact
        saveResult = await apiService.addEmergencyContact({
          name: cleanName,
          phone_number: normalizedPhone,
          relationship: guardianRelationship.trim() || 'Primary Caregiver',
          email: guardianEmail.trim() || undefined,
          priority_tier: 'PRIMARY',
        });
      }
    } catch (saveErr) {
      setGuardianLoading(false);
      setGuardianSuccess(null);
      setGuardianError(
        saveErr instanceof Error
          ? `Failed to save primary guardian: ${saveErr.message}`
          : 'Network error occurred while saving guardian details.'
      );
      return;
    }

    if (!saveResult.success) {
      setGuardianLoading(false);
      setGuardianSuccess(null);
      setGuardianError(saveResult.error || 'Failed to save primary guardian details.');
      return;
    }

    // Single clear success state upon successful database save
    setGuardianError(null);
    setGuardianSuccess('Primary Guardian (Tier 1) details saved and linked successfully.');
    setIsEditingGuardian(false);

    // Refresh contacts roster across application
    if (onContactsUpdated) {
      try {
        await onContactsUpdated();
      } catch (refreshErr) {
        console.warn('[ProfileView] Contacts roster refresh failed:', refreshErr);
      }
    }

    // Refresh user profile object
    try {
      const updatedUser = await apiService.getProfile();
      if (updatedUser) {
        onUpdateUser(updatedUser);
      }
    } catch (profErr) {
      console.warn('[ProfileView] User profile re-fetch failed:', profErr);
    }

    setGuardianLoading(false);
    setTimeout(() => setGuardianSuccess(null), 4000);
  };

  // Secondary Guardian (Tier 2) Configuration
  const secondaryGuardian =
    contacts.find(
      (c) => c.priority_tier === 'SECONDARY' && Boolean(c.name?.trim()) && Boolean(c.phone_number?.trim())
    ) || currentUser.secondary_guardian || null;

  const isSecondaryGuardianConfigured = Boolean(secondaryGuardian);
  const [isEditingSecondaryGuardian, setIsEditingSecondaryGuardian] = useState(!isSecondaryGuardianConfigured);
  const [secondaryGuardianName, setSecondaryGuardianName] = useState(secondaryGuardian?.name || '');
  const [secondaryGuardianPhone, setSecondaryGuardianPhone] = useState(secondaryGuardian?.phone_number || '');
  const [secondaryGuardianRelationship, setSecondaryGuardianRelationship] = useState(secondaryGuardian?.relationship || 'Daughter');
  const [secondaryGuardianEmail, setSecondaryGuardianEmail] = useState(secondaryGuardian?.email || '');
  const [secondaryGuardianLoading, setSecondaryGuardianLoading] = useState(false);
  const [secondaryGuardianSuccess, setSecondaryGuardianSuccess] = useState<string | null>(null);
  const [secondaryGuardianError, setSecondaryGuardianError] = useState<string | null>(null);

  useEffect(() => {
    if (secondaryGuardian) {
      setSecondaryGuardianName(secondaryGuardian.name || '');
      setSecondaryGuardianPhone(secondaryGuardian.phone_number || '');
      setSecondaryGuardianRelationship(secondaryGuardian.relationship || 'Secondary Caregiver');
      setSecondaryGuardianEmail(secondaryGuardian.email || '');
    }
  }, [secondaryGuardian?.id, secondaryGuardian?.name, secondaryGuardian?.phone_number]);

  const handleSaveSecondaryGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = secondaryGuardianName.trim();
    const cleanPhone = secondaryGuardianPhone.trim();

    if (!cleanName) {
      setSecondaryGuardianError('Please enter the secondary guardian full name.');
      setSecondaryGuardianSuccess(null);
      return;
    }
    if (!cleanPhone) {
      setSecondaryGuardianError('Please enter a valid secondary contact phone number.');
      setSecondaryGuardianSuccess(null);
      return;
    }

    const normalizedPhone = cleanPhone.replace(/[\s\-]/g, '');
    if (!/^\+?1?\d{9,15}$/.test(normalizedPhone)) {
      setSecondaryGuardianError('Phone number must be formatted with 9-15 digits (e.g. +919876543210 or 9876543210).');
      setSecondaryGuardianSuccess(null);
      return;
    }

    setSecondaryGuardianLoading(true);
    setSecondaryGuardianError(null);
    setSecondaryGuardianSuccess(null);

    // Identify existing secondary contact to prevent duplicate creation or overwriting primary guardian
    const existingContact =
      (secondaryGuardian?.id ? secondaryGuardian : null) ||
      contacts.find((c) => c.priority_tier === 'SECONDARY');

    let saveResult: { success: boolean; contact?: EmergencyContact; error?: string };

    try {
      if (existingContact?.id) {
        // Edit existing secondary guardian in-place
        saveResult = await apiService.updateEmergencyContact(existingContact.id, {
          name: cleanName,
          phone_number: normalizedPhone,
          relationship: secondaryGuardianRelationship.trim() || 'Secondary Caregiver',
          email: secondaryGuardianEmail.trim() || undefined,
          priority_tier: 'SECONDARY',
        });
      } else {
        // Create new secondary guardian contact
        saveResult = await apiService.addEmergencyContact({
          name: cleanName,
          phone_number: normalizedPhone,
          relationship: secondaryGuardianRelationship.trim() || 'Secondary Caregiver',
          email: secondaryGuardianEmail.trim() || undefined,
          priority_tier: 'SECONDARY',
        });
      }
    } catch (saveErr) {
      setSecondaryGuardianLoading(false);
      setSecondaryGuardianSuccess(null);
      setSecondaryGuardianError(
        saveErr instanceof Error
          ? `Failed to save secondary guardian: ${saveErr.message}`
          : 'Network error occurred while saving secondary guardian details.'
      );
      return;
    }

    if (!saveResult.success) {
      setSecondaryGuardianLoading(false);
      setSecondaryGuardianSuccess(null);
      setSecondaryGuardianError(saveResult.error || 'Failed to save secondary guardian details.');
      return;
    }

    setSecondaryGuardianError(null);
    setSecondaryGuardianSuccess('Secondary Guardian (Tier 2) details saved and linked successfully.');
    setIsEditingSecondaryGuardian(false);

    // Refresh contacts roster across application
    if (onContactsUpdated) {
      try {
        await onContactsUpdated();
      } catch (refreshErr) {
        console.warn('[ProfileView] Contacts roster refresh failed:', refreshErr);
      }
    }

    // Refresh user profile object
    try {
      const updatedUser = await apiService.getProfile();
      if (updatedUser) {
        onUpdateUser(updatedUser);
      }
    } catch (profErr) {
      console.warn('[ProfileView] User profile re-fetch failed:', profErr);
    }

    setSecondaryGuardianLoading(false);
    setTimeout(() => setSecondaryGuardianSuccess(null), 4000);
  };

  // Tier 3 Backup Emergency Contacts Roster
  const rosterContacts = contacts.filter((c) => c.priority_tier === 'EMERGENCY');

  // Device Geolocation Setup
  const [geoState, setGeoState] = useState<GeolocationState>(() => geolocationService.getStoredState());
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoSuccessMsg, setGeoSuccessMsg] = useState<string | null>(null);
  const [geoErrorMsg, setGeoErrorMsg] = useState<string | null>(null);

  const handleRequestLocation = async () => {
    setGeoLoading(true);
    setGeoErrorMsg(null);
    setGeoSuccessMsg(null);

    const res = await geolocationService.requestDeviceLocation();
    setGeoLoading(false);

    const updated = geolocationService.getStoredState();
    setGeoState(updated);

    if (res.success && res.coords) {
      setGeoSuccessMsg(res.message);
      setGeoErrorMsg(null);
      setTimeout(() => setGeoSuccessMsg(null), 5000);
    } else {
      setGeoErrorMsg(res.message);
      setGeoSuccessMsg(null);
    }
  };

  // Loud Emergency Siren Verification Setup
  const [sirenVerified, setSirenVerified] = useState<boolean>(() => emergencyAlarm.isSirenVerified());
  const [isSirenTesting, setIsSirenTesting] = useState(false);
  const [sirenSuccessMsg, setSirenSuccessMsg] = useState<string | null>(null);
  const [sirenErrorMsg, setSirenErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = emergencyAlarm.onAutoStop(() => {
      setIsSirenTesting(false);
      setSirenVerified(emergencyAlarm.isSirenVerified());
    });
    return unsub;
  }, []);

  const handleToggleSiren = async () => {
    if (isSirenTesting) {
      emergencyAlarm.stopEmergencySiren();
      setIsSirenTesting(false);
      setSirenSuccessMsg('Siren test stopped.');
      setSirenErrorMsg(null);
      return;
    }

    setIsSirenTesting(true);
    setSirenErrorMsg(null);
    setSirenSuccessMsg('Playing loud emergency siren test (auto-stops in 3s)...');

    const res = await emergencyAlarm.playEmergencySiren(3.0);
    if (res.success) {
      setSirenVerified(true);
      setSirenSuccessMsg('Emergency siren alert played successfully on this device. (Ensure physical device volume is audible).');
      setSirenErrorMsg(null);
      setTimeout(() => setSirenSuccessMsg(null), 6000);
    } else {
      setIsSirenTesting(false);
      setSirenErrorMsg(res.message);
      setSirenSuccessMsg(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const res = await apiService.updateProfile({
      resident_profile: {
        critical_medical_notes: medicalNotes,
        blood_group: bloodGroup,
        is_senior_citizen: isSeniorCitizen,
      } as any,
    });

    setLoading(false);
    if (res.success && res.user) {
      onUpdateUser(res.user);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } else {
      setErrorMsg(res.error || 'Failed to update profile vitals.');
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white font-bold text-xl flex items-center justify-center shadow-md">
              {currentUser.first_name?.[0] || currentUser.username?.[0]}
              {currentUser.last_name?.[0] || ''}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {currentUser.first_name || currentUser.username} {currentUser.last_name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                <span className="font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full">
                  {currentUser.primary_role.replace('_', ' ')}
                </span>
                <span>&bull;</span>
                <span className="font-mono text-slate-600 dark:text-slate-300">{currentUser.phone_number}</span>
              </p>
            </div>
          </div>

          <div className="text-right sm:self-center self-start">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Verified Resident
            </span>
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>Profile and emergency vitals updated successfully.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Account Identity & Residency Unit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Unit Card */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5">
              <Home className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Residential Unit &amp; Society
            </h3>
            {currentUser.primary_role === 'RESIDENT' && !isEditingUnit && (
              <button
                type="button"
                onClick={() => setIsEditingUnit(true)}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1"
              >
                <Edit2 className="w-3 h-3" />
                <span>{isUnitConfigured ? 'Change Unit' : 'Configure Unit'}</span>
              </button>
            )}
          </div>

          {unitSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{unitSuccess}</span>
            </div>
          )}

          {unitError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <span>{unitError}</span>
            </div>
          )}

          {!isEditingUnit ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Society:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {currentUser.resident_profile?.society_details?.name || currentUser.society_name || 'Assigned Society'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 items-center">
                <span className="text-slate-500 dark:text-slate-400">Flat / Unit:</span>
                {isUnitConfigured ? (
                  <span className="font-semibold text-slate-900 dark:text-white">{configuredFlat}</span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                    Action Required (Not Configured)
                  </span>
                )}
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Tower:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {currentUser.resident_profile?.flat_details?.tower_name || 'Tower 1'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Occupancy Type:</span>
                <span className="font-semibold text-slate-900 dark:text-white">Owner-Occupied</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveUnit} className="space-y-3 pt-1 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tower / Block</label>
                <select
                  value={selectedTowerId || ''}
                  onChange={(e) => setSelectedTowerId(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {towers.length > 0 ? (
                    towers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))
                  ) : (
                    <option value="">Tower 1 (Default)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Flat / Unit Number</label>
                <input
                  type="text"
                  required
                  value={unitFlatNumber}
                  onChange={(e) => setUnitFlatNumber(e.target.value)}
                  placeholder="e.g. 402, 101, Villa 5"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {availableFlats.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Or select an existing registered unit:
                    </label>
                    <select
                      value={availableFlats.some((f) => f.flat_number === unitFlatNumber) ? unitFlatNumber : ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          setUnitFlatNumber(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Choose existing flat in {towers.find((t) => t.id === selectedTowerId)?.name || 'tower'} --</option>
                      {availableFlats.map((f) => (
                        <option key={f.id} value={f.flat_number}>
                          Flat {f.flat_number} (Floor {f.floor || 1})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={unitLoading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 text-xs"
                >
                  {unitLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Unit</span>
                </button>
                {isUnitConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingUnit(false);
                      setUnitError(null);
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Verification Card */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            Contact &amp; Verification
          </h3>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Phone:</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">{currentUser.phone_number}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Email:</span>
              <span className="font-semibold text-slate-900 dark:text-white">{currentUser.email}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">SMS Alerts:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Active (Verified)</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500 dark:text-slate-400">Society Admin Approval:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Approved</span>
            </div>
          </div>
        </div>
      </div>


      {/* Primary Guardian (Tier 1) Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-600" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>Primary Guardian (Tier 1 Caregiver)</span>
                {isGuardianConfigured ? (
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                    Configured (Active)
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                    Action Required
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                First recipient notified immediately (T0) via Push, SMS, and Automated Call during any SOS activation.
              </p>
            </div>
          </div>

          {!isEditingGuardian && isGuardianConfigured && (
            <button
              type="button"
              onClick={() => {
                setIsEditingGuardian(true);
                setGuardianError(null);
                setGuardianSuccess(null);
              }}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-xl transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Guardian</span>
            </button>
          )}
        </div>

        {guardianSuccess && !guardianError && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{guardianSuccess}</span>
          </div>
        )}

        {guardianError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{guardianError}</span>
          </div>
        )}

        {!isEditingGuardian && isGuardianConfigured ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Guardian Name</span>
              <span className="font-bold text-slate-900 dark:text-white text-sm mt-0.5 block">{primaryGuardian?.name}</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">Relationship: {primaryGuardian?.relationship || 'Primary Caregiver'}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Emergency Contact Phone</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white text-sm mt-0.5 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{primaryGuardian?.phone_number}</span>
              </span>
              {primaryGuardian?.email && (
                <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">{primaryGuardian.email}</span>
              )}
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Escalation Tier</span>
              <span className="text-red-700 dark:text-red-400 font-bold text-xs mt-0.5 block">Tier 1 &bull; Immediate T0 Alert</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">Channels: Push, SMS &amp; Phone Call</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveGuardian} className="space-y-4 text-xs bg-slate-50/60 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Guardian Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="e.g. Anita Sharma, Rajesh Verma"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Relationship to Resident <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span>
                </label>
                <select
                  value={guardianRelationship}
                  onChange={(e) => setGuardianRelationship(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="Spouse">Spouse</option>
                  <option value="Son">Son</option>
                  <option value="Daughter">Daughter</option>
                  <option value="Parent">Parent</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Close Friend">Close Friend</option>
                  <option value="Neighbor">Neighbor</option>
                  <option value="Primary Caregiver">Primary Caregiver</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210 or 9876543210"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-mono text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Format: E.164 (+91 9999999999) or standard 10-digit mobile number.
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Guardian Email Address <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  placeholder="e.g. guardian@example.com"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={guardianLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 text-xs"
              >
                {guardianLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{primaryGuardian?.id ? 'Update Primary Guardian' : 'Save Primary Guardian'}</span>
              </button>

              {isGuardianConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingGuardian(false);
                    setGuardianError(null);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Secondary Guardian (Tier 2) Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>Secondary Guardian (Tier 2 Caregiver)</span>
                {isSecondaryGuardianConfigured ? (
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                    Configured (Active)
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                    Action Required
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Fallback caregiver notified automatically (+120s Escalation) if Primary Guardian is unreachable or fails to acknowledge.
              </p>
            </div>
          </div>

          {!isEditingSecondaryGuardian && isSecondaryGuardianConfigured && (
            <button
              type="button"
              onClick={() => {
                setIsEditingSecondaryGuardian(true);
                setSecondaryGuardianError(null);
                setSecondaryGuardianSuccess(null);
              }}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-xl transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Secondary Guardian</span>
            </button>
          )}
        </div>

        {secondaryGuardianSuccess && !secondaryGuardianError && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{secondaryGuardianSuccess}</span>
          </div>
        )}

        {secondaryGuardianError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{secondaryGuardianError}</span>
          </div>
        )}

        {!isEditingSecondaryGuardian && isSecondaryGuardianConfigured ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Guardian Name</span>
              <span className="font-bold text-slate-900 dark:text-white text-sm mt-0.5 block">{secondaryGuardian?.name}</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">Relationship: {secondaryGuardian?.relationship || 'Secondary Caregiver'}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Emergency Contact Phone</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white text-sm mt-0.5 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{secondaryGuardian?.phone_number}</span>
              </span>
              {secondaryGuardian?.email && (
                <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">{secondaryGuardian.email}</span>
              )}
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Escalation Tier</span>
              <span className="text-amber-700 dark:text-amber-400 font-bold text-xs mt-0.5 block">Tier 2 &bull; +120s Automated Escalation</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">Channels: Push, SMS &amp; Phone Call</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveSecondaryGuardian} className="space-y-4 text-xs bg-slate-50/60 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Secondary Guardian Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={secondaryGuardianName}
                  onChange={(e) => setSecondaryGuardianName(e.target.value)}
                  placeholder="e.g. Rahul Verma, Maya Patel"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Relationship to Resident <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span>
                </label>
                <select
                  value={secondaryGuardianRelationship}
                  onChange={(e) => setSecondaryGuardianRelationship(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Daughter">Daughter</option>
                  <option value="Son">Son</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Parent">Parent</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Close Friend">Close Friend</option>
                  <option value="Neighbor">Neighbor</option>
                  <option value="Secondary Caregiver">Secondary Caregiver</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={secondaryGuardianPhone}
                  onChange={(e) => setSecondaryGuardianPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210 or 9876543210"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-mono text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Format: E.164 (+91 9999999999) or standard 10-digit mobile number.
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Guardian Email Address <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  type="email"
                  value={secondaryGuardianEmail}
                  onChange={(e) => setSecondaryGuardianEmail(e.target.value)}
                  placeholder="e.g. secondary.guardian@example.com"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={secondaryGuardianLoading}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50 text-xs"
              >
                {secondaryGuardianLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{secondaryGuardian?.id ? 'Update Secondary Guardian' : 'Save Secondary Guardian'}</span>
              </button>

              {isSecondaryGuardianConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingSecondaryGuardian(false);
                    setSecondaryGuardianError(null);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Emergency Contacts Roster (Tier 3 Backup Contacts) Overview Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>Emergency Contacts Roster (Tier 3 Backup Contacts)</span>
                {rosterContacts.length > 0 ? (
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                    {rosterContacts.length} Active in Roster
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-full">
                    Action Recommended
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Additional neighbors, building wardens, or local physician alerted if tier 1 &amp; 2 escalation requires neighborhood support.
              </p>
            </div>
          </div>
        </div>

        {rosterContacts.length === 0 ? (
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-5 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <Users className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
            <p className="font-bold text-slate-700 dark:text-slate-300">No Backup Contacts Configured Yet</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Open the Emergency Contacts tab from the navigation menu to add neighbors, building wardens, or local physician to your roster.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {rosterContacts.map((contact) => (
              <div key={contact.id} className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex items-start justify-between">
                  <span className="font-bold text-slate-900 dark:text-white block truncate">{contact.name}</span>
                  <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-1.5 py-0.5 rounded-md shrink-0">
                    {contact.relationship}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  <PhoneCall className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span>{contact.phone_number}</span>
                </div>
                {contact.email && (
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{contact.email}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Device Geolocation & Emergency GPS Dispatch Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>Device Geolocation &amp; Emergency Dispatch (GPS)</span>
                {geoState.isGranted && geoState.coords ? (
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                    GPS Active (Verified)
                  </span>
                ) : geoState.outcome === 'DENIED' ? (
                  <span className="text-[10px] font-bold text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-2 py-0.5 rounded-full">
                    Permission Denied
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                    Action Required
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Coordinates are acquired on-demand during active SOS alerts to guide responders to your exact device location. No background tracking is performed.
              </p>
            </div>
          </div>
        </div>

        {geoSuccessMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{geoSuccessMsg}</span>
          </div>
        )}

        {geoErrorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{geoErrorMsg}</span>
          </div>
        )}

        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-4 text-xs space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Permission Status</span>
              <span className="font-bold text-slate-900 dark:text-white text-sm mt-0.5 block">
                {geoState.isGranted ? 'Access Granted' : geoState.outcome === 'DENIED' ? 'Access Denied' : 'Not Requested'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                {geoState.isGranted ? 'Ready for emergency SOS dispatch' : 'Allow access in browser'}
              </span>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Device Coordinates</span>
              {geoState.coords ? (
                <span className="font-mono font-bold text-slate-900 dark:text-white text-sm mt-0.5 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{geoState.coords.latitude.toFixed(4)}, {geoState.coords.longitude.toFixed(4)}</span>
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500 font-mono text-xs mt-0.5 block">--</span>
              )}
              {geoState.coords && (
                <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">
                  Accuracy: ±{Math.round(geoState.coords.accuracy)}m
                </span>
              )}
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Emergency Dispatch Integration</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold text-xs mt-0.5 block">
                {geoState.isGranted ? 'Automatic GPS Tagging' : 'Fallback Society Routing'}
              </span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">
                Included in SOSAlert payload
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {geoState.coords?.timestamp
                ? `Last verified at ${new Date(geoState.coords.timestamp).toLocaleTimeString()}`
                : 'Click button to verify device GPS coordinates.'}
            </p>

            <button
              type="button"
              onClick={handleRequestLocation}
              disabled={geoLoading}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-sm shrink-0"
            >
              {geoLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{geoLoading ? 'Acquiring GPS...' : geoState.isGranted ? 'Test / Re-verify GPS Location' : 'Enable Device Location Access'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Loud Emergency Siren Verification Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <span>Loud Emergency Siren Verification</span>
                {sirenVerified ? (
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                    Verified on this Device
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
                    Not Tested
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Tests the high-priority audio alarm synthesizer built into your browser. This test does not create an incident or trigger an emergency dispatch.
              </p>
            </div>
          </div>
        </div>

        {sirenSuccessMsg && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{sirenSuccessMsg}</span>
          </div>
        )}

        {sirenErrorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{sirenErrorMsg}</span>
          </div>
        )}

        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-4 text-xs space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Audio Synthesizer</span>
              <span className="font-bold text-slate-900 dark:text-white text-sm mt-0.5 block">
                {emergencyAlarm.isSupported() ? 'Web Audio Supported' : 'Unsupported Browser'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                Native dual-tone 900Hz / 2.8Hz LFO
              </span>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Test Safety</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold text-sm mt-0.5 block">
                Non-Dispatch Mode
              </span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">
                3-second controlled auto-cutoff
              </span>
            </div>

            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-bold uppercase tracking-wider">Hardware Volume Notice</span>
              <span className="text-slate-700 dark:text-slate-300 font-semibold text-xs mt-0.5 block">
                Manual Check Required
              </span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 block">
                Device mute switch / physical volume
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              <em>Note: Software verification confirms the browser audio pipeline. Physical speaker volume and hardware mute switches must be verified manually on your device.</em>
            </p>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleSiren}
                className={`px-3.5 py-2 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-sm ${
                  isSirenTesting
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : sirenVerified
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                }`}
              >
                {isSirenTesting ? <VolumeX className="w-3.5 h-3.5 animate-pulse" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>
                  {isSirenTesting ? 'Stop Siren' : sirenVerified ? 'Test Emergency Siren Again' : 'Test Emergency Siren'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Emergency Medical Vitals Form */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-600" />
            Emergency Medical Vitals (For First Responders)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            This confidential medical information is only disclosed to your assigned caregivers and responding medical personnel during an active SOS emergency.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-slate-800 dark:text-slate-200 block mb-1">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <option value="A+">A Positive (A+)</option>
                <option value="A-">A Negative (A-)</option>
                <option value="B+">B Positive (B+)</option>
                <option value="B-">B Negative (B-)</option>
                <option value="AB+">AB Positive (AB+)</option>
                <option value="AB-">AB Negative (AB-)</option>
                <option value="O+">O Positive (O+)</option>
                <option value="O-">O Negative (O-)</option>
              </select>
            </div>

            <div className="flex items-center gap-3 pt-6">
              <label className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSeniorCitizen}
                  onChange={(e) => setIsSeniorCitizen(e.target.checked)}
                  className="w-4 h-4 rounded text-red-600 focus:ring-red-500"
                />
                <span>Senior Citizen Resident (Age 65+)</span>
              </label>
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-800 dark:text-slate-200 block mb-1">
              Critical Medical Conditions, Allergies &amp; Mobility Constraints
            </label>
            <textarea
              rows={4}
              value={medicalNotes}
              onChange={(e) => setMedicalNotes(e.target.value)}
              placeholder="e.g. Pacemaker, diabetic, penicillin allergy, uses walker, emergency key with neighbor in Flat 401..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              Provides paramedics and volunteers vital guidance on stairwell evacuations and medication contraindications.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Saving to Database...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Update Medical Vitals</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
