'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Layers, IndianRupee, CheckCircle2, XCircle, X, ArrowRightCircle } from 'lucide-react';
import { apiFetch, formatCurrency } from '../lib/api';
import { Avatar } from './Avatar';
import type {
  ClientRecord,
  CompanySettings,
  PaymentMode,
  PaymentRecord,
  ProjectConfirmationStatus,
  ProjectModule,
  ProjectRecord,
  ProjectStatus,
  ProjectTeamDraft,
  TaskPriority,
  UserProfile,
} from '../shared/types';

const DEV_STAGES = [
  'Planning & Requirements',
  'Architecture & UI Design',
  'Frontend & Backend Development',
  'Integration & QA Testing',
  'UAT & Deployment',
  'Completed & Handover',
];

interface ProjectsFinanceViewProps {
  mode: 'projects' | 'payments';
  currentUser: UserProfile;
  employees: UserProfile[];
  clients: ClientRecord[];
  projects: ProjectRecord[];
  modules: ProjectModule[];
  payments: PaymentRecord[];
  settings: CompanySettings;
  prefillDraft?: ProjectTeamDraft | null;
  onClearPrefill?: () => void;
  onRefresh: () => Promise<void>;
}

export function ProjectsFinanceView({
  mode,
  currentUser,
  employees,
  clients,
  projects,
  modules,
  payments,
  settings,
  prefillDraft,
  onClearPrefill,
  onRefresh,
}: ProjectsFinanceViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const isSales = currentUser.department === 'SALES_MARKETING';
  const isAdminOrSales = isAdmin || isSales;
  const isTeamLeader = !isAdmin && currentUser.employeeLevel === 'team_leader';
  const canSeeFinancials = isAdmin || isSales;

  const [projFilter, setProjFilter] = useState<'ALL' | 'PENDING' | 'CONFIRMED'>('ALL');

  // Project Modal
  const [showProjModal, setShowProjModal] = useState(false);
  const [projName, setProjName] = useState('');
  const [projClientId, setProjClientId] = useState(clients[0]?.id || '');
  const [projDesc, setProjDesc] = useState('');
  const [projRequirements, setProjRequirements] = useState('');
  const [projStartDate, setProjStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [projEndDate, setProjEndDate] = useState('2027-03-01');
  const [projPriority, setProjPriority] = useState<TaskPriority>('High');
  const [projStage, setProjStage] = useState(DEV_STAGES[0]);
  const [projConfirmationStatus, setProjConfirmationStatus] = useState<'Confirmed' | 'Confirmation Pending'>('Confirmed');
  const [projFrontendLeadId, setProjFrontendLeadId] = useState('');
  const [projBackendLeadId, setProjBackendLeadId] = useState('');
  const [projQuotationAmt, setProjQuotationAmt] = useState('450000');
  const [projConfirmedAmt, setProjConfirmedAmt] = useState('400000');
  const [projLeadId, setProjLeadId] = useState<string | undefined>(undefined);
  const [projQuotationId, setProjQuotationId] = useState<string | undefined>(undefined);
  const [projRosterNotes, setProjRosterNotes] = useState('');
  const [projAssignees, setProjAssignees] = useState<string[]>([]);

  // Module Modal
  const [moduleTargetProj, setModuleTargetProj] = useState<ProjectRecord | null>(null);
  const [modName, setModName] = useState('');
  const [modDesc, setModDesc] = useState('');
  const [modHours, setModHours] = useState('24');

  // Confirm & Move to Team / Assign Leaders & Roster Modal
  const [teamTargetProj, setTeamTargetProj] = useState<ProjectRecord | null>(null);
  const [teamFrontendLeadId, setTeamFrontendLeadId] = useState('');
  const [teamBackendLeadId, setTeamBackendLeadId] = useState('');
  const [teamStage, setTeamStage] = useState(DEV_STAGES[0]);
  const [teamStatus, setTeamStatus] = useState<ProjectStatus>('Active');
  const [teamConfirmationStatus, setTeamConfirmationStatus] = useState<ProjectConfirmationStatus>('Confirmed');
  const [teamStartDate, setTeamStartDate] = useState('');
  const [teamEndDate, setTeamEndDate] = useState('');
  const [teamRosterNotes, setTeamRosterNotes] = useState('');
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);

  // Payment Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payProjId, setPayProjId] = useState(projects[0]?.id || '');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (prefillDraft && mode === 'projects') {
      setProjName(prefillDraft.name);
      setProjClientId(prefillDraft.clientId);
      setProjDesc(prefillDraft.description || '');
      setProjRequirements(prefillDraft.requirements || '');
      setProjQuotationAmt(String(prefillDraft.quotationAmount || 0));
      setProjConfirmedAmt(String(prefillDraft.confirmedAmount || 0));
      setProjLeadId(prefillDraft.leadId);
      setProjQuotationId(prefillDraft.quotationId);
      setProjConfirmationStatus('Confirmed');
      setProjRosterNotes('');
      setProjFrontendLeadId('');
      setProjBackendLeadId('');
      setProjAssignees([]);
      setShowProjModal(true);
    }
  }, [prefillDraft, mode]);

  const techEmployees = employees.filter((e) => e.department === 'TECHNICAL' && e.status === 'Active');
  const teamLeaderEmployees = techEmployees.filter(
    (e) =>
      e.employeeLevel === 'team_leader' ||
      e.designation.toLowerCase().includes('team leader') ||
      e.designation.toLowerCase().includes('team lead'),
  );
  const developerEmployees = techEmployees.filter((e) => !teamLeaderEmployees.some((tl) => tl.id === e.id));
  const empById = new Map(employees.map((e) => [e.id, e]));

  function toggleAssignee(id: string) {
    setProjAssignees((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function resetProjForm() {
    setProjName('');
    setProjDesc('');
    setProjRequirements('');
    setProjRosterNotes('');
    setProjLeadId(undefined);
    setProjQuotationId(undefined);
    setProjFrontendLeadId('');
    setProjBackendLeadId('');
    setProjAssignees([]);
    setProjConfirmationStatus('Confirmed');
  }

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: projName,
          clientId: projClientId || clients[0]?.id,
          description: projDesc,
          requirements: projRequirements,
          startDate: projStartDate,
          expectedCompletionDate: projEndDate,
          priority: projPriority,
          developmentStage: projStage,
          confirmationStatus: projConfirmationStatus,
          frontendTeamLeaderId: projFrontendLeadId || undefined,
          backendTeamLeaderId: projBackendLeadId || undefined,
          quotationAmount: Number(projQuotationAmt),
          confirmedAmount: Number(projConfirmedAmt),
          leadId: projLeadId,
          quotationId: projQuotationId,
          teamRosterNotes: projRosterNotes,
          assignedEmployeeIds: projAssignees,
        }),
      });
      setShowProjModal(false);
      onClearPrefill?.();
      resetProjForm();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateModule(e: FormEvent) {
    e.preventDefault();
    if (!moduleTargetProj) return;
    setBusy(true);
    try {
      await apiFetch(`/api/projects/${moduleTargetProj.id}/modules`, {
        method: 'POST',
        body: JSON.stringify({
          name: modName,
          description: modDesc,
          estimatedHours: Number(modHours),
        }),
      });
      setModuleTargetProj(null);
      setModName('');
      setModDesc('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProjectTeam(e: FormEvent) {
    e.preventDefault();
    if (!teamTargetProj) return;
    setBusy(true);
    try {
      const shouldMoveToTeam = isAdminOrSales && teamConfirmationStatus === 'Confirmed';
      await apiFetch(`/api/projects/${teamTargetProj.id}`, {
        method: 'PUT',
        body: JSON.stringify(
          isAdminOrSales
            ? {
                frontendTeamLeaderId: teamFrontendLeadId,
                backendTeamLeaderId: teamBackendLeadId,
                assignedEmployeeIds: teamMemberIds,
                teamRosterNotes,
                developmentStage: teamStage,
                status: shouldMoveToTeam && teamStatus === 'New' ? 'Active' : teamStatus,
                confirmationStatus: teamConfirmationStatus,
                moveToTeam: shouldMoveToTeam,
                startDate: teamStartDate,
                expectedCompletionDate: teamEndDate,
              }
            : {
                assignedEmployeeIds: teamMemberIds,
                teamRosterNotes,
                developmentStage: teamStage,
                status: teamStatus,
              },
        ),
      });
      setTeamTargetProj(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePayment(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          projectId: payProjId || projects[0]?.id,
          amount: Number(payAmount),
          paymentMode: payMode,
          transactionRef: payRef,
          remarks: payRemarks,
        }),
      });
      setShowPayModal(false);
      setPayAmount('');
      setPayRef('');
      setPayRemarks('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'payments') {
    const projectFinancials = projects.map((p) => {
      const verifiedReceived = payments
        .filter((pay) => pay.projectId === p.id && pay.status === 'Verified')
        .reduce((s, pay) => s + pay.amount, 0);
      const pendingVerify = payments
        .filter((pay) => pay.projectId === p.id && pay.status === 'Pending Verification')
        .reduce((s, pay) => s + pay.amount, 0);
      const balance = Math.max(0, p.confirmedAmount - verifiedReceived);
      return { project: p, verifiedReceived, pendingVerify, balance };
    });

    const totalConfirmed = projects.reduce((s, p) => s + p.confirmedAmount, 0);
    const totalVerified = payments
      .filter((p) => p.status === 'Verified')
      .reduce((s, p) => s + p.amount, 0);
    const totalOutstanding = Math.max(0, totalConfirmed - totalVerified);

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Project Confirmations &amp; Payment Ledger
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Only verified payments count toward received totals. Balances update automatically.
            </p>
          </div>
          {canSeeFinancials && (
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
            >
              <IndianRupee className="w-4 h-4" />
              Record Payment
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Confirmed Project Value</div>
            <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(totalConfirmed, settings.currencySymbol)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Verified Payments Received</div>
            <div className="mt-1 text-xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatCurrency(totalVerified, settings.currencySymbol)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Outstanding Balance</div>
            <div className="mt-1 text-xl font-semibold text-amber-700 font-mono tabular-nums">
              {formatCurrency(totalOutstanding, settings.currencySymbol)}
            </div>
          </div>
        </div>

        {/* Project-wise Balance Summary */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Project Financial Breakdown
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Project / Client</th>
                  <th className="py-3 px-4 text-right">Quotation</th>
                  <th className="py-3 px-4 text-right">Confirmed Amount</th>
                  <th className="py-3 px-4 text-right">Verified Received</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {projectFinancials.map(({ project, verifiedReceived, pendingVerify, balance }) => (
                  <tr key={project.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{project.name}</div>
                      <div className="text-[11px] text-slate-500">{project.clientName}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(project.quotationAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrency(project.confirmedAmount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {formatCurrency(verifiedReceived, settings.currencySymbol)}
                      {pendingVerify > 0 && (
                        <div className="text-[10px] text-amber-700">
                          +{formatCurrency(pendingVerify, settings.currencySymbol)} unverified
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(balance, settings.currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment Transactions */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Payment Transactions &amp; Verification
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Payment ID</th>
                  <th className="py-3 px-4">Project / Client</th>
                  <th className="py-3 px-4">Date &amp; Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Verification</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-700">{pay.paymentId}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{pay.projectName}</div>
                      <div className="text-[11px] text-slate-500">
                        {pay.clientName} · Ref: {pay.transactionRef || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-mono">{pay.paymentDate}</div>
                      <div className="text-[11px]">{pay.paymentMode}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(pay.amount, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          pay.status === 'Verified'
                            ? 'text-emerald-700'
                            : pay.status === 'Rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {pay.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {pay.status === 'Pending Verification' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/payments/${pay.id}/verify`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Verified' }),
                                });
                                await onRefresh();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded-md"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/payments/${pay.id}/verify`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Rejected' }),
                                });
                                await onRefresh();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showPayModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Record Project Payment</h3>
                <button type="button" onClick={() => setShowPayModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreatePayment} className="space-y-3">
                <select
                  value={payProjId || projects[0]?.id || ''}
                  onChange={(e) => setPayProjId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.clientName})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    required
                    min="1"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option>Bank Transfer</option>
                    <option>UPI</option>
                    <option>Cash</option>
                    <option>Cheque</option>
                    <option>Other</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Transaction Reference / UTR"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder="Payment remarks (e.g. Milestone 2 advance)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowPayModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg">
                    Save Payment
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // PROJECTS & MODULES VIEW
  const pendingConfirmCount = projects.filter((p) => p.confirmationStatus === 'Confirmation Pending').length;
  const confirmedProjectsCount = projects.filter((p) => p.confirmationStatus === 'Confirmed').length;
  const visibleProjects = projects.filter((p) => {
    if (projFilter === 'PENDING') return p.confirmationStatus === 'Confirmation Pending';
    if (projFilter === 'CONFIRMED') return p.confirmationStatus === 'Confirmed';
    return true;
  });

  function openTeamMoveModal(p: ProjectRecord, defaultConfirm = false) {
    setTeamTargetProj(p);
    setTeamFrontendLeadId(p.frontendTeamLeaderId || '');
    setTeamBackendLeadId(p.backendTeamLeaderId || '');
    setTeamStage(p.developmentStage || DEV_STAGES[0]);
    setTeamStatus(defaultConfirm && p.status === 'New' ? 'Active' : p.status);
    setTeamConfirmationStatus(defaultConfirm ? 'Confirmed' : p.confirmationStatus);
    setTeamStartDate(p.startDate);
    setTeamEndDate(p.expectedCompletionDate);
    setTeamRosterNotes(p.teamRosterNotes || '');
    setTeamMemberIds(p.assignedEmployeeIds);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {isAdmin
              ? 'Projects, Team Leaders & Modules'
              : isTeamLeader
                ? 'Assigned Projects & Team Roster'
                : 'My Assigned Projects'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isAdmin
              ? 'Confirm projects, select Team Leaders, list needed developers, and move projects directly to the development team.'
              : isTeamLeader
                ? 'Monitor your led projects, add or manage needed developers for your team, and track module delivery.'
                : 'View your assigned project IDs, Frontend & Backend Team Leaders, teammates, deadlines, and module progress.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isAdminOrSales && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setProjFilter('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
                  projFilter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                All ({projects.length})
              </button>
              <button
                type="button"
                onClick={() => setProjFilter('PENDING')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
                  projFilter === 'PENDING' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Confirmation Pending ({pendingConfirmCount})
              </button>
              <button
                type="button"
                onClick={() => setProjFilter('CONFIRMED')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap tabular-nums ${
                  projFilter === 'CONFIRMED' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Confirmed &amp; Moved ({confirmedProjectsCount})
              </button>
            </div>
          )}
          {isAdminOrSales && (
            <button
              type="button"
              onClick={() => {
                onClearPrefill?.();
                resetProjForm();
                setShowProjModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Create &amp; Move to Team
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {visibleProjects.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No projects in this view yet.
          </div>
        ) : (
          visibleProjects.map((p) => {
            const pModules = modules.filter((m) => m.projectId === p.id);
            const avgProgress =
              pModules.length > 0
                ? Math.round(pModules.reduce((s, m) => s + m.progress, 0) / pModules.length)
                : 0;
            const isProjectLeader =
              isTeamLeader &&
              (p.frontendTeamLeaderId === currentUser.id || p.backendTeamLeaderId === currentUser.id);
            const teamUsers = p.assignedEmployeeIds
              .map((eid) => empById.get(eid))
              .filter((emp): emp is UserProfile => Boolean(emp));
            const developerMembers = teamUsers.filter(
              (u) => u.id !== p.frontendTeamLeaderId && u.id !== p.backendTeamLeaderId,
            );
            const isPendingConfirm = p.confirmationStatus === 'Confirmation Pending';

            return (
              <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-slate-500 tabular-nums">
                      <span>{p.projectId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.clientName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={isPendingConfirm ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                        {isPendingConfirm
                          ? 'Confirmation Pending'
                          : p.movedToTeamAt || p.assignedEmployeeIds.length > 0
                            ? 'Confirmed & Moved to Team'
                            : 'Confirmed'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Start {p.startDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>Deadline {p.expectedCompletionDate}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900">{p.name}</h2>
                    <p className="text-xs text-slate-600">{p.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Progress &amp; Status</div>
                      <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                        {avgProgress}% · <span className="text-xs font-normal text-slate-600">{p.status}</span>
                      </div>
                    </div>
                    {(isAdminOrSales || isProjectLeader) && (
                      <div className="flex items-center gap-2">
                        {isAdminOrSales && isPendingConfirm ? (
                          <button
                            type="button"
                            onClick={() => openTeamMoveModal(p, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            Confirm &amp; Move to Team
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openTeamMoveModal(p, false)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B3B8C] border border-blue-200 bg-blue-50/50 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0"
                          >
                            {isAdminOrSales ? 'Assign Leaders & Team' : 'Manage Team Roster & Stage'}
                          </button>
                        )}
                        {(isAdmin || isProjectLeader) && (
                          <button
                            type="button"
                            onClick={() => setModuleTargetProj(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Add Module
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Leadership, Stage & Team Developer Metadata Strip */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3.5 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">Development Stage / Level</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {p.developmentStage || 'Planning & Requirements'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Frontend Team Leader</div>
                    <div className="font-medium text-[#0B3B8C] mt-0.5">
                      {p.frontendTeamLeaderName || 'Not Assigned'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Backend Team Leader</div>
                    <div className="font-medium text-[#0B3B8C] mt-0.5">
                      {p.backendTeamLeaderName || 'Not Assigned'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">
                      Developers Working ({developerMembers.length} · Total Team {teamUsers.length})
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex -space-x-1.5 shrink-0">
                        {teamUsers.slice(0, 4).map((emp) => (
                          <Avatar key={emp.id} src={emp.profilePhotoUrl} name={emp.name} size="xs" />
                        ))}
                      </div>
                      <span className="text-slate-700 truncate">
                        {developerMembers.length > 0
                          ? developerMembers.map((d) => d.name).join(', ')
                          : teamUsers.length > 0
                            ? teamUsers.map((u) => u.name).join(', ')
                            : 'No developers assigned yet'}
                      </span>
                    </div>
                  </div>
                </div>

                {p.teamRosterNotes && (
                  <div className="text-xs text-slate-600 bg-slate-50/60 border border-slate-200 rounded-lg px-3.5 py-2.5">
                    <span className="font-medium text-slate-800">Team Plan / Needed Roles (with Team Leader): </span>
                    {p.teamRosterNotes}
                  </div>
                )}

                {/* Modules Table */}
                <div className="border-t border-slate-200 pt-3">
                  {pModules.length === 0 ? (
                    <div className="text-xs text-slate-500 py-2">No modules configured for this project yet.</div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {pModules.map((m) => (
                        <div key={m.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 truncate">{m.name}</span>
                            <span className="font-mono text-xs text-slate-700 tabular-nums">{m.progress}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0B3B8C] transition-all"
                              style={{ width: `${m.progress}%` }}
                            />
                          </div>
                          <div className="text-[11px] text-slate-500 flex justify-between">
                            <span>{m.status}</span>
                            <span className="font-mono tabular-nums">Est. {m.estimatedHours}h</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CREATE PROJECT MODAL */}
      {showProjModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">Confirm &amp; Move Project to Team</h3>
                {prefillDraft?.sourceLabel && (
                  <p className="text-xs text-[#0B3B8C] mt-0.5">From {prefillDraft.sourceLabel}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowProjModal(false);
                  onClearPrefill?.();
                }}
                className="text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3 max-h-[80vh] overflow-y-auto pr-1">
              <input
                type="text"
                required
                value={projName}
                onChange={(e) => setProjName(e.target.value)}
                placeholder="Project Name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={projClientId || clients[0]?.id || ''}
                  onChange={(e) => setProjClientId(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={projConfirmationStatus}
                  onChange={(e) =>
                    setProjConfirmationStatus(e.target.value as 'Confirmed' | 'Confirmation Pending')
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Confirmed">Confirmed — Move to Team</option>
                  <option value="Confirmation Pending">Confirmation Pending</option>
                </select>
                <select
                  value={projPriority}
                  onChange={(e) => setProjPriority(e.target.value as TaskPriority)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Low">Low Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="High">High Priority</option>
                  <option value="Urgent">Urgent Priority</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="Project description & scope..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={projStartDate}
                    onChange={(e) => setProjStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={projEndDate}
                    onChange={(e) => setProjEndDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Dev Stage</label>
                  <select
                    value={projStage}
                    onChange={(e) => setProjStage(e.target.value)}
                    className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {DEV_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Quotation Amt</label>
                  <input
                    type="number"
                    value={projQuotationAmt}
                    onChange={(e) => setProjQuotationAmt(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Confirmed Amt</label>
                  <input
                    type="number"
                    value={projConfirmedAmt}
                    onChange={(e) => setProjConfirmedAmt(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Frontend Team Leader
                  </label>
                  <select
                    value={projFrontendLeadId}
                    onChange={(e) => setProjFrontendLeadId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Frontend Team Leader...</option>
                    {techEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.designation})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Backend Team Leader
                  </label>
                  <select
                    value={projBackendLeadId}
                    onChange={(e) => setProjBackendLeadId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Backend Team Leader...</option>
                    {techEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.designation})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Team Requirements / Needed Members Plan (with Team Leader)
                </label>
                <textarea
                  rows={2}
                  value={projRosterNotes}
                  onChange={(e) => setProjRosterNotes(e.target.value)}
                  placeholder="List out roles/developers needed for this project (e.g. 2 React devs + 1 API dev + QA)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {techEmployees.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Developers to Assign ({projAssignees.length} selected ·{' '}
                    {developerEmployees.length > 0 ? developerEmployees.length : techEmployees.length} available)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {techEmployees.map((emp) => (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => toggleAssignee(emp.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border ${
                          projAssignees.includes(emp.id)
                            ? 'bg-[#0B3B8C] text-white border-[#0B3B8C]'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        <Avatar src={emp.profilePhotoUrl} name={emp.name} size="xs" />
                        <span>
                          {emp.name} ({emp.designation})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowProjModal(false);
                    onClearPrefill?.();
                  }}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]">
                  {projConfirmationStatus === 'Confirmed' ? 'Confirm & Move to Team' : 'Save Pending Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD MODULE MODAL */}
      {moduleTargetProj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Add Module · {moduleTargetProj.name}
              </h3>
              <button type="button" onClick={() => setModuleTargetProj(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateModule} className="space-y-3">
              <input
                type="text"
                required
                value={modName}
                onChange={(e) => setModName(e.target.value)}
                placeholder="Module Name (e.g. Payment Gateway, Reports)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={modDesc}
                onChange={(e) => setModDesc(e.target.value)}
                placeholder="Module scope..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div>
                <label className="block text-xs text-slate-600 mb-1">Estimated Hours</label>
                <input
                  type="number"
                  value={modHours}
                  onChange={(e) => setModHours(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModuleTargetProj(null)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 text-xs text-white bg-[#0B3B8C] rounded-lg">
                  Create Module
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* CONFIRM & MOVE TO TEAM / ASSIGN LEADERS & ROSTER MODAL */}
      {teamTargetProj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {isAdminOrSales
                    ? teamConfirmationStatus === 'Confirmed'
                      ? 'Confirm & Move Project to Team'
                      : 'Project Confirmation & Team Setup'
                    : 'Manage Team Roster & Development Stage'}{' '}
                  · {teamTargetProj.projectId}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {teamTargetProj.name} · {teamTargetProj.clientName}
                </p>
              </div>
              <button type="button" onClick={() => setTeamTargetProj(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProjectTeam} className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
              <div className="grid sm:grid-cols-3 gap-3">
                {isAdminOrSales && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Confirmation Status
                    </label>
                    <select
                      value={teamConfirmationStatus}
                      onChange={(e) =>
                        setTeamConfirmationStatus(e.target.value as ProjectConfirmationStatus)
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Confirmed">Confirmed (Move to Team)</option>
                      <option value="Confirmation Pending">Confirmation Pending</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Development Stage / Level
                  </label>
                  <select
                    value={teamStage}
                    onChange={(e) => setTeamStage(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {DEV_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Project Status</label>
                  <select
                    value={teamStatus}
                    onChange={(e) => setTeamStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="New">New</option>
                    <option value="Active">Active</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Awaiting Client Approval">Awaiting Client Approval</option>
                    <option value="Delayed">Delayed</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              {isAdminOrSales && (
                <>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                      <input
                        type="date"
                        value={teamStartDate}
                        onChange={(e) => setTeamStartDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
                      <input
                        type="date"
                        value={teamEndDate}
                        onChange={(e) => setTeamEndDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Frontend Team Leader
                      </label>
                      <select
                        value={teamFrontendLeadId}
                        onChange={(e) => setTeamFrontendLeadId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Unassigned</option>
                        {techEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Backend Team Leader
                      </label>
                      <select
                        value={teamBackendLeadId}
                        onChange={(e) => setTeamBackendLeadId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Unassigned</option>
                        {techEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Needed Developers &amp; Team Requirements (Listed with Team Leader)
                </label>
                <textarea
                  rows={2}
                  value={teamRosterNotes}
                  onChange={(e) => setTeamRosterNotes(e.target.value)}
                  placeholder="List out who is needed for this project with the Team Leader (e.g. 2 Frontend Developers, 1 Backend API Developer)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Assigned Developers &amp; Team Members ({teamMemberIds.length} selected)
                </label>
                {techEmployees.length === 0 ? (
                  <div className="text-xs text-slate-500">
                    No active Technical / Developer employees registered yet.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {techEmployees.map((emp) => {
                      const selected = teamMemberIds.includes(emp.id);
                      const isLockedLead =
                        !isAdminOrSales &&
                        (emp.id === teamTargetProj.frontendTeamLeaderId ||
                          emp.id === teamTargetProj.backendTeamLeaderId);
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          disabled={isLockedLead}
                          onClick={() =>
                            setTeamMemberIds((prev) =>
                              prev.includes(emp.id)
                                ? prev.filter((id) => id !== emp.id)
                                : [...prev, emp.id],
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border ${
                            selected
                              ? 'bg-[#0B3B8C] text-white border-[#0B3B8C]'
                              : 'bg-white text-slate-700 border-slate-300'
                          } ${isLockedLead ? 'opacity-80 cursor-not-allowed' : ''}`}
                        >
                          <Avatar src={emp.profilePhotoUrl} name={emp.name} size="xs" />
                          <span>
                            {emp.name} ({emp.designation})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTeamTargetProj(null)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  {isAdminOrSales
                    ? teamConfirmationStatus === 'Confirmed'
                      ? 'Confirm & Move Project to Team'
                      : 'Save Project Setup'
                    : 'Save Team Roster & Stage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
