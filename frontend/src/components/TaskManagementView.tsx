'use client';

import { useState, type FormEvent } from 'react';
import {
  Plus,
  Search,
  Upload,
  Download,
  MessageSquare,
  CheckCircle2,
  X,
  AlertCircle,
  FileText,
  History,
} from 'lucide-react';
import {
  apiFetch,
  downloadProtectedFile,
  formatDateTime,
  readFileAsDataUrl,
} from '../lib/api';
import type {
  DailyWorkReport,
  FileRecord,
  ProjectModule,
  ProjectRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UserProfile,
} from '../shared/types';

interface TaskManagementViewProps {
  mode: 'tasks' | 'daily-reports' | 'files';
  currentUser: UserProfile;
  employees: UserProfile[];
  projects: ProjectRecord[];
  modules: ProjectModule[];
  tasks: TaskRecord[];
  dailyReports: DailyWorkReport[];
  files: FileRecord[];
  onRefresh: () => Promise<void>;
}

export function TaskManagementView({
  mode,
  currentUser,
  employees,
  projects,
  modules,
  tasks,
  dailyReports,
  files,
  onRefresh,
}: TaskManagementViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const isTeamLeader = !isAdmin && currentUser.employeeLevel === 'team_leader';
  const canAssignTasks = isAdmin || isTeamLeader;
  const canReviewWork = isAdmin || isTeamLeader;

  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'assigned' | 'employee_created' | 'pending_entry'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  // Create task modal (Admin / Team Leader assigns OR Employee self-creates)
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState<'assign' | 'self'>(canAssignTasks ? 'assign' : 'self');
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [selectedProjId, setSelectedProjId] = useState(projects[0]?.id || '');
  const [projectCodeInput, setProjectCodeInput] = useState('');
  const [selectedModId, setSelectedModId] = useState('');
  const [proposedNote, setProposedNote] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskType, setTaskType] = useState('Development');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [deadline, setDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [estHours, setEstHours] = useState('8');
  const [selfReason, setSelfReason] = useState('Self-initiated');
  const [instructedLeaderId, setInstructedLeaderId] = useState('');
  const [isOutsideProjectWork, setIsOutsideProjectWork] = useState(false);
  const [outsideProjectNote, setOutsideProjectNote] = useState('');

  // Task Detail Drawer / Modal
  const [activeTask, setActiveTask] = useState<TaskRecord | null>(null);
  const [progressPct, setProgressPct] = useState(0);
  const [completedWork, setCompletedWork] = useState('');
  const [pendingWork, setPendingWork] = useState('');
  const [issuesText, setIssuesText] = useState('');
  const [nextStepsText, setNextStepsText] = useState('');
  const [taskStatusSelect, setTaskStatusSelect] = useState<TaskStatus>('In Progress');
  const [commentText, setCommentText] = useState('');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [convertToOfficial, setConvertToOfficial] = useState(false);

  // Daily Work Report Form (Employee / Own Log)
  const [showReportModal, setShowReportModal] = useState(false);
  const [repProjId, setRepProjId] = useState(projects[0]?.id || '');
  const [repModId, setRepModId] = useState('');
  const [repTaskId, setRepTaskId] = useState('');
  const [repStart, setRepStart] = useState('09:30');
  const [repEnd, setRepEnd] = useState('18:30');
  const [repDesc, setRepDesc] = useState('');
  const [repPct, setRepPct] = useState('80');
  const [repActualHrs, setRepActualHrs] = useState('8');
  const [repIssues, setRepIssues] = useState('');
  const [repNextPlan, setRepNextPlan] = useState('');
  const [repFileData, setRepFileData] = useState('');
  const [repFileName, setRepFileName] = useState('');

  // Team Leader Daily Completed Work Marking Modal
  const [showTeamMarkModal, setShowTeamMarkModal] = useState(false);
  const [tmEmpId, setTmEmpId] = useState('');
  const [tmProjId, setTmProjId] = useState(projects[0]?.id || '');
  const [tmProjCode, setTmProjCode] = useState('');
  const [tmTaskId, setTmTaskId] = useState('');
  const [tmDate, setTmDate] = useState(new Date().toISOString().slice(0, 10));
  const [tmHours, setTmHours] = useState('8');
  const [tmPct, setTmPct] = useState('100');
  const [tmStatus, setTmStatus] = useState<'Marked Complete' | 'In Progress' | 'Needs Follow-up'>('Marked Complete');
  const [tmSummary, setTmSummary] = useState('');
  const [tmRemarks, setTmRemarks] = useState('');

  // File Upload Modal
  const [showFileModal, setShowFileModal] = useState(false);
  const [fileTaskId, setFileTaskId] = useState('');
  const [fileDesc, setFileDesc] = useState('');
  const [fileData, setFileData] = useState('');
  const [fileName, setFileName] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const activeEmployees = employees.filter((e) => e.role !== 'super_admin' && e.status === 'Active');
  const teamLeadersList = activeEmployees.filter(
    (e) =>
      e.employeeLevel === 'team_leader' ||
      e.designation.toLowerCase().includes('team leader') ||
      e.designation.toLowerCase().includes('team lead'),
  );
  const effectiveProjIdForModal =
    projectCodeInput.trim().length > 0
      ? projects.find((p) => p.projectId.toLowerCase() === projectCodeInput.trim().toLowerCase())?.id || selectedProjId
      : selectedProjId;
  const projectModules = modules.filter((m) => m.projectId === effectiveProjIdForModal);
  const effectiveModId = selectedModId && projectModules.some((m) => m.id === selectedModId)
    ? selectedModId
    : projectModules[0]?.id || '';

  const filteredTasks = tasks
    .filter((t) => {
      if (sourceFilter === 'assigned') {
        return t.taskSource === 'team_leader_assigned' || t.taskSource === 'admin_assigned';
      }
      if (sourceFilter === 'employee_created') {
        return t.originalSource === 'employee_created' || t.taskSource === 'employee_created';
      }
      if (sourceFilter === 'pending_entry') return t.approvalStatus === 'pending_review';
      return true;
    })
    .filter((t) => (statusFilter === 'ALL' ? true : t.status === statusFilter))
    .filter((t) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.taskId.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q) ||
        (t.projectCode || '').toLowerCase().includes(q) ||
        t.assignedEmployeeName.toLowerCase().includes(q)
      );
    });

  // Sync activeTask from latest tasks list when refreshed
  const currentActiveTask = activeTask ? tasks.find((t) => t.id === activeTask.id) || activeTask : null;

  function formatTaskSourceLabel(t: TaskRecord) {
    if (t.taskSource === 'team_leader_assigned') return 'Team Leader Assigned';
    if (t.taskSource === 'admin_assigned') return 'Admin Assigned';
    return 'Self-Entry';
  }

  function formatTaskSourceAttribution(t: TaskRecord) {
    if (t.taskSource === 'team_leader_assigned') {
      const track = t.assignedByTeamLeaderTrack || 'Team Leader';
      const leadName = t.assignedByTeamLeaderName || t.assignedByName || '';
      return leadName ? `${track} (${leadName})` : track;
    }
    if (t.taskSource === 'admin_assigned') {
      return t.assignedByName ? `Super Admin (${t.assignedByName})` : 'Super Admin';
    }
    if (t.instructedBySourceName) {
      return `Instructed: ${t.instructedBySourceName}`;
    }
    return t.selfEntryReason || 'Employee Created';
  }

  function openCreateTask() {
    setError('');
    setCreateMode(canAssignTasks ? 'assign' : 'self');
    setSelectedEmpId(activeEmployees[0]?.id || '');
    setSelectedProjId(projects[0]?.id || '');
    setProjectCodeInput('');
    setSelectedModId('');
    setProposedNote('');
    setTaskTitle('');
    setTaskDesc('');
    setInstructedLeaderId('');
    setIsOutsideProjectWork(false);
    setOutsideProjectNote('');
    setSelfReason('Self-initiated');
    setShowCreateModal(true);
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (createMode === 'assign' && canAssignTasks) {
        await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify({
            assignedEmployeeId: selectedEmpId,
            projectId: effectiveProjIdForModal,
            projectCode: projectCodeInput.trim() || undefined,
            moduleId: effectiveModId,
            title: taskTitle,
            description: taskDesc,
            taskType,
            priority,
            deadline,
            estimatedHours: Number(estHours),
            isOutsideProjectWork,
            outsideProjectNote: outsideProjectNote.trim() || undefined,
          }),
        });
      } else {
        await apiFetch('/api/tasks/self', {
          method: 'POST',
          body: JSON.stringify({
            projectId: effectiveProjIdForModal,
            moduleId: effectiveModId,
            proposedProjectNote: proposedNote,
            title: taskTitle,
            description: taskDesc,
            taskType,
            priority,
            deadline,
            estimatedHours: Number(estHours),
            selfEntryReason: selfReason,
            instructedByTeamLeaderId: instructedLeaderId || undefined,
          }),
        });
      }
      setShowCreateModal(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setBusy(false);
    }
  }

  function openTaskDetail(task: TaskRecord) {
    setActiveTask(task);
    setProgressPct(task.progressPercentage);
    setTaskStatusSelect(task.status);
    setCompletedWork('');
    setPendingWork('');
    setIssuesText('');
    setNextStepsText('');
    setCommentText('');
    setReviewRemarks('');
    setConvertToOfficial(false);
    setError('');
  }

  async function handleAddProgressUpdate(e: FormEvent) {
    e.preventDefault();
    if (!currentActiveTask) return;
    setBusy(true);
    try {
      await apiFetch(`/api/tasks/${currentActiveTask.id}/updates`, {
        method: 'POST',
        body: JSON.stringify({
          progressPercentage: progressPct,
          status: taskStatusSelect,
          completedWork,
          pendingWork,
          issues: issuesText,
          nextSteps: nextStepsText,
        }),
      });
      setCompletedWork('');
      setPendingWork('');
      setIssuesText('');
      setNextStepsText('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitForReview() {
    if (!currentActiveTask) return;
    setBusy(true);
    try {
      await apiFetch(`/api/tasks/${currentActiveTask.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          progressPercentage: 100,
          completedWork: completedWork || 'Work deliverables completed and submitted for review.',
        }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminReview(reviewType: 'entry' | 'completion', decision: string) {
    if (!currentActiveTask) return;
    setBusy(true);
    try {
      await apiFetch(`/api/tasks/${currentActiveTask.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          reviewType,
          decision,
          remarks: reviewRemarks,
          convertToAdminAssigned: convertToOfficial,
        }),
      });
      setReviewRemarks('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!currentActiveTask || !commentText.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/api/tasks/${currentActiveTask.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ message: commentText }),
      });
      setCommentText('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comment failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDailyReportSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const repMods = modules.filter((m) => m.projectId === repProjId);
      await apiFetch('/api/daily-work-reports', {
        method: 'POST',
        body: JSON.stringify({
          projectId: repProjId,
          moduleId: repModId || repMods[0]?.id || '',
          taskId: repTaskId,
          workStartTime: repStart,
          workEndTime: repEnd,
          workDescription: repDesc,
          progressPercentage: Number(repPct),
          actualHours: Number(repActualHrs),
          issues: repIssues,
          nextDayPlan: repNextPlan,
          attachmentData: repFileData || undefined,
          attachmentName: repFileName || undefined,
        }),
      });
      setShowReportModal(false);
      setRepDesc('');
      setRepIssues('');
      setRepNextPlan('');
      setRepFileData('');
      setRepFileName('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUploadSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fileData || !fileName) {
      setError('Please select a file to upload.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const linkedTask = tasks.find((t) => t.id === fileTaskId);
      await apiFetch('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          fileData,
          originalName: fileName,
          taskId: linkedTask?.id || '',
          projectId: linkedTask?.projectId || projects[0]?.id || '',
          moduleId: linkedTask?.moduleId || '',
          description: fileDesc,
        }),
      });
      setShowFileModal(false);
      setFileData('');
      setFileName('');
      setFileDesc('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTeamDailyMarkSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const targetProjId =
        tmProjCode.trim().length > 0
          ? projects.find((p) => p.projectId.toLowerCase() === tmProjCode.trim().toLowerCase())?.id || tmProjId
          : tmProjId;
      await apiFetch('/api/daily-work-reports/team-mark', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: tmEmpId || activeEmployees[0]?.id,
          projectId: targetProjId,
          projectCode: tmProjCode.trim() || undefined,
          taskId: tmTaskId || undefined,
          date: tmDate,
          actualHours: Number(tmHours),
          progressPercentage: Number(tmPct),
          verifiedStatus: tmStatus,
          workDescription: tmSummary,
          teamLeaderRemarks: tmRemarks,
        }),
      });
      setShowTeamMarkModal(false);
      setTmSummary('');
      setTmRemarks('');
      setTmProjCode('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark team daily work.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyDailyReport(
    reportId: string,
    verifiedStatus: 'Marked Complete' | 'In Progress' | 'Needs Follow-up',
  ) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/daily-work-reports/${reportId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verifiedStatus }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update daily work check.');
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'daily-reports') {
    const repMods = modules.filter((m) => m.projectId === repProjId);
    const repTasks = tasks.filter((t) => t.projectId === repProjId);
    const tmEffectiveProjId =
      tmProjCode.trim().length > 0
        ? projects.find((p) => p.projectId.toLowerCase() === tmProjCode.trim().toLowerCase())?.id || tmProjId
        : tmProjId;
    const tmTasks = tasks.filter((t) => t.projectId === tmEffectiveProjId);

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              {isTeamLeader ? 'Team Daily Completed Work & Reports' : 'Daily Work Reports'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {isTeamLeader
                ? 'Mark daily completed work per developer & Project ID, and verify team daily progress submissions.'
                : 'End-of-day project-wise work logs, actual hours, blockers, and next-day plans.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(isAdmin || isTeamLeader) && (
              <button
                type="button"
                onClick={() => {
                  setTmEmpId(activeEmployees.find((e) => e.id !== currentUser.id)?.id || activeEmployees[0]?.id || '');
                  setTmProjId(projects[0]?.id || '');
                  setTmProjCode('');
                  setTmTaskId('');
                  setTmDate(new Date().toISOString().slice(0, 10));
                  setShowTeamMarkModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                Mark Team Completed Work
              </button>
            )}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setRepProjId(projects[0]?.id || '');
                  setShowReportModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Submit Daily Report
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {dailyReports.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No daily work reports submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {dailyReports.map((rep) => (
                <div key={rep.id} className="p-5 space-y-2 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 text-sm">
                      {rep.projectCode ? `${rep.projectCode} · ` : ''}
                      {rep.projectName} · {rep.moduleName} — {rep.taskTitle}
                    </div>
                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                      {rep.date} · {rep.workStartTime}–{rep.workEndTime} ({rep.actualHours}h) · {rep.progressPercentage}%
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div>
                      {rep.employeeName} ({rep.designation})
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          rep.verifiedStatus === 'Marked Complete'
                            ? 'text-emerald-700'
                            : rep.verifiedStatus === 'Needs Follow-up'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {rep.verifiedStatus || 'Pending Check'}
                      </span>
                      {rep.markedByTeamLeaderName && (
                        <span> · Marked by {rep.markedByTeamLeaderName}</span>
                      )}
                    </div>
                    {(isAdmin || isTeamLeader) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyDailyReport(rep.id, 'Marked Complete')}
                          className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-200 bg-emerald-50/60 rounded hover:bg-emerald-100"
                        >
                          Mark Complete
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyDailyReport(rep.id, 'In Progress')}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-100"
                        >
                          In Progress
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyDailyReport(rep.id, 'Needs Follow-up')}
                          className="px-2.5 py-1 text-[11px] font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                        >
                          Needs Follow-up
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-slate-700">{rep.workDescription}</p>
                  {rep.teamLeaderRemarks && (
                    <div className="text-xs text-[#0B3B8C]">
                      <span className="font-medium">Team Leader Remarks:</span> {rep.teamLeaderRemarks}
                    </div>
                  )}
                  <div className="grid sm:grid-cols-2 gap-3 pt-1 text-xs text-slate-600">
                    <div>
                      <span className="font-medium text-slate-800">Issues:</span> {rep.issues || 'None'}
                    </div>
                    <div>
                      <span className="font-medium text-slate-800">Next Day Plan:</span> {rep.nextDayPlan || '—'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {showTeamMarkModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Mark Developer Daily Completed Work</h3>
                  <p className="text-xs text-slate-500">
                    Record and verify completed work for a team member by Project ID / Project.
                  </p>
                </div>
                <button type="button" onClick={() => setShowTeamMarkModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleTeamDailyMarkSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Developer / Employee</label>
                    <select
                      required
                      value={tmEmpId}
                      onChange={(e) => setTmEmpId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {activeEmployees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.employeeId} · {emp.designation})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Verification Status</label>
                    <select
                      value={tmStatus}
                      onChange={(e) =>
                        setTmStatus(e.target.value as 'Marked Complete' | 'In Progress' | 'Needs Follow-up')
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Marked Complete">Marked Complete</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Needs Follow-up">Needs Follow-up</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Project</label>
                    <select
                      value={tmProjId}
                      onChange={(e) => {
                        setTmProjId(e.target.value);
                        setTmProjCode('');
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.projectId} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Or Enter Project ID directly
                    </label>
                    <input
                      type="text"
                      value={tmProjCode}
                      onChange={(e) => setTmProjCode(e.target.value)}
                      placeholder="e.g. PRJ-001"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Linked Task (Optional)</label>
                  <select
                    value={tmTaskId}
                    onChange={(e) => setTmTaskId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">General Project Deliverable</option>
                    {tmTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.taskId} · {t.title} ({t.assignedEmployeeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={tmDate}
                      onChange={(e) => setTmDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Hours</label>
                    <input
                      type="number"
                      step="0.5"
                      value={tmHours}
                      onChange={(e) => setTmHours(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Progress %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={tmPct}
                      onChange={(e) => setTmPct(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Completed Work Summary <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={tmSummary}
                    onChange={(e) => setTmSummary(e.target.value)}
                    placeholder="Summarize the modules/screens/APIs completed today..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Team Leader Remarks</label>
                  <input
                    type="text"
                    value={tmRemarks}
                    onChange={(e) => setTmRemarks(e.target.value)}
                    placeholder="Code quality verified / Ready for QA"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTeamMarkModal(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    Save Daily Work Mark
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showReportModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Submit Daily Work Report</h3>
                <button type="button" onClick={() => setShowReportModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleDailyReportSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Project</label>
                    <select
                      value={repProjId}
                      onChange={(e) => setRepProjId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Module</label>
                    <select
                      value={repModId || repMods[0]?.id || ''}
                      onChange={(e) => setRepModId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {repMods.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Linked Task</label>
                  <select
                    value={repTaskId}
                    onChange={(e) => setRepTaskId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">General Project Work</option>
                    {repTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.taskId} · {t.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
                    <input
                      type="time"
                      value={repStart}
                      onChange={(e) => setRepStart(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
                    <input
                      type="time"
                      value={repEnd}
                      onChange={(e) => setRepEnd(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Hours</label>
                    <input
                      type="number"
                      step="0.5"
                      value={repActualHrs}
                      onChange={(e) => setRepActualHrs(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Progress %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={repPct}
                      onChange={(e) => setRepPct(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Today&apos;s Completed Work</label>
                  <textarea
                    rows={3}
                    required
                    value={repDesc}
                    onChange={(e) => setRepDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Issues / Blockers</label>
                    <input
                      type="text"
                      value={repIssues}
                      onChange={(e) => setRepIssues(e.target.value)}
                      placeholder="None"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tomorrow&apos;s Plan</label>
                    <input
                      type="text"
                      value={repNextPlan}
                      onChange={(e) => setRepNextPlan(e.target.value)}
                      placeholder="Next milestones"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{repFileName || 'Attach Work File (optional)'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setRepFileData(await readFileAsDataUrl(f));
                        setRepFileName(f.name);
                      }}
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'files') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">File Submissions</h1>
            <p className="text-sm text-slate-600 mt-1">
              Versioned deliverable uploads linked to projects, modules, and tasks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFileModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Upload Deliverable
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {files.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No deliverables uploaded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">File Name</th>
                    <th className="py-3 px-4">Project / Task</th>
                    <th className="py-3 px-4">Uploaded By</th>
                    <th className="py-3 px-4">Version</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                  {files.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          <FileText className="w-4 h-4 text-slate-400" />
                          <span>{f.originalName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{f.description || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{f.projectName}</div>
                        <div className="text-[11px] text-slate-500">{f.taskTitle}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{f.employeeName}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">v{f.version}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            f.status === 'Approved'
                              ? 'text-emerald-700'
                              : f.status === 'Changes Requested'
                                ? 'text-red-700'
                                : f.status === 'Reviewed'
                                  ? 'text-[#0B3B8C]'
                                  : 'text-amber-700'
                          }`}
                        >
                          {f.status}
                        </span>
                        {f.reviewedByName && (
                          <div className="text-[11px] text-slate-500">Checked by {f.reviewedByName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadProtectedFile(f.id, f.originalName)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-100 text-slate-700"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                          {canReviewWork && f.status === 'Submitted' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/files/${f.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Reviewed' }),
                                });
                                await onRefresh();
                              }}
                              className="px-2.5 py-1 border border-blue-200 bg-blue-50 text-[#0B3B8C] rounded-md hover:bg-blue-100"
                            >
                              Mark Reviewed
                            </button>
                          )}
                          {canReviewWork && f.status !== 'Approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/files/${f.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Approved' }),
                                });
                                await onRefresh();
                              }}
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded-md hover:bg-emerald-800"
                            >
                              Approve
                            </button>
                          )}
                          {canReviewWork && f.status !== 'Changes Requested' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/files/${f.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Changes Requested' }),
                                });
                                await onRefresh();
                              }}
                              className="px-2.5 py-1 border border-red-200 text-red-700 rounded-md hover:bg-red-50"
                            >
                              Request Changes
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {showFileModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Upload Deliverable File</h3>
                <button type="button" onClick={() => setShowFileModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleFileUploadSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Link to Task</label>
                  <select
                    value={fileTaskId}
                    onChange={(e) => setFileTaskId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">General Project File</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.taskId} · {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={fileDesc}
                    onChange={(e) => setFileDesc(e.target.value)}
                    placeholder="e.g. Final production build zip"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                    <Upload className="w-4 h-4" />
                    <span>{fileName || 'Choose PDF, ZIP, Image, or Source File'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setFileData(await readFileAsDataUrl(f));
                        setFileName(f.name);
                      }}
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFileModal(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Upload File
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // UNIFIED DUAL-SOURCE TASK VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {isAdmin
              ? 'Unified Task Monitoring & Review'
              : isTeamLeader
                ? 'Team Task Assignment & Review Board'
                : 'My Tasks (Team Leader Assigned + Self-Entry)'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isAdmin
              ? 'Monitor Team Leader and Super Admin assigned tasks alongside Developer self-entries with full review history.'
              : isTeamLeader
                ? 'Assign tasks by Project ID to your team or cross-project developers, verify self-entries, and approve deliverables.'
                : 'View work assigned by your Frontend/Backend Team Leader or Super Admin, or log new self-initiated / verbally instructed work.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateTask}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {isAdmin ? 'Assign New Task' : isTeamLeader ? 'Assign Team Task' : 'Add New Task'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'ALL', label: 'All Tasks' },
                { id: 'assigned', label: 'Team Leader / Admin Assigned' },
                { id: 'employee_created', label: 'Self-Entry (Employee Created)' },
                { id: 'pending_entry', label: 'Pending Entry Review' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSourceFilter(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sourceFilter === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks or Project ID..."
                className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="Assigned">Assigned</option>
              <option value="In Progress">In Progress</option>
              <option value="Waiting">Waiting</option>
              <option value="Blocked">Blocked</option>
              <option value="Under Review">Under Review</option>
              <option value="Changes Requested">Changes Requested</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No tasks match the current view</p>
            <p className="text-xs text-slate-500 mt-1">
              {canAssignTasks
                ? 'Assign tasks by Project ID to developers, or review employee-created task entries here.'
                : 'Tasks assigned by your Team Leader or self-created via "Add New Task" appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Task &amp; Source Attribution</th>
                  <th className="py-3 px-4">Project / Module</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Entry Approval</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredTasks.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openTaskDetail(t)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{t.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono">{t.taskId}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${
                            t.taskSource === 'team_leader_assigned'
                              ? 'text-[#0B3B8C]'
                              : t.originalSource === 'employee_created'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {formatTaskSourceLabel(t)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTaskSourceAttribution(t)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.priority}</span>
                        {t.isOutsideProjectWork && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">Outside Core Team</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <div className="font-medium">
                        {t.projectCode ? <span className="font-mono text-[11px] text-slate-500 mr-1">{t.projectCode}</span> : null}
                        {t.projectName}
                      </div>
                      <div className="text-[11px] text-slate-500">{t.moduleName}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{t.assignedEmployeeName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          t.approvalStatus === 'pending_review'
                            ? 'text-amber-700'
                            : t.approvalStatus === 'rejected'
                              ? 'text-red-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {t.approvalStatus === 'not_required'
                          ? 'Official'
                          : t.approvalStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-900">
                      {t.progressPercentage}%
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          t.status === 'Completed'
                            ? 'text-emerald-700'
                            : t.status === 'Blocked' || t.status === 'Changes Requested'
                              ? 'text-red-700'
                              : t.status === 'Under Review'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {t.deadline}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE TASK MODAL (Admin / Team Leader Assign OR Employee Self-Entry) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {createMode === 'assign' && canAssignTasks
                    ? isTeamLeader
                      ? 'Assign Task as Team Leader'
                      : 'Assign Official Task'
                    : 'Add New Task (Self-Entry)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {createMode === 'assign' && canAssignTasks
                    ? 'Assign work by Project / Project ID to team members or outside-project developers.'
                    : 'Logs self-initiated or verbally instructed work directly to your Team Leader & Super Admin.'}
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            {isTeamLeader && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCreateMode('assign')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                    createMode === 'assign' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Assign Task to Developer
                </button>
                <button
                  type="button"
                  onClick={() => setCreateMode('self')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                    createMode === 'self' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Log My Self-Entry
                </button>
              </div>
            )}

            <form onSubmit={handleCreateTask} className="space-y-4">
              {createMode === 'assign' && canAssignTasks && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assign to Employee / Developer</label>
                  <select
                    required
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {activeEmployees.length === 0 && <option value="">No active employees registered</option>}
                    {activeEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId} · {emp.designation})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Project</label>
                  <select
                    value={effectiveProjIdForModal}
                    onChange={(e) => {
                      setSelectedProjId(e.target.value);
                      setProjectCodeInput('');
                      setSelectedModId('');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.projectId} · {p.name}
                      </option>
                    ))}
                    {createMode === 'self' && <option value="">Request Project / Module Access</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Or Project ID</label>
                  <input
                    type="text"
                    value={projectCodeInput}
                    onChange={(e) => setProjectCodeInput(e.target.value)}
                    placeholder="e.g. PRJ-001"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Module</label>
                <select
                  value={effectiveModId}
                  onChange={(e) => setSelectedModId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {projectModules.length === 0 && <option value="">General / No modules</option>}
                  {projectModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {createMode === 'assign' && canAssignTasks && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={isOutsideProjectWork}
                      onChange={(e) => setIsOutsideProjectWork(e.target.checked)}
                    />
                    <span>Outside Core Project Team / Cross-Project Work Assignment</span>
                  </label>
                  {isOutsideProjectWork && (
                    <input
                      type="text"
                      value={outsideProjectNote}
                      onChange={(e) => setOutsideProjectNote(e.target.value)}
                      placeholder="Specify cross-project reason (e.g. urgent UI support outside main roster)"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  )}
                </div>
              )}

              {createMode === 'self' && !effectiveProjIdForModal && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Project / Module Access Request Note
                  </label>
                  <input
                    type="text"
                    required
                    value={proposedNote}
                    onChange={(e) => setProposedNote(e.target.value)}
                    placeholder="Specify requested project & module for Team Leader / Super Admin review"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Build client onboarding validation API"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description / Instructions
                </label>
                <textarea
                  rows={3}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Est. Hours</label>
                  <input
                    type="number"
                    min="1"
                    value={estHours}
                    onChange={(e) => setEstHours(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {createMode === 'self' && (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Work Category</label>
                      <input
                        type="text"
                        value={taskType}
                        onChange={(e) => setTaskType(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Assigned / Instructed By</label>
                      <select
                        value={selfReason}
                        onChange={(e) => setSelfReason(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Self-initiated">Self-initiated</option>
                        <option value="Frontend Team Leader (Verbal / Call)">Frontend Team Leader (Verbal / Call)</option>
                        <option value="Backend Team Leader (Verbal / Call)">Backend Team Leader (Verbal / Call)</option>
                        <option value="Super Admin Instruction">Super Admin Instruction</option>
                        <option value="Team Discussion">Team Discussion</option>
                      </select>
                    </div>
                  </div>
                  {teamLeadersList.length > 0 && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Select Instructing Team Leader (if assigned verbally / on call)
                      </label>
                      <select
                        value={instructedLeaderId}
                        onChange={(e) => setInstructedLeaderId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">None / Self-Initiated</option>
                        {teamLeadersList.map((tl) => (
                          <option key={tl.id} value={tl.id}>
                            {tl.name} ({tl.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  {createMode === 'assign' && canAssignTasks ? 'Assign Task' : 'Save Self-Entry Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TASK DETAIL & DUAL REVIEW MODAL */}
      {currentActiveTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500 font-mono">
                  {currentActiveTask.taskId} · {formatTaskSourceLabel(currentActiveTask)} ·{' '}
                  {formatTaskSourceAttribution(currentActiveTask)}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mt-1">{currentActiveTask.title}</h3>
                <div className="text-xs text-slate-600 mt-0.5">
                  {currentActiveTask.projectCode ? `${currentActiveTask.projectCode} · ` : ''}
                  {currentActiveTask.projectName} · {currentActiveTask.moduleName} · Assigned to{' '}
                  {currentActiveTask.assignedEmployeeName}
                </div>
                {currentActiveTask.isOutsideProjectWork && (
                  <div className="text-xs text-amber-700 font-medium mt-1">
                    Outside Core Project Team{currentActiveTask.outsideProjectNote ? ` · ${currentActiveTask.outsideProjectNote}` : ''}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => setActiveTask(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto">
              <p className="text-sm text-slate-700">{currentActiveTask.description || 'No additional instructions.'}</p>

              {/* Team Leader & Super Admin Review Controls */}
              {canReviewWork && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="text-xs font-semibold text-slate-900">
                    {isAdmin ? 'Super Admin Review Controls' : 'Team Leader Review Controls'}
                  </div>
                  <input
                    type="text"
                    value={reviewRemarks}
                    onChange={(e) => setReviewRemarks(e.target.value)}
                    placeholder="Add review remarks or clarification request..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />

                  {currentActiveTask.approvalStatus === 'pending_review' && (
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={convertToOfficial}
                          onChange={(e) => setConvertToOfficial(e.target.checked)}
                        />
                        <span>
                          Convert approved self-entry into officially {isAdmin ? 'Admin-assigned' : 'Team Leader-assigned'} task
                        </span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleAdminReview('entry', 'approved')}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg"
                        >
                          Approve Task Entry
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminReview('entry', 'changes_requested')}
                          className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-100 rounded-lg"
                        >
                          Request Clarification
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminReview('entry', 'rejected')}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-lg"
                        >
                          Reject Entry
                        </button>
                      </div>
                    </div>
                  )}

                  {(currentActiveTask.status === 'Under Review' ||
                    currentActiveTask.completionReviewStatus === 'submitted' ||
                    currentActiveTask.completionReviewStatus === 'resubmitted') && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAdminReview('completion', 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Deliverable Completion
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdminReview('completion', 'changes_requested')}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 bg-white rounded-lg"
                      >
                        Request Deliverable Changes
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Employee Progress & Submission Form */}
              <form onSubmit={handleAddProgressUpdate} className="space-y-3 border-t border-slate-200 pt-4">
                <div className="text-xs font-semibold text-slate-900">Record Progress Update</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Work Status</label>
                    <select
                      value={taskStatusSelect}
                      onChange={(e) => setTaskStatusSelect(e.target.value as TaskStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Not Started">Not Started</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Waiting">Waiting</option>
                      <option value="Blocked">Blocked</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Progress ({progressPct}%)
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={progressPct}
                      onChange={(e) => setProgressPct(Number(e.target.value))}
                      className="w-full mt-2"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={completedWork}
                    onChange={(e) => setCompletedWork(e.target.value)}
                    placeholder="Completed work..."
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={pendingWork}
                    onChange={(e) => setPendingWork(e.target.value)}
                    placeholder="Pending work / next steps..."
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Save Progress Update
                  </button>
                  {!isAdmin &&
                    currentActiveTask.assignedEmployeeId === currentUser.id &&
                    currentActiveTask.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSubmitForReview}
                        className="px-3 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                      >
                        Submit Completed Work for Review
                      </button>
                    )}
                </div>
              </form>

              {/* Comments & Activity Audit History */}
              <div className="grid md:grid-cols-2 gap-6 border-t border-slate-200 pt-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Discussion ({currentActiveTask.comments.length})</span>
                  </div>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {currentActiveTask.comments.map((c) => (
                      <div key={c.id} className="p-2.5 bg-slate-50 rounded-lg text-xs">
                        <div className="font-medium text-slate-900">
                          {c.authorName} · <span className="text-slate-500 font-normal">{formatDateTime(c.createdAt)}</span>
                        </div>
                        <div className="text-slate-700 mt-0.5">{c.message}</div>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddComment} className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Write comment..."
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium bg-[#0B3B8C] text-white rounded-lg hover:bg-[#082B68]"
                    >
                      Send
                    </button>
                  </form>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <History className="w-3.5 h-3.5" />
                    <span>Audit Activity History</span>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {currentActiveTask.history.map((h) => (
                      <div key={h.id} className="text-xs border-b border-slate-100 pb-2">
                        <div className="font-medium text-slate-900">
                          {h.actorName} · <span className="font-mono text-[11px] text-slate-500">{formatDateTime(h.createdAt)}</span>
                        </div>
                        <div className="text-slate-600">{h.details}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
