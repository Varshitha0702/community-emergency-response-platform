import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Radio,
  Shield,
  ShieldAlert,
  User as UserIcon,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Phone,
  Users,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Incident, User, IncidentDiscussion } from '../types/api';
import { apiService } from '../services/api';

interface EmergencyChatModuleProps {
  incident?: Incident | null;
  currentUser: User | null;
  allIncidents?: Incident[];
  onSelectIncident?: (incident: Incident) => void;
  onRefreshData?: () => void;
  isStandalone?: boolean;
}

export const EmergencyChatModule: React.FC<EmergencyChatModuleProps> = ({
  incident: propIncident,
  currentUser,
  allIncidents = [],
  onSelectIncident,
  onRefreshData,
  isStandalone = false,
}) => {
  // If no incident is passed, default to first active incident or first incident
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(() => {
    if (propIncident) return propIncident;
    const active = allIncidents.find((i) => i.status === 'OPEN' || i.status === 'ACTIVE_RESPONSE' || i.status === 'ESCALATED');
    return active || allIncidents[0] || null;
  });

  useEffect(() => {
    if (propIncident) {
      setSelectedIncident(propIncident);
    }
  }, [propIncident]);

  const [discussions, setDiscussions] = useState<IncidentDiscussion[]>([]);
  const [loading, setLoading] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [filterType, setFilterType] = useState<'ALL' | 'CHAT' | 'UPDATES'>('ALL');
  const [showPresets, setShowPresets] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef<number>(0);

  const scrollChatContainerToBottom = (smooth = false) => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  // Fetch discussions from backend
  const fetchDiscussions = async (incidentId: number, silent = false) => {
    if (!silent) setLoading(true);
    const data = await apiService.getIncidentDiscussions(incidentId);
    const container = messagesContainerRef.current;
    const isNearBottom = container
      ? container.scrollHeight - container.scrollTop - container.clientHeight < 80
      : false;
    const hasNewMessages = data.length > prevCountRef.current && prevCountRef.current > 0;

    setDiscussions(data);
    if (!silent) setLoading(false);

    // Audio chime on new incoming message if count increased
    if (silent && soundEnabled && hasNewMessages) {
      try {
        const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(660, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.15);
      } catch {}
    }

    // Only auto-scroll the internal chat box in standalone view when a new message arrives and user is already near bottom
    if (isStandalone && hasNewMessages && isNearBottom) {
      requestAnimationFrame(() => scrollChatContainerToBottom(true));
    }

    prevCountRef.current = data.length;
  };

  useEffect(() => {
    prevCountRef.current = 0;
    if (selectedIncident?.id) {
      fetchDiscussions(selectedIncident.id);
    } else {
      setDiscussions([]);
    }
  }, [selectedIncident?.id]);

  // Real-time chat synchronization via SSE with relaxed fallback polling
  useEffect(() => {
    if (!selectedIncident?.id) return;

    // Listen to real-time system events (INCIDENT_UPDATED or INCIDENT_RESOLVED)
    const unsubscribe = apiService.subscribeToEvents((event) => {
      const payloadIncidentId = (event.payload as { incident_id?: number })?.incident_id;
      if (
        (event.event_type === 'INCIDENT_UPDATED' || event.event_type === 'INCIDENT_RESOLVED') &&
        payloadIncidentId === selectedIncident.id
      ) {
        fetchDiscussions(selectedIncident.id, true);
      }
    });

    // Relaxed fallback polling (12s interval) only when SSE is disconnected
    const timer = setInterval(() => {
      if (!apiService.isSSEActive()) {
        fetchDiscussions(selectedIncident.id, true);
      }
    }, 12000);

    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [selectedIncident?.id, soundEnabled, isStandalone]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || messageText).trim();
    if (!text || !selectedIncident?.id || sending) return;

    setErrorBanner(null);
    setSending(true);

    const success = await apiService.addIncidentDiscussion(selectedIncident.id, text);
    setSending(false);

    if (success) {
      setMessageText('');
      await fetchDiscussions(selectedIncident.id, true);
      requestAnimationFrame(() => scrollChatContainerToBottom(true));
      if (onRefreshData) onRefreshData();
    } else {
      setErrorBanner('Failed to send message. Please verify network connection and try again.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const isResponder = Boolean(
    currentUser &&
    ['VOLUNTEER', 'SECURITY_STAFF', 'GUARDIAN', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN'].includes(currentUser.primary_role)
  );

  // Quick emergency presets
  const presets = isResponder
    ? [
        '🚗 On my way to your unit now',
        '🚪 Arrived at the entrance lobby',
        '🩺 First-aid kit and equipment on site',
        '🚑 Emergency ambulance has been contacted',
        '🔑 Main security gate is alerted',
      ]
    : [
        '🔓 Front door is unlocked, please enter',
        '⚠️ Condition is severe, need quick help',
        '👥 Family member / neighbor is with me',
        '📍 I am in the master bedroom',
        '✅ Safe and breathing stabilized',
      ];

  const getFilteredDiscussions = () => {
    if (filterType === 'CHAT') {
      return discussions.filter((d) => !d.is_system);
    }
    if (filterType === 'UPDATES') {
      return discussions.filter((d) => d.is_system);
    }
    return discussions;
  };

  const filteredDiscussions = getFilteredDiscussions();

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'SECURITY_STAFF':
        return 'bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'VOLUNTEER':
        return 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'GUARDIAN':
        return 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'SOCIETY_ADMIN':
      case 'PLATFORM_ADMIN':
        return 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      default:
        return 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    }
  };

  return (
    <div className={`flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden ${isStandalone ? 'h-[calc(100vh-140px)] min-h-[550px]' : 'h-[500px]'}`}>
      {/* Module Header */}
      <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-red-600/90 text-white flex items-center justify-center shadow">
            <Radio className="w-5 h-5 animate-pulse text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm tracking-wide">Emergency Response Chat</h2>
              {selectedIncident && (
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 dark:bg-slate-800 text-slate-300 border border-slate-700">
                  #{selectedIncident.id} &bull; {selectedIncident.category_display || selectedIncident.category}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
              <span>Encrypted live communication channel</span>
              {selectedIncident && (
                <>
                  <span>&bull;</span>
                  <span>Unit: <strong>{selectedIncident.flat_display || 'Residency'}</strong></span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Incident selector if multiple active emergencies exist */}
        <div className="flex items-center gap-2">
          {allIncidents.length > 1 && (
            <select
              value={selectedIncident?.id || ''}
              onChange={(e) => {
                const found = allIncidents.find((i) => i.id === Number(e.target.value));
                if (found) {
                  setSelectedIncident(found);
                  if (onSelectIncident) onSelectIncident(found);
                }
              }}
              className="bg-slate-800 text-slate-200 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-700 focus:outline-none"
            >
              {allIncidents.map((i) => (
                <option key={i.id} value={i.id}>
                  #{i.id} ({i.category_display || i.category}) - {i.status}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title={soundEnabled ? 'Mute audio chimes' : 'Enable audio chimes'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>

          {selectedIncident && (
            <button
              type="button"
              onClick={() => fetchDiscussions(selectedIncident.id)}
              disabled={loading}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="Refresh messages"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Sub-header Filter & Channel Status */}
      <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Feed:</span>
          <div className="flex bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg text-[11px]">
            <button
              type="button"
              onClick={() => setFilterType('ALL')}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition-all ${filterType === 'ALL' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
            >
              All ({discussions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('CHAT')}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition-all ${filterType === 'CHAT' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
            >
              Chat ({discussions.filter((d) => !d.is_system).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('UPDATES')}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition-all ${filterType === 'UPDATES' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
            >
              System Updates ({discussions.filter((d) => d.is_system).length})
            </button>
          </div>
        </div>

        {selectedIncident?.responder_name && (
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Assigned: <strong>{selectedIncident.responder_name}</strong></span>
          </div>
        )}
      </div>

      {/* Error Banner */}
      {errorBanner && (
        <div className="p-2.5 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300 text-xs flex items-center justify-between font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-red-600 dark:text-red-400 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Messages Stream */}
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40 dark:bg-slate-950/60">
        {!selectedIncident ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 dark:text-slate-500 space-y-2">
            <MessageSquare className="w-10 h-10 text-slate-300 dark:text-slate-600" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">No Active Emergency Selected</p>
            <p className="text-xs max-w-xs">Select an ongoing emergency incident from the dropdown or incident list to begin emergency communication.</p>
          </div>
        ) : filteredDiscussions.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 dark:text-slate-500 space-y-2">
            <MessageSquare className="w-9 h-9 text-slate-300 dark:text-slate-600" />
            <p className="font-semibold text-slate-600 dark:text-slate-300 text-xs">Emergency Thread Initialized</p>
            <p className="text-[11px] max-w-xs text-slate-400 dark:text-slate-500">
              No messages posted yet. Use the presets below or type a message to coordinate response actions.
            </p>
          </div>
        ) : (
          filteredDiscussions.map((msg) => {
            const isSelf = currentUser && (msg.author === currentUser.id || msg.author_name === currentUser.username || msg.author_name === currentUser.first_name);
            const isSystem = msg.is_system;

            if (isSystem) {
              return (
                <div key={msg.id} className="flex justify-center my-2">
                  <div className="max-w-md w-fit bg-amber-50/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200 px-3.5 py-1.5 rounded-full text-[11px] font-medium flex items-center gap-2 shadow-xs">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{msg.message}</span>
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'} space-y-1 animate-fadeIn`}
              >
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">{msg.author_name}</span>
                  <span className={`px-1.5 py-0.2 rounded-full font-semibold border text-[9px] ${getRoleBadge(msg.author_role)}`}>
                    {msg.author_role_display || msg.author_role}
                  </span>
                  <span className="font-mono text-slate-400 dark:text-slate-500">
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                    isSelf
                      ? 'bg-blue-600 text-white rounded-br-none'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-none'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Emergency Canned Presets */}
      {selectedIncident && selectedIncident.status !== 'RESOLVED' && (
        <div className="bg-slate-100/90 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs shrink-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>Quick Emergency Presets:</span>
            </span>
            <button
              type="button"
              onClick={() => setShowPresets(!showPresets)}
              className="text-slate-400 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-[10px] flex items-center gap-0.5 cursor-pointer"
            >
              {showPresets ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          </div>

          {showPresets && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              {presets.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(preset)}
                  disabled={sending}
                  className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-700 dark:hover:text-blue-300 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-medium transition-colors shadow-2xs text-left cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Message Input Box */}
      <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {selectedIncident?.status === 'RESOLVED' ? (
          <div className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-center text-xs text-slate-500 dark:text-slate-400 font-medium border border-dashed border-slate-300 dark:border-slate-700">
            This incident has been resolved and closed. Communication thread is archived in read-only mode.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              disabled={!selectedIncident || sending}
              placeholder={selectedIncident ? "Type emergency update or instruction (Enter to send)..." : "Select an incident to post..."}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={500}
              className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!messageText.trim() || !selectedIncident || sending}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

