import React, { useState, useEffect } from 'react';
import {
  Shield,
  Clock,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  UserPlus,
  Copy,
  Check,
  X,
  Trash2,
  RefreshCw,
  Mail,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { EmergencyContact, User, GuardianInvitation } from '../types/api';
import { apiService } from '../services/api';

interface GuardiansViewProps {
  currentUser: User | null;
  contacts: EmergencyContact[];
  onNavigateContacts: () => void;
  onRefreshData?: () => void;
}

export const GuardiansView: React.FC<GuardiansViewProps> = ({
  currentUser,
  contacts,
  onNavigateContacts,
  onRefreshData,
}) => {
  const [invitations, setInvitations] = useState<GuardianInvitation[]>([]);
  const [loading, setLoading] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTier, setInviteTier] = useState<'PRIMARY' | 'SECONDARY'>('PRIMARY');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Enter Invitation Code (for Guardians accepting an invite)
  const [tokenInput, setTokenInput] = useState('');
  const [tokenSubmitting, setTokenSubmitting] = useState(false);
  const [tokenMessage, setTokenMessage] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Status banners
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Escalation policy config (Step 1: Varshitha)
  const [primaryTimeout, setPrimaryTimeout] = useState('120');
  const [secondaryTimeout, setSecondaryTimeout] = useState('180');
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editT1, setEditT1] = useState('120');
  const [editT2, setEditT2] = useState('180');

  const handleOpenConfigModal = () => {
    setEditT1(primaryTimeout);
    setEditT2(secondaryTimeout);
    setShowConfigModal(true);
  };

  const handleSaveTimeouts = (e: React.FormEvent) => {
    e.preventDefault();
    const t1 = parseInt(editT1, 10);
    const t2 = parseInt(editT2, 10);
    if (isNaN(t1) || t1 < 5 || isNaN(t2) || t2 < 5) {
      setActionError('Timeout windows must be at least 5 seconds.');
      return;
    }
    setPrimaryTimeout(String(t1));
    setSecondaryTimeout(String(t2));
    setShowConfigModal(false);
    setActionSuccess(`Guardian escalation response windows updated: Tier 1 = ${t1}s, Tier 2 = ${t2}s.`);
    setTimeout(() => setActionSuccess(null), 5000);
  };

  const fetchInvitations = async () => {
    setLoading(true);
    const data = await apiService.getGuardianInvitations();
    setInvitations(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchInvitations();
  }, [currentUser]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setInviteSubmitting(true);

    const res = await apiService.sendGuardianInvitation({
      guardian_name: inviteName.trim(),
      guardian_phone: invitePhone.trim(),
      guardian_email: inviteEmail.trim() || undefined,
      priority_tier: inviteTier,
    });

    setInviteSubmitting(false);

    if (res.success && res.invitation) {
      setActionSuccess(`Invitation generated for ${res.invitation.guardian_name}. Share the invitation link or token below.`);
      setShowInviteModal(false);
      setInviteName('');
      setInvitePhone('');
      setInviteEmail('');
      fetchInvitations();
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to send guardian invitation.');
    }
  };

  const handleAcceptInvite = async (invitationId: number) => {
    setActionError(null);
    setActionSuccess(null);
    const res = await apiService.acceptGuardianInvitation(invitationId);
    if (res.success) {
      setActionSuccess('Guardian invitation accepted. Emergency alerts from this resident are now linked.');
      fetchInvitations();
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to accept invitation.');
    }
  };

  const handleDeclineInvite = async (invitationId: number) => {
    setActionError(null);
    const res = await apiService.declineGuardianInvitation(invitationId);
    if (res.success) {
      setActionSuccess('Invitation declined.');
      fetchInvitations();
    } else {
      setActionError(res.error || 'Failed to decline invitation.');
    }
  };

  const handleRevokeInvite = async (invitationId: number) => {
    if (!confirm('Are you sure you want to revoke guardian access? This caregiver will no longer receive emergency alerts.')) {
      return;
    }
    setActionError(null);
    const res = await apiService.revokeGuardianInvitation(invitationId);
    if (res.success) {
      setActionSuccess('Guardian relationship revoked successfully.');
      fetchInvitations();
      if (onRefreshData) onRefreshData();
    } else {
      setActionError(res.error || 'Failed to revoke guardian access.');
    }
  };

  const handleAcceptByToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setTokenError(null);
    setTokenMessage(null);
    setTokenSubmitting(true);

    const res = await apiService.acceptGuardianInvitationByToken(tokenInput.trim());
    setTokenSubmitting(false);

    if (res.success) {
      setTokenMessage(res.message || 'Invitation accepted successfully!');
      setTokenInput('');
      fetchInvitations();
      if (onRefreshData) onRefreshData();
    } else {
      setTokenError(res.error || 'Failed to validate token.');
    }
  };

  const copyToClipboard = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2500);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACCEPTED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
      case 'PENDING':
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
      case 'DECLINED':
        return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
      case 'REVOKED':
        return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  const isResident = currentUser?.primary_role === 'RESIDENT';
  const isGuardian = currentUser?.primary_role === 'GUARDIAN';

  return (
    <div className="space-y-6 w-full text-xs">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Guardian Invitations &amp; Escalation Roster</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isResident
              ? 'Invite verified family caregivers via secure, expiring invitation tokens. Guardians must explicitly accept before receiving alerts.'
              : 'Authorized resident emergency relationships linked to your guardian account.'}
          </p>
        </div>

        {isResident && (
          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs shadow-md shadow-red-600/20 flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite New Guardian</span>
          </button>
        )}
      </div>

      {/* Global Notifications */}
      {actionSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold">{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-900 dark:text-red-300 rounded-2xl flex items-center justify-between shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <span className="font-semibold">{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Accept Invitation Code Box (For Guardians) */}
      {(isGuardian || !isResident) && (
        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Have a Resident Invitation Code?</h3>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            Enter the unique token or code provided by a resident to authorize and link their emergency alerts to this device.
          </p>

          <form onSubmit={handleAcceptByToken} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              placeholder="Paste invitation token (e.g. 64-char UUID or code)"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/60 text-slate-900 dark:text-slate-100 rounded-xl font-mono text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={tokenSubmitting}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-sm transition-colors disabled:opacity-50 shrink-0"
            >
              {tokenSubmitting ? 'Linking...' : 'Accept & Link Ward'}
            </button>
          </form>

          {tokenMessage && (
            <p className="text-emerald-700 dark:text-emerald-400 font-semibold text-xs flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> {tokenMessage}
            </p>
          )}
          {tokenError && (
            <p className="text-red-700 dark:text-red-400 font-semibold text-xs flex items-center gap-1">
              <AlertCircle className="w-4 h-4" /> {tokenError}
            </p>
          )}
        </div>
      )}

      {/* Active Guardian Roster & Invitations Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-700 dark:text-slate-300" />
            <span>Guardian Relationship Records ({invitations.length})</span>
          </h3>
          <button
            onClick={fetchInvitations}
            disabled={loading}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-slate-400 flex items-center gap-1 text-[11px]"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>

        {invitations.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
            <Shield className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No Guardian Invitations on Record</p>
            <p className="text-slate-400 dark:text-slate-500 max-w-sm mx-auto">
              {isResident
                ? 'Click "Invite New Guardian" to create a secure invitation for your primary or secondary caregiver.'
                : 'You have not been linked to any resident emergencies yet. Enter an invitation code above.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex flex-col md:flex-row items-start md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{inv.guardian_name}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      {inv.priority_tier === 'PRIMARY' ? 'Tier 1 (Primary)' : 'Tier 2 (Secondary)'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadge(inv.status)}`}>
                      {inv.status_display || inv.status}
                    </span>
                  </div>

                  <div className="text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                    <span className="flex items-center gap-1">
                      <PhoneCall className="w-3 h-3 text-slate-400 dark:text-slate-500" /> {inv.guardian_phone}
                    </span>
                    {inv.guardian_email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-400 dark:text-slate-500" /> {inv.guardian_email}
                      </span>
                    )}
                    <span className="text-slate-400 dark:text-slate-500">
                      Resident: <strong className="text-slate-700 dark:text-slate-300">{inv.resident_name}</strong>
                    </span>
                  </div>

                  {inv.invitation_token && inv.status === 'PENDING' && (
                    <div className="pt-1 flex items-center gap-2">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">Token:</span>
                      <code className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded text-[10px] font-mono">
                        {inv.invitation_token.slice(0, 16)}...
                      </code>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(inv.invitation_token || '')}
                        className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 text-[10px] font-bold flex items-center gap-1"
                      >
                        {copiedToken === inv.invitation_token ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Token</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  {/* Guardian Accept / Decline buttons if pending and current user is guardian */}
                  {isGuardian && inv.status === 'PENDING' && (
                    <>
                      <button
                        onClick={() => handleAcceptInvite(inv.id)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleDeclineInvite(inv.id)}
                        className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-semibold rounded-lg"
                      >
                        Decline
                      </button>
                    </>
                  )}

                  {/* Resident Revoke button */}
                  {isResident && inv.status !== 'REVOKED' && (
                    <button
                      onClick={() => handleRevokeInvite(inv.id)}
                      className="px-3 py-1.5 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 font-bold rounded-lg flex items-center gap-1 transition-colors"
                      title="Revoke access"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Revoke Access</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Escalation Sequence Pipeline */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm uppercase tracking-wider">
              Active Escalation Timeline (Enforced by Backend Worker)
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
              Step 1 (Member 1 - Varshitha): Configurable timeout windows and progressive guardian escalation
            </p>
          </div>
          {isResident && (
            <button
              type="button"
              onClick={handleOpenConfigModal}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors self-start sm:self-auto"
            >
              <Clock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Configure Response Window</span>
            </button>
          )}
        </div>

        <div className="relative border-l-2 border-slate-200 dark:border-slate-800 ml-4 pl-6 space-y-6 text-xs">
          {/* Stage 1 */}
          <div className="relative">
            <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-red-600 border-2 border-white dark:border-slate-900 shadow" />
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-red-900 dark:text-red-300 text-sm">Tier 1 &bull; Primary Guardian</span>
                <span className="font-mono text-[11px] font-bold text-red-700 dark:text-red-300 bg-red-100 dark:bg-red-950/60 px-2 py-0.5 rounded">
                  T = 0s (Instant Dispatch)
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Response window: <strong className="text-slate-800 dark:text-slate-200">{primaryTimeout} seconds</strong>. If unacknowledged, automatically escalates to Tier 2.
              </p>
            </div>
          </div>

          {/* Stage 2 */}
          <div className="relative">
            <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-amber-500 border-2 border-white dark:border-slate-900 shadow" />
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-amber-900 dark:text-amber-300 text-sm">Tier 2 &bull; Secondary Guardian</span>
                <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded">
                  T = +{primaryTimeout}s
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Response window: <strong className="text-slate-800 dark:text-slate-200">{secondaryTimeout} seconds</strong>. Alerts backup caregiver line.
              </p>
            </div>
          </div>

          {/* Stage 3 */}
          <div className="relative">
            <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-blue-600 border-2 border-white dark:border-slate-900 shadow" />
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-blue-900 dark:text-blue-300 text-sm">Tier 3 &bull; Security Desk &amp; Community Broadcast</span>
                <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                  T = +{Number(primaryTimeout) + Number(secondaryTimeout)}s
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 mt-1">
                Dispatches alerts to on-duty <strong className="text-slate-800 dark:text-slate-200">Society Security Personnel</strong> and verified <strong className="text-slate-800 dark:text-slate-200">Community Medical Volunteers</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Invite Guardian Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Send Guardian Invitation</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Creates secure, expiring authorization token</p>
                </div>
              </div>
              <button
                onClick={() => setShowInviteModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendInvite} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Guardian Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Guardian Mobile Number</label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Email Address (Optional)</label>
                <input
                  type="email"
                  placeholder="guardian@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Escalation Priority Tier</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInviteTier('PRIMARY')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      inviteTier === 'PRIMARY'
                        ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-xs">Primary Guardian</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">Tier 1 &bull; Instant dispatch</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteTier('SECONDARY')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      inviteTier === 'SECONDARY'
                        ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-xs">Secondary Guardian</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">Tier 2 &bull; Escalation fallback</div>
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold shadow-md shadow-red-600/20 disabled:opacity-50"
                >
                  {inviteSubmitting ? 'Creating Token...' : 'Generate Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Configure Response Time Windows Modal (Step 1: Varshitha) */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center font-bold">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Configure Response Time Windows</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Tune auto-escalation countdown timers</p>
                </div>
              </div>
              <button
                onClick={() => setShowConfigModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTimeouts} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-slate-800 dark:text-slate-200 font-bold block">
                  Tier 1 &bull; Primary Guardian Response Window (Seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  required
                  value={editT1}
                  onChange={(e) => setEditT1(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl font-mono text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Standard default is 120s (2 minutes). If primary contact fails to respond within this time, Tier 2 triggers.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-800 dark:text-slate-200 font-bold block">
                  Tier 2 &bull; Secondary Guardian Response Window (Seconds)
                </label>
                <input
                  type="number"
                  min={10}
                  max={900}
                  required
                  value={editT2}
                  onChange={(e) => setEditT2(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl font-mono text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Standard default is 180s (3 minutes). If secondary contact fails to respond, community broadcast triggers.
                </p>
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-md shadow-amber-600/20"
                >
                  Save Timeouts
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
