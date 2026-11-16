import React, { useState, useEffect, useCallback } from "react";
import { HeartHandshake, Plus, Loader2, CheckCircle2, X, AlertCircle, Clock, UserCheck, FileCheck, HelpCircle, Activity, RefreshCw, ShieldAlert, ArrowUpRight } from "lucide-react";
import { User, CommunityAssistanceRequest, CommunityHelpCategory, Incident } from "../types/api";
import { apiService } from "../services/api";

interface CommunityRequestViewProps {
  currentUser: User;
  communityRequests: CommunityAssistanceRequest[];
  incidents?: Incident[];
  onRequestCreated: () => void;
  onViewIncidents?: () => void;
}

const CATEGORY_OPTIONS: { value: CommunityHelpCategory; label: string; description: string }[] = [
  { value: "WELLNESS_CHECK", label: "Wellness Check", description: "Request someone check on your well-being" },
  { value: "MINOR_FALL", label: "Assistance After Minor Fall", description: "Non-critical, need help getting up safely" },
  { value: "SECURITY_DESK", label: "Help Reaching Security Desk", description: "Need escort or assistance to the gate" },
  { value: "FIRST_AID", label: "First Aid / Dressing", description: "Minor wound care or dressing change" },
  { value: "MOBILITY_SUPPORT", label: "Mobility & Stairwell", description: "Need help navigating stairs or common areas" },
  { value: "GENERAL_SUPPORT", label: "General Assistance", description: "Other community support request" },
];

const STATUS_STYLES: Record<CommunityAssistanceRequest["status"], { text: string; bg: string; dot: string; border: string }> = {
  OPEN:      { text: "text-amber-800",   bg: "bg-amber-50",   dot: "bg-amber-500",   border: "border-amber-200"   },
  ACCEPTED:  { text: "text-blue-800",    bg: "bg-blue-50",    dot: "bg-blue-500",    border: "border-blue-200"    },
  COMPLETED: { text: "text-emerald-800", bg: "bg-emerald-50", dot: "bg-emerald-500", border: "border-emerald-200" },
  CANCELLED: { text: "text-slate-600",   bg: "bg-slate-50",   dot: "bg-slate-400",   border: "border-slate-200"   },
};

export const CommunityRequestView: React.FC<CommunityRequestViewProps> = ({ currentUser, communityRequests, incidents = [], onRequestCreated, onViewIncidents }) => {
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<CommunityHelpCategory>("WELLNESS_CHECK");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "OPEN" | "COMPLETED">("ALL");
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [acceptingIncidentId, setAcceptingIncidentId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completeNotes, setCompleteNotes] = useState("");
  const [showCompleteModal, setShowCompleteModal] = useState<number | null>(null);
  const [localRequests, setLocalRequests] = useState<CommunityAssistanceRequest[]>(communityRequests);
  const [localIncidents, setLocalIncidents] = useState<Incident[]>(incidents);

  const isResponder = ["VOLUNTEER","SECURITY_STAFF","SOCIETY_ADMIN","PLATFORM_ADMIN"].includes(currentUser.primary_role);
  const isResident = currentUser.primary_role === "RESIDENT";

  useEffect(() => { setLocalRequests(communityRequests); }, [communityRequests]);
  useEffect(() => { setLocalIncidents(incidents); }, [incidents]);

  const refreshLocal = useCallback(async () => {
    const fresh = await apiService.getCommunityRequests();
    setLocalRequests(fresh);
    if (isResponder) {
      const freshIncidents = await apiService.getIncidents();
      setLocalIncidents(freshIncidents);
    }
    onRequestCreated();
  }, [isResponder, onRequestCreated]);

  const filteredRequests = localRequests.filter((r) => {
    if (filter === "OPEN") return r.status === "OPEN" || r.status === "ACCEPTED";
    if (filter === "COMPLETED") return r.status === "COMPLETED" || r.status === "CANCELLED";
    return true;
  });

  const responderIncidents = isResponder ? localIncidents : [];
  const filteredIncidents = responderIncidents.filter((inc) => {
    if (filter === "OPEN") return inc.status === "OPEN" || inc.status === "ESCALATED" || inc.status === "ACTIVE_RESPONSE";
    if (filter === "COMPLETED") return inc.status === "RESOLVED" || inc.status === "CANCELLED";
    return true;
  });

  const allCount = localRequests.length + responderIncidents.length;
  const activeCount =
    localRequests.filter(r => r.status === "OPEN" || r.status === "ACCEPTED").length +
    responderIncidents.filter(inc => inc.status === "OPEN" || inc.status === "ESCALATED" || inc.status === "ACTIVE_RESPONSE").length;
  const resolvedCount =
    localRequests.filter(r => r.status === "COMPLETED" || r.status === "CANCELLED").length +
    responderIncidents.filter(inc => inc.status === "RESOLVED" || inc.status === "CANCELLED").length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && category === "GENERAL_SUPPORT") { setErrorMessage("Please describe what assistance you need."); return; }
    setSubmitting(true); setErrorMessage(null);
    const result = await apiService.createCommunityRequest(category, description.trim());
    setSubmitting(false);
    if (result.success) {
      setSuccessMessage("Your request has been submitted. A volunteer will respond shortly.");
      setShowForm(false); setDescription(""); setCategory("WELLNESS_CHECK");
      onRequestCreated(); await refreshLocal();
      setTimeout(() => setSuccessMessage(null), 5000);
    } else { setErrorMessage(result.error || "Could not submit request. Please try again."); }
  };

  const handleAccept = async (requestId: number) => {
    setActionLoading(requestId); setActionError(null);
    const result = await apiService.acceptCommunityRequest(requestId);
    setActionLoading(null);
    if (result.success) { await refreshLocal(); } else { setActionError(result.error || "Failed to accept request."); }
  };

  const handleComplete = async (requestId: number) => {
    if (!completeNotes.trim()) { setActionError("Please add a brief completion note."); return; }
    setActionLoading(requestId); setActionError(null);
    const result = await apiService.completeCommunityRequest(requestId, completeNotes.trim());
    setActionLoading(null);
    if (result.success) { setShowCompleteModal(null); setCompleteNotes(""); await refreshLocal(); }
    else { setActionError("Failed to mark request as complete."); }
  };

  const handleAcceptIncident = async (incidentId: number) => {
    setAcceptingIncidentId(incidentId);
    setActionError(null);
    const result = await apiService.acceptIncident(incidentId);
    setAcceptingIncidentId(null);
    if (result.success) {
      setSuccessMessage(`Accepted SOS Incident #${incidentId}. You are now the assigned responder.`);
      await refreshLocal();
      setTimeout(() => setSuccessMessage(null), 5000);
    } else {
      setActionError(result.error || "Failed to accept SOS incident.");
      await refreshLocal();
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600" />Community Assistance
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isResident ? "Request non-emergency help from community volunteers and security." : "View and respond to open community assistance requests in your society."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={refreshLocal} title="Refresh" className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          {isResident && (
            <button onClick={() => { setShowForm(v => !v); setErrorMessage(null); setSuccessMessage(null); }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm transition-colors">
              <Plus className="w-4 h-4" />Request Help
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="flex-1 text-sm font-semibold text-emerald-800">{successMessage}</p>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800"><X className="w-4 h-4" /></button>
        </div>
      )}

      {showForm && isResident && (
        <div className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2"><HelpCircle className="w-4 h-4 text-emerald-600" />Submit Assistance Request</h3>
            <button onClick={() => { setShowForm(false); setErrorMessage(null); }} className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">Type of Assistance <span className="text-red-500">*</span></label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CATEGORY_OPTIONS.map(opt => (
                  <button key={opt.value} type="button" onClick={() => setCategory(opt.value)}
                    className={`p-3 rounded-xl border text-left transition-all text-xs ${category === opt.value ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
                    <div className="font-semibold mb-0.5">{opt.label}</div>
                    <div className="text-[11px] text-slate-500">{opt.description}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Additional Details (optional)</label>
              <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} maxLength={500}
                placeholder="Describe your situation briefly, e.g. Slipped in bathroom, need help up. Unit 402."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
              <p className="text-[11px] text-slate-400 mt-1 text-right">{description.length}/500</p>
            </div>
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />{errorMessage}
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setShowForm(false); setErrorMessage(null); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50">Cancel</button>
              <button type="submit" disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm">
                {submitting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Submitting...</> : <><HeartHandshake className="w-3.5 h-3.5" />Submit Request</>}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
        {(["ALL","OPEN","COMPLETED"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${filter === f ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>
            {f === "ALL" ? `All (${allCount})` : f === "OPEN" ? `Active (${activeCount})` : `Resolved (${resolvedCount})`}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />{actionError}
          <button onClick={() => setActionError(null)} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="space-y-3">
        {filteredRequests.length === 0 && filteredIncidents.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm">
            <HeartHandshake className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-700 text-sm">No Requests Found</h3>
            <p className="text-xs text-slate-400 mt-1">
              {isResident ? "Use Request Help above to submit an assistance request." : "No open community requests at this time."}
            </p>
          </div>
        ) : (
          <>
            {filteredIncidents.map((inc) => {
              const isUnassignedOpen = (inc.status === "OPEN" || inc.status === "ESCALATED") && !inc.assigned_responder;
              const isResolved = inc.status === "RESOLVED" || inc.status === "CANCELLED";
              return (
                <div
                  key={`sos-${inc.id}`}
                  className={`bg-white rounded-2xl p-5 border shadow-sm ${
                    isUnassignedOpen
                      ? "border-red-200 bg-red-50/20"
                      : isResolved
                      ? "border-emerald-200"
                      : "border-blue-200"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isUnassignedOpen
                          ? "bg-red-50 border-red-200"
                          : isResolved
                          ? "bg-emerald-50 border-emerald-200"
                          : "bg-blue-50 border-blue-200"
                      }`}>
                        <ShieldAlert className={`w-5 h-5 ${
                          isUnassignedOpen ? "text-red-600" : isResolved ? "text-emerald-600" : "text-blue-600"
                        }`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-bold text-slate-900 text-sm">
                            SOS #{inc.id} &bull; {inc.category_display}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isUnassignedOpen
                              ? "text-red-800 bg-red-50 border-red-200"
                              : isResolved
                              ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                              : "text-blue-800 bg-blue-50 border-blue-200"
                          }`}>
                            {inc.status_display}
                          </span>
                          {inc.current_assistance_status && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              {inc.current_assistance_status.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                        {inc.message && <p className="text-xs text-slate-700 mb-2 leading-relaxed">{inc.message}</p>}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">{inc.resident_name}</span>
                          {inc.flat_display && <span>Flat: <strong className="text-slate-700">{inc.flat_display}</strong></span>}
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(inc.created_at).toLocaleString()}</span>
                          {inc.responder_name && (
                            <span className="flex items-center gap-1 text-blue-700 font-semibold">
                              <UserCheck className="w-3 h-3" />Assigned: {inc.responder_name}
                            </span>
                          )}
                          {inc.resolved_at && (
                            <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3 h-3" />Resolved: {new Date(inc.resolved_at).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 items-center shrink-0 self-start">
                      {isUnassignedOpen && (
                        <button
                          type="button"
                          onClick={() => handleAcceptIncident(inc.id)}
                          disabled={acceptingIncidentId === inc.id}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm"
                        >
                          {acceptingIncidentId === inc.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}
                          Accept & Respond
                        </button>
                      )}
                      {onViewIncidents && (
                        <button
                          type="button"
                          onClick={onViewIncidents}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1"
                        >
                          <span>Incident Details</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {filteredRequests.map(req => {
          const styles = STATUS_STYLES[req.status] || STATUS_STYLES["OPEN"];
          return (
            <div key={req.id} className={`bg-white rounded-2xl p-5 border shadow-sm ${styles.border}`}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                    <HeartHandshake className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-bold text-slate-900 text-sm">{req.category_display}</span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${styles.text} ${styles.bg} border ${styles.border}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                        {req.status_display}
                      </span>
                    </div>
                    {req.description && <p className="text-xs text-slate-700 mb-2 leading-relaxed">{req.description}</p>}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">{req.resident_name}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(req.created_at).toLocaleString()}</span>
                      {req.volunteer_name && <span className="flex items-center gap-1 text-blue-700 font-semibold"><UserCheck className="w-3 h-3" />Assigned: {req.volunteer_name}</span>}
                      {req.completed_at && <span className="flex items-center gap-1 text-emerald-700 font-semibold"><CheckCircle2 className="w-3 h-3" />Done: {new Date(req.completed_at).toLocaleString()}</span>}
                    </div>
                    {req.resolution_notes && (
                      <div className="mt-2 p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-[11px] text-emerald-800">
                        <span className="font-semibold">Resolution: </span>{req.resolution_notes}
                      </div>
                    )}
                  </div>
                </div>
                {isResponder && (
                  <div className="flex flex-wrap gap-2 items-center shrink-0 self-start">
                    {req.status === "OPEN" && (
                      <button type="button" onClick={() => handleAccept(req.id)} disabled={actionLoading === req.id}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm">
                        {actionLoading === req.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}Accept
                      </button>
                    )}
                    {req.status === "ACCEPTED" && (
                      <button type="button" onClick={() => setShowCompleteModal(req.id)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm">
                        <FileCheck className="w-3 h-3 text-emerald-400" />Complete
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
          </>
        )}
      </div>

      {showCompleteModal !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Complete Request #{showCompleteModal}</h3>
            <p className="text-xs text-slate-500">Provide a brief note describing the assistance rendered.</p>
            <textarea rows={3} value={completeNotes} onChange={e => setCompleteNotes(e.target.value)}
              placeholder="e.g. Helped resident to armchair safely. Notified family member."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
            {actionError && <p className="text-xs text-red-600">{actionError}</p>}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setShowCompleteModal(null); setActionError(null); setCompleteNotes(""); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={() => handleComplete(showCompleteModal!)} disabled={!completeNotes.trim() || actionLoading === showCompleteModal}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2">
                {actionLoading === showCompleteModal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}Submit Completion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
