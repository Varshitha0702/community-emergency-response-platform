import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Users,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Layers,
  FileText,
  BadgeCheck,
  AlertTriangle,
  Plus,
  Loader2,
  AlertCircle,
  X,
  Building,
  Home,
  UserCheck,
  UserMinus,
  Radio,
  UserPlus,
  Shield,
} from 'lucide-react';
import { User, Incident, Society, SocietyCreatePayload, Block, Tower, Flat, SocietyResident, SecurityPersonnel, StaffRole, ShiftType } from '../types/api';
import { apiService } from '../services/api';

interface AdminViewProps {
  currentUser: User;
  incidents: Incident[];
}

export const AdminView: React.FC<AdminViewProps> = ({ currentUser, incidents }) => {
  const [activeTab, setActiveTab] = useState<'approvals' | 'structure' | 'security' | 'escalation' | 'audit'>('approvals');

  const isAuthorizedAdmin =
    currentUser.primary_role === 'SOCIETY_ADMIN' ||
    currentUser.primary_role === 'PLATFORM_ADMIN' ||
    Boolean(currentUser.is_superuser || currentUser.is_staff);

  // Real Society Structure (Blocks, Towers, Flats) & Residents State
  const [societies, setSocieties] = useState<Society[]>([]);
  const [selectedSocietyId, setSelectedSocietyId] = useState<number | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [towers, setTowers] = useState<Tower[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [residents, setResidents] = useState<SocietyResident[]>([]);
  const [securityStaff, setSecurityStaff] = useState<SecurityPersonnel[]>([]);
  const [selectedTowerFilter, setSelectedTowerFilter] = useState<number | 'ALL'>('ALL');
  const [loadingStructure, setLoadingStructure] = useState<boolean>(false);
  const [structureError, setStructureError] = useState<string | null>(null);
  const [structureSuccess, setStructureSuccess] = useState<string | null>(null);

  // Modals state: Society Registration
  const [showSocietyModal, setShowSocietyModal] = useState<boolean>(false);
  const [newSocName, setNewSocName] = useState<string>('');
  const [newSocCode, setNewSocCode] = useState<string>('');
  const [newSocAddress1, setNewSocAddress1] = useState<string>('');
  const [newSocAddress2, setNewSocAddress2] = useState<string>('');
  const [newSocCity, setNewSocCity] = useState<string>('');
  const [newSocState, setNewSocState] = useState<string>('');
  const [newSocPostalCode, setNewSocPostalCode] = useState<string>('');
  const [newSocPhone, setNewSocPhone] = useState<string>('');
  const [newSocLat, setNewSocLat] = useState<string>('');
  const [newSocLng, setNewSocLng] = useState<string>('');
  const [submittingSociety, setSubmittingSociety] = useState<boolean>(false);
  const [societyFormError, setSocietyFormError] = useState<string | null>(null);

  // Modals state: Block
  const [showBlockModal, setShowBlockModal] = useState<boolean>(false);
  const [newBlockName, setNewBlockName] = useState<string>('');
  const [newBlockDescription, setNewBlockDescription] = useState<string>('');
  const [submittingBlock, setSubmittingBlock] = useState<boolean>(false);
  const [blockFormError, setBlockFormError] = useState<string | null>(null);

  // Modals state: Tower
  const [showTowerModal, setShowTowerModal] = useState<boolean>(false);
  const [newTowerName, setNewTowerName] = useState<string>('');
  const [newTowerBlockId, setNewTowerBlockId] = useState<number | ''>('');
  const [newTowerFloors, setNewTowerFloors] = useState<number>(10);
  const [newTowerElevator, setNewTowerElevator] = useState<boolean>(true);
  const [submittingTower, setSubmittingTower] = useState<boolean>(false);
  const [towerFormError, setTowerFormError] = useState<string | null>(null);

  // Modals state: Flat
  const [showFlatModal, setShowFlatModal] = useState<boolean>(false);
  const [newFlatTowerId, setNewFlatTowerId] = useState<number | ''>('');
  const [newFlatNumber, setNewFlatNumber] = useState<string>('');
  const [newFlatFloor, setNewFlatFloor] = useState<number>(1);
  const [newFlatIntercom, setNewFlatIntercom] = useState<string>('');
  const [newFlatOccupancy, setNewFlatOccupancy] = useState<string>('VACANT');
  const [submittingFlat, setSubmittingFlat] = useState<boolean>(false);
  const [flatFormError, setFlatFormError] = useState<string | null>(null);

  // Modals state: Map Resident to Flat
  const [showMapModal, setShowMapModal] = useState<boolean>(false);
  const [mappingFlat, setMappingFlat] = useState<Flat | null>(null);
  const [mappingResidentId, setMappingResidentId] = useState<number | ''>('');
  const [submittingMap, setSubmittingMap] = useState<boolean>(false);
  const [mapError, setMapError] = useState<string | null>(null);

  // Modals state: Security Personnel Registration
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [secUsername, setSecUsername] = useState<string>('');
  const [secEmail, setSecEmail] = useState<string>('');
  const [secPassword, setSecPassword] = useState<string>('');
  const [secFirstName, setSecFirstName] = useState<string>('');
  const [secLastName, setSecLastName] = useState<string>('');
  const [secPhone, setSecPhone] = useState<string>('');
  const [secEmployeeId, setSecEmployeeId] = useState<string>('');
  const [secStaffRole, setSecStaffRole] = useState<'SECURITY_GUARD' | 'SECURITY_SUPERVISOR' | 'FACILITY_MANAGER'>('SECURITY_GUARD');
  const [secShiftType, setSecShiftType] = useState<ShiftType>('DAY');
  const [secRadioChannel, setSecRadioChannel] = useState<string>('Channel 1');
  const [secIsOnDuty, setSecIsOnDuty] = useState<boolean>(true);
  const [submittingSecurity, setSubmittingSecurity] = useState<boolean>(false);
  const [securityFormError, setSecurityFormError] = useState<string | null>(null);

  const fetchStructureData = useCallback(async (socId: number) => {
    setLoadingStructure(true);
    setStructureError(null);
    try {
      const [fetchedBlocks, fetchedTowers, fetchedFlats, fetchedResidents, fetchedSecurity] = await Promise.all([
        apiService.getBlocks(socId),
        apiService.getTowers(socId),
        apiService.getFlats(socId),
        apiService.getSocietyResidents(socId),
        apiService.getSecurityStaff(socId),
      ]);
      setBlocks(fetchedBlocks);
      setTowers(fetchedTowers);
      setFlats(fetchedFlats);
      setResidents(fetchedResidents);
      setSecurityStaff(fetchedSecurity);
    } catch {
      setStructureError('Failed to load society structure, flats, residents, and security roster.');
    } finally {
      setLoadingStructure(false);
    }
  }, []);

  useEffect(() => {
    const initSocieties = async () => {
      const socs = await apiService.getSocieties();
      setSocieties(socs);
      const defaultSocId =
        currentUser.staff_profile?.society ||
        currentUser.resident_profile?.society ||
        (socs.length > 0 ? socs[0].id : null);
      if (defaultSocId) {
        setSelectedSocietyId(defaultSocId);
        fetchStructureData(defaultSocId);
      }
    };
    initSocieties();
  }, [currentUser, fetchStructureData]);

  const handleSocietyChange = (socId: number) => {
    setSelectedSocietyId(socId);
    fetchStructureData(socId);
  };

  const handleCreateSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSocName.trim()) {
      setSocietyFormError('Society name is required.');
      return;
    }
    if (!newSocCode.trim()) {
      setSocietyFormError('Registration code is required.');
      return;
    }
    if (!newSocAddress1.trim()) {
      setSocietyFormError('Address line 1 is required.');
      return;
    }
    if (!newSocCity.trim()) {
      setSocietyFormError('City is required.');
      return;
    }
    if (!newSocState.trim()) {
      setSocietyFormError('State is required.');
      return;
    }
    if (!newSocPostalCode.trim()) {
      setSocietyFormError('Postal code is required.');
      return;
    }
    if (!newSocPhone.trim()) {
      setSocietyFormError('Emergency desk phone is required.');
      return;
    }

    setSubmittingSociety(true);
    setSocietyFormError(null);

    const payload: SocietyCreatePayload = {
      name: newSocName.trim(),
      registration_code: newSocCode.trim().toUpperCase(),
      address_line1: newSocAddress1.trim(),
      address_line2: newSocAddress2.trim() || undefined,
      city: newSocCity.trim(),
      state: newSocState.trim(),
      postal_code: newSocPostalCode.trim(),
      emergency_desk_phone: newSocPhone.trim(),
      latitude: newSocLat.trim() ? parseFloat(newSocLat.trim()) : null,
      longitude: newSocLng.trim() ? parseFloat(newSocLng.trim()) : null,
    };

    const res = await apiService.createSociety(payload);
    setSubmittingSociety(false);

    if (res.success && res.society) {
      const created = res.society;
      setSocieties((prev) => [...prev, created]);
      setSelectedSocietyId(created.id);
      setShowSocietyModal(false);
      setNewSocName('');
      setNewSocCode('');
      setNewSocAddress1('');
      setNewSocAddress2('');
      setNewSocCity('');
      setNewSocState('');
      setNewSocPostalCode('');
      setNewSocPhone('');
      setNewSocLat('');
      setNewSocLng('');
      setStructureSuccess(`Society "${created.name}" registered successfully.`);
      fetchStructureData(created.id);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setSocietyFormError(res.error || 'Failed to register society.');
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSocietyId) {
      setBlockFormError('Please select a society first.');
      return;
    }
    if (!newBlockName.trim()) {
      setBlockFormError('Block name is required.');
      return;
    }
    setSubmittingBlock(true);
    setBlockFormError(null);
    const res = await apiService.createBlock({
      society: selectedSocietyId,
      name: newBlockName.trim(),
      description: newBlockDescription.trim(),
    });
    setSubmittingBlock(false);
    if (res.success && res.block) {
      setBlocks((prev) => [...prev, res.block!]);
      setShowBlockModal(false);
      setNewBlockName('');
      setNewBlockDescription('');
      setStructureSuccess(`Block "${res.block.name}" created successfully.`);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setBlockFormError(res.error || 'Failed to create block.');
    }
  };

  const handleCreateTower = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSocietyId) {
      setTowerFormError('Please select a society first.');
      return;
    }
    if (!newTowerName.trim()) {
      setTowerFormError('Tower name is required.');
      return;
    }
    if (newTowerFloors < 1) {
      setTowerFormError('Floors count must be at least 1.');
      return;
    }
    setSubmittingTower(true);
    setTowerFormError(null);
    const res = await apiService.createTower({
      society: selectedSocietyId,
      block: newTowerBlockId === '' ? null : Number(newTowerBlockId),
      name: newTowerName.trim(),
      floors_count: newTowerFloors,
      has_elevator: newTowerElevator,
    });
    setSubmittingTower(false);
    if (res.success && res.tower) {
      setTowers((prev) => [...prev, res.tower!]);
      setShowTowerModal(false);
      setNewTowerName('');
      setNewTowerBlockId('');
      setNewTowerFloors(10);
      setNewTowerElevator(true);
      setStructureSuccess(`Tower "${res.tower.name}" created successfully.`);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setTowerFormError(res.error || 'Failed to create tower.');
    }
  };

  const handleCreateFlat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSocietyId) {
      setFlatFormError('Please select a society first.');
      return;
    }
    if (!newFlatTowerId) {
      setFlatFormError('Please select a tower.');
      return;
    }
    if (!newFlatNumber.trim()) {
      setFlatFormError('Flat number is required.');
      return;
    }
    setSubmittingFlat(true);
    setFlatFormError(null);
    const res = await apiService.createFlat({
      society: selectedSocietyId,
      tower: Number(newFlatTowerId),
      flat_number: newFlatNumber.trim(),
      floor: newFlatFloor,
      intercom_number: newFlatIntercom.trim(),
      occupancy_status: newFlatOccupancy,
    });
    setSubmittingFlat(false);
    if (res.success && res.flat) {
      setFlats((prev) => [...prev, res.flat!]);
      setShowFlatModal(false);
      setNewFlatNumber('');
      setNewFlatIntercom('');
      setNewFlatFloor(1);
      setStructureSuccess(`Flat unit "${res.flat.flat_number}" created successfully.`);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setFlatFormError(res.error || 'Failed to create flat unit.');
    }
  };

  const handleOpenMapModal = (flat: Flat) => {
    setMappingFlat(flat);
    setMappingResidentId('');
    setMapError(null);
    setShowMapModal(true);
  };

  const handleMapResident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mappingFlat || !mappingResidentId) {
      setMapError('Please select a resident to map.');
      return;
    }
    setSubmittingMap(true);
    setMapError(null);
    const res = await apiService.mapResidentToFlat(mappingFlat.id, Number(mappingResidentId));
    setSubmittingMap(false);
    if (res.success && res.flat) {
      setFlats((prev) => prev.map((f) => (f.id === res.flat!.id ? res.flat! : f)));
      if (selectedSocietyId) {
        fetchStructureData(selectedSocietyId);
      }
      setShowMapModal(false);
      setStructureSuccess(`Resident successfully mapped to Flat ${mappingFlat.flat_number}.`);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setMapError(res.error || 'Failed to map resident to flat.');
    }
  };

  const handleUnmapResident = async (flatId: number, residentId: number) => {
    if (!window.confirm('Are you sure you want to unmap this resident from this flat unit?')) {
      return;
    }
    const res = await apiService.unmapResidentFromFlat(flatId, residentId);
    if (res.success && res.flat) {
      setFlats((prev) => prev.map((f) => (f.id === res.flat!.id ? res.flat! : f)));
      if (selectedSocietyId) {
        fetchStructureData(selectedSocietyId);
      }
      setStructureSuccess('Resident successfully unmapped from unit.');
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setStructureError(res.error || 'Failed to unmap resident.');
      setTimeout(() => setStructureError(null), 4000);
    }
  };

  const handleRegisterSecurityStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSocietyId) {
      setSecurityFormError('No society selected.');
      return;
    }
    if (!secUsername.trim()) {
      setSecurityFormError('Username is required.');
      return;
    }
    if (!secEmail.trim()) {
      setSecurityFormError('Email address is required.');
      return;
    }
    if (!secPassword || secPassword.length < 8) {
      setSecurityFormError('Password must be at least 8 characters.');
      return;
    }
    if (!secPhone.trim()) {
      setSecurityFormError('Phone number is required.');
      return;
    }
    if (!secEmployeeId.trim()) {
      setSecurityFormError('Employee / Badge ID is required.');
      return;
    }

    setSubmittingSecurity(true);
    setSecurityFormError(null);

    const res = await apiService.registerSecurityStaff({
      username: secUsername.trim(),
      email: secEmail.trim().toLowerCase(),
      password: secPassword,
      first_name: secFirstName.trim(),
      last_name: secLastName.trim(),
      phone_number: secPhone.trim(),
      society_id: selectedSocietyId,
      staff_role: secStaffRole,
      employee_id: secEmployeeId.trim(),
      shift_type: secShiftType,
      radio_channel: secRadioChannel.trim(),
      is_on_duty: secIsOnDuty,
    });

    setSubmittingSecurity(false);
    if (res.success) {
      setStructureSuccess(`Security personnel "${secUsername}" registered successfully.`);
      setShowSecurityModal(false);
      setSecUsername('');
      setSecEmail('');
      setSecPassword('');
      setSecFirstName('');
      setSecLastName('');
      setSecPhone('');
      setSecEmployeeId('');
      setSecStaffRole('SECURITY_GUARD');
      setSecShiftType('DAY');
      setSecRadioChannel('Channel 1');
      setSecIsOnDuty(true);
      fetchStructureData(selectedSocietyId);
      setTimeout(() => setStructureSuccess(null), 4000);
    } else {
      setSecurityFormError(res.error || 'Failed to register security personnel.');
    }
  };

  const selectedSociety = societies.find((s) => s.id === selectedSocietyId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full">
              Administrator Console
            </span>
            <h2 className="text-xl font-bold text-slate-900">
              {selectedSociety?.name || currentUser.society_name || 'Palm Meadows Estates'} Administration
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage resident approvals, building structure, security assignments, and emergency escalation policies.
          </p>
        </div>

        {/* Tab switchers */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start text-xs font-semibold">
          <button
            onClick={() => setActiveTab('approvals')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'approvals' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Residents &amp; Approvals ({residents.length})
          </button>
          <button
            onClick={() => setActiveTab('structure')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'structure' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Structure &amp; Flats ({blocks.length}B / {towers.length}T / {flats.length}F)
          </button>
          <button
            onClick={() => setActiveTab('security')}
            className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
              activeTab === 'security' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-purple-600" />
            Security Staff ({securityStaff.length})
          </button>
          <button
            onClick={() => setActiveTab('escalation')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'escalation' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Escalation Rules
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Audit Log ({incidents.length})
          </button>
        </div>
      </div>

      {/* Tab 1: User Approvals & Resident Mapping */}
      {activeTab === 'approvals' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
                Society Registered Residents &amp; Unit Mapping
              </h3>
              <p className="text-xs text-slate-500">
                Verify resident identity and map residents to their authorized residential flat units.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 rounded-lg">
                Mapped: {residents.filter((r) => r.flat_id).length}
              </span>
              <span className="px-2.5 py-1 bg-amber-50 text-amber-700 font-bold border border-amber-200 rounded-lg">
                Unassigned: {residents.filter((r) => !r.flat_id).length}
              </span>
            </div>
          </div>

          {loadingStructure ? (
            <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
              <span>Loading registered residents...</span>
            </div>
          ) : residents.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-600">No registered residents found for this society.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Residents who register through the portal will appear here for unit mapping and verification.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {residents.map((r) => {
                const displayName =
                  r.first_name || r.last_name
                    ? `${r.first_name} ${r.last_name}`.trim()
                    : r.username;
                const assignedFlat = flats.find((f) => f.id === r.flat_id);

                return (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-purple-200 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-sm">{displayName}</h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                          {r.role}
                        </span>
                        {r.verified ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Verified
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" />
                            Pending Verification
                          </span>
                        )}
                        {r.is_senior_citizen && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                            Senior Citizen
                          </span>
                        )}
                      </div>

                      <p className="text-slate-600">
                        {r.email} &bull; {r.phone_number || 'No phone'}
                        {r.blood_group && r.blood_group !== 'UNKNOWN' && ` &bull; Blood: ${r.blood_group}`}
                      </p>

                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-slate-500 font-medium">Assigned Unit:</span>
                        {r.flat_id ? (
                          <span className="font-bold text-slate-900 bg-white border border-slate-200 px-2 py-0.5 rounded-md shadow-2xs">
                            {r.unit_display}
                          </span>
                        ) : (
                          <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            Unassigned Unit
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                      {r.flat_id ? (
                        <button
                          onClick={() => handleUnmapResident(r.flat_id!, r.id)}
                          className="px-3 py-1.5 bg-white border border-red-200 hover:bg-red-50 text-red-700 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition"
                        >
                          <UserMinus className="w-3.5 h-3.5 text-red-600" />
                          Unmap Unit
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            if (flats.length > 0) {
                              setMappingFlat(flats[0]);
                              setMappingResidentId(r.id);
                              setShowMapModal(true);
                            } else {
                              alert('No flat units have been created in this society yet. Please add flats in the Structure tab first.');
                            }
                          }}
                          className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold flex items-center gap-1 shadow-sm transition"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Assign Flat
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Blocks & Towers Structure */}
      {activeTab === 'structure' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                <Building className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Residential Infrastructure Hierarchy</h3>
                <p className="text-xs text-slate-500">
                  Configure society sectors, blocks, residential towers, and building specifications.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {societies.length > 1 && (
                <select
                  value={selectedSocietyId || ''}
                  onChange={(e) => handleSocietyChange(Number(e.target.value))}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              )}

              {isAuthorizedAdmin && (
                <button
                  onClick={() => {
                    setSocietyFormError(null);
                    setShowSocietyModal(true);
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Building2 className="w-4 h-4" />
                  Add Society
                </button>
              )}

              <button
                onClick={() => setShowBlockModal(true)}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Add Block
              </button>

              <button
                onClick={() => setShowTowerModal(true)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Add Tower
              </button>

              <button
                onClick={() => {
                  if (towers.length > 0 && !newFlatTowerId) {
                    setNewFlatTowerId(towers[0].id);
                  }
                  setFlatFormError(null);
                  setShowFlatModal(true);
                }}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Add Flat
              </button>
            </div>
          </div>

          {/* Alert Messages */}
          {structureSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{structureSuccess}</span>
            </div>
          )}

          {structureError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span>{structureError}</span>
            </div>
          )}

          {/* Section 1: Blocks */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-600" />
                <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Society Blocks &amp; Sectors ({blocks.length})
                </h4>
              </div>
              <span className="text-[11px] text-slate-400">
                Partitioned by {selectedSociety?.name || 'Selected Society'}
              </span>
            </div>

            {loadingStructure ? (
              <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                <span>Loading society blocks...</span>
              </div>
            ) : blocks.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-600">No blocks or sectors registered yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click "Add Block" above to create Phase 1, Sector A, or East Wing.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {blocks.map((block) => {
                  const blockTowersCount = towers.filter((t) => t.block === block.id).length;
                  return (
                    <div
                      key={block.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-purple-300 transition space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 text-xs">{block.name}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                          {blockTowersCount} {blockTowersCount === 1 ? 'Tower' : 'Towers'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {block.description || 'No description provided.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Towers */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600" />
                <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Residential Towers &amp; Wings ({towers.length})
                </h4>
              </div>
              <span className="text-[11px] text-slate-400">
                Connected to Emergency Response Dispatch
              </span>
            </div>

            {loadingStructure ? (
              <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading towers...</span>
              </div>
            ) : towers.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-600">No residential towers registered yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click "Add Tower" above to register towers and residential buildings.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {towers.map((tower) => (
                  <div
                    key={tower.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-blue-300 transition space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 text-sm block">{tower.name}</span>
                        <span className="text-[10px] text-slate-500">
                          {tower.block_name ? `Block: ${tower.block_name}` : 'Standalone Tower'}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          tower.has_elevator
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tower.has_elevator ? 'Elevator' : 'Stairs Only'}
                      </span>
                    </div>

                    <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600">
                      <span>{tower.floors_count || 1} Floors</span>
                      <span className="text-slate-400">&bull;</span>
                      <span className="font-semibold text-slate-700">
                        {tower.flats_count ?? 0} Flats
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Flats & Resident Mapping */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Home className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Residential Flat Units &amp; Occupancy ({flats.length})
                </h4>
              </div>

              {/* Tower Filter */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-semibold">Filter by Tower:</span>
                <select
                  value={selectedTowerFilter}
                  onChange={(e) =>
                    setSelectedTowerFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500 text-xs"
                >
                  <option value="ALL">All Towers ({flats.length} flats)</option>
                  {towers.map((t) => {
                    const towerFlatsCount = flats.filter((f) => f.tower === t.id).length;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} ({towerFlatsCount} flats)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {loadingStructure ? (
              <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>Loading residential flats...</span>
              </div>
            ) : flats.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
                <Home className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-slate-600">No residential flats registered yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click "Add Flat" above to register apartment units into towers.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {flats
                  .filter((f) => selectedTowerFilter === 'ALL' || f.tower === selectedTowerFilter)
                  .map((flat) => {
                    const flatResidents = residents.filter((r) => r.flat_id === flat.id);
                    const isOccupied = flat.occupancy_status === 'OCCUPIED' || flatResidents.length > 0;

                    return (
                      <div
                        key={flat.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-emerald-300 transition space-y-2 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <span className="font-bold text-slate-900 text-sm block">
                                Flat {flat.flat_number}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {flat.tower_name || 'Tower'} {flat.floor ? `&bull; Floor ${flat.floor}` : ''}
                              </span>
                            </div>
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                flat.occupancy_status === 'OCCUPIED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : flat.occupancy_status === 'UNDER_MAINTENANCE'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {flat.occupancy_status || (isOccupied ? 'OCCUPIED' : 'VACANT')}
                            </span>
                          </div>

                          {flat.intercom_number && (
                            <div className="text-[10px] text-slate-500 mt-1">
                              Intercom: <span className="font-mono text-slate-700">{flat.intercom_number}</span>
                            </div>
                          )}

                          <div className="mt-2 pt-2 border-t border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-500 block mb-1">
                              Residents ({flatResidents.length}):
                            </span>
                            {flatResidents.length === 0 ? (
                              <span className="text-[10px] text-slate-400 italic">No resident mapped</span>
                            ) : (
                              <div className="space-y-1">
                                {flatResidents.map((res) => (
                                  <div
                                    key={res.id}
                                    className="flex items-center justify-between text-[11px] bg-white p-1.5 rounded border border-slate-200/80"
                                  >
                                    <span className="font-semibold text-slate-800 truncate mr-1">
                                      {res.first_name || res.username}
                                    </span>
                                    <button
                                      onClick={() => handleUnmapResident(flat.id, res.id)}
                                      title="Unmap resident"
                                      className="text-red-500 hover:text-red-700 text-xs font-bold flex-shrink-0 px-1 hover:bg-red-50 rounded"
                                    >
                                      &times;
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-2">
                          <button
                            onClick={() => handleOpenMapModal(flat)}
                            className="w-full py-1.5 bg-white border border-slate-200 hover:bg-slate-100 hover:border-slate-300 text-slate-700 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 shadow-2xs"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-purple-600" />
                            Map Resident
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Security Personnel Management */}
      {activeTab === 'security' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
                  Society Security Personnel Roster
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Authorized gate dispatchers, supervisors, and guards assigned to {selectedSociety?.name || 'this society'}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 bg-purple-50 text-purple-700 text-xs font-bold border border-purple-200 rounded-lg">
                Total Staff: {securityStaff.length}
              </span>
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200 rounded-lg">
                On Duty: {securityStaff.filter((s) => s.is_on_duty).length}
              </span>
              <button
                onClick={() => {
                  setSecurityFormError(null);
                  setShowSecurityModal(true);
                }}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <UserPlus className="w-4 h-4" />
                Register Security Staff
              </button>
            </div>
          </div>

          {loadingStructure ? (
            <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
              <span>Loading security personnel roster...</span>
            </div>
          ) : securityStaff.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-2xl p-6">
              <Shield className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="font-bold text-slate-700 text-sm">No Security Personnel Registered</p>
              <p className="text-slate-500 mt-1 max-w-md mx-auto">
                No security guards or supervisors have been registered for this society yet. Click below to onboard your first security staff member.
              </p>
              <button
                onClick={() => {
                  setSecurityFormError(null);
                  setShowSecurityModal(true);
                }}
                className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                Register First Guard
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {securityStaff.map((staff) => {
                const displayName =
                  staff.first_name || staff.last_name
                    ? `${staff.first_name} ${staff.last_name}`.trim()
                    : staff.username;

                return (
                  <div
                    key={staff.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-purple-300 transition space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 text-sm">{displayName}</h4>
                        </div>
                        <p className="text-[11px] text-slate-500">@{staff.username}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                            staff.is_on_duty
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              staff.is_on_duty ? 'bg-emerald-600 animate-pulse' : 'bg-slate-400'
                            }`}
                          />
                          {staff.is_on_duty ? 'ON DUTY' : 'OFF DUTY'}
                        </span>
                        <span className="font-mono text-[10px] font-bold bg-white border border-slate-200 px-2 py-0.5 rounded text-slate-700">
                          {staff.employee_id}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 bg-purple-100 text-purple-800 font-bold rounded-md">
                        {staff.staff_role_display || staff.staff_role}
                      </span>
                      <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold border border-blue-200 rounded-md">
                        Shift: {staff.shift_type_display || staff.shift_type}
                      </span>
                      {staff.radio_channel && (
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 font-semibold border border-amber-200 rounded-md flex items-center gap-1">
                          <Radio className="w-3 h-3 text-amber-600" />
                          {staff.radio_channel}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 text-xs text-slate-600 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 text-[11px]">Phone:</span>
                        <span className="font-medium text-slate-800">{staff.phone_number || 'N/A'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 text-[11px]">Email:</span>
                        <span className="font-medium text-slate-800 truncate max-w-[180px]">{staff.email}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Escalation Configuration */}
      {activeTab === 'escalation' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-xs">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
            Society-Wide Emergency Escalation Rules
          </h3>
          <div className="space-y-3">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
              <p className="font-bold text-slate-900">T1 Primary Guardian Timeout Window: 120 Seconds</p>
              <p className="text-slate-500 mt-0.5">
                If the resident's primary caregiver does not tap "Accept" within 120 seconds, the Celery background scheduler automatically escalates to Tier 2.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
              <p className="font-bold text-slate-900">T2 Secondary Guardian Timeout Window: 180 Seconds</p>
              <p className="text-slate-500 mt-0.5">
                If the secondary guardian does not respond, the alert escalates to on-duty Security and active certified Tower Volunteers (+300s total).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit Log */}
      {activeTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4 text-xs">
          <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
            Official Emergency Incident Audit Trail
          </h3>
          <div className="space-y-2">
            {incidents.map((inc) => (
              <div key={inc.id} className="p-3 rounded-xl border border-slate-200 flex justify-between items-center">
                <div>
                  <span className="font-mono font-bold text-slate-900">Incident #{inc.id}</span>
                  <span className="mx-2 text-slate-400">&bull;</span>
                  <span className="font-semibold">{inc.category_display}</span>
                  <span className="mx-2 text-slate-400">&bull;</span>
                  <span className="text-slate-500">{inc.flat_display}</span>
                </div>
                <span className="text-slate-500 font-mono text-[11px]">
                  {new Date(inc.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- REGISTER SOCIETY MODAL --- */}
      {showSocietyModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Register Residential Society</h3>
                  <p className="text-xs text-slate-500">
                    Onboard a new residential community or apartment township.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSocietyModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {societyFormError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{societyFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSociety} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Society Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocName}
                    onChange={(e) => setNewSocName(e.target.value)}
                    placeholder="e.g. Green Valley Heights"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Registration Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocCode}
                    onChange={(e) => setNewSocCode(e.target.value)}
                    placeholder="e.g. GVH-2026"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Address Line 1 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSocAddress1}
                  onChange={(e) => setNewSocAddress1(e.target.value)}
                  placeholder="e.g. 100 Main Road, Outer Ring Road"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Address Line 2 (Optional)</label>
                <input
                  type="text"
                  value={newSocAddress2}
                  onChange={(e) => setNewSocAddress2(e.target.value)}
                  placeholder="e.g. Near Tech Park Phase 2"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocCity}
                    onChange={(e) => setNewSocCity(e.target.value)}
                    placeholder="e.g. Bengaluru"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocState}
                    onChange={(e) => setNewSocState(e.target.value)}
                    placeholder="e.g. Karnataka"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Postal Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocPostalCode}
                    onChange={(e) => setNewSocPostalCode(e.target.value)}
                    placeholder="e.g. 560066"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Emergency Desk Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={newSocPhone}
                  onChange={(e) => setNewSocPhone(e.target.value)}
                  placeholder="e.g. +919845012345"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Latitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={newSocLat}
                    onChange={(e) => setNewSocLat(e.target.value)}
                    placeholder="e.g. 12.9716"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Longitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={newSocLng}
                    onChange={(e) => setNewSocLng(e.target.value)}
                    placeholder="e.g. 77.5946"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSocietyModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSociety}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingSociety && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingSociety ? 'Registering...' : 'Register Society'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- ADD BLOCK MODAL --- */}
      {showBlockModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">Create New Society Block</h3>
              </div>
              <button
                onClick={() => setShowBlockModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {blockFormError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{blockFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateBlock} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Block / Sector Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Block A, Phase 1, Meadow Sector"
                  value={newBlockName}
                  onChange={(e) => setNewBlockName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Description <span className="text-slate-400">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. North-facing residential cluster with 4 towers"
                  value={newBlockDescription}
                  onChange={(e) => setNewBlockDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBlockModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBlock}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingBlock && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingBlock ? 'Saving...' : 'Create Block'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- ADD TOWER MODAL --- */}
      {showTowerModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Create Residential Tower</h3>
              </div>
              <button
                onClick={() => setShowTowerModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {towerFormError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{towerFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateTower} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tower Name / Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tower 1 (Magnolia), Wing B"
                  value={newTowerName}
                  onChange={(e) => setNewTowerName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Assigned Block / Sector <span className="text-slate-400">(Optional)</span>
                </label>
                <select
                  value={newTowerBlockId}
                  onChange={(e) => setNewTowerBlockId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="">None (Standalone Tower)</option>
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Floors Count <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newTowerFloors}
                    onChange={(e) => setNewTowerFloors(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Elevator Access</label>
                  <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newTowerElevator}
                      onChange={(e) => setNewTowerElevator(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="font-semibold text-slate-700">Has Elevator</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTowerModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTower}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingTower && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingTower ? 'Saving...' : 'Create Tower'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- ADD FLAT MODAL --- */}
      {showFlatModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Add Residential Flat Unit</h3>
              </div>
              <button
                onClick={() => setShowFlatModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {flatFormError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{flatFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateFlat} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Residential Tower <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={newFlatTowerId}
                  onChange={(e) => setNewFlatTowerId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="">Select a tower</option>
                  {towers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.block_name ? `(${t.block_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Flat / Unit Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 101, 402, 12B"
                  value={newFlatNumber}
                  onChange={(e) => setNewFlatNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Floor</label>
                  <input
                    type="number"
                    min={1}
                    value={newFlatFloor}
                    onChange={(e) => setNewFlatFloor(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Intercom Extension</label>
                  <input
                    type="text"
                    placeholder="e.g. 10402"
                    value={newFlatIntercom}
                    onChange={(e) => setNewFlatIntercom(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Occupancy Status</label>
                <select
                  value={newFlatOccupancy}
                  onChange={(e) => setNewFlatOccupancy(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="VACANT">Vacant</option>
                  <option value="OCCUPIED">Occupied</option>
                  <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFlatModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingFlat}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingFlat && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingFlat ? 'Saving...' : 'Create Flat'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MAP RESIDENT MODAL --- */}
      {showMapModal && mappingFlat && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Map Resident to Flat {mappingFlat.flat_number}
                </h3>
              </div>
              <button
                onClick={() => setShowMapModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-purple-50 border border-purple-100 rounded-xl text-xs space-y-1">
              <p className="font-semibold text-purple-900">
                Target Unit: <strong>Flat {mappingFlat.flat_number}</strong> ({mappingFlat.tower_name || 'Tower'})
              </p>
              <p className="text-purple-700 text-[11px]">
                Mapping a resident will link their emergency profile to this unit, verify their membership, and set the flat to Occupied.
              </p>
            </div>

            {mapError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{mapError}</span>
              </div>
            )}

            <form onSubmit={handleMapResident} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Select Registered Resident <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={mappingResidentId}
                  onChange={(e) => setMappingResidentId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-semibold"
                >
                  <option value="">Choose a resident</option>
                  {residents.map((r) => {
                    const name =
                      r.first_name || r.last_name
                        ? `${r.first_name} ${r.last_name}`.trim()
                        : r.username;
                    const flatNote = r.flat_id ? ` (Currently in ${r.unit_display})` : ' (Unassigned)';
                    return (
                      <option key={r.id} value={r.id}>
                        {name} - {r.phone_number || r.email}{flatNote}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMap}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingMap && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingMap ? 'Mapping...' : 'Confirm Assignment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Security Personnel */}
      {showSecurityModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Register Security Personnel</h3>
                  <p className="text-xs text-slate-500">
                    Onboard security personnel for {selectedSociety?.name || 'this society'}.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSecurityModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {securityFormError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{securityFormError}</span>
              </div>
            )}

            <form onSubmit={handleRegisterSecurityStaff} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">First Name</label>
                  <input
                    type="text"
                    value={secFirstName}
                    onChange={(e) => setSecFirstName(e.target.value)}
                    placeholder="e.g. Ramesh"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={secLastName}
                    onChange={(e) => setSecLastName(e.target.value)}
                    placeholder="e.g. Kumar"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Username <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={secUsername}
                    onChange={(e) => setSecUsername(e.target.value)}
                    placeholder="e.g. guard.ramesh"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Badge / Employee ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={secEmployeeId}
                    onChange={(e) => setSecEmployeeId(e.target.value)}
                    placeholder="e.g. SEC-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={secEmail}
                  onChange={(e) => setSecEmail(e.target.value)}
                  placeholder="e.g. ramesh.guard@palmmeadows.com"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={secPhone}
                    onChange={(e) => setSecPhone(e.target.value)}
                    placeholder="e.g. +919845012345"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Password <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={secPassword}
                    onChange={(e) => setSecPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Staff Role</label>
                  <select
                    value={secStaffRole}
                    onChange={(e) => setSecStaffRole(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="SECURITY_GUARD">Security Guard</option>
                    <option value="SECURITY_SUPERVISOR">Security Supervisor</option>
                    <option value="FACILITY_MANAGER">Facility Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Shift Type</label>
                  <select
                    value={secShiftType}
                    onChange={(e) => setSecShiftType(e.target.value as ShiftType)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="DAY">Day Shift</option>
                    <option value="NIGHT">Night Shift</option>
                    <option value="GENERAL">General Shift</option>
                    <option value="ROTATIONAL">Rotational Shift</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Radio Channel / Desk</label>
                  <input
                    type="text"
                    value={secRadioChannel}
                    onChange={(e) => setSecRadioChannel(e.target.value)}
                    placeholder="e.g. Channel 4 / Gate 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={secIsOnDuty}
                      onChange={(e) => setSecIsOnDuty(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                    />
                    <span className="font-bold text-slate-700">Currently On Duty</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSecurityModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSecurity}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingSecurity && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingSecurity ? 'Registering...' : 'Register Personnel'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
