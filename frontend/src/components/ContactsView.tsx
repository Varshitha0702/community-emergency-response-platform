import React, { useState, useEffect } from 'react';
import {
  Users,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Plus,
  Trash2,
  Edit2,
  Phone,
  Mail,
  Clock,
  KeyRound,
  X,
  Shield,
  Loader2,
  Search,
  History,
  Radio,
  FileText,
  Printer,
  Sparkles,
  RefreshCw,
  Send,
  Check,
  ChevronRight,
} from 'lucide-react';
import { EmergencyContact, PriorityTier, User, ContactCommunicationRecord, ResponseUpdateItem } from '../types/api';
import { apiService } from '../services/api';

interface ContactsViewProps {
  currentUser: User;
  contacts: EmergencyContact[];
  onContactsUpdated: () => void;
  onNavigateGuardians?: () => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  currentUser,
  contacts,
  onContactsUpdated,
  onNavigateGuardians,
}) => {
  const [localContacts, setLocalContacts] = useState<EmergencyContact[]>(contacts);
  const [activeTab, setActiveTab] = useState<'directory' | 'updates' | 'history' | 'emergency_card'>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [showVerifyModal, setShowVerifyModal] = useState<EmergencyContact | null>(null);
  const [deleteConfirmContact, setDeleteConfirmContact] = useState<EmergencyContact | null>(null);

  useEffect(() => {
    setLocalContacts(contacts);
  }, [contacts]);

  const refreshLocal = async () => {
    const fresh = await apiService.getEmergencyContacts();
    setLocalContacts(fresh);
    if (onContactsUpdated) {
      onContactsUpdated();
    }
  };

  // Communication History state
  const [commHistory, setCommHistory] = useState<ContactCommunicationRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'ALERTS' | 'VERIFICATION'>('ALL');

  // Response Updates state
  const [updateMessage, setUpdateMessage] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [responseUpdates, setResponseUpdates] = useState<ResponseUpdateItem[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(false);

  // New Contact form state
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [priorityTier, setPriorityTier] = useState<PriorityTier>('EMERGENCY');
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Edit Contact form state
  const [editName, setEditName] = useState('');
  const [editRelationship, setEditRelationship] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Verification code input
  const [verificationCode, setVerificationCode] = useState('');
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Top action banners
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const resetAddForm = () => {
    setName('');
    setRelationship('');
    setPhone('');
    setEmail('');
    setPriorityTier('EMERGENCY');
    setAddError(null);
  };

  const handleOpenAddModal = () => {
    resetAddForm();
    setShowAddModal(true);
  };

  const handleOpenEditModal = (contact: EmergencyContact) => {
    setEditingContact(contact);
    setEditName(contact.name);
    setEditRelationship(contact.relationship);
    setEditPhone(contact.phone_number);
    setEditEmail(contact.email || '');
    setEditError(null);
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanRel = relationship.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setAddError('Please enter contact full name.');
      return;
    }
    if (!cleanRel) {
      setAddError('Please specify relationship (e.g. Neighbor, Physician, Friend, Son).');
      return;
    }
    if (!cleanPhone) {
      setAddError('Please enter emergency phone number.');
      return;
    }

    const normalizedPhone = cleanPhone.replace(/[\s\-]/g, '');
    if (!/^\+?1?\d{9,15}$/.test(normalizedPhone)) {
      setAddError('Phone number must have 9-15 digits (e.g. +919876543210 or 9876543210).');
      return;
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAddError('Please enter a valid email address.');
      return;
    }

    // Check duplicate phone against existing contacts
    const duplicate = localContacts.find((c) => c.phone_number.replace(/[\s\-]/g, '') === normalizedPhone);
    if (duplicate) {
      const tierLabel =
        duplicate.priority_tier === 'PRIMARY'
          ? 'Primary Guardian'
          : duplicate.priority_tier === 'SECONDARY'
          ? 'Secondary Guardian'
          : 'Emergency Contact';
      setAddError(`This phone number is already registered to ${duplicate.name} (${tierLabel}).`);
      return;
    }

    setAddLoading(true);
    setAddError(null);

    const res = await apiService.addEmergencyContact({
      name: cleanName,
      relationship: cleanRel,
      phone_number: normalizedPhone,
      email: cleanEmail || undefined,
      priority_tier: priorityTier,
    });

    setAddLoading(false);

    if (res.success && res.contact) {
      const newContact = res.contact;
      setLocalContacts((prev) => [...prev, newContact]);
      setActionSuccess(`Added "${cleanName}" (${res.contact.tier_display || 'Emergency Contact'}) to roster successfully.`);
      setActionError(null);
      resetAddForm();
      setShowAddModal(false);
      if (onContactsUpdated) {
        onContactsUpdated();
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setAddError(res.error || 'Failed to add emergency contact.');
    }
  };

  const handleEditContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;

    const cleanName = editName.trim();
    const cleanRel = editRelationship.trim();
    const cleanPhone = editPhone.trim();
    const cleanEmail = editEmail.trim();

    if (!cleanName) {
      setEditError('Please enter contact full name.');
      return;
    }
    if (!cleanRel) {
      setEditError('Please specify relationship.');
      return;
    }
    if (!cleanPhone) {
      setEditError('Please enter emergency phone number.');
      return;
    }

    const normalizedPhone = cleanPhone.replace(/[\s\-]/g, '');
    if (!/^\+?1?\d{9,15}$/.test(normalizedPhone)) {
      setEditError('Phone number must have 9-15 digits (e.g. +919876543210 or 9876543210).');
      return;
    }

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEditError('Please enter a valid email address.');
      return;
    }

    // Check duplicate phone against other contacts
    const duplicate = localContacts.find(
      (c) => c.phone_number.replace(/[\s\-]/g, '') === normalizedPhone && c.id !== editingContact.id
    );
    if (duplicate) {
      const tierLabel =
        duplicate.priority_tier === 'PRIMARY'
          ? 'Primary Guardian'
          : duplicate.priority_tier === 'SECONDARY'
          ? 'Secondary Guardian'
          : 'Emergency Contact';
      setEditError(`This phone number is already registered to ${duplicate.name} (${tierLabel}).`);
      return;
    }

    setEditLoading(true);
    setEditError(null);

    const res = await apiService.updateEmergencyContact(editingContact.id, {
      name: cleanName,
      relationship: cleanRel,
      phone_number: normalizedPhone,
      email: cleanEmail || undefined,
    });

    setEditLoading(false);

    if (res.success && res.contact) {
      const updatedContact = res.contact;
      setLocalContacts((prev) =>
        prev.map((c) => (c.id === updatedContact.id ? updatedContact : c))
      );
      setActionSuccess(`Updated emergency contact "${cleanName}" successfully.`);
      setActionError(null);
      setEditingContact(null);
      if (onContactsUpdated) {
        onContactsUpdated();
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setEditError(res.error || 'Failed to update emergency contact.');
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmContact) return;

    // Requirement 6: Guardian isolation - protect primary and secondary guardians
    if (deleteConfirmContact.priority_tier === 'PRIMARY' || deleteConfirmContact.priority_tier === 'SECONDARY') {
      setActionError('Primary and Secondary Guardians cannot be deleted via the emergency contacts roster.');
      setDeleteConfirmContact(null);
      return;
    }

    const res = await apiService.deleteEmergencyContact(deleteConfirmContact.id);
    if (res.success) {
      setLocalContacts((prev) => prev.filter((c) => c.id !== deleteConfirmContact.id));
      setActionSuccess(`Removed "${deleteConfirmContact.name}" from emergency contacts roster.`);
      setActionError(null);
      setDeleteConfirmContact(null);
      if (onContactsUpdated) {
        onContactsUpdated();
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setActionError(res.error || 'Failed to remove contact.');
      setDeleteConfirmContact(null);
    }
  };

  const loadCommunicationHistory = async () => {
    setHistoryLoading(true);
    const data = await apiService.getContactCommunicationHistory();
    setCommHistory(data);
    setHistoryLoading(false);
  };

  const loadResponseUpdates = async () => {
    setLoadingUpdates(true);
    const updates = await apiService.getResponseUpdates();
    setResponseUpdates(updates);
    setLoadingUpdates(false);
  };

  useEffect(() => {
    if (activeTab === 'history') {
      loadCommunicationHistory();
    } else if (activeTab === 'updates') {
      loadResponseUpdates();
    }
  }, [activeTab]);

  const handlePostGeneralUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = updateMessage.trim();
    if (!cleanMsg) return;
    setPostingUpdate(true);
    setActionError(null);

    const res = await apiService.postResponseUpdate(cleanMsg);
    if (res.success && res.update) {
      setResponseUpdates((prev) => [res.update!, ...prev]);
      setActionSuccess('Emergency note broadcasted successfully to response teams and guardians.');
      setUpdateMessage('');
      setTimeout(() => setActionSuccess(null), 4000);
    } else {
      setActionError(res.error || 'Failed to broadcast update.');
      setTimeout(() => setActionError(null), 5000);
    }
    setPostingUpdate(false);
  };

  const handleRequestVerificationCode = async (contact: EmergencyContact) => {
    setShowVerifyModal(contact);
    setVerificationCode('');
    setVerifyError(null);
    const res = await apiService.requestContactCode(contact.id);
    setVerifyMessage(res.message);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showVerifyModal) return;

    const res = await apiService.verifyContact(showVerifyModal.id, verificationCode);
    if (res.success) {
      setLocalContacts((prev) =>
        prev.map((c) =>
          c.id === showVerifyModal.id
            ? { ...c, is_verified: true, verified_at: new Date().toISOString() }
            : c
        )
      );
      setActionSuccess(`Contact "${showVerifyModal.name}" verified successfully.`);
      setShowVerifyModal(null);
      if (onContactsUpdated) {
        onContactsUpdated();
      }
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setVerifyError(res.message);
    }
  };

  // Filter contacts by search query
  const filteredContacts = localContacts.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.relationship.toLowerCase().includes(q) ||
      c.phone_number.includes(q) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  const primaryContacts = filteredContacts.filter((c) => c.priority_tier === 'PRIMARY');
  const secondaryContacts = filteredContacts.filter((c) => c.priority_tier === 'SECONDARY');
  const tertiaryContacts = filteredContacts.filter((c) => c.priority_tier === 'EMERGENCY');

  const filteredHistory = commHistory.filter((item) => {
    if (historyFilter === 'ALERTS') return item.type === 'ESCALATION_ALERT';
    if (historyFilter === 'VERIFICATION') return item.type.startsWith('VERIFICATION');
    return true;
  });

  const verifiedCount = localContacts.filter((c) => c.is_verified).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-slate-800 dark:text-slate-200" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Emergency Contact Directory &amp; Response Updates</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Step 4 (Member 2 - Anand): Three-tier guardian roster, live response updates feed, and auditable communication logs for{' '}
            <strong className="text-slate-800 dark:text-slate-200">{currentUser.society_name || 'Palm Meadows'}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {activeTab === 'directory' && (
            <button
              onClick={handleOpenAddModal}
              className="px-4 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Contact</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab(activeTab === 'emergency_card' ? 'directory' : 'emergency_card')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
              activeTab === 'emergency_card'
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
            title="Print Emergency Sheet"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Emergency Sheet</span>
          </button>
        </div>
      </div>

      {/* Directory Stat Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Total Directory</span>
          <span className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 block">{localContacts.length}</span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">Configured Roster</span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block">Verified Contacts</span>
          <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 block">{verifiedCount}</span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">{localContacts.length > 0 ? `${Math.round((verifiedCount / localContacts.length) * 100)}% verified` : '0%'}</span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 block">Tier 1 Guardian</span>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1.5 block truncate">
            {primaryContacts[0]?.name || 'Not Configured'}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">Immediate T0 Dispatch</span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 block">Tier 2 Backup</span>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1.5 block truncate">
            {secondaryContacts[0]?.name || 'Not Configured'}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">+120s Escalation Tier</span>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'directory' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Contacts Directory ({localContacts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('updates')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'updates' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Response Updates</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'history' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span>Communication History</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('emergency_card')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'emergency_card' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Emergency Sheet</span>
          </button>
        </div>

        {activeTab === 'directory' && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search contacts by name, role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={refreshLocal}
              title="Refresh contacts"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Global Status Banners */}
      {actionSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-900 dark:text-red-300 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUB-TAB 1: Directory Roster */}
      {activeTab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          {/* Tier 1: Primary Guardian */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-2.5 py-1 rounded-full flex items-center gap-1">
                <Shield className="w-3 h-3 text-red-600 dark:text-red-400" />
                <span>Tier 1 &bull; Primary Guardian (Immediate T0)</span>
              </span>
            </div>

            {primaryContacts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No Primary Guardian Configured</p>
                <p className="text-[11px] mt-1 text-slate-400 dark:text-slate-500">Configure your primary caregiver in Profile setup.</p>
              </div>
            ) : (
              primaryContacts.map((contact) => (
                <ContactCard
                  key={contact.id}
                  contact={contact}
                  onVerify={() => handleRequestVerificationCode(contact)}
                  onEdit={() => handleOpenEditModal(contact)}
                  onNavigateGuardians={onNavigateGuardians}
                  isGuardian={true}
                />
              ))
            )}
          </div>

          {/* Tier 2: Secondary Guardian */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full flex items-center gap-1">
                <Shield className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Tier 2 &bull; Secondary Guardian (+120s Escalation)</span>
              </span>
            </div>

            {secondaryContacts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                <Users className="w-6 h-6 text-slate-400 dark:text-slate-600 mx-auto mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No Secondary Guardian</p>
                <p className="text-[11px] mt-1 text-slate-400 dark:text-slate-500">Configure secondary fallback caregiver in Profile setup.</p>
              </div>
            ) : (
              secondaryContacts.map((contact) => (
                <ContactCard
                  key={contact.id}
                  contact={contact}
                  onVerify={() => handleRequestVerificationCode(contact)}
                  onEdit={() => handleOpenEditModal(contact)}
                  onNavigateGuardians={onNavigateGuardians}
                  isGuardian={true}
                />
              ))
            )}
          </div>

          {/* Tier 3: Emergency Contacts Roster */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-full flex items-center gap-1">
                <Users className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                <span>Tier 3 &bull; Backup Emergency Contacts</span>
              </span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                {tertiaryContacts.length} active
              </span>
            </div>

            {tertiaryContacts.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 space-y-3">
                <Users className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto" />
                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">No Backup Contacts in Roster</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                    Add neighboring residents, building wardens, local friends, or physician to complete your emergency roster.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-sm inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Roster Contact</span>
                </button>
              </div>
            ) : (
              tertiaryContacts.map((contact) => (
                <ContactCard
                  key={contact.id}
                  contact={contact}
                  onVerify={() => handleRequestVerificationCode(contact)}
                  onEdit={() => handleOpenEditModal(contact)}
                  onDelete={() => setDeleteConfirmContact(contact)}
                  isGuardian={false}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: Response Updates */}
      {activeTab === 'updates' && (
        <div className="space-y-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm animate-fadeIn text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Live Emergency Response &amp; Situation Updates</span>
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                Official broadcasts and situation notes dispatched by emergency responders, guardians, and security staff.
              </p>
            </div>
            <button
              type="button"
              onClick={loadResponseUpdates}
              disabled={loadingUpdates}
              className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Refresh Updates"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingUpdates ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          {/* Quick situation note poster */}
          <form onSubmit={handlePostGeneralUpdate} className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <span className="font-bold text-slate-800 dark:text-slate-200 text-xs block">Post Rapid Emergency Note</span>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. [Access Note]: Main gate code is #402. Resident is conscious."
                value={updateMessage}
                onChange={(e) => setUpdateMessage(e.target.value)}
                disabled={postingUpdate}
                className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!updateMessage.trim() || postingUpdate}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                {postingUpdate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{postingUpdate ? 'Broadcasting...' : 'Broadcast'}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="text-slate-400 dark:text-slate-500">Quick Tags:</span>
              <button
                type="button"
                onClick={() => setUpdateMessage('[Status Update]: Resident stable and accompanied.')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-600 dark:text-slate-300"
              >
                + Stable
              </button>
              <button
                type="button"
                onClick={() => setUpdateMessage('[Access Note]: Security gate notified for rapid ambulance entry.')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-600 dark:text-slate-300"
              >
                + Gate Access
              </button>
              <button
                type="button"
                onClick={() => setUpdateMessage('[Medical ETA]: Paramedic first-responder arriving in 3 mins.')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded text-slate-600 dark:text-slate-300"
              >
                + Medical ETA
              </button>
            </div>
          </form>

          {/* Response Updates Feed */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider">
                Recent Operational Updates ({responseUpdates.length})
              </h4>
            </div>

            {loadingUpdates ? (
              <div className="p-8 text-center text-slate-400 dark:text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-400 dark:text-slate-500" />
                <span>Loading operational updates...</span>
              </div>
            ) : responseUpdates.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                <Radio className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No Operational Updates Yet</p>
                <p className="text-slate-400 dark:text-slate-500 max-w-sm mx-auto text-[11px]">
                  Emergency responder notes, security desk broadcasts, and resident situation updates will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {responseUpdates.map((item) => {
                  const role = (item.author_role || '').toUpperCase();
                  const roleBadgeClass =
                    role === 'SECURITY_STAFF' || role.includes('SECURITY')
                      ? 'bg-purple-100 dark:bg-purple-950/40 text-purple-900 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                      : role === 'VOLUNTEER'
                      ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : role === 'PRIMARY_GUARDIAN' || role === 'SECONDARY_GUARDIAN' || role.includes('GUARDIAN')
                      ? 'bg-indigo-100 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                      : role === 'RESIDENT'
                      ? 'bg-blue-100 dark:bg-blue-950/40 text-blue-900 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                  const formattedTime = (() => {
                    try {
                      const d = new Date(item.created_at);
                      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    } catch {
                      return 'Recent';
                    }
                  })();

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{item.author_name}</span>
                          <span className={`px-2 py-0.5 rounded font-bold text-[10px] border ${roleBadgeClass}`}>
                            {item.author_role_display || item.author_role || 'Responder'}
                          </span>
                          {item.incident_id && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                              #Inc-{item.incident_id}
                            </span>
                          )}
                        </div>
                        <span className="text-slate-400 dark:text-slate-500 font-mono text-[10px] whitespace-nowrap">
                          {formattedTime}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 text-xs leading-relaxed">{item.message}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Display Communication History */}
      {activeTab === 'history' && (
        <div className="space-y-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm animate-fadeIn text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <History className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Contact Communication &amp; Dispatch History</span>
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                Audit trail of all emergency alert dispatches, SMS verifications, and guardian notifications.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('ALL')}
                  className={`px-2.5 py-1 rounded font-semibold ${historyFilter === 'ALL' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs' : 'text-slate-500 dark:text-slate-400'}`}
                >
                  All Logs
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('ALERTS')}
                  className={`px-2.5 py-1 rounded font-semibold ${historyFilter === 'ALERTS' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs' : 'text-slate-500 dark:text-slate-400'}`}
                >
                  Emergency Alerts
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('VERIFICATION')}
                  className={`px-2.5 py-1 rounded font-semibold ${historyFilter === 'VERIFICATION' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs' : 'text-slate-500 dark:text-slate-400'}`}
                >
                  SMS Verification
                </button>
              </div>

              <button
                type="button"
                onClick={loadCommunicationHistory}
                disabled={historyLoading}
                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition-colors"
                title="Refresh History"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {historyLoading ? (
            <div className="p-8 text-center text-slate-400 dark:text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-400 dark:text-slate-500" />
              <span>Loading communication audit trail...</span>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
              <History className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">No Communication Records Found</p>
              <p className="text-slate-400 dark:text-slate-500 max-w-sm mx-auto text-[11px]">
                Emergency alert notifications and phone verification attempts will appear here with delivery timestamps.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Recipient &amp; Phone</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3">Alert / Event</th>
                    <th className="py-2.5 px-3">Delivery Status</th>
                    <th className="py-2.5 px-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{item.target_name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{item.target_phone}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {item.channel}
                        </span>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{item.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.message}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            item.status === 'DELIVERED' || item.status === 'ACKNOWLEDGED'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : item.status === 'FAILED'
                              ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                              : 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(item.timestamp).toLocaleString([], {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: Printable Emergency Reference Card */}
      {activeTab === 'emergency_card' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Printable Emergency Information Card</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Print this card to stick on your refrigerator or keep by your entrance door for quick emergency access.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print Emergency Sheet</span>
            </button>
          </div>

          {/* Styled Physical Emergency Sheet */}
          <div className="p-6 bg-slate-50 dark:bg-slate-950 border-2 border-slate-800 dark:border-slate-600 rounded-2xl space-y-6 max-w-2xl mx-auto">
            <div className="flex items-center justify-between border-b-2 border-slate-800 dark:border-slate-600 pb-3">
              <div>
                <span className="text-[10px] font-black tracking-widest text-red-600 dark:text-red-400 uppercase">Emergency Safety Record</span>
                <h3 className="text-xl font-black text-slate-900 dark:text-slate-100">{currentUser.society_name || 'Palm Meadows Estates'}</h3>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Unit:</span>
                <span className="text-lg font-black text-slate-900 dark:text-slate-100 ml-1.5">{currentUser.flat_display || currentUser.flat_number || currentUser.resident_profile?.flat_display || currentUser.resident_profile?.flat_number || 'Resident'}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[11px]">Resident Name:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{currentUser.first_name} {currentUser.last_name || currentUser.username}</span>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 font-semibold block text-[11px]">Primary Contact Phone:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">{currentUser.phone_number || '+91 98765 43210'}</span>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-bold uppercase tracking-wider text-[11px] block text-red-600 dark:text-red-400">
                1. Configured Family Guardians (Tier 1 &amp; Tier 2)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase">Tier 1 Primary Guardian</span>
                  <div className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5">{primaryContacts[0]?.name || 'Not Configured'}</div>
                  <div className="font-mono text-slate-600 dark:text-slate-400 text-xs">{primaryContacts[0]?.phone_number || '-'}</div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">{primaryContacts[0]?.relationship}</div>
                </div>
                <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">Tier 2 Secondary Guardian</span>
                  <div className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5">{secondaryContacts[0]?.name || 'Not Configured'}</div>
                  <div className="font-mono text-slate-600 dark:text-slate-400 text-xs">{secondaryContacts[0]?.phone_number || '-'}</div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">{secondaryContacts[0]?.relationship}</div>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-bold uppercase tracking-wider text-[11px] block text-blue-600 dark:text-blue-400">
                2. Immediate Public Emergency Hotlines
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl">
                  <span className="text-[10px] font-bold text-red-700 dark:text-red-300 block">Ambulance</span>
                  <span className="font-black text-red-900 dark:text-red-200 text-base font-mono">108</span>
                </div>
                <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl">
                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 block">Police</span>
                  <span className="font-black text-blue-900 dark:text-blue-200 text-base font-mono">112</span>
                </div>
                <div className="p-2.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl">
                  <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 block">Society Desk</span>
                  <span className="font-black text-purple-900 dark:text-purple-200 text-xs font-mono">{currentUser.resident_profile?.society_details?.emergency_desk_phone || '+91 98765 43300'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Contact Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Add Emergency Contact</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Add an additional contact to your residential emergency roster.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddContact} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Rao, Dr. Sanjay Sen"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Relationship <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g. Neighbor, Building Warden, Physician, Friend"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210 or 9876543210"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Must be unique across your emergency contacts roster.
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Email Address <span className="text-slate-400 dark:text-slate-500 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. contact@example.com"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Priority Escalation Tier</label>
                <select
                  value={priorityTier}
                  onChange={(e) => setPriorityTier(e.target.value as PriorityTier)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                >
                  <option value="EMERGENCY">Emergency Contact (Tier 3 - Backup Roster Contact)</option>
                  <option value="PRIMARY" disabled={primaryContacts.length > 0}>
                    Primary Guardian (Tier 1 {primaryContacts.length > 0 ? '- Already Set' : ''})
                  </option>
                  <option value="SECONDARY" disabled={secondaryContacts.length > 0}>
                    Secondary Guardian (Tier 2 {secondaryContacts.length > 0 ? '- Already Set' : ''})
                  </option>
                </select>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  {addLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Save Contact</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Contact Modal */}
      {editingContact && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Edit Emergency Contact</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Update details for {editingContact.name} ({editingContact.tier_display || 'Backup Contact'}).
                </p>
              </div>
              <button
                onClick={() => setEditingContact(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {editingContact.priority_tier !== 'EMERGENCY' && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 rounded-xl text-xs flex items-start gap-2">
                <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Guardian Escalation Protection</span>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300 text-[11px] leading-relaxed">
                    This contact is assigned to {editingContact.tier_display || 'Guardian Tier'}. Tier escalation settings are preserved. If you update the phone number, OTP re-verification will be required for the new number.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleEditContact} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Relationship <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editRelationship}
                  onChange={(e) => setEditRelationship(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Email Address <span className="text-slate-400 dark:text-slate-500 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingContact(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  {editLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Edit2 className="w-3.5 h-3.5" />}
                  <span>Update Contact</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify Code Modal */}
      {showVerifyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Verify Emergency Contact</h3>
              <button
                onClick={() => setShowVerifyModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-600 dark:text-slate-300">
              A 6-digit confirmation code was dispatched to <strong className="text-slate-800 dark:text-slate-200">{showVerifyModal.phone_number}</strong>.
            </p>

            {verifyMessage && (
              <p className="p-3 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl font-medium">
                {verifyMessage}
              </p>
            )}

            {verifyError && (
              <p className="p-3 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl font-medium">
                {verifyError}
              </p>
            )}

            <form onSubmit={handleVerifySubmit} className="space-y-3">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Enter 6-Digit Code</label>
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="123456"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 text-center text-lg font-mono tracking-widest text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVerifyModal(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Confirm Verification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmContact && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-center justify-center mx-auto text-red-600 dark:text-red-400">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">Remove from Roster?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Are you sure you want to remove <strong className="text-slate-800 dark:text-slate-200">{deleteConfirmContact.name}</strong> ({deleteConfirmContact.phone_number}) from your emergency contacts roster?
              </p>
            </div>
            <div className="flex gap-2 pt-2 text-xs">
              <button
                onClick={() => setDeleteConfirmContact(null)}
                className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition-colors"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface ContactCardProps {
  contact: EmergencyContact;
  onVerify: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onNavigateGuardians?: () => void;
  isGuardian?: boolean;
}

const ContactCard: React.FC<ContactCardProps> = ({
  contact,
  onVerify,
  onEdit,
  onDelete,
  onNavigateGuardians,
  isGuardian,
}) => {
  return (
    <div
      onClick={onEdit}
      className={`bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 transition-all ${
        onEdit ? 'hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">{contact.name}</h4>
            {isGuardian && (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                  contact.priority_tier === 'PRIMARY'
                    ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                    : 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                }`}
              >
                <Shield className="w-2.5 h-2.5" />
                <span>{contact.priority_tier === 'PRIMARY' ? 'Tier 1 Primary' : 'Tier 2 Secondary'}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{contact.relationship}</p>
        </div>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {isGuardian ? (
            <>
              {onNavigateGuardians && (
                <button
                  type="button"
                  onClick={onNavigateGuardians}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                  title="Manage in Guardians & Escalation"
                >
                  <Shield className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                  <span>Escalation</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800"
                  title="Edit Guardian Details"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          ) : (
            <>
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors p-1 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800"
                  title="Edit Contact"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1 rounded-lg hover:bg-red-50 dark:hover:bg-slate-800"
                  title="Delete Contact"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300 font-mono">
        <div className="flex items-center gap-2">
          <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
          <span>{contact.phone_number}</span>
        </div>
        {contact.email && (
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <Mail className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            <span className="font-sans truncate">{contact.email}</span>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
        {contact.is_verified ? (
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            Verified Caregiver
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onVerify();
            }}
            className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors"
          >
            <KeyRound className="w-3 h-3" />
            Verify with OTP Code
          </button>
        )}

        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
          Added {new Date(contact.created_at).toLocaleDateString()}
        </span>
      </div>
    </div>
  );
};
