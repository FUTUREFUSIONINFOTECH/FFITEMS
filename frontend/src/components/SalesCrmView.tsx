'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, PhoneCall, CalendarClock, Presentation, FileSpreadsheet, X, Check, ArrowRightCircle, Mic, Square, Trash2 } from 'lucide-react';
import { apiFetch, formatCurrency, getAuthToken } from '../lib/api';
import type {
  ClientRecord,
  CommunicationRecord,
  CommunicationType,
  CompanySettings,
  DemoRecord,
  FollowUpRecord,
  LeadRecord,
  LeadStatus,
  MarketingActivityRecord,
  ProjectRecord,
  ProjectTeamDraft,
  QuotationRecord,
  UserProfile,
} from '../shared/types';

/**
 * Loads protected audio with the same Bearer token used by apiFetch.
 * A normal <audio src="/api/..."> request cannot attach this Authorization header.
 */
function ProtectedAudioPlayer({ src }: { src: string }) {
  const [blobUrl, setBlobUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let createdUrl = '';
    const controller = new AbortController();

    async function loadAudio() {
      try {
        const headers = new Headers();
        const token = getAuthToken();
        if (token) headers.set('Authorization', `Bearer ${token}`);

        const response = await fetch(src, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Audio loading failed (${response.status})`);
        }

        const audioBlob = await response.blob();
        if (!audioBlob.size) {
          throw new Error('The saved audio file is empty.');
        }

        createdUrl = URL.createObjectURL(audioBlob);
        if (active) setBlobUrl(createdUrl);
      } catch (err) {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Unable to load voice note.');
        }
      }
    }

    void loadAudio();

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (error) {
    return <p className="text-xs text-red-600">{error}</p>;
  }

  if (!blobUrl) {
    return <p className="text-xs text-slate-500">Loading voice note…</p>;
  }

  return <audio controls preload="metadata" src={blobUrl} className="h-9 w-full" />;
}

interface SalesCrmViewProps {
  activeSubView: 'clients' | 'leads' | 'communications' | 'follow-ups' | 'marketing' | 'demos' | 'quotations';
  currentUser: UserProfile;
  employees: UserProfile[];
  settings: CompanySettings;
  clients: ClientRecord[];
  leads: LeadRecord[];
  communications: CommunicationRecord[];
  followUps: FollowUpRecord[];
  marketingActivities: MarketingActivityRecord[];
  demos: DemoRecord[];
  quotations: QuotationRecord[];
  projects?: ProjectRecord[];
  onMoveToProjectTeam?: (draft?: ProjectTeamDraft) => void;
  onRefresh: () => Promise<void>;
}

const LEAD_STATUSES: LeadStatus[] = [
  'New Lead',
  'Contacted',
  'Interested',
  'Call Back',
  'Follow-up Required',
  'Waiting for Response',
  'On Hold',
  'Demo Requested',
  'Demo Scheduled',
  'Demo Completed',
  'Not Interested',
  'Quotation Pending',
  'Quotation Sent',
  'Negotiation',
  'Project Confirmed',
  'Project Lost',
];

export function SalesCrmView({
  activeSubView,
  currentUser,
  employees,
  settings,
  clients,
  leads,
  communications,
  followUps,
  marketingActivities,
  demos,
  quotations,
  projects = [],
  onMoveToProjectTeam,
  onRefresh,
}: SalesCrmViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const today = new Date().toISOString().slice(0, 10);

  // Client Modal
  const [showClientModal, setShowClientModal] = useState(false);
  const [cliName, setCliName] = useState('');
  const [cliBizType, setCliBizType] = useState(settings.businessTypes[0] || 'Corporate Office');
  const [customBizType, setCustomBizType] = useState('');
  const [cliDept, setCliDept] = useState('');
  const [cliContact, setCliContact] = useState('');
  const [cliDesig, setCliDesig] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliEmail, setCliEmail] = useState('');
  const [cliCity, setCliCity] = useState('');
  const [cliSource, setCliSource] = useState('Direct Calling');
  const [cliReq, setCliReq] = useState('');

  // Add Contact to Client Modal
  const [contactTarget, setContactTarget] = useState<ClientRecord | null>(null);
  const [newContactName, setNewContactName] = useState('');
  const [newContactDept, setNewContactDept] = useState('');
  const [newContactDesig, setNewContactDesig] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');

  // Lead Modal
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadClientId, setLeadClientId] = useState(clients[0]?.id || '');
  const [leadInterest, setLeadInterest] = useState('');
  const [leadValue, setLeadValue] = useState('150000');
  const [leadFollowUp, setLeadFollowUp] = useState(today);
  const [leadSource, setLeadSource] = useState('Direct Calling');

  // Communication Modal
  const [showCommModal, setShowCommModal] = useState(false);
  const [commClientId, setCommClientId] = useState(clients[0]?.id || '');
  const [commType, setCommType] = useState<CommunicationType>('Outgoing Call');
  const [commResponse, setCommResponse] = useState('');
  const [commSummary, setCommSummary] = useState('');
  const [commNextAction, setCommNextAction] = useState('');
  const [commFollowDate, setCommFollowDate] = useState('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [commVoiceNoteData, setCommVoiceNoteData] = useState('');
  const [commVoiceNoteName, setCommVoiceNoteName] = useState('');
  const [commVoiceDurationSec, setCommVoiceDurationSec] = useState(0);
  const [commVoicePreviewUrl, setCommVoicePreviewUrl] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartedAtRef = useRef(0);

  // Marketing Activity Modal
  const [showMktModal, setShowMktModal] = useState(false);
  const [mktClientName, setMktClientName] = useState('');
  const [mktDept, setMktDept] = useState('');
  const [mktType, setMktType] = useState('Client Visit');
  const [mktLocation, setMktLocation] = useState('');
  const [mktCampaign, setMktCampaign] = useState('');
  const [mktDetails, setMktDetails] = useState('');
  const [mktLeadGen, setMktLeadGen] = useState(false);

  // Demo Modal
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [demoClientId, setDemoClientId] = useState(clients[0]?.id || '');
  const [demoProject, setDemoProject] = useState('');
  const [demoDate, setDemoDate] = useState(today);
  const [demoTime, setDemoTime] = useState('11:00');
  const [demoTechId, setDemoTechId] = useState('');
  const [demoAmt, setDemoAmt] = useState('0');

  // Quotation Modal
  const [showQtModal, setShowQtModal] = useState(false);
  const [qtClientId, setQtClientId] = useState(clients[0]?.id || '');
  const [qtProject, setQtProject] = useState('');
  const [qtAmount, setQtAmount] = useState('250000');
  const [qtTax, setQtTax] = useState('0');
  const [qtDiscount, setQtDiscount] = useState('0');
  const [qtValidity, setQtValidity] = useState('2026-12-31');

  const [followFilter, setFollowFilter] = useState<'ALL' | 'TODAY' | 'UPCOMING' | 'OVERDUE'>('ALL');
  const [busy, setBusy] = useState(false);

  const techEmployees = employees.filter((e) => e.department === 'TECHNICAL' && e.status === 'Active');

  async function handleCreateClient(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: cliName,
          businessType: cliBizType === '__CUSTOM__' ? customBizType : cliBizType,
          primaryDepartment: cliDept,
          contactPerson: cliContact,
          designation: cliDesig,
          phone: cliPhone,
          email: cliEmail,
          city: cliCity,
          leadSource: cliSource,
          requirement: cliReq,
        }),
      });
      setShowClientModal(false);
      setCliName('');
      setCliDept('');
      setCliContact('');
      setCliPhone('');
      setCliReq('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddContact(e: FormEvent) {
    e.preventDefault();
    if (!contactTarget) return;
    setBusy(true);
    try {
      await apiFetch(`/api/clients/${contactTarget.id}/contacts`, {
        method: 'POST',
        body: JSON.stringify({
          name: newContactName,
          department: newContactDept,
          designation: newContactDesig,
          phone: newContactPhone,
          email: newContactEmail,
        }),
      });
      setContactTarget(null);
      setNewContactName('');
      setNewContactDept('');
      setNewContactPhone('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateLead(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          clientId: leadClientId || clients[0]?.id,
          projectInterest: leadInterest,
          expectedValue: Number(leadValue),
          nextFollowUpDate: leadFollowUp,
          leadSource,
        }),
      });
      setShowLeadModal(false);
      setLeadInterest('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function startVoiceRecording() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('Voice recording is not supported in this browser. Please use a recent Chrome or Edge browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = new MediaRecorder(stream, preferredMime ? { mimeType: preferredMime } : undefined);
      voiceChunksRef.current = [];
      voiceStartedAtRef.current = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        // Stop the microphone immediately after recording has finished.
        stream.getTracks().forEach((track) => track.stop());
        setIsRecordingVoice(false);

        const rawMimeType = recorder.mimeType || voiceChunksRef.current[0]?.type || 'audio/webm';
        // Remove codec parameters (for example ";codecs=opus"). The backend
        // expects a standard data URL such as data:audio/webm;base64,...
        const mimeType = rawMimeType.split(';')[0].trim().toLowerCase();
        const blob = new Blob(voiceChunksRef.current, { type: mimeType });

        if (!blob.size) {
          alert('The recording is empty. Please record again.');
          return;
        }

        const reader = new FileReader();
        reader.onerror = () => {
          alert('Unable to prepare the voice recording. Please try again.');
        };
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const commaIndex = result.indexOf(',');
          const base64Payload = commaIndex >= 0 ? result.slice(commaIndex + 1).trim() : '';

          if (!base64Payload) {
            alert('The recorded audio could not be encoded. Please record again.');
            return;
          }

          // Always send a normalized MIME header without codec parameters.
          const normalizedDataUrl = `data:${mimeType};base64,${base64Payload}`;
          setCommVoiceNoteData(normalizedDataUrl);
          setCommVoiceNoteName(`communication-voice-note-${Date.now()}.${mimeType === 'audio/ogg' ? 'ogg' : 'webm'}`);
          setCommVoiceDurationSec(
            Math.max(1, Math.round((Date.now() - voiceStartedAtRef.current) / 1000)),
          );

          setCommVoicePreviewUrl((previousUrl) => {
            if (previousUrl) URL.revokeObjectURL(previousUrl);
            return URL.createObjectURL(blob);
          });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVoice(true);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Unable to start voice recording. Please check microphone permission.');
    }
  }

  function stopVoiceRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  function clearVoiceRecording() {
    if (commVoicePreviewUrl) URL.revokeObjectURL(commVoicePreviewUrl);
    setCommVoicePreviewUrl('');
    setCommVoiceNoteData('');
    setCommVoiceNoteName('');
    setCommVoiceDurationSec(0);
  }

  async function handleCreateComm(e: FormEvent) {
    e.preventDefault();

    if (isRecordingVoice) {
      alert('Please stop the voice recording before saving the communication.');
      return;
    }

    if (commVoiceNoteData && !/^data:audio\/[a-z0-9.+-]+(?:;[^,]*)?;base64,/i.test(commVoiceNoteData)) {
      alert('The voice recording is not in a valid audio format. Please remove it and record again.');
      return;
    }

    setBusy(true);
    try {
      await apiFetch('/api/communications', {
        method: 'POST',
        body: JSON.stringify({
          clientId: commClientId || clients[0]?.id,
          type: commType,
          response: commResponse,
          discussionSummary: commSummary,
          nextAction: commNextAction,
          followUpDate: commFollowDate || undefined,
          voiceNoteData: commVoiceNoteData || undefined,
          voiceNoteName: commVoiceNoteName || undefined,
          voiceNoteDurationSec: commVoiceDurationSec || undefined,
        }),
      });

      setShowCommModal(false);
      setCommResponse('');
      setCommSummary('');
      setCommNextAction('');
      setCommFollowDate('');
      clearVoiceRecording();
      await onRefresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Unable to save communication. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMkt(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/marketing-activities', {
        method: 'POST',
        body: JSON.stringify({
          clientName: mktClientName,
          clientDepartment: mktDept,
          activityType: mktType,
          location: mktLocation,
          campaign: mktCampaign,
          discussionDetails: mktDetails,
          leadGenerated: mktLeadGen,
        }),
      });
      setShowMktModal(false);
      setMktClientName('');
      setMktDetails('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDemo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/demos', {
        method: 'POST',
        body: JSON.stringify({
          clientId: demoClientId || clients[0]?.id,
          projectName: demoProject,
          date: demoDate,
          time: demoTime,
          assignedTechEmployeeId: demoTechId || undefined,
          demoAmount: Number(demoAmt),
        }),
      });
      setShowDemoModal(false);
      setDemoProject('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateQuotation(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          clientId: qtClientId || clients[0]?.id,
          projectName: qtProject,
          quotationAmount: Number(qtAmount),
          taxAmount: Number(qtTax),
          discount: Number(qtDiscount),
          validityDate: qtValidity,
        }),
      });
      setShowQtModal(false);
      setQtProject('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  if (activeSubView === 'clients') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Client Management</h1>
            <p className="text-sm text-slate-600 mt-1">
              Industry-agnostic client registry supporting custom business types, dynamic client departments, and multiple contacts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowClientModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Register Client
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Business Type</th>
                  <th className="py-3 px-4">Departments</th>
                  <th className="py-3 px-4">Contacts</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{c.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {c.clientId} Â· {c.city || 'India'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{c.businessType}</td>
                    <td className="py-3 px-4 text-slate-600">{c.departments.join(' Â· ')}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{c.contactPerson}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {c.phone} ({c.contacts.length} contact{c.contacts.length > 1 ? 's' : ''})
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{c.leadSource}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setContactTarget(c)}
                        className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-100"
                      >
                        + Add Contact
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showClientModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Register New Client</h3>
                <button type="button" onClick={() => setShowClientModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateClient} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Business / Client Name</label>
                    <input
                      type="text"
                      required
                      value={cliName}
                      onChange={(e) => setCliName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Business Type</label>
                    <select
                      value={cliBizType}
                      onChange={(e) => setCliBizType(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {settings.businessTypes.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Add Custom Business Type</option>
                    </select>
                  </div>
                </div>

                {cliBizType === '__CUSTOM__' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Custom Business Type</label>
                    <input
                      type="text"
                      required
                      value={customBizType}
                      onChange={(e) => setCustomBizType(e.target.value)}
                      placeholder="e.g. Logistics & Warehousing"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Client Department (Dynamic)
                    </label>
                    <input
                      type="text"
                      required
                      list="dept-suggestions"
                      value={cliDept}
                      onChange={(e) => setCliDept(e.target.value)}
                      placeholder="e.g. Operations, Billing, Kitchen, Ticketing..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <datalist id="dept-suggestions">
                      {settings.clientDepartmentSuggestions.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Lead Source</label>
                    <select
                      value={cliSource}
                      onChange={(e) => setCliSource(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option>Direct Calling</option>
                      <option>Website</option>
                      <option>Referral</option>
                      <option>Social Media</option>
                      <option>Marketing Campaign</option>
                      <option>Client Visit</option>
                      <option>Email</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
                    <input
                      type="text"
                      required
                      value={cliContact}
                      onChange={(e) => setCliContact(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      value={cliDesig}
                      onChange={(e) => setCliDesig(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={cliPhone}
                      onChange={(e) => setCliPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={cliEmail}
                      onChange={(e) => setCliEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={cliCity}
                      onChange={(e) => setCliCity(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Client Requirement</label>
                  <textarea
                    rows={2}
                    value={cliReq}
                    onChange={(e) => setCliReq(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowClientModal(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Register Client
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {contactTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  Add Contact Â· {contactTarget.name}
                </h3>
                <button type="button" onClick={() => setContactTarget(null)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleAddContact} className="space-y-3">
                <input
                  type="text"
                  required
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder="Contact Person Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={newContactDept}
                  onChange={(e) => setNewContactDept(e.target.value)}
                  placeholder="Department (e.g. Accounts, Kitchen, IT)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={newContactDesig}
                  onChange={(e) => setNewContactDesig(e.target.value)}
                  placeholder="Designation"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(e.target.value)}
                  placeholder="Phone / WhatsApp Number"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setContactTarget(null)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                    Save Contact
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeSubView === 'leads') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Lead Pipeline</h1>
            <p className="text-sm text-slate-600 mt-1">
              Full 16-stage sales status progression with audit-logged status transitions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLeadModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Lead
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Lead / Client</th>
                  <th className="py-3 px-4">Interest &amp; Source</th>
                  <th className="py-3 px-4 text-right">Expected Value</th>
                  <th className="py-3 px-4">Next Follow-Up</th>
                  <th className="py-3 px-4">Pipeline Status</th>
                  <th className="py-3 px-4 text-right">Team Handoff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {leads.map((l) => {
                  const linkedProject = projects.find(
                    (p) =>
                      p.leadId === l.id ||
                      (p.clientId === l.clientId &&
                        p.name.toLowerCase() === l.projectInterest.toLowerCase()),
                  );
                  return (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{l.clientName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {l.leadId} Â· {l.contactPerson}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900">{l.projectInterest}</div>
                        <div className="text-[11px] text-slate-500">{l.leadSource}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrency(l.expectedValue, settings.currencySymbol)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                        {l.nextFollowUpDate}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={l.status}
                          onChange={async (e) => {
                            await apiFetch(`/api/leads/${l.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            await onRefresh();
                          }}
                          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                        >
                          {LEAD_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {l.status === 'Project Confirmed' && onMoveToProjectTeam ? (
                          linkedProject ? (
                            <button
                              type="button"
                              onClick={() => onMoveToProjectTeam()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0B3B8C] border border-blue-200 bg-blue-50/50 rounded-md hover:bg-blue-100"
                            >
                              {linkedProject.projectId} Â· Manage Team
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onMoveToProjectTeam({
                                  name: l.projectInterest,
                                  clientId: l.clientId,
                                  description: l.requirement || l.projectInterest,
                                  requirements: l.requirement,
                                  quotationAmount: l.expectedValue,
                                  confirmedAmount: l.expectedValue,
                                  leadId: l.id,
                                  sourceLabel: `Confirmed Lead ${l.leadId}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-[#0B3B8C] rounded-md hover:bg-[#082B68]"
                            >
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                              Move to Team
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">Confirm lead first</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {showLeadModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Register Lead</h3>
                <button type="button" onClick={() => setShowLeadModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateLead} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Client</label>
                  <select
                    value={leadClientId || clients[0]?.id || ''}
                    onChange={(e) => setLeadClientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.clientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Project Interest</label>
                  <input
                    type="text"
                    required
                    value={leadInterest}
                    onChange={(e) => setLeadInterest(e.target.value)}
                    placeholder="e.g. Inventory Management Portal"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expected Value</label>
                    <input
                      type="number"
                      value={leadValue}
                      onChange={(e) => setLeadValue(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Next Follow-Up</label>
                    <input
                      type="date"
                      value={leadFollowUp}
                      onChange={(e) => setLeadFollowUp(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lead Source</label>
                  <select
                    value={leadSource}
                    onChange={(e) => setLeadSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option>Direct Calling</option>
                    <option>Website</option>
                    <option>Referral</option>
                    <option>Social Media</option>
                    <option>Marketing Campaign</option>
                    <option>Client Visit</option>
                    <option>Email</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLeadModal(false)}
                    className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                    Create Lead
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeSubView === 'communications') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Call &amp; Communication Log</h1>
            <p className="text-sm text-slate-600 mt-1">
              Chronological call, WhatsApp, email, and meeting records with automatic follow-up scheduling.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCommModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <PhoneCall className="w-4 h-4" />
            Log Communication
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {communications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No client communications logged yet.</div>
          ) : (
            communications.map((c) => (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900 text-sm">
                    {c.clientName} Â· <span className="text-slate-600">{c.type}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{c.discussionSummary}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    Response: {c.response || 'â€”'} Â· Next Action: {c.nextAction || 'â€”'}
                  </div>
                  {c.voiceNoteUrl && (
                    <div className="mt-2 max-w-sm">
                      <div className="text-[11px] text-slate-500 mb-1">Voice note{c.voiceNoteName ? ` Â· ${c.voiceNoteName}` : ''}</div>
                      <ProtectedAudioPlayer src={c.voiceNoteUrl} />
                    </div>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-500 tabular-nums text-right shrink-0">
                  <div>{c.date} {c.time}</div>
                  <div>By {c.employeeName}</div>
                </div>
              </div>
            ))
          )}
        </div>

        {showCommModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Record Client Communication</h3>
                <button type="button" onClick={() => setShowCommModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateComm} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Client</label>
                    <select
                      value={commClientId || clients[0]?.id || ''}
                      onChange={(e) => setCommClientId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Channel</label>
                    <select
                      value={commType}
                      onChange={(e) => setCommType(e.target.value as CommunicationType)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option>Outgoing Call</option>
                      <option>Incoming Call</option>
                      <option>WhatsApp</option>
                      <option>Email</option>
                      <option>Direct Meeting</option>
                      <option>Online Meeting</option>
                      <option>Client Visit</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Discussion Summary</label>
                  <textarea
                    rows={2}
                    required
                    value={commSummary}
                    onChange={(e) => setCommSummary(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Client Response</label>
                    <input
                      type="text"
                      value={commResponse}
                      onChange={(e) => setCommResponse(e.target.value)}
                      placeholder="e.g. Requested proposal by Friday"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Schedule Follow-Up Date</label>
                    <input
                      type="date"
                      value={commFollowDate}
                      onChange={(e) => setCommFollowDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Next Action</label>
                  <input
                    type="text"
                    value={commNextAction}
                    onChange={(e) => setCommNextAction(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-800">Voice Note (Optional)</div>
                      <p className="text-xs text-slate-500 mt-0.5">Record a short call summary. Your browser will ask for microphone permission.</p>
                    </div>
                    {!isRecordingVoice ? (
                      <button type="button" onClick={startVoiceRecording} disabled={busy}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B8C] px-3 py-2 text-xs font-medium text-white hover:bg-[#082B68] disabled:opacity-50">
                        <Mic className="h-4 w-4" /> Start Recording
                      </button>
                    ) : (
                      <button type="button" onClick={stopVoiceRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700">
                        <Square className="h-3.5 w-3.5" /> Stop Recording
                      </button>
                    )}
                  </div>
                  {isRecordingVoice && (
                    <div className="flex items-center gap-2 text-xs font-medium text-red-600">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                      Recording in progressâ€¦ click Stop Recording when finished.
                    </div>
                  )}
                  {commVoicePreviewUrl && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                      <audio controls src={commVoicePreviewUrl} className="h-9 w-full" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500">{commVoiceDurationSec}s Â· Ready to save</span>
                        <button type="button" onClick={clearVoiceRecording}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700">
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isRecordingVoice) stopVoiceRecording();
                      clearVoiceRecording();
                      setShowCommModal(false);
                    }}
                    className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                    Save Communication
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeSubView === 'follow-ups') {
    const filtered = followUps.filter((f) => {
      if (followFilter === 'TODAY') return f.nextFollowUpDate === today && f.status !== 'Completed';
      if (followFilter === 'UPCOMING') return f.nextFollowUpDate > today && f.status !== 'Completed';
      if (followFilter === 'OVERDUE') return f.nextFollowUpDate < today && f.status !== 'Completed';
      return true;
    });
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Follow-up Reminders</h1>
            <p className="text-sm text-slate-600 mt-1">
              Track Today&apos;s, Upcoming, and Overdue client follow-ups.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'TODAY', 'UPCOMING', 'OVERDUE'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFollowFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  followFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No follow-ups in this category.</div>
          ) : (
            filtered.map((f) => {
              const isOverdue = f.nextFollowUpDate < today && f.status !== 'Completed';
              return (
                <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className={`w-4 h-4 ${isOverdue ? 'text-red-600' : 'text-slate-400'}`} />
                      <span className="font-medium text-slate-900 text-sm">{f.clientName}</span>
                      <span className="text-xs text-slate-500">Â· {f.contactPerson}</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">Purpose: {f.purpose}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Last response: {f.customerResponse} ({f.lastContactDate})
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right text-xs font-mono tabular-nums">
                      <div className={isOverdue ? 'text-red-700 font-semibold' : 'text-slate-900'}>
                        {f.nextFollowUpDate} {f.nextFollowUpTime}
                      </div>
                      <div className="text-slate-500">{f.status}</div>
                    </div>
                    {f.status !== 'Completed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/follow-ups/${f.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: 'Completed' }),
                          });
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Done
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (activeSubView === 'marketing') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Marketing Activities</h1>
            <p className="text-sm text-slate-600 mt-1">
              Log field visits, presentations, campaigns, and lead generation outcomes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowMktModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Log Marketing Activity
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {marketingActivities.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No marketing activities logged yet.</div>
          ) : (
            marketingActivities.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium text-slate-900 text-sm">
                    {m.activityType} Â· {m.clientName} ({m.clientDepartment})
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{m.discussionDetails}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {m.campaign ? `Campaign: ${m.campaign} Â· ` : ''}
                    {m.location ? `Location: ${m.location} Â· ` : ''}
                    {m.leadGenerated ? 'Lead Generated' : 'Brand Outreach'}
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-500 tabular-nums text-right">
                  <div>{m.date}</div>
                  <div>{m.employeeName}</div>
                </div>
              </div>
            ))
          )}
        </div>

        {showMktModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Record Marketing Activity</h3>
                <button type="button" onClick={() => setShowMktModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateMkt} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={mktClientName}
                    onChange={(e) => setMktClientName(e.target.value)}
                    placeholder="Client / Prospect Name"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={mktDept}
                    onChange={(e) => setMktDept(e.target.value)}
                    placeholder="Client Department"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    value={mktType}
                    onChange={(e) => setMktType(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option>Client Visit</option>
                    <option>Direct Meeting</option>
                    <option>Product Presentation</option>
                    <option>Marketing Campaign</option>
                    <option>Social Media Promotion</option>
                    <option>Business Development</option>
                  </select>
                  <input
                    type="text"
                    value={mktLocation}
                    onChange={(e) => setMktLocation(e.target.value)}
                    placeholder="Location / Venue"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  value={mktCampaign}
                  onChange={(e) => setMktCampaign(e.target.value)}
                  placeholder="Campaign Name (optional)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={2}
                  required
                  value={mktDetails}
                  onChange={(e) => setMktDetails(e.target.value)}
                  placeholder="Discussion details and outcome..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={mktLeadGen}
                    onChange={(e) => setMktLeadGen(e.target.checked)}
                  />
                  <span>Lead generated from this activity</span>
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowMktModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                    Save Activity
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeSubView === 'demos') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Demo Management</h1>
            <p className="text-sm text-slate-600 mt-1">
              Coordinate product demos with Technical specialists and track separate demo payments.
            </p>
          </div>
          {(isAdmin || currentUser.department === 'SALES_MARKETING') && (
            <button
              type="button"
              onClick={() => setShowDemoModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
            >
              <Presentation className="w-4 h-4" />
              Schedule Demo
            </button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Demo / Client</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Tech Specialist</th>
                  <th className="py-3 px-4 text-right">Demo Fee / Pending</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {demos.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{d.projectName}</div>
                      <div className="text-[11px] text-slate-500">
                        {d.demoId} Â· {d.clientName}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {d.date} Â· {d.time}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{d.assignedTechEmployeeName || 'Unassigned'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(d.demoAmount, settings.currencySymbol)} / {formatCurrency(d.pendingAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={d.status}
                        onChange={async (e) => {
                          await apiFetch(`/api/demos/${d.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          await onRefresh();
                        }}
                        className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option>Requested</option>
                        <option>Scheduled</option>
                        <option>In Progress</option>
                        <option>Completed</option>
                        <option>Rescheduled</option>
                        <option>Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showDemoModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Schedule Product Demo</h3>
                <button type="button" onClick={() => setShowDemoModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateDemo} className="space-y-3">
                <select
                  value={demoClientId || clients[0]?.id || ''}
                  onChange={(e) => setDemoClientId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={demoProject}
                  onChange={(e) => setDemoProject(e.target.value)}
                  placeholder="Project / Product Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={demoDate}
                    onChange={(e) => setDemoDate(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="time"
                    value={demoTime}
                    onChange={(e) => setDemoTime(e.target.value)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={demoTechId}
                  onChange={(e) => setDemoTechId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Assign Technical Employee (Optional)</option>
                  {techEmployees.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.designation})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={demoAmt}
                  onChange={(e) => setDemoAmt(e.target.value)}
                  placeholder="Demo Amount (if paid)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowDemoModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                    Schedule Demo
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // QUOTATIONS VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Quotation Management</h1>
          <p className="text-sm text-slate-600 mt-1">
            Issue proposals with automatic tax &amp; discount totals and Super Admin approval workflow.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowQtModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          New Quotation
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Quotation #</th>
                <th className="py-3 px-4">Client / Project</th>
                <th className="py-3 px-4 text-right">Base Amount</th>
                <th className="py-3 px-4 text-right">Final Amount</th>
                <th className="py-3 px-4">Validity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions &amp; Team Handoff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {quotations.map((q) => {
                const linkedProj = projects.find((p) => p.quotationId === q.id);
                const canMove = q.status === 'Approved' || q.status === 'Accepted';
                return (
                  <tr key={q.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-800">{q.quotationNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{q.clientName}</div>
                      <div className="text-[11px] text-slate-500">{q.projectName}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(q.quotationAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(q.finalAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{q.validityDate}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          q.status === 'Accepted' || q.status === 'Approved'
                            ? 'text-emerald-700'
                            : q.status === 'Rejected' || q.status === 'Expired'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 justify-end">
                        {isAdmin && q.status === 'Pending Approval' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/quotations/${q.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'Approved' }),
                              });
                              await onRefresh();
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded-md"
                          >
                            Approve
                          </button>
                        )}
                        {canMove && onMoveToProjectTeam && (
                          linkedProj ? (
                            <button
                              type="button"
                              onClick={() => onMoveToProjectTeam()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0B3B8C] border border-blue-200 bg-blue-50/50 rounded-md hover:bg-blue-100"
                            >
                              {linkedProj.projectId} Â· Manage Team
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onMoveToProjectTeam({
                                  name: q.projectName,
                                  clientId: q.clientId,
                                  description: q.description || q.projectName,
                                  quotationAmount: q.quotationAmount,
                                  confirmedAmount: q.finalAmount,
                                  quotationId: q.id,
                                  sourceLabel: `Quotation ${q.quotationNumber}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-[#0B3B8C] rounded-md hover:bg-[#082B68]"
                            >
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                              Move to Team
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showQtModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Create Quotation</h3>
              <button type="button" onClick={() => setShowQtModal(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateQuotation} className="space-y-3">
              <select
                value={qtClientId || clients[0]?.id || ''}
                onChange={(e) => setQtClientId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={qtProject}
                onChange={(e) => setQtProject(e.target.value)}
                placeholder="Project Name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Base Amount</label>
                  <input
                    type="number"
                    required
                    value={qtAmount}
                    onChange={(e) => setQtAmount(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Tax</label>
                  <input
                    type="number"
                    value={qtTax}
                    onChange={(e) => setQtTax(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Discount</label>
                  <input
                    type="number"
                    value={qtDiscount}
                    onChange={(e) => setQtDiscount(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Validity Date</label>
                <input
                  type="date"
                  value={qtValidity}
                  onChange={(e) => setQtValidity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowQtModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                  Create Quotation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
