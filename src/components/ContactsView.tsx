import React, { useState } from 'react';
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
} from 'lucide-react';
import { EmergencyContact, PriorityTier, User } from '../types/api';
import { apiService } from '../services/api';

interface ContactsViewProps {
  currentUser: User;
  contacts: EmergencyContact[];
  onContactsUpdated: () => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  currentUser,
  contacts,
  onContactsUpdated,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [showVerifyModal, setShowVerifyModal] = useState<EmergencyContact | null>(null);
  const [deleteConfirmContact, setDeleteConfirmContact] = useState<EmergencyContact | null>(null);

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
    const duplicate = contacts.find((c) => c.phone_number.replace(/[\s\-]/g, '') === normalizedPhone);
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
      setActionSuccess(`Added "${cleanName}" (${res.contact.tier_display || 'Emergency Contact'}) to roster successfully.`);
      setActionError(null);
      resetAddForm();
      setShowAddModal(false);
      onContactsUpdated();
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
    const duplicate = contacts.find(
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
      setActionSuccess(`Updated emergency contact "${cleanName}" successfully.`);
      setActionError(null);
      setEditingContact(null);
      onContactsUpdated();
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
      setActionSuccess(`Removed "${deleteConfirmContact.name}" from emergency contacts roster.`);
      setActionError(null);
      setDeleteConfirmContact(null);
      onContactsUpdated();
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setActionError(res.error || 'Failed to remove contact.');
      setDeleteConfirmContact(null);
    }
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
      setActionSuccess(`Contact "${showVerifyModal.name}" verified successfully.`);
      setShowVerifyModal(null);
      onContactsUpdated();
      setTimeout(() => setActionSuccess(null), 5000);
    } else {
      setVerifyError(res.message);
    }
  };

  const primaryContacts = contacts.filter((c) => c.priority_tier === 'PRIMARY');
  const secondaryContacts = contacts.filter((c) => c.priority_tier === 'SECONDARY');
  const tertiaryContacts = contacts.filter((c) => c.priority_tier === 'EMERGENCY');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Emergency Contacts &amp; Guardians Roster</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configured emergency caregivers and backup contacts alerted during residential SOS activation at{' '}
            <strong>{currentUser.society_name || 'Palm Meadows'}</strong>.
          </p>
        </div>

        <button
          onClick={handleOpenAddModal}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Emergency Contact</span>
        </button>
      </div>

      {/* Global Status Banners */}
      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-900 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Contact Tier Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Tier 1: Primary Guardian */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Shield className="w-3 h-3 text-red-600" />
              <span>Tier 1 &bull; Primary Guardian (Immediate T0)</span>
            </span>
          </div>

          {primaryContacts.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto mb-2" />
              <p className="font-semibold text-slate-700">No Primary Guardian Configured</p>
              <p className="text-[11px] mt-1 text-slate-400">Configure your primary caregiver in Profile setup.</p>
            </div>
          ) : (
            primaryContacts.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                onVerify={() => handleRequestVerificationCode(contact)}
                isGuardian={true}
              />
            ))
          )}
        </div>

        {/* Tier 2: Secondary Guardian */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-amber-600 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Shield className="w-3 h-3 text-amber-600" />
              <span>Tier 2 &bull; Secondary Guardian (+120s Escalation)</span>
            </span>
          </div>

          {secondaryContacts.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              <Users className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-slate-700">No Secondary Guardian</p>
              <p className="text-[11px] mt-1 text-slate-400">Configure secondary fallback caregiver in Profile setup.</p>
            </div>
          ) : (
            secondaryContacts.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                onVerify={() => handleRequestVerificationCode(contact)}
                isGuardian={true}
              />
            ))
          )}
        </div>

        {/* Tier 3: Emergency Contacts Roster */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-blue-600 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Users className="w-3 h-3 text-blue-600" />
              <span>Tier 3 &bull; Backup Emergency Contacts</span>
            </span>
            <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
              {tertiaryContacts.length} active
            </span>
          </div>

          {tertiaryContacts.length === 0 ? (
            <div className="bg-white p-6 rounded-2xl border border-dashed border-slate-300 text-center text-xs text-slate-500 space-y-3">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <div>
                <p className="font-bold text-slate-800 text-sm">No Backup Contacts in Roster</p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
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

      {/* Add Contact Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Add Emergency Contact</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Add an additional contact to your residential emergency roster.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddContact} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Rao, Dr. Sanjay Sen"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Relationship <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g. Neighbor, Building Warden, Physician, Friend"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210 or 9876543210"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Must be unique across your emergency contacts roster.
                </p>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. contact@example.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Priority Escalation Tier</label>
                <select
                  value={priorityTier}
                  onChange={(e) => setPriorityTier(e.target.value as PriorityTier)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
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

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Edit Emergency Contact</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Update details for {editingContact.name} ({editingContact.tier_display || 'Backup Contact'}).
                </p>
              </div>
              <button
                onClick={() => setEditingContact(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditContact} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Relationship <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editRelationship}
                  onChange={(e) => setEditRelationship(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Mobile / Emergency Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Email Address <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingContact(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">Verify Emergency Contact</h3>
              <button
                onClick={() => setShowVerifyModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-600">
              A 6-digit confirmation code was dispatched to <strong>{showVerifyModal.phone_number}</strong>.
            </p>

            {verifyMessage && (
              <p className="p-3 bg-blue-50 text-blue-800 border border-blue-200 rounded-xl font-medium">
                {verifyMessage}
              </p>
            )}

            {verifyError && (
              <p className="p-3 bg-red-50 text-red-800 border border-red-200 rounded-xl font-medium">
                {verifyError}
              </p>
            )}

            <form onSubmit={handleVerifySubmit} className="space-y-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Enter 6-Digit Code</label>
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  placeholder="123456"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-center text-lg font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVerifyModal(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold"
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
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center mx-auto text-red-600">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Remove from Roster?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to remove <strong>{deleteConfirmContact.name}</strong> ({deleteConfirmContact.phone_number}) from your emergency contacts roster?
              </p>
            </div>
            <div className="flex gap-2 pt-2 text-xs">
              <button
                onClick={() => setDeleteConfirmContact(null)}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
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
  isGuardian?: boolean;
}

const ContactCard: React.FC<ContactCardProps> = ({ contact, onVerify, onEdit, onDelete, isGuardian }) => {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <h4 className="font-bold text-slate-900 text-sm">{contact.name}</h4>
          <p className="text-xs text-slate-500">{contact.relationship}</p>
        </div>

        <div className="flex items-center gap-1">
          {isGuardian ? (
            <span className="text-[10px] font-semibold text-slate-400 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Shield className="w-2.5 h-2.5 text-slate-400" />
              <span>Guardian Tier</span>
            </span>
          ) : (
            <>
              {onEdit && (
                <button
                  onClick={onEdit}
                  className="text-slate-400 hover:text-blue-600 transition-colors p-1 rounded-lg hover:bg-blue-50"
                  title="Edit Contact"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={onDelete}
                  className="text-slate-400 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50"
                  title="Delete Contact"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="space-y-1 text-xs text-slate-700 font-mono">
        <div className="flex items-center gap-2">
          <Phone className="w-3.5 h-3.5 text-slate-400" />
          <span>{contact.phone_number}</span>
        </div>
        {contact.email && (
          <div className="flex items-center gap-2 text-slate-500">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-sans truncate">{contact.email}</span>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
        {contact.is_verified ? (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Verified Caregiver
          </span>
        ) : (
          <button
            onClick={onVerify}
            className="text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors"
          >
            <KeyRound className="w-3 h-3" />
            Verify with OTP Code
          </button>
        )}

        <span className="text-[10px] text-slate-400 font-mono">
          Added {new Date(contact.created_at).toLocaleDateString()}
        </span>
      </div>
    </div>
  );
};
