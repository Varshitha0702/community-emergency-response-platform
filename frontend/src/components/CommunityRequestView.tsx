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
  OPEN:      { text: "text-amber-800 dark:text-amber-300",   bg: "bg-amber-50 dark:bg-amber-950/60",   dot: "bg-amber-500",   border: "border-amber-200 dark:border-amber-800"   },
  ACCEPTED:  { text: "text-blue-800 dark:text-blue-300",    bg: "bg-blue-50 dark:bg-blue-950/60",    dot: "bg-blue-500",    border: "border-blue-200 dark:border-blue-800"    },
  COMPLETED: { text: "text-emerald-800 dark:text-emerald-300", bg: "bg-emerald-50 dark:bg-emerald-950/60", dot: "bg-emerald-500", border: "border-emerald-200 dark:border-emerald-800" },
  CANCELLED: { text: "text-slate-600 dark:text-slate-400",   bg: "bg-slate-50 dark:bg-slate-800",   dot: "bg-slate-400",   border: "border-slate-200 dark:border-slate-800"   },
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />Community Assistance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isResident ? "Request non-emergency help from community volunteers and security." : "View and respond to open community assistance requests in your society."}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={refreshLocal} title="Refresh" className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
          {isResident && (
            <button onClick={() => { setShowForm(v => !v); setErrorMessage(null); setSuccessMessage(null); }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm transition-colors cursor-pointer">
              <Plus className="w-4 h-4" />Request Help
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="flex-1 text-sm font-semibold text-emerald-800 dark:text-emerald-200">{successMessage}</p>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-200 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {showForm && isResident && (
        <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2"><HelpCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />Submit Assistance Request</h3>
            <button onClick={() => { setShowForm(false); setErrorMessage(null); }} className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Type of Assistance <span className="text-red-500">*</span></label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CATEGORY_OPTIONS.map(opt => (
                  <button key={opt.value} type="button" onClick={() => setCategory(opt.value)}
                    className={`p-3 rounded-xl border text-left transition-all text-xs cursor-pointer ${category === opt.value ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"}`}>
                    <div className="font-semibold mb-0.5">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{opt.description}</div>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Additional Details (optional)</label>
              <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} maxLength={500}
                placeholder="Describe your situation briefly, e.g. Slipped in bathroom, need help up. Unit 402."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 text-right">{description.length}/500</p>
            </div>
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-xl text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0" />{errorMessage}
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setShowForm(false); setErrorMessage(null); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">Cancel</button>
              <button type="submit" disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer">
                {submitting ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Submitting...</> : <><HeartHandshake className="w-3.5 h-3.5" />Submit Request</>}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
        {(["ALL","OPEN","COMPLETED"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${filter === f ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm" : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"}`}>
            {f === "ALL" ? `All (${allCount})` : f === "OPEN" ? `Active (${activeCount})` : `Resolved (${resolvedCount})`}
          </button>
        ))}
      </div>

      {actionError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/60 rounded-xl text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0" />{actionError}
          <button onClick={() => setActionError(null)} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="space-y-3">
        {filteredRequests.length === 0 && filteredIncidents.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm">
            <HeartHandshake className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm">No Requests Found</h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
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
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border shadow-sm ${
                    isUnassignedOpen
                      ? "border-red-200 dark:border-red-900/60 bg-red-50/20 dark:bg-red-950/20"
                      : isResolved
                      ? "border-emerald-200 dark:border-emerald-900/60"
                      : "border-blue-200 dark:border-blue-900/60"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isUnassignedOpen
                          ? "bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900/60"
                          : isResolved
                          ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900/60"
                          : "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-900/60"
                      }`}>
                        <ShieldAlert className={`w-5 h-5 ${
                          isUnassignedOpen ? "text-red-600 dark:text-red-400" : isResolved ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400"
                        }`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            SOS #{inc.id} &bull; {inc.category_display}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isUnassignedOpen
                              ? "text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/80 border-red-200 dark:border-red-800"
                              : isResolved
                              ? "text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 border-emerald-200 dark:border-emerald-800"
                              : "text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/80 border-blue-200 dark:border-blue-800"
                          }`}>
                            {inc.status_display}
                          </span>
                          {inc.current_assistance_status && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {inc.current_assistance_status.replace(/_/g, " ")}
                            </span>
                          )}
                        </div>
                        {inc.message && <p className="text-xs text-slate-700 dark:text-slate-300 mb-2 leading-relaxed">{inc.message}</p>}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{inc.resident_name}</span>
                          {inc.flat_display && <span>Flat: <strong className="text-slate-700 dark:text-slate-200">{inc.flat_display}</strong></span>}
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(inc.created_at).toLocaleString()}</span>
                          {inc.responder_name && (
                            <span className="flex items-center gap-1 text-blue-700 dark:text-blue-400 font-semibold">
                              <UserCheck className="w-3 h-3" />Assigned: {inc.responder_name}
                            </span>
                          )}
                          {inc.resolved_at && (
                            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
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
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          {acceptingIncidentId === inc.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}
                          Accept & Respond
                        </button>
                      )}
                      {onViewIncidents && (
                        <button
                          type="button"
                          onClick={onViewIncidents}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1 cursor-pointer"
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
            <div key={req.id} className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border shadow-sm ${styles.border}`}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <HeartHandshake className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{req.category_display}</span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${styles.text} ${styles.bg} border ${styles.border}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                        {req.status_display}
                      </span>
                    </div>
                    {req.description && <p className="text-xs text-slate-700 dark:text-slate-300 mb-2 leading-relaxed">{req.description}</p>}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{req.resident_name}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{new Date(req.created_at).toLocaleString()}</span>
                      {req.volunteer_name && <span className="flex items-center gap-1 text-blue-700 dark:text-blue-400 font-semibold"><UserCheck className="w-3 h-3" />Assigned: {req.volunteer_name}</span>}
                      {req.completed_at && <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold"><CheckCircle2 className="w-3 h-3" />Done: {new Date(req.completed_at).toLocaleString()}</span>}
                    </div>
                    {req.resolution_notes && (
                      <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300">
                        <span className="font-semibold">Resolution: </span>{req.resolution_notes}
                      </div>
                    )}
                  </div>
                </div>
                {isResponder && (
                  <div className="flex flex-wrap gap-2 items-center shrink-0 self-start">
                    {req.status === "OPEN" && (
                      <button type="button" onClick={() => handleAccept(req.id)} disabled={actionLoading === req.id}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer">
                        {actionLoading === req.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}Accept
                      </button>
                    )}
                    {req.status === "ACCEPTED" && (
                      <button type="button" onClick={() => setShowCompleteModal(req.id)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer">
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Complete Request #{showCompleteModal}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Provide a brief note describing the assistance rendered.</p>
            <textarea rows={3} value={completeNotes} onChange={e => setCompleteNotes(e.target.value)}
              placeholder="e.g. Helped resident to armchair safely. Notified family member."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
            {actionError && <p className="text-xs text-red-600 dark:text-red-400">{actionError}</p>}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setShowCompleteModal(null); setActionError(null); setCompleteNotes(""); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">Cancel</button>
              <button type="button" onClick={() => handleComplete(showCompleteModal!)} disabled={!completeNotes.trim() || actionLoading === showCompleteModal}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                {actionLoading === showCompleteModal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}Submit Completion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
