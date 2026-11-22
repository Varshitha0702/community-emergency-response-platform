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
  RefreshCw,
  Phone,
  MapPin,
  Eye,
  HeartHandshake,
  ShieldAlert,
  Check,
  Search,
  Filter,
  Activity,
  UserCog,
  User as UserIcon,
  ChevronRight,
  Flame,
  CheckSquare,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { User, Incident, Society, SocietyCreatePayload, Block, Tower, Flat, SocietyResident, SecurityPersonnel, StaffRole, ShiftType, VolunteerAvailability, EmergencyContact } from '../types/api';
import { apiService } from '../services/api';
import { EmergencyChatModule } from './EmergencyChatModule';

interface AdminViewProps {
  currentUser: User;
  incidents: Incident[];
  onIncidentUpdated?: () => void;
}

export type AdminTab =
  | 'overview'
  | 'incidents'
  | 'volunteers'
  | 'societies'
  | 'staff'
  | 'structure'
  | 'approvals'
  | 'escalation'
  | 'audit';

export const AdminView: React.FC<AdminViewProps> = ({ currentUser, incidents, onIncidentUpdated }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('incidents');
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);

  // Command Center Overview & Filter States
  const [incidentFilter, setIncidentFilter] = useState<'ALL' | 'UNASSIGNED' | 'REPORTED' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [incidentSearchQuery, setIncidentSearchQuery] = useState<string>('');
  const [selectedIncidentForDetail, setSelectedIncidentForDetail] = useState<Incident | null>(null);

  const [volunteerFilter, setVolunteerFilter] = useState<'ALL' | 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'>('ALL');
  const [volunteerSearchQuery, setVolunteerSearchQuery] = useState<string>('');
  const [dispatchingVolunteer, setDispatchingVolunteer] = useState<VolunteerAvailability | null>(null);
  const [targetIncidentIdForDispatch, setTargetIncidentIdForDispatch] = useState<number | ''>('');
  const [dispatchSubmitting, setDispatchSubmitting] = useState<boolean>(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const isAuthorizedAdmin =
    currentUser.primary_role === 'SOCIETY_ADMIN' ||
    currentUser.primary_role === 'PLATFORM_ADMIN' ||
    Boolean(currentUser.is_superuser || currentUser.is_staff);

  // Incident Volunteer Assignment State (Admin Incident Management)
  const [volunteers, setVolunteers] = useState<VolunteerAvailability[]>([]);
  const [loadingVolunteers, setLoadingVolunteers] = useState<boolean>(false);
  const [assigningIncidentId, setAssigningIncidentId] = useState<number | null>(null);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState<number | null>(null);
  const [assignmentSubmitting, setAssignmentSubmitting] = useState<boolean>(false);
  const [assignmentFeedback, setAssignmentFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    incidentId: number;
  } | null>(null);
  const [auditFilter, setAuditFilter] = useState<'ALL' | 'UNASSIGNED' | 'ACTIVE' | 'RESOLVED'>('ALL');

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

  // Modals state: Provision Society Admin (Platform Admin only)
  const [showSocietyAdminModal, setShowSocietyAdminModal] = useState<boolean>(false);
  const [admSocietyId, setAdmSocietyId] = useState<number | ''>('');
  const [admUsername, setAdmUsername] = useState<string>('');
  const [admEmail, setAdmEmail] = useState<string>('');
  const [admPassword, setAdmPassword] = useState<string>('');
  const [admFirstName, setAdmFirstName] = useState<string>('');
  const [admLastName, setAdmLastName] = useState<string>('');
  const [admPhone, setAdmPhone] = useState<string>('');
  const [admEmployeeId, setAdmEmployeeId] = useState<string>('');
  const [submittingSocietyAdmin, setSubmittingSocietyAdmin] = useState<boolean>(false);
  const [societyAdminFormError, setSocietyAdminFormError] = useState<string | null>(null);
  const [societyAdminSuccessMsg, setSocietyAdminSuccessMsg] = useState<string | null>(null);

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
      const [socs, contacts] = await Promise.all([
        apiService.getSocieties().catch(() => []),
        apiService.getEmergencyContacts().catch(() => []),
      ]);
      setSocieties(socs);
      setEmergencyContacts(contacts);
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

  const handleRegisterSocietyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSocId = admSocietyId || selectedSocietyId;
    if (!targetSocId) {
      setSocietyAdminFormError('Please select a target residential society.');
      return;
    }
    if (!admUsername.trim()) {
      setSocietyAdminFormError('Username is required.');
      return;
    }
    if (!admEmail.trim()) {
      setSocietyAdminFormError('Email address is required.');
      return;
    }
    if (!admPassword || admPassword.length < 8) {
      setSocietyAdminFormError('Password must be at least 8 characters.');
      return;
    }
    if (!admPhone.trim()) {
      setSocietyAdminFormError('Phone number is required.');
      return;
    }

    setSubmittingSocietyAdmin(true);
    setSocietyAdminFormError(null);

    const res = await apiService.registerSocietyAdmin({
      username: admUsername.trim(),
      email: admEmail.trim().toLowerCase(),
      password: admPassword,
      first_name: admFirstName.trim(),
      last_name: admLastName.trim(),
      phone_number: admPhone.trim(),
      society_id: Number(targetSocId),
      employee_id: admEmployeeId.trim() || undefined,
    });

    setSubmittingSocietyAdmin(false);
    if (res.success && res.admin) {
      setShowSocietyAdminModal(false);
      setAdmUsername('');
      setAdmEmail('');
      setAdmPassword('');
      setAdmFirstName('');
      setAdmLastName('');
      setAdmPhone('');
      setAdmEmployeeId('');
      setSocietyAdminSuccessMsg(
        `Society Administrator '${res.admin.username}' provisioned successfully for society ID #${targetSocId}.`
      );
      setTimeout(() => setSocietyAdminSuccessMsg(null), 8000);
    } else {
      setSocietyAdminFormError(res.error || 'Failed to provision society administrator.');
    }
  };

  const loadVolunteers = useCallback(async () => {
    setLoadingVolunteers(true);
    try {
      const data = await apiService.getVolunteers();
      setVolunteers(data);
    } catch (err) {
      console.warn('[AdminView] Failed to fetch volunteers:', err);
    } finally {
      setLoadingVolunteers(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthorizedAdmin) {
      loadVolunteers();
    }
  }, [isAuthorizedAdmin, loadVolunteers]);

  const getAvailableVolunteersForIncident = (inc: Incident) => {
    return volunteers.filter((v) => {
      // Must be marked available and status not BUSY or UNAVAILABLE
      const isReady = v.is_available && v.availability_status === 'AVAILABLE';
      if (!isReady) return false;
      // Filter by society if society is present
      const incSocietyId = inc.society;
      if (incSocietyId && v.society && v.society !== incSocietyId) {
        return false;
      }
      return true;
    });
  };

  const handleAssignVolunteer = async (incidentId: number) => {
    if (!selectedVolunteerId) {
      setAssignmentFeedback({
        type: 'error',
        message: 'Please select a volunteer from the available list.',
        incidentId,
      });
      return;
    }

    setAssignmentSubmitting(true);
    setAssignmentFeedback(null);
    try {
      const res = await apiService.assignIncident(incidentId, selectedVolunteerId);
      if (res.success) {
        setAssignmentFeedback({
          type: 'success',
          message: res.message || `Incident #${incidentId} assigned successfully.`,
          incidentId,
        });
        setAssigningIncidentId(null);
        setSelectedVolunteerId(null);
        if (onIncidentUpdated) {
          onIncidentUpdated();
        }
      } else {
        setAssignmentFeedback({
          type: 'error',
          message: res.error || 'Failed to assign volunteer to incident.',
          incidentId,
        });
      }
    } catch (err) {
      setAssignmentFeedback({
        type: 'error',
        message: 'Network error occurred while assigning volunteer.',
        incidentId,
      });
    } finally {
      setAssignmentSubmitting(false);
    }
  };

  const selectedSociety = societies.find((s) => s.id === selectedSocietyId);

  const isPlatformAdmin =
    currentUser.primary_role === 'PLATFORM_ADMIN' ||
    Boolean(currentUser.is_superuser);

  const isSocietyAdmin =
    currentUser.primary_role === 'SOCIETY_ADMIN' && !isPlatformAdmin;

  // Active society ID for filtering
  const userAssignedSocietyId =
    currentUser.staff_profile?.society ||
    currentUser.resident_profile?.society ||
    null;

  // Society Admin is strictly locked to their assigned society
  const effectiveSocietyId = isSocietyAdmin
    ? userAssignedSocietyId || selectedSocietyId
    : selectedSocietyId;

  // Filtered dataset scoped to society
  const scopedIncidents = effectiveSocietyId
    ? incidents.filter((i) => !i.society || i.society === effectiveSocietyId)
    : incidents;

  const scopedVolunteers = effectiveSocietyId
    ? volunteers.filter((v) => !v.society || v.society === effectiveSocietyId)
    : volunteers;

  const scopedSecurityStaff = effectiveSocietyId
    ? securityStaff.filter((s) => !s.society || s.society === effectiveSocietyId)
    : securityStaff;

  // Real KPI Metrics derived strictly from verified API data
  const totalIncidentsCount = scopedIncidents.length;
  const activeEmergenciesCount = scopedIncidents.filter((i) => i.status === 'ACTIVE_RESPONSE').length;
  const reportedIncidentsCount = scopedIncidents.filter((i) => i.status === 'OPEN' || i.status === 'ESCALATED').length;
  const resolvedIncidentsCount = scopedIncidents.filter((i) => i.status === 'RESOLVED').length;
  const availableVolunteersCount = scopedVolunteers.filter((v) => v.is_available && v.availability_status === 'AVAILABLE').length;
  const busyVolunteersCount = scopedVolunteers.filter((v) => v.availability_status === 'BUSY').length;
  const unassignedIncidentsCount = scopedIncidents.filter((i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder && !i.assigned_responder_id).length;

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        loadVolunteers(),
        effectiveSocietyId ? fetchStructureData(effectiveSocietyId) : Promise.resolve(),
      ]);
      if (onIncidentUpdated) {
        onIncidentUpdated();
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleConfirmDirectDispatch = async () => {
    if (!dispatchingVolunteer || !targetIncidentIdForDispatch) return;
    setDispatchSubmitting(true);
    setDispatchError(null);
    try {
      const res = await apiService.assignIncident(Number(targetIncidentIdForDispatch), dispatchingVolunteer.user_id);
      if (res.success) {
        setAssignmentFeedback({
          type: 'success',
          message: res.message || `Assigned ${dispatchingVolunteer.full_name || dispatchingVolunteer.username} to Incident #${targetIncidentIdForDispatch}.`,
          incidentId: Number(targetIncidentIdForDispatch),
        });
        setDispatchingVolunteer(null);
        setTargetIncidentIdForDispatch('');
        await loadVolunteers();
        if (onIncidentUpdated) onIncidentUpdated();
      } else {
        setDispatchError(res.error || 'Failed to assign volunteer to incident.');
      }
    } catch {
      setDispatchError('Network error while assigning volunteer.');
    } finally {
      setDispatchSubmitting(false);
    }
  };

  // Filtered incidents for Command Center
  const filteredIncidents = scopedIncidents.filter((inc) => {
    if (incidentFilter === 'UNASSIGNED') {
      if (!((inc.status === 'OPEN' || inc.status === 'ESCALATED') && !inc.assigned_responder && !inc.assigned_responder_id)) {
        return false;
      }
    } else if (incidentFilter === 'REPORTED') {
      if (inc.status !== 'OPEN' && inc.status !== 'ESCALATED') return false;
    } else if (incidentFilter === 'ACTIVE') {
      if (inc.status !== 'ACTIVE_RESPONSE') return false;
    } else if (incidentFilter === 'RESOLVED') {
      if (inc.status !== 'RESOLVED') return false;
    }

    if (incidentSearchQuery.trim()) {
      const q = incidentSearchQuery.toLowerCase();
      const matchId = String(inc.id).includes(q);
      const matchCat = (inc.category_display || inc.category || '').toLowerCase().includes(q);
      const matchRes = (inc.resident_name || '').toLowerCase().includes(q);
      const matchFlat = (inc.flat_display || '').toLowerCase().includes(q);
      const matchMsg = (inc.message || '').toLowerCase().includes(q);
      const matchResp = (inc.responder_name || '').toLowerCase().includes(q);
      if (!matchId && !matchCat && !matchRes && !matchFlat && !matchMsg && !matchResp) {
        return false;
      }
    }
    return true;
  });

  // Filtered volunteers for Volunteer Management
  const filteredVolunteers = scopedVolunteers.filter((v) => {
    if (volunteerFilter === 'AVAILABLE') {
      if (!v.is_available || v.availability_status !== 'AVAILABLE') return false;
    } else if (volunteerFilter === 'BUSY') {
      if (v.availability_status !== 'BUSY') return false;
    } else if (volunteerFilter === 'UNAVAILABLE') {
      if (v.availability_status !== 'UNAVAILABLE' && v.is_available) return false;
    }

    if (volunteerSearchQuery.trim()) {
      const q = volunteerSearchQuery.toLowerCase();
      const matchName = (v.full_name || '').toLowerCase().includes(q);
      const matchUser = (v.username || '').toLowerCase().includes(q);
      const matchSoc = (v.society_name || '').toLowerCase().includes(q);
      if (!matchName && !matchUser && !matchSoc) return false;
    }
    return true;
  });
  return (
    <div className="space-y-6">
      {/* Command Center Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse"></span>
                Emergency Command Center
              </span>
              <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 px-2.5 py-0.5 rounded-full">
                {isPlatformAdmin ? 'Platform Administrator' : 'Society Administrator'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isPlatformAdmin
                ? selectedSociety ? `${selectedSociety.name} Command Center` : 'Central Emergency Command Center'
                : `${selectedSociety?.name || currentUser.society_name || 'Society'} Administration`}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Coordinated incident triage, certified volunteer fleet deployment, residential structure oversight, and security governance.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start lg:self-center flex-wrap">
            {/* Platform Admin Society Switcher */}
            {isPlatformAdmin && societies.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Society:</span>
                <select
                  value={selectedSocietyId || ''}
                  onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : null;
                    if (id) {
                      handleSocietyChange(id);
                    } else {
                      setSelectedSocietyId(null);
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">All Societies (Platform-Wide)</option>
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.registration_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Quick Refresh Button */}
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isRefreshing}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
              title="Refresh incidents, volunteers, and society records"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-purple-600' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Feeds'}</span>
            </button>
          </div>
        </div>

        {/* Command Center Navigation Tabs Bar */}
        <div className="pt-4 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-1.5 min-w-max">
            <button
              type="button"
              onClick={() => setActiveTab('incidents')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'incidents' || activeTab === 'audit' || activeTab === 'overview'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Incident Management</span>
              {unassignedIncidentsCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                  {unassignedIncidentsCount}
                </span>
              ) : activeEmergenciesCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                  {activeEmergenciesCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('volunteers')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'volunteers'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <HeartHandshake className="w-4 h-4" />
              <span>Volunteer Management</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                {availableVolunteersCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('staff')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'staff'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Staff &amp; Security</span>
              <span className="text-[10px] text-slate-400">({securityStaff.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'approvals'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Resident Management</span>
              {residents.filter((r) => !r.flat_id).length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                  {residents.filter((r) => !r.flat_id).length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('structure')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'structure' || activeTab === 'societies'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Society &amp; Building Structure</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('escalation')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                activeTab === 'escalation'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Guardian &amp; Escalation Rules</span>
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAB: OVERVIEW (ADMIN COMMAND CENTER)                           */}
      {/* ============================================================== */}
      {societyAdminSuccessMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500 rounded-2xl text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{societyAdminSuccessMsg}</span>
          </div>
          <button onClick={() => setSocietyAdminSuccessMsg(null)} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {false && (
        <div className="space-y-6">
          {/* Welcome & System Status Bar */}
          <div className="bg-gradient-to-r from-purple-900/10 via-rose-900/10 to-blue-900/10 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Welcome, {currentUser.first_name || currentUser.username} &bull; <span className="font-normal text-slate-500 dark:text-slate-400">{currentUser.primary_role.replace(/_/g, ' ')}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  CERP Response Engine Operational &bull; Monitoring {scopedIncidents.length} emergency incidents &bull; {scopedVolunteers.length} registered volunteers
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Dispatch Engine Online
              </span>
            </div>
          </div>

          {/* 6 Key Metrics Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {/* Card 1: Total Incidents */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Incidents</span>
                <div className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {totalIncidentsCount}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All alerts recorded in scope
              </p>
            </div>

            {/* Card 2: Active Emergencies */}
            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-4 shadow-sm space-y-2 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500"></div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-400">Active Emergencies</span>
                <div className="p-2 bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 rounded-xl">
                  <Flame className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <div className="text-2xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
                  {activeEmergenciesCount}
                </div>
                {activeEmergenciesCount > 0 && (
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                    Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Responders actively on scene
              </p>
            </div>

            {/* Card 3: Reported / Pending */}
            <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Reported / Pending</span>
                <div className="p-2 bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 rounded-xl">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
                {reportedIncidentsCount}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {unassignedIncidentsCount} awaiting volunteer
              </p>
            </div>

            {/* Card 4: Resolved Incidents */}
            <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Resolved Incidents</span>
                <div className="p-2 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 rounded-xl">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
                {resolvedIncidentsCount}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Safely closed and logged
              </p>
            </div>

            {/* Card 5: Available Volunteers */}
            <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/60 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">Available Volunteers</span>
                <div className="p-2 bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 rounded-xl">
                  <HeartHandshake className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <div className="text-2xl font-black text-blue-600 dark:text-blue-400 tracking-tight">
                  {availableVolunteersCount}
                </div>
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Ready
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Standby for immediate dispatch
              </p>
            </div>

            {/* Card 6: Busy Volunteers */}
            <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/60 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-purple-700 dark:text-purple-400">Busy Volunteers</span>
                <div className="p-2 bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 rounded-xl">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400 tracking-tight">
                {busyVolunteersCount}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Engaged in response mission
              </p>
            </div>
          </div>

          {/* Quick Action Dispatch Center */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Emergency Dispatch Shortcuts
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rapidly triage unassigned calls, monitor active units, and inspect readiness rosters.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('incidents');
                  setIncidentFilter('UNASSIGNED');
                }}
                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Dispatch Volunteers ({unassignedIncidentsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('incidents');
                  setIncidentFilter('ACTIVE');
                }}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Active Queue ({activeEmergenciesCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('volunteers')}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <HeartHandshake className="w-3.5 h-3.5" />
                <span>Volunteer Fleet</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('staff')}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Security Roster ({securityStaff.length})</span>
              </button>
            </div>
          </div>

          {/* Two-Column Command Center Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Priority Incidents Requiring Action */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-lg">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      Priority Emergency Incidents
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Open alerts and active responses requiring coordination
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('incidents')}
                  className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-semibold flex items-center gap-1"
                >
                  View All ({scopedIncidents.length}) <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {scopedIncidents.filter((i) => i.status !== 'RESOLVED' && i.status !== 'CANCELLED').length === 0 ? (
                <div className="py-10 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                    No active emergencies in this scope.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    All community alerts have been resolved or mitigated.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {scopedIncidents
                    .filter((i) => i.status !== 'RESOLVED' && i.status !== 'CANCELLED')
                    .slice(0, 4)
                    .map((inc) => (
                      <div
                        key={inc.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                              #{inc.id}
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {inc.category_display || inc.category}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border ${
                                inc.status === 'ACTIVE_RESPONSE'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {inc.status_display || inc.status}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400">
                            {new Date(inc.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 line-clamp-1">
                          {inc.resident_name || 'Resident'} &bull; {inc.flat_display || 'Unit'} &bull; {inc.message || 'Emergency alert triggered'}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-500">
                            {inc.responder_name ? (
                              <span className="text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1">
                                <UserCheck className="w-3 h-3" /> {inc.responder_name}
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                Unassigned
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedIncidentForDetail(inc);
                            }}
                            className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> Inspect Details
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Right: Volunteer Readiness & Fleet Snapshot */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-lg">
                    <HeartHandshake className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      Volunteer Readiness &amp; Standby
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Certified first responders ready for rapid community dispatch
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('volunteers')}
                  className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-semibold flex items-center gap-1"
                >
                  View Directory ({scopedVolunteers.length}) <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Readiness Badges Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl text-center">
                  <div className="text-lg font-bold text-blue-700 dark:text-blue-300">
                    {availableVolunteersCount}
                  </div>
                  <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase">
                    Ready Now
                  </div>
                </div>
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl text-center">
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                    {scopedVolunteers.filter((v) => v.first_aid_certified).length}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase">
                    First Aid
                  </div>
                </div>
                <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 rounded-xl text-center">
                  <div className="text-lg font-bold text-purple-700 dark:text-purple-300">
                    {scopedVolunteers.filter((v) => v.cpr_trained).length}
                  </div>
                  <div className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 uppercase">
                    CPR Trained
                  </div>
                </div>
              </div>

              {/* Available Volunteers Sample */}
              {scopedVolunteers.filter((v) => v.is_available && v.availability_status === 'AVAILABLE').length === 0 ? (
                <div className="py-8 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  <Users className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-1.5" />
                  <p className="font-semibold text-xs text-slate-600 dark:text-slate-300">
                    No volunteers currently active on standby.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Volunteers toggle availability via their responder portal.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {scopedVolunteers
                    .filter((v) => v.is_available && v.availability_status === 'AVAILABLE')
                    .slice(0, 4)
                    .map((vol) => (
                      <div
                        key={vol.user_id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {vol.full_name || vol.username}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              @{vol.username}
                            </span>
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                              Ready
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500">
                            <span>{vol.society_name || 'Society'}</span>
                            {vol.first_aid_certified && <span>&bull; First Aid</span>}
                            {vol.cpr_trained && <span>&bull; CPR</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchingVolunteer(vol);
                            setTargetIncidentIdForDispatch('');
                          }}
                          className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[11px] font-bold transition shrink-0"
                        >
                          Dispatch
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Tab 1: User Approvals & Resident Mapping */}
      {activeTab === 'approvals' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                Society Registered Residents &amp; Unit Mapping
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify resident identity and map residents to their authorized residential flat units.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 rounded-lg">
                Mapped: {residents.filter((r) => r.flat_id).length}
              </span>
              <span className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 rounded-lg">
                Unassigned: {residents.filter((r) => !r.flat_id).length}
              </span>
            </div>
          </div>

          {loadingStructure ? (
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
              <span>Loading registered residents...</span>
            </div>
          ) : residents.length === 0 ? (
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">No registered residents found for this society.</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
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
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-purple-300 dark:hover:border-purple-600 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm">{displayName}</h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300">
                          {r.role}
                        </span>
                        {r.verified ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            Verified
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            Pending Verification
                          </span>
                        )}
                        {r.is_senior_citizen && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300">
                            Senior Citizen
                          </span>
                        )}
                      </div>

                      <p className="text-slate-600 dark:text-slate-400">
                        {r.email} &bull; {r.phone_number || 'No phone'}
                        {r.blood_group && r.blood_group !== 'UNKNOWN' && ` &bull; Blood: ${r.blood_group}`}
                      </p>

                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">Assigned Unit:</span>
                        {r.flat_id ? (
                          <span className="font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md shadow-2xs">
                            {r.unit_display}
                          </span>
                        ) : (
                          <span className="font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-md">
                            Unassigned Unit
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                      {r.flat_id ? (
                        <button
                          onClick={() => handleUnmapResident(r.flat_id!, r.id)}
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 rounded-xl font-bold flex items-center gap-1 shadow-2xs transition"
                        >
                          <UserMinus className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold">
                <Building className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Residential Infrastructure Hierarchy</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure society sectors, blocks, residential towers, and building specifications.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {societies.length > 1 && (
                <select
                  value={selectedSocietyId || ''}
                  onChange={(e) => handleSocietyChange(Number(e.target.value))}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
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
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>{structureSuccess}</span>
            </div>
          )}

          {structureError && (
            <div className="p-4 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl text-xs font-semibold text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
              <span>{structureError}</span>
            </div>
          )}

          {/* Section 1: Blocks */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Society Blocks &amp; Sectors ({blocks.length})
                </h4>
              </div>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Partitioned by {selectedSociety?.name || 'Selected Society'}
              </span>
            </div>

            {loadingStructure ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
                <span>Loading society blocks...</span>
              </div>
            ) : blocks.length === 0 ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <Layers className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No blocks or sectors registered yet.</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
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
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-purple-300 dark:hover:border-purple-600 transition space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">{block.name}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300">
                          {blockTowersCount} {blockTowersCount === 1 ? 'Tower' : 'Towers'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {block.description || 'No description provided.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Towers */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Residential Towers &amp; Wings ({towers.length})
                </h4>
              </div>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Connected to Emergency Response Dispatch
              </span>
            </div>

            {loadingStructure ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading towers...</span>
              </div>
            ) : towers.length === 0 ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <Building2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No residential towers registered yet.</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Click "Add Tower" above to register towers and residential buildings.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {towers.map((tower) => (
                  <div
                    key={tower.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-blue-300 dark:hover:border-blue-600 transition space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white text-sm block">{tower.name}</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {tower.block_name ? `Block: ${tower.block_name}` : 'Standalone Tower'}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          tower.has_elevator
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {tower.has_elevator ? 'Elevator' : 'Stairs Only'}
                      </span>
                    </div>

                    <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span>{tower.floors_count || 1} Floors</span>
                      <span className="text-slate-400 dark:text-slate-600">&bull;</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {tower.flats_count ?? 0} Flats
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Flats & Resident Mapping */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Home className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h4 className="font-bold text-slate-900 dark:text-white text-xs uppercase tracking-wider">
                  Residential Flat Units &amp; Occupancy ({flats.length})
                </h4>
              </div>

              {/* Tower Filter */}
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Filter by Tower:</span>
                <select
                  value={selectedTowerFilter}
                  onChange={(e) =>
                    setSelectedTowerFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 text-xs"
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
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>Loading residential flats...</span>
              </div>
            ) : flats.length === 0 ? (
              <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                <Home className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No residential flats registered yet.</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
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
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-emerald-300 dark:hover:border-emerald-600 transition space-y-2 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white text-sm block">
                                Flat {flat.flat_number}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                {flat.tower_name || 'Tower'} {flat.floor ? `&bull; Floor ${flat.floor}` : ''}
                              </span>
                            </div>
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                flat.occupancy_status === 'OCCUPIED'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : flat.occupancy_status === 'UNDER_MAINTENANCE'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {flat.occupancy_status || (isOccupied ? 'OCCUPIED' : 'VACANT')}
                            </span>
                          </div>

                          {flat.intercom_number && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                              Intercom: <span className="font-mono text-slate-700 dark:text-slate-300">{flat.intercom_number}</span>
                            </div>
                          )}

                          <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                              Residents ({flatResidents.length}):
                            </span>
                            {flatResidents.length === 0 ? (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 italic">No resident mapped</span>
                            ) : (
                              <div className="space-y-1">
                                {flatResidents.map((res) => (
                                  <div
                                    key={res.id}
                                    className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-900 p-1.5 rounded border border-slate-200/80 dark:border-slate-700/80"
                                  >
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate mr-1">
                                      {res.first_name || res.username}
                                    </span>
                                    <button
                                      onClick={() => handleUnmapResident(flat.id, res.id)}
                                      title="Unmap resident"
                                      className="text-red-500 hover:text-red-700 text-xs font-bold flex-shrink-0 px-1 hover:bg-red-50 dark:hover:bg-red-950/50 rounded"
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
                            className="w-full py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 shadow-2xs"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                            Map Resident
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Integrated Society Emergency & Civil Services Contacts Directory */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                    Society Emergency &amp; Civil Services Directory
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Essential emergency desk, first responder hotlines, and utility services configured for {selectedSociety?.name || 'Palm Meadows Estates'}.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800 self-start sm:self-auto">
                24/7 Society Hotlines
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><Radio className="w-4 h-4 text-rose-500" /> Gate 1 Control Room</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">Priority 1</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Main emergency intercom &bull; Channel 4</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">{selectedSociety?.emergency_desk_phone || '+91 98765 43210'}</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><ShieldAlert className="w-4 h-4 text-blue-500" /> Police Station &amp; PCR</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">Law &amp; Order</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Bellandur Police Station Desk &bull; Sector 3</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">112 / +91 98765 00100</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><Activity className="w-4 h-4 text-emerald-500" /> Trauma &amp; Ambulance</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">Emergency</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">City Hospital Rapid Emergency Ambulance Dispatch</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">108 / +91 98765 00102</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><Flame className="w-4 h-4 text-orange-500" /> Fire &amp; Rescue Services</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-orange-100 dark:bg-orange-950 text-orange-700 dark:text-orange-300">Disaster</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Sarjapur Fire HQ &bull; Tender Station 12</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">101 / +91 98765 00101</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><Building className="w-4 h-4 text-purple-500" /> Otis Elevator Breakdown</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">24/7 Lift</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Trapped passenger emergency response line</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">+91 98765 00103</p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="flex items-center gap-1.5"><Activity className="w-4 h-4 text-amber-500" /> Electricity &amp; DG Power Desk</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">Utilities</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">BESCOM Substation &bull; Society Generator Control</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">1912 / +91 98765 00104</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Security Personnel Management */}
      {activeTab === 'staff' && (
        <div className="space-y-6">
          {/* User Roles & Staff Administration Governance Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  CERP Role Hierarchy &amp; Staff Administration
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Role-based access boundaries and on-premises security staff provisioning policies.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/50 dark:bg-purple-950/30 space-y-1">
                <span className="font-bold text-purple-900 dark:text-purple-200">1. Platform Admin</span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  Global platform configuration, society onboarding, and society administrator oversight.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/30 space-y-1">
                <span className="font-bold text-blue-900 dark:text-blue-200">2. Society Admin</span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  Society incident command, resident unit approvals, security guard creation, and volunteer dispatch.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-1">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">3. Security Personnel</span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  On-site guards, gate supervisors, and facility managers with shift and radio assignments.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1">
                <span className="font-bold text-slate-900 dark:text-white">4. Public Roles</span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  Public registration is restricted to Residents, Volunteers, and Guardians via public auth portals.
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Administrative Governance Notice:</span> In accordance with CERP backend security controls, Society Administrator accounts are provisioned via administrative backend management/superuser controls to prevent unauthorized escalation. Society Admins have certified authority to register on-premises Security Staff using the secure registration API below.
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  Society Security Personnel Roster
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Authorized gate dispatchers, supervisors, and guards assigned to {selectedSociety?.name || 'this society'}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-xs font-bold border border-purple-200 dark:border-purple-800 rounded-lg">
                Total Staff: {securityStaff.length}
              </span>
              <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800 rounded-lg">
                On Duty: {securityStaff.filter((s) => s.is_on_duty).length}
              </span>
              {isPlatformAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setSocietyAdminFormError(null);
                    setAdmSocietyId(selectedSocietyId || (societies[0]?.id ?? ''));
                    setShowSocietyAdminModal(true);
                  }}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Provision Society Admin
                </button>
              )}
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
            <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
              <span>Loading security personnel roster...</span>
            </div>
          ) : securityStaff.length === 0 ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-6">
              <Shield className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">No Security Personnel Registered</p>
              <p className="text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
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
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-purple-300 dark:hover:border-purple-600 transition space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm">{displayName}</h4>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">@{staff.username}</p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                            staff.is_on_duty
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              staff.is_on_duty ? 'bg-emerald-600 dark:bg-emerald-400 animate-pulse' : 'bg-slate-400 dark:bg-slate-500'
                            }`}
                          />
                          {staff.is_on_duty ? 'ON DUTY' : 'OFF DUTY'}
                        </span>
                        <span className="font-mono text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                          {staff.employee_id}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-2 py-0.5 bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 font-bold rounded-md">
                        {staff.staff_role_display || staff.staff_role}
                      </span>
                      <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold border border-blue-200 dark:border-blue-800 rounded-md">
                        Shift: {staff.shift_type_display || staff.shift_type}
                      </span>
                      {staff.radio_channel && (
                        <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800 rounded-md flex items-center gap-1">
                          <Radio className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          {staff.radio_channel}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 dark:text-slate-500 text-[11px]">Phone:</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">{staff.phone_number || 'N/A'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 dark:text-slate-500 text-[11px]">Email:</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[180px]">{staff.email}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>
      )}

      {/* Tab: Guardian & Escalation Rules (Integrated Guardians Directory & Escalation Rules) */}
      {activeTab === 'escalation' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  Society-Wide Emergency Escalation Protocols
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Automated tiered escalation parameters managed by the CERP Celery background worker daemon.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 self-start sm:self-auto">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Celery Daemon Active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                <div className="flex items-center justify-between font-bold text-blue-900 dark:text-blue-300">
                  <span>Tier 1: Primary Guardian</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-blue-200 dark:bg-blue-900 text-blue-800 dark:text-blue-200">120s Window</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Alert is sent immediately with audible siren and SMS to the resident's primary emergency caregiver.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                <div className="flex items-center justify-between font-bold text-amber-900 dark:text-amber-300">
                  <span>Tier 2: Secondary Guardian</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200">180s Window</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  If Tier 1 does not acknowledge within 120s, Celery auto-escalates to secondary guardians and family contacts.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-2">
                <div className="flex items-center justify-between font-bold text-rose-900 dark:text-rose-300">
                  <span>Tier 3: Security &amp; Volunteers</span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200">+300s Total</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  If family does not respond in 300s, broadcast triggers to Gate 1 security desk and active tower volunteers.
                </p>
              </div>
            </div>
          </div>

          {/* Integrated Guardians & Safety Links Directory */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                    Registered Guardians &amp; Escalation Roster
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active caregivers linked to society residents with tier designations and emergency permissions.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300">
                {emergencyContacts.length > 0 ? `${emergencyContacts.length} Contacts` : 'Emergency Network Active'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
              {emergencyContacts.length > 0 ? (
                emergencyContacts.map((contact) => (
                  <div key={contact.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white truncate">{contact.name}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${contact.priority_tier === 'PRIMARY' ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300' : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'}`}>
                        {contact.priority_tier || 'TIER 1'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Relationship: {contact.relationship || 'Emergency Caregiver'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                        <Phone className="w-3 h-3 text-emerald-500" /> {contact.phone_number}
                      </span>
                      {contact.is_verified && (
                        <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">Primary Family Guardian</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">TIER 1</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Guardian [TEST DATA] &bull; Linked to Flat 402</p>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300"><Phone className="w-3 h-3 text-emerald-500" /> +91 91234 56789</span>
                      <span className="text-emerald-600 font-bold text-[10px]">Verified</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">Secondary Caregiver</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">TIER 2</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Kavita Guardian &bull; Linked to Flat 101</p>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300"><Phone className="w-3 h-3 text-emerald-500" /> +91 98450 99887</span>
                      <span className="text-emerald-600 font-bold text-[10px]">Verified</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">Emergency Desk</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">TIER 3</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Gate 1 Security &bull; Society Broadcaster</p>
                    <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300"><Phone className="w-3 h-3 text-emerald-500" /> +91 98765 43210</span>
                      <span className="text-emerald-600 font-bold text-[10px]">On Duty</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ============================================================== */}
      {/* TAB: INCIDENT COMMAND CENTER                                   */}
      {/* ============================================================== */}
      {(activeTab === 'incidents' || activeTab === 'audit' || activeTab === 'overview') && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  Emergency Incident Command Center
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Monitor community emergencies, audit response timelines, and dispatch available volunteers.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start flex-wrap">
              <button
                type="button"
                onClick={() => setIncidentFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  incidentFilter === 'ALL' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All ({scopedIncidents.length})
              </button>
              <button
                type="button"
                onClick={() => setIncidentFilter('UNASSIGNED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  incidentFilter === 'UNASSIGNED' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Unassigned ({unassignedIncidentsCount})
              </button>
              <button
                type="button"
                onClick={() => setIncidentFilter('ACTIVE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  incidentFilter === 'ACTIVE' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Active ({activeEmergenciesCount})
              </button>
              <button
                type="button"
                onClick={() => setIncidentFilter('REPORTED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  incidentFilter === 'REPORTED' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Reported ({reportedIncidentsCount})
              </button>
              <button
                type="button"
                onClick={() => setIncidentFilter('RESOLVED')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  incidentFilter === 'RESOLVED' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Resolved ({resolvedIncidentsCount})
              </button>
            </div>
          </div>

          {/* Search Bar & Feedback Alert */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={incidentSearchQuery}
                onChange={(e) => setIncidentSearchQuery(e.target.value)}
                placeholder="Search by ID, category, resident, flat, or responder..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {incidentSearchQuery && (
                <button
                  type="button"
                  onClick={() => setIncidentSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="text-xs text-slate-500 font-medium">
              Showing {filteredIncidents.length} of {scopedIncidents.length} incidents
            </span>
          </div>

          {/* Feedback Banner */}
          {assignmentFeedback && (
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium ${
                assignmentFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {assignmentFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span>{assignmentFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setAssignmentFeedback(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Incident List */}
          <div className="space-y-3">
            {filteredIncidents.length === 0 ? (
              <div className="py-12 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No incidents found matching this filter.</p>
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const isEligibleForAssignment =
                  inc.status !== 'RESOLVED' &&
                  inc.status !== 'CANCELLED' &&
                  !inc.assigned_responder &&
                  !inc.assigned_responder_id;

                const availableVols = getAvailableVolunteersForIncident(inc);
                const isDrawerOpen = assigningIncidentId === inc.id;

                return (
                  <div
                    key={inc.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-purple-300 dark:hover:border-purple-600 transition space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            #{inc.id}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                            {inc.category_display || inc.category}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                              inc.status === 'RESOLVED'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : inc.status === 'ACTIVE_RESPONSE'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {inc.status_display || inc.status}
                          </span>
                          {inc.current_assistance_status && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              Aid: {inc.current_assistance_status.replace(/_/g, ' ')}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 text-xs">
                          {inc.resident_name || 'Resident'} &bull; {inc.flat_display || 'Unit'} &bull; {inc.message || 'Emergency alert triggered'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                        <span className="text-slate-400 dark:text-slate-500 font-mono text-[11px]">
                          {new Date(inc.created_at).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedIncidentForDetail(inc)}
                          className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-purple-400 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Details</span>
                        </button>
                      </div>
                    </div>

                    {/* Responder & Assignment Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">Responder:</span>
                        {inc.responder_name ? (
                          <span className="font-bold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            {inc.responder_name} ({inc.responder_role || 'RESPONDER'})
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300 font-semibold bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded text-[11px]">
                            Awaiting Volunteer / Responder
                          </span>
                        )}
                      </div>

                      {/* Admin Assign Volunteer Action */}
                      {isEligibleForAssignment && (
                        <div>
                          {!isDrawerOpen ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningIncidentId(inc.id);
                                setSelectedVolunteerId(null);
                                setAssignmentFeedback(null);
                              }}
                              className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Assign Volunteer</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningIncidentId(null);
                                setSelectedVolunteerId(null);
                              }}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Assignment Drawer */}
                    {isDrawerOpen && (
                      <div className="p-3.5 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl space-y-3 mt-2 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-purple-900 dark:text-purple-200 text-xs flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-purple-700 dark:text-purple-300" />
                            Select Available Volunteer to Dispatch for Incident #{inc.id}
                          </span>
                          <span className="text-[11px] text-purple-700 dark:text-purple-300 font-medium">
                            {availableVols.length} available in this society
                          </span>
                        </div>

                        {loadingVolunteers ? (
                          <div className="py-2 text-center text-slate-500 dark:text-slate-400 text-xs flex items-center justify-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600" />
                            <span>Loading verified volunteers...</span>
                          </div>
                        ) : availableVols.length === 0 ? (
                          <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>No active volunteers are currently available in this society.</span>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <select
                              value={selectedVolunteerId || ''}
                              onChange={(e) => setSelectedVolunteerId(Number(e.target.value) || null)}
                              className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            >
                              <option value="">-- Choose an available volunteer --</option>
                              {availableVols.map((v) => (
                                <option key={v.user_id} value={v.user_id}>
                                  {v.full_name || v.username} (@{v.username}) &bull; {v.society_name || 'Society'}
                                  {v.first_aid_certified ? ' [First Aid]' : ''}
                                  {v.cpr_trained ? ' [CPR]' : ''}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => handleAssignVolunteer(inc.id)}
                              disabled={!selectedVolunteerId || assignmentSubmitting}
                              className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
                            >
                              {assignmentSubmitting ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Assigning...</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Confirm Assignment</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB: VOLUNTEER MANAGEMENT                                      */}
      {/* ============================================================== */}
      {activeTab === 'volunteers' && (
        <div className="space-y-6">
          {/* Volunteer Overview Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-semibold text-slate-500">Total Registered Volunteers</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {scopedVolunteers.length}
              </div>
              <p className="text-[11px] text-slate-400">In current administrative scope</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Available Responders</span>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                {availableVolunteersCount}
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              </div>
              <p className="text-[11px] text-slate-400">Ready for instant assignment</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400">Busy on Mission</span>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {busyVolunteersCount}
              </div>
              <p className="text-[11px] text-slate-400">Attending to active alerts</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/60 rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-bold text-purple-700 dark:text-purple-400">Certified Responders</span>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400">
                {scopedVolunteers.filter((v) => v.first_aid_certified || v.cpr_trained).length}
              </div>
              <p className="text-[11px] text-slate-400">First Aid or CPR certified</p>
            </div>
          </div>

          {/* Volunteer Directory Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  Community Volunteer Fleet Directory
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verified volunteer readiness, certifications, and active dispatch controls.
                </p>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setVolunteerFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    volunteerFilter === 'ALL'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  All ({scopedVolunteers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVolunteerFilter('AVAILABLE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    volunteerFilter === 'AVAILABLE'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Available ({availableVolunteersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setVolunteerFilter('BUSY')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    volunteerFilter === 'BUSY'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Busy ({busyVolunteersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setVolunteerFilter('UNAVAILABLE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    volunteerFilter === 'UNAVAILABLE'
                      ? 'bg-slate-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Unavailable ({scopedVolunteers.filter((v) => !v.is_available || v.availability_status === 'UNAVAILABLE').length})
                </button>
              </div>
            </div>

            {/* Volunteer Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={volunteerSearchQuery}
                  onChange={(e) => setVolunteerSearchQuery(e.target.value)}
                  placeholder="Search by name, username, or society..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <span className="text-xs text-slate-500 font-medium">
                Showing {filteredVolunteers.length} volunteers
              </span>
            </div>

            {/* Volunteers Grid */}
            {filteredVolunteers.length === 0 ? (
              <div className="py-12 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">No volunteers match this criteria.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredVolunteers.map((vol) => {
                  const isReady = vol.is_available && vol.availability_status === 'AVAILABLE';
                  const isBusy = vol.availability_status === 'BUSY';

                  return (
                    <div
                      key={vol.user_id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                            {vol.full_name || vol.username}
                          </h4>
                          <p className="text-xs text-slate-500 font-mono">@{vol.username}</p>
                          <p className="text-xs text-purple-600 dark:text-purple-400 font-medium mt-0.5">
                            {vol.society_name || 'Society'}
                          </p>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 border ${
                            isReady
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : isBusy
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isReady && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>}
                          {vol.availability_status || (vol.is_available ? 'AVAILABLE' : 'OFFLINE')}
                        </span>
                      </div>

                      {/* Certifications & Skills */}
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                        {vol.first_aid_certified && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800">
                            First Aid Certified
                          </span>
                        )}
                        {vol.cpr_trained && (
                          <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800">
                            CPR Trained
                          </span>
                        )}
                        {vol.skills_description && (
                          <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium">
                            {vol.skills_description}
                          </span>
                        )}
                      </div>

                      {/* Stats & Actions */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                        <span className="text-slate-500">
                          Assisted: <span className="font-bold text-slate-900 dark:text-white">{vol.total_incidents_assisted || 0}</span> calls
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setDispatchingVolunteer(vol);
                            setTargetIncidentIdForDispatch('');
                          }}
                          disabled={!isReady}
                          className="px-3 py-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Dispatch</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Volunteer Policy Note */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-900 dark:text-white">Volunteer Privacy &amp; Data Integrity:</span> Volunteer contact credentials and availability toggles are self-managed by authenticated community volunteers via their dedicated mobile/web responder console. Administrators have real-time visibility into readiness and direct assignment authority for emergencies.
              </div>
            </div>
          </div>

          {/* Integrated Community Responders Directory (Requirement: Responders Directory integrated into Volunteer Management) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                    Community Responders &amp; Security Desk Network
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Integrated roster of on-site security patrol officers and certified emergency neighborhood responders.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 self-start sm:self-auto">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Response Network Active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* Gate 1 Security Control Desk */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-500" />
                    <span className="font-bold text-slate-900 dark:text-white text-xs">Security Control Desk</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    24/7 Channel 4
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Gate 1 Main Control Room &bull; Rapid Gate &amp; Perimeter Response</p>
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-emerald-500" /> +91 98765 43210</span>
                  <span className="text-emerald-600 font-bold">ON DUTY</span>
                </div>
              </div>

              {/* On-Duty Security Guards from Real API State */}
              {securityStaff.slice(0, 4).map((sec) => (
                <div key={sec.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-purple-500" />
                      <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                        {sec.first_name || sec.username} {sec.last_name || ''}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sec.is_on_duty ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                      {sec.is_on_duty ? 'ON DUTY' : 'OFF DUTY'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {sec.staff_role_display || sec.staff_role} &bull; Badge: {sec.employee_id || 'SEC-01'} &bull; {sec.shift_type_display || sec.shift_type}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                    <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-emerald-500" /> {sec.phone_number || 'N/A'}</span>
                    <span className="text-slate-400">Channel 4</span>
                  </div>
                </div>
              ))}

              {/* Certified Emergency Medical Volunteers */}
              {volunteers.filter((v) => v.first_aid_certified || v.cpr_trained).slice(0, 3).map((v) => (
                <div key={v.user_id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <HeartHandshake className="w-4 h-4 text-emerald-500" />
                      <span className="font-bold text-slate-900 dark:text-white text-xs truncate">
                        {v.full_name || v.username}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${v.is_available ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'}`}>
                      {v.is_available ? 'STANDBY' : 'ENGAGED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {v.skills_description || 'First Aid & CPR Certified Responder'}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono pt-1 border-t border-slate-200/60 dark:border-slate-800">
                    <span className="text-emerald-600 font-bold">CERTIFIED</span>
                    <span className="text-slate-400">{v.availability_status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB: SOCIETY OVERVIEW                                          */}
      {/* ============================================================== */}
      {activeTab === 'societies' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                  Residential Society Overview &amp; Emergency Coverage
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isPlatformAdmin
                  ? 'Inspect community details, incident counts, and volunteer coverage across all societies.'
                  : `Administrative information strictly scoped to ${selectedSociety?.name || currentUser.society_name || 'your assigned society'}.`}
              </p>
            </div>

            {isPlatformAdmin && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSocietyAdminFormError(null);
                    setAdmSocietyId(selectedSocietyId || (societies[0]?.id ?? ''));
                    setShowSocietyAdminModal(true);
                  }}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Provision Society Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSocietyFormError(null);
                    setShowSocietyModal(true);
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Register New Society</span>
                </button>
              </div>
            )}
          </div>

          {/* Society Details Card */}
          {selectedSociety ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Society Info & Coverage */}
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 px-2.5 py-0.5 rounded-full border border-purple-200 dark:border-purple-800">
                        Registration Code: {selectedSociety.registration_code}
                      </span>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {selectedSociety.name}
                      </h2>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {[selectedSociety.address_line1, selectedSociety.address_line2, selectedSociety.city, selectedSociety.state, selectedSociety.postal_code].filter(Boolean).join(', ')}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] text-slate-400 font-medium">Emergency Desk</span>
                      <p className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1 justify-end">
                        <Phone className="w-3.5 h-3.5" />
                        {selectedSociety.emergency_desk_phone || 'Not Configured'}
                      </p>
                    </div>
                  </div>

                  {/* Real-Time Society Coverage Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-500 text-[11px]">Society Incidents</span>
                      <div className="text-lg font-black text-slate-900 dark:text-white">{scopedIncidents.length}</div>
                    </div>
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900">
                      <span className="text-rose-700 dark:text-rose-300 text-[11px]">Active Emergencies</span>
                      <div className="text-lg font-black text-rose-600 dark:text-rose-400">{activeEmergenciesCount}</div>
                    </div>
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-900">
                      <span className="text-emerald-700 dark:text-emerald-300 text-[11px]">Resolved Alerts</span>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{resolvedIncidentsCount}</div>
                    </div>
                    <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-900">
                      <span className="text-blue-700 dark:text-blue-300 text-[11px]">Volunteer Fleet</span>
                      <div className="text-lg font-black text-blue-600 dark:text-blue-400">{scopedVolunteers.length}</div>
                    </div>
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-900">
                      <span className="text-emerald-700 dark:text-emerald-300 text-[11px]">Volunteers On Standby</span>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{availableVolunteersCount}</div>
                    </div>
                    <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-900">
                      <span className="text-purple-700 dark:text-purple-300 text-[11px]">Residential Flats</span>
                      <div className="text-lg font-black text-purple-600 dark:text-purple-400">{flats.length}</div>
                    </div>
                  </div>
                </div>

                {/* Building Infrastructure Snapshot */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      Residential Infrastructure Breakdown
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('structure')}
                      className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-semibold"
                    >
                      Manage Structure &rarr;
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Blocks Registered: {blocks.length}</span>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {blocks.map((b) => b.name).join(', ') || 'No blocks created'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Towers Registered: {towers.length}</span>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {towers.map((t) => t.name).join(', ') || 'No towers created'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Total Units: {flats.length}</span>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {flats.filter((f) => f.occupancy_status === 'OCCUPIED').length} Occupied &bull; {flats.filter((f) => f.occupancy_status === 'VACANT').length} Vacant
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Col: Society Roster & GPS */}
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4 text-xs">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    Geographic Coordinates
                  </h3>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Latitude:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {selectedSociety.latitude || 'Not set'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Longitude:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {selectedSociety.longitude || 'Not set'}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold text-slate-900 dark:text-white text-sm pt-2">
                    Security Personnel
                  </h3>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Registered Guards:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{scopedSecurityStaff.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Currently On Duty:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {scopedSecurityStaff.filter((s) => s.is_on_duty).length}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Building2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">No society selected.</p>
              <p className="text-xs text-slate-400 mt-1">Please select a residential society from the top dropdown.</p>
            </div>
          )}
        </div>
      )}
      {/* --- REGISTER SOCIETY MODAL --- */}
      {showSocietyModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-xl">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Register Residential Society</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Onboard a new residential community or apartment township.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSocietyModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {societyFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{societyFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSociety} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Society Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocName}
                    onChange={(e) => setNewSocName(e.target.value)}
                    placeholder="e.g. Green Valley Heights"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Registration Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocCode}
                    onChange={(e) => setNewSocCode(e.target.value)}
                    placeholder="e.g. GVH-2026"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Address Line 1 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSocAddress1}
                  onChange={(e) => setNewSocAddress1(e.target.value)}
                  placeholder="e.g. 100 Main Road, Outer Ring Road"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Address Line 2 (Optional)</label>
                <input
                  type="text"
                  value={newSocAddress2}
                  onChange={(e) => setNewSocAddress2(e.target.value)}
                  placeholder="e.g. Near Tech Park Phase 2"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocCity}
                    onChange={(e) => setNewSocCity(e.target.value)}
                    placeholder="e.g. Bengaluru"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocState}
                    onChange={(e) => setNewSocState(e.target.value)}
                    placeholder="e.g. Karnataka"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Postal Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newSocPostalCode}
                    onChange={(e) => setNewSocPostalCode(e.target.value)}
                    placeholder="e.g. 560066"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Emergency Desk Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={newSocPhone}
                  onChange={(e) => setNewSocPhone(e.target.value)}
                  placeholder="e.g. +919845012345"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Latitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={newSocLat}
                    onChange={(e) => setNewSocLat(e.target.value)}
                    placeholder="e.g. 12.9716"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Longitude (Optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={newSocLng}
                    onChange={(e) => setNewSocLng(e.target.value)}
                    placeholder="e.g. 77.5946"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSocietyModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Create New Society Block</h3>
              </div>
              <button
                onClick={() => setShowBlockModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {blockFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{blockFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateBlock} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Block / Sector Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Block A, Phase 1, Meadow Sector"
                  value={newBlockName}
                  onChange={(e) => setNewBlockName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Description <span className="text-slate-400 dark:text-slate-500">(Optional)</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. North-facing residential cluster with 4 towers"
                  value={newBlockDescription}
                  onChange={(e) => setNewBlockDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowBlockModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Create Residential Tower</h3>
              </div>
              <button
                onClick={() => setShowTowerModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {towerFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{towerFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateTower} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tower Name / Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tower 1 (Magnolia), Wing B"
                  value={newTowerName}
                  onChange={(e) => setNewTowerName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Block / Sector <span className="text-slate-400 dark:text-slate-500">(Optional)</span>
                </label>
                <select
                  value={newTowerBlockId}
                  onChange={(e) => setNewTowerBlockId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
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
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Floors Count <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newTowerFloors}
                    onChange={(e) => setNewTowerFloors(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Elevator Access</label>
                  <label className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newTowerElevator}
                      onChange={(e) => setNewTowerElevator(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Has Elevator</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTowerModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Add Residential Flat Unit</h3>
              </div>
              <button
                onClick={() => setShowFlatModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {flatFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{flatFormError}</span>
              </div>
            )}

            <form onSubmit={handleCreateFlat} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Residential Tower <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={newFlatTowerId}
                  onChange={(e) => setNewFlatTowerId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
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
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Flat / Unit Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 101, 402, 12B"
                  value={newFlatNumber}
                  onChange={(e) => setNewFlatNumber(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Floor</label>
                  <input
                    type="number"
                    min={1}
                    value={newFlatFloor}
                    onChange={(e) => setNewFlatFloor(parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Intercom Extension</label>
                  <input
                    type="text"
                    placeholder="e.g. 10402"
                    value={newFlatIntercom}
                    onChange={(e) => setNewFlatIntercom(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Occupancy Status</label>
                <select
                  value={newFlatOccupancy}
                  onChange={(e) => setNewFlatOccupancy(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="VACANT">Vacant</option>
                  <option value="OCCUPIED">Occupied</option>
                  <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowFlatModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Map Resident to Flat {mappingFlat.flat_number}
                </h3>
              </div>
              <button
                onClick={() => setShowMapModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-purple-50 dark:bg-purple-950/50 border border-purple-100 dark:border-purple-800 rounded-xl text-xs space-y-1">
              <p className="font-semibold text-purple-900 dark:text-purple-200">
                Target Unit: <strong>Flat {mappingFlat.flat_number}</strong> ({mappingFlat.tower_name || 'Tower'})
              </p>
              <p className="text-purple-700 dark:text-purple-300 text-[11px]">
                Mapping a resident will link their emergency profile to this unit, verify their membership, and set the flat to Occupied.
              </p>
            </div>

            {mapError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{mapError}</span>
              </div>
            )}

            <form onSubmit={handleMapResident} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Registered Resident <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={mappingResidentId}
                  onChange={(e) => setMappingResidentId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-semibold"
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

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMapModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 rounded-xl">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Register Security Personnel</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Onboard security personnel for {selectedSociety?.name || 'this society'}.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSecurityModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {securityFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{securityFormError}</span>
              </div>
            )}

            <form onSubmit={handleRegisterSecurityStaff} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">First Name</label>
                  <input
                    type="text"
                    value={secFirstName}
                    onChange={(e) => setSecFirstName(e.target.value)}
                    placeholder="e.g. Ramesh"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={secLastName}
                    onChange={(e) => setSecLastName(e.target.value)}
                    placeholder="e.g. Kumar"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Username <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={secUsername}
                    onChange={(e) => setSecUsername(e.target.value)}
                    placeholder="e.g. guard.ramesh"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Badge / Employee ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={secEmployeeId}
                    onChange={(e) => setSecEmployeeId(e.target.value)}
                    placeholder="e.g. SEC-001"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={secEmail}
                  onChange={(e) => setSecEmail(e.target.value)}
                  placeholder="e.g. ramesh.guard@palmmeadows.com"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={secPhone}
                    onChange={(e) => setSecPhone(e.target.value)}
                    placeholder="e.g. +919845012345"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Password <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={secPassword}
                    onChange={(e) => setSecPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Staff Role</label>
                  <select
                    value={secStaffRole}
                    onChange={(e) => setSecStaffRole(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="SECURITY_GUARD">Security Guard</option>
                    <option value="SECURITY_SUPERVISOR">Security Supervisor</option>
                    <option value="FACILITY_MANAGER">Facility Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Shift Type</label>
                  <select
                    value={secShiftType}
                    onChange={(e) => setSecShiftType(e.target.value as ShiftType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Radio Channel / Desk</label>
                  <input
                    type="text"
                    value={secRadioChannel}
                    onChange={(e) => setSecRadioChannel(e.target.value)}
                    placeholder="e.g. Channel 4 / Gate 1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                    <span className="font-bold text-slate-700 dark:text-slate-300">Currently On Duty</span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSecurityModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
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

      {/* ============================================================== */}
      {/* MODAL: PROVISION SOCIETY ADMIN (PLATFORM ADMIN ONLY)           */}
      {/* ============================================================== */}
      {showSocietyAdminModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-xl">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">Provision Society Administrator</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Platform Management: Authorize an administrator for a designated residential society.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSocietyAdminModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {societyAdminFormError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{societyAdminFormError}</span>
              </div>
            )}

            <form onSubmit={handleRegisterSocietyAdmin} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Target Residential Society <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={admSocietyId}
                  onChange={(e) => setAdmSocietyId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a society to assign...</option>
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.registration_code}) - {s.city || 'Active'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">First Name</label>
                  <input
                    type="text"
                    value={admFirstName}
                    onChange={(e) => setAdmFirstName(e.target.value)}
                    placeholder="e.g. Anand"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Last Name</label>
                  <input
                    type="text"
                    value={admLastName}
                    onChange={(e) => setAdmLastName(e.target.value)}
                    placeholder="e.g. Verma"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Admin Username <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={admUsername}
                    onChange={(e) => setAdmUsername(e.target.value)}
                    placeholder="e.g. admin.society"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Employee / Admin ID
                  </label>
                  <input
                    type="text"
                    value={admEmployeeId}
                    onChange={(e) => setAdmEmployeeId(e.target.value)}
                    placeholder="Auto-generated if empty"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={admEmail}
                    onChange={(e) => setAdmEmail(e.target.value)}
                    placeholder="admin@society.org"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mobile Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={admPhone}
                    onChange={(e) => setAdmPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Initial Password (min 8 chars) <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={admPassword}
                  onChange={(e) => setAdmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl text-[11px] text-blue-900 dark:text-blue-200">
                <span className="font-bold">Privilege Boundary:</span> This account will be provisioned with primary role <code>SOCIETY_ADMIN</code> and assigned to the selected society. After login, this account will automatically open the Admin Command Center with administrative authority over their society.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSocietyAdminModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSocietyAdmin}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {submittingSocietyAdmin && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submittingSocietyAdmin ? 'Provisioning...' : 'Provision Society Admin'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: INCIDENT DETAIL VIEWER                                  */}
      {/* ============================================================== */}
      {selectedIncidentForDetail && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-xl">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Incident #{selectedIncidentForDetail.id} &bull; {selectedIncidentForDetail.category_display || selectedIncidentForDetail.category}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Detailed incident audit and responder telemetry
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncidentForDetail(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status & Priority Strip */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold uppercase border ${
                  selectedIncidentForDetail.status === 'RESOLVED'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : selectedIncidentForDetail.status === 'ACTIVE_RESPONSE'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                Status: {selectedIncidentForDetail.status_display || selectedIncidentForDetail.status}
              </span>

              {selectedIncidentForDetail.stage_display && (
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  Escalation: {selectedIncidentForDetail.stage_display}
                </span>
              )}

              {selectedIncidentForDetail.current_assistance_status && (
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Assistance: {selectedIncidentForDetail.current_assistance_status.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            {/* Message Body */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Emergency Alert Message</span>
              <p className="text-slate-800 dark:text-slate-200 font-medium">
                {selectedIncidentForDetail.message || 'No emergency notes provided.'}
              </p>
            </div>

            {/* Resident & Location Grid */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Resident</span>
                <p className="font-bold text-slate-900 dark:text-white">{selectedIncidentForDetail.resident_name || 'N/A'}</p>
                <p className="text-slate-500 font-mono text-[11px]">{selectedIncidentForDetail.resident_phone || 'N/A'}</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold">Unit / Flat</span>
                <p className="font-bold text-slate-900 dark:text-white">{selectedIncidentForDetail.flat_display || 'N/A'}</p>
                <p className="text-slate-500 text-[11px]">{selectedIncidentForDetail.society_name || 'Society'}</p>
              </div>
            </div>

            {/* Responder Telemetry */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Assigned Responder</span>
              {selectedIncidentForDetail.responder_name ? (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4" />
                    {selectedIncidentForDetail.responder_name} ({selectedIncidentForDetail.responder_role || 'RESPONDER'})
                  </span>
                  {selectedIncidentForDetail.acknowledged_at && (
                    <span className="text-slate-400 text-[11px]">
                      Ack: {new Date(selectedIncidentForDetail.acknowledged_at).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-amber-600 dark:text-amber-400 font-semibold">
                  Awaiting responder / volunteer dispatch
                </p>
              )}
            </div>

            {/* Coordinates & Timestamps */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>Reported At:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{new Date(selectedIncidentForDetail.created_at).toLocaleString()}</span>
              </div>
              {selectedIncidentForDetail.resolved_at && (
                <div className="flex justify-between text-slate-500">
                  <span>Resolved At:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">{new Date(selectedIncidentForDetail.resolved_at).toLocaleString()}</span>
                </div>
              )}
              {selectedIncidentForDetail.latitude && selectedIncidentForDetail.longitude && (
                <div className="flex justify-between text-slate-500">
                  <span>GPS Coordinates:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {selectedIncidentForDetail.latitude.toFixed(5)}, {selectedIncidentForDetail.longitude.toFixed(5)} (&plusmn;{selectedIncidentForDetail.accuracy_meters || 10}m)
                  </span>
                </div>
              )}
            </div>

            {/* Embedded Live Emergency Discussion & Chat for Incident */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <EmergencyChatModule
                incident={selectedIncidentForDetail}
                currentUser={currentUser}
                onRefreshData={onIncidentUpdated}
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedIncidentForDetail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Close
              </button>
              {selectedIncidentForDetail.status !== 'RESOLVED' &&
                selectedIncidentForDetail.status !== 'CANCELLED' &&
                !selectedIncidentForDetail.assigned_responder &&
                !selectedIncidentForDetail.assigned_responder_id && (
                  <button
                    type="button"
                    onClick={() => {
                      const incId = selectedIncidentForDetail.id;
                      setSelectedIncidentForDetail(null);
                      setActiveTab('incidents');
                      setAssigningIncidentId(incId);
                    }}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Assign Volunteer</span>
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: DIRECT VOLUNTEER DISPATCH                               */}
      {/* ============================================================== */}
      {dispatchingVolunteer && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 rounded-xl">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Dispatch Volunteer to Incident
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Assign {dispatchingVolunteer.full_name || dispatchingVolunteer.username} (@{dispatchingVolunteer.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDispatchingVolunteer(null);
                  setTargetIncidentIdForDispatch('');
                  setDispatchError(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {dispatchError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{dispatchError}</span>
              </div>
            )}

            {/* Volunteer Credentials summary */}
            <div className="p-3 bg-purple-50/60 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800/60 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-purple-900 dark:text-purple-200">
                  {dispatchingVolunteer.full_name || dispatchingVolunteer.username}
                </span>
                <span className="text-purple-600 dark:text-purple-400">
                  {dispatchingVolunteer.society_name || 'Society'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                {dispatchingVolunteer.first_aid_certified && <span>&bull; First Aid Certified</span>}
                {dispatchingVolunteer.cpr_trained && <span>&bull; CPR Trained</span>}
                <span>&bull; {dispatchingVolunteer.total_incidents_assisted} previous assists</span>
              </div>
            </div>

            {/* Select Target Incident */}
            <div className="space-y-1 text-xs">
              <label className="font-bold text-slate-700 dark:text-slate-200">
                Select Active Unassigned Incident:
              </label>
              {scopedIncidents.filter((i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder && !i.assigned_responder_id).length === 0 ? (
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500">
                  No unassigned emergency incidents currently open.
                </div>
              ) : (
                <select
                  value={targetIncidentIdForDispatch}
                  onChange={(e) => setTargetIncidentIdForDispatch(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">-- Select an eligible emergency incident --</option>
                  {scopedIncidents
                    .filter((i) => (i.status === 'OPEN' || i.status === 'ESCALATED') && !i.assigned_responder && !i.assigned_responder_id)
                    .map((inc) => (
                      <option key={inc.id} value={inc.id}>
                        Incident #{inc.id} &bull; {inc.category_display || inc.category} &bull; {inc.resident_name || 'Resident'} ({inc.flat_display || 'Unit'})
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDispatchingVolunteer(null);
                  setTargetIncidentIdForDispatch('');
                  setDispatchError(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDirectDispatch}
                disabled={!targetIncidentIdForDispatch || dispatchSubmitting}
                className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                {dispatchSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Confirm Dispatch</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
