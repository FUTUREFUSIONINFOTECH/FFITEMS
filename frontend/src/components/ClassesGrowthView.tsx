'use client';

import { useState, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Plus,
  TrendingUp,
  X,
  AlertCircle,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import { Avatar } from './Avatar';
import type {
  DailyWorkReport,
  DepartmentId,
  DeveloperImprovementRecord,
  ImprovementGoalStatus,
  ProjectRecord,
  TaskRecord,
  TrainingClassRecord,
  TrainingClassStatus,
  UserProfile,
} from '../shared/types';

interface ClassesGrowthViewProps {
  currentUser: UserProfile;
  employees: UserProfile[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  dailyReports: DailyWorkReport[];
  trainingClasses: TrainingClassRecord[];
  improvementGoals: DeveloperImprovementRecord[];
  onRefresh: () => Promise<void>;
}

export function ClassesGrowthView({
  currentUser,
  employees,
  projects,
  tasks,
  dailyReports,
  trainingClasses,
  improvementGoals,
  onRefresh,
}: ClassesGrowthViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const today = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<'classes' | 'growth'>('classes');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Schedule Class Modal (Admin)
  const [showClassModal, setShowClassModal] = useState(false);
  const [clsTitle, setClsTitle] = useState('');
  const [clsTopic, setClsTopic] = useState('');
  const [clsInstructor, setClsInstructor] = useState(currentUser.name);
  const [clsMode, setClsMode] = useState<'Online' | 'In-Person' | 'Workshop'>('Online');
  const [clsDate, setClsDate] = useState(today);
  const [clsStart, setClsStart] = useState('16:00');
  const [clsEnd, setClsEnd] = useState('17:30');
  const [clsRoom, setClsRoom] = useState('Engineering Review Room · Google Meet');
  const [clsTargetDept, setClsTargetDept] = useState<'ALL' | DepartmentId>('TECHNICAL');
  const [clsDesc, setClsDesc] = useState('');

  // Attend Class / Takeaways Modal (Employee or Admin inspecting roster)
  const [attendTarget, setAttendTarget] = useState<TrainingClassRecord | null>(null);
  const [takeaways, setTakeaways] = useState('');
  const [rosterTarget, setRosterTarget] = useState<TrainingClassRecord | null>(null);

  // Assign Improvement Goal Modal (Admin)
  const staffEmployees = employees.filter((e) => e.role !== 'super_admin' && e.status === 'Active');
  const techEmployees = staffEmployees.filter((e) => e.department === 'TECHNICAL');
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalEmpId, setGoalEmpId] = useState(techEmployees[0]?.id || staffEmployees[0]?.id || '');
  const [goalSkill, setGoalSkill] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('Developing');
  const [goalTarget, setGoalTarget] = useState('Production Ready');
  const [goalPlan, setGoalPlan] = useState('');
  const [goalFeedback, setGoalFeedback] = useState('');

  // Log Progress / Review Modal
  const [activeGoal, setActiveGoal] = useState<DeveloperImprovementRecord | null>(null);
  const [goalUpdateNote, setGoalUpdateNote] = useState('');
  const [goalPct, setGoalPct] = useState(50);
  const [goalStatus, setGoalStatus] = useState<ImprovementGoalStatus>('Practicing');
  const [adminReviewFeedback, setAdminReviewFeedback] = useState('');

  async function handleCreateClass(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/training-classes', {
        method: 'POST',
        body: JSON.stringify({
          title: clsTitle,
          topic: clsTopic,
          instructorName: clsInstructor,
          mode: clsMode,
          date: clsDate,
          startTime: clsStart,
          endTime: clsEnd,
          meetingLinkOrRoom: clsRoom,
          targetDepartment: clsTargetDept,
          description: clsDesc,
        }),
      });
      setShowClassModal(false);
      setClsTitle('');
      setClsTopic('');
      setClsDesc('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule class.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAttendSubmit(e: FormEvent) {
    e.preventDefault();
    if (!attendTarget) return;
    setError('');
    setBusy(true);
    try {
      await apiFetch(`/api/training-classes/${attendTarget.id}/attend`, {
        method: 'POST',
        body: JSON.stringify({ status: 'Attended', takeaways }),
      });
      setAttendTarget(null);
      setTakeaways('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record attendance.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGoal(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/improvement-goals', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: goalEmpId || techEmployees[0]?.id || staffEmployees[0]?.id,
          skillArea: goalSkill,
          currentLevel: goalCurrent,
          targetLevel: goalTarget,
          actionPlan: goalPlan,
          mentorFeedback: goalFeedback,
        }),
      });
      setShowGoalModal(false);
      setGoalSkill('');
      setGoalPlan('');
      setGoalFeedback('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign improvement goal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoalProgressSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeGoal) return;
    setError('');
    setBusy(true);
    try {
      if (isAdmin && adminReviewFeedback.trim()) {
        await apiFetch(`/api/improvement-goals/${activeGoal.id}/review`, {
          method: 'PATCH',
          body: JSON.stringify({
            mentorFeedback: adminReviewFeedback,
            status: goalStatus,
          }),
        });
      } else {
        await apiFetch(`/api/improvement-goals/${activeGoal.id}/progress`, {
          method: 'POST',
          body: JSON.stringify({
            note: goalUpdateNote,
            progressPercentage: goalPct,
            status: goalStatus,
          }),
        });
      }
      setActiveGoal(null);
      setGoalUpdateNote('');
      setAdminReviewFeedback('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update improvement goal.');
    } finally {
      setBusy(false);
    }
  }

  // Live metrics per employee for Developer Work & Improvement matrix
  const myAttendedCount = trainingClasses.filter((c) =>
    c.attendees.some((a) => a.userId === currentUser.id && a.status === 'Attended'),
  ).length;
  const myTasks = tasks.filter((t) => t.assignedEmployeeId === currentUser.id);
  const myCompletedTasks = myTasks.filter((t) => t.status === 'Completed').length;
  const myAvgProgress =
    myTasks.length > 0
      ? Math.round(myTasks.reduce((s, t) => s + t.progressPercentage, 0) / myTasks.length)
      : 0;
  const myLoggedHours = dailyReports
    .filter((r) => r.employeeId === currentUser.id)
    .reduce((s, r) => s + r.actualHours, 0);

  const rosterViewClass = rosterTarget
    ? trainingClasses.find((c) => c.id === rosterTarget.id) || rosterTarget
    : null;
  const currentActiveGoal = activeGoal
    ? improvementGoals.find((g) => g.id === activeGoal.id) || activeGoal
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {isAdmin ? 'Developer Growth & Training Classes' : 'Classes & Skill Improvement'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isAdmin
              ? 'Schedule technical classes, monitor session attendance, and guide developer work & skill improvement.'
              : 'Attend scheduled classes, record session takeaways, track work performance, and build technical skills.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('classes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'classes' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Classes &amp; Attendance ({trainingClasses.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('growth')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'growth' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Work &amp; Skill Improvement ({improvementGoals.length})
            </button>
          </div>

          {isAdmin && tab === 'classes' && (
            <button
              type="button"
              onClick={() => setShowClassModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Schedule Class
            </button>
          )}

          {isAdmin && tab === 'growth' && (
            <button
              type="button"
              onClick={() => {
                setGoalEmpId(techEmployees[0]?.id || staffEmployees[0]?.id || '');
                setShowGoalModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Assign Improvement Goal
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

      {/* Developer Summary KPI Strip */}
      {!isAdmin && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Classes Attended</div>
            <div className="mt-1 text-2xl font-semibold text-[#0B3B8C] font-mono tabular-nums">
              {myAttendedCount} / {trainingClasses.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Tasks Completed</div>
            <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {myCompletedTasks} / {myTasks.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Average Task Progress</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {myAvgProgress}%
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Work Hours Logged</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {myLoggedHours}h
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CLASSES & ATTENDANCE */}
      {tab === 'classes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {trainingClasses.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No training classes scheduled yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {trainingClasses.map((cls) => {
                const myEntry = cls.attendees.find((a) => a.userId === currentUser.id);
                const attendedCount = cls.attendees.filter((a) => a.status === 'Attended').length;
                return (
                  <div
                    key={cls.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span>{cls.classCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {cls.date} · {cls.startTime}–{cls.endTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{cls.mode}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {cls.targetDepartment === 'ALL'
                            ? 'All Staff'
                            : cls.targetDepartment === 'TECHNICAL'
                              ? 'Technical / Developers'
                              : 'Sales & Marketing'}
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-900">{cls.title}</h2>
                      <p className="text-xs text-slate-600">{cls.description || cls.topic}</p>
                      <div className="text-xs text-slate-500">
                        Instructor: <span className="font-medium text-slate-700">{cls.instructorName}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        Venue / Link: <span className="text-slate-700">{cls.meetingLinkOrRoom}</span>
                      </div>
                      {myEntry?.takeaways && (
                        <div className="text-xs text-slate-700 bg-blue-50/60 border border-blue-100 rounded-lg px-3 py-2 mt-2">
                          <span className="font-medium text-[#0B3B8C]">My Key Takeaways:</span> {myEntry.takeaways}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-right text-xs">
                        <div
                          className={`font-medium ${
                            cls.status === 'Completed'
                              ? 'text-emerald-700'
                              : cls.status === 'Cancelled'
                                ? 'text-red-700'
                                : 'text-[#0B3B8C]'
                          }`}
                        >
                          {cls.status}
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {attendedCount} attended
                        </div>
                      </div>

                      {isAdmin ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={cls.status}
                            onChange={async (e) => {
                              await apiFetch(`/api/training-classes/${cls.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: e.target.value as TrainingClassStatus }),
                              });
                              await onRefresh();
                            }}
                            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="Scheduled">Scheduled</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setRosterTarget(cls)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                          >
                            Attendance Roster ({cls.attendees.length})
                          </button>
                        </div>
                      ) : myEntry?.status === 'Attended' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAttendTarget(cls);
                            setTakeaways(myEntry.takeaways || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Attended · Edit Notes
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAttendTarget(cls);
                            setTakeaways('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Attend Class &amp; Log Notes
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

      {/* TAB 2: DEVELOPER WORK & SKILL IMPROVEMENT */}
      {tab === 'growth' && (
        <div className="space-y-6">
          {isAdmin && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Developer Work &amp; Improvement Overview
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live project delivery, task completion, hours logged, and class participation per team member.
                  </p>
                </div>
              </div>
              {staffEmployees.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No employees registered yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4">Developer / Staff</th>
                        <th className="py-3 px-4 text-right">Projects</th>
                        <th className="py-3 px-4 text-right">Tasks (Done / Total)</th>
                        <th className="py-3 px-4 text-right">Avg Progress</th>
                        <th className="py-3 px-4 text-right">Hours Logged</th>
                        <th className="py-3 px-4 text-right">Classes Attended</th>
                        <th className="py-3 px-4 text-right">Growth Plan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {staffEmployees.map((emp) => {
                        const empProjects = projects.filter(
                          (p) =>
                            p.assignedEmployeeIds.includes(emp.id) ||
                            tasks.some((t) => t.projectId === p.id && t.assignedEmployeeId === emp.id),
                        ).length;
                        const empTasks = tasks.filter((t) => t.assignedEmployeeId === emp.id);
                        const empDone = empTasks.filter((t) => t.status === 'Completed').length;
                        const empAvg =
                          empTasks.length > 0
                            ? Math.round(empTasks.reduce((s, t) => s + t.progressPercentage, 0) / empTasks.length)
                            : 0;
                        const empHours = dailyReports
                          .filter((r) => r.employeeId === emp.id)
                          .reduce((s, r) => s + r.actualHours, 0);
                        const empClasses = trainingClasses.filter((c) =>
                          c.attendees.some((a) => a.userId === emp.id && a.status === 'Attended'),
                        ).length;

                        return (
                          <tr key={emp.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <Avatar src={emp.profilePhotoUrl} name={emp.name} size="sm" />
                                <div>
                                  <div className="font-medium text-slate-900">{emp.name}</div>
                                  <div className="text-[11px] text-slate-500 font-mono">
                                    {emp.employeeId} · {emp.designation}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{empProjects}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {empDone} / {empTasks.length}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                              {empAvg}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">{empHours}h</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0B3B8C] font-medium">
                              {empClasses}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setGoalEmpId(emp.id);
                                  setShowGoalModal(true);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-[#0B3B8C] border border-blue-200 bg-blue-50/50 rounded-md hover:bg-blue-100 whitespace-nowrap"
                              >
                                + Add Goal
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Skill Improvement Goals List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAdmin ? 'Assigned Skill & Work Improvement Plans' : 'My Skill & Work Improvement Plan'}
                </h2>
                <p className="text-xs text-slate-500">
                  Track mentor feedback, practice milestones, and measurable growth over time.
                </p>
              </div>
            </div>

            {improvementGoals.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {isAdmin
                  ? 'No improvement goals assigned yet. Click "Assign Improvement Goal" to create a growth focus for a developer.'
                  : 'No skill improvement goals assigned yet. Check back after your Super Admin reviews your deliverables.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {improvementGoals.map((goal) => (
                  <div
                    key={goal.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        {goal.goalCode} · {goal.employeeName} ({goal.designation}) · {goal.currentLevel} → {goal.targetLevel}
                      </div>
                      <div className="text-base font-semibold text-slate-900">{goal.skillArea}</div>
                      {goal.actionPlan && (
                        <p className="text-xs text-slate-700">
                          <span className="font-medium text-slate-900">Action Plan:</span> {goal.actionPlan}
                        </p>
                      )}
                      {goal.mentorFeedback && (
                        <p className="text-xs text-slate-600">
                          <span className="font-medium text-[#0B3B8C]">Mentor Feedback:</span> {goal.mentorFeedback}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="w-36">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">{goal.status}</span>
                          <span className="font-mono tabular-nums text-slate-900">{goal.progressPercentage}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0B3B8C] transition-all"
                            style={{ width: `${goal.progressPercentage}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveGoal(goal);
                          setGoalPct(goal.progressPercentage);
                          setGoalStatus(goal.status);
                          setGoalUpdateNote('');
                          setAdminReviewFeedback(goal.mentorFeedback);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap"
                      >
                        {isAdmin ? 'Review / Update' : 'Log Practice & Progress'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SCHEDULE CLASS MODAL (Admin) */}
      {showClassModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Schedule Training Class / Session</h3>
              <button type="button" onClick={() => setShowClassModal(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateClass} className="space-y-3">
              <input
                type="text"
                required
                value={clsTitle}
                onChange={(e) => setClsTitle(e.target.value)}
                placeholder="Class Title (e.g. REST API Optimization & Security)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={clsTopic}
                onChange={(e) => setClsTopic(e.target.value)}
                placeholder="Key Topics / Tech Stack"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={clsInstructor}
                  onChange={(e) => setClsInstructor(e.target.value)}
                  placeholder="Instructor / Lead Name"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={clsTargetDept}
                  onChange={(e) => setClsTargetDept(e.target.value as 'ALL' | DepartmentId)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="TECHNICAL">Technical / Developers</option>
                  <option value="SALES_MARKETING">Sales &amp; Marketing</option>
                  <option value="ALL">All Employees</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="date"
                  value={clsDate}
                  onChange={(e) => setClsDate(e.target.value)}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="time"
                  value={clsStart}
                  onChange={(e) => setClsStart(e.target.value)}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="time"
                  value={clsEnd}
                  onChange={(e) => setClsEnd(e.target.value)}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={clsMode}
                  onChange={(e) => setClsMode(e.target.value as 'Online' | 'In-Person' | 'Workshop')}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Online">Online</option>
                  <option value="In-Person">In-Person</option>
                  <option value="Workshop">Workshop</option>
                </select>
                <input
                  type="text"
                  value={clsRoom}
                  onChange={(e) => setClsRoom(e.target.value)}
                  placeholder="Meeting link or room"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <textarea
                rows={2}
                value={clsDesc}
                onChange={(e) => setClsDesc(e.target.value)}
                placeholder="Session objectives & preparation notes..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClassModal(false)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Schedule Class
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ATTEND CLASS & LOG TAKEAWAYS MODAL (Employee) */}
      {attendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Attend Class · {attendTarget.classCode}
              </h3>
              <button type="button" onClick={() => setAttendTarget(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600">
              <div className="font-semibold text-slate-900 text-sm">{attendTarget.title}</div>
              <div className="mt-0.5">
                {attendTarget.date} · {attendTarget.startTime}–{attendTarget.endTime} · {attendTarget.instructorName}
              </div>
            </div>
            <form onSubmit={handleAttendSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key Takeaways / Practice Notes
                </label>
                <textarea
                  rows={3}
                  required
                  value={takeaways}
                  onChange={(e) => setTakeaways(e.target.value)}
                  placeholder="Summarize what you learned and how you will apply it to your project tasks..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAttendTarget(null)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Confirm Attendance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN ATTENDANCE ROSTER MODAL */}
      {rosterViewClass && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Class Attendance · {rosterViewClass.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {rosterViewClass.date} · {rosterViewClass.startTime}–{rosterViewClass.endTime}
                </p>
              </div>
              <button type="button" onClick={() => setRosterTarget(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
              {staffEmployees
                .filter(
                  (e) =>
                    rosterViewClass.targetDepartment === 'ALL' ||
                    rosterViewClass.targetDepartment === e.department,
                )
                .map((emp) => {
                  const att = rosterViewClass.attendees.find((a) => a.userId === emp.id);
                  const status = att?.status || 'Registered';
                  return (
                    <div key={emp.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-medium text-slate-900">
                          {emp.name} ({emp.employeeId})
                        </div>
                        <div className="text-slate-500">{emp.designation}</div>
                        {att?.takeaways && (
                          <div className="text-slate-700 mt-1">Takeaways: {att.takeaways}</div>
                        )}
                      </div>
                      <select
                        value={status}
                        onChange={async (e) => {
                          await apiFetch(`/api/training-classes/${rosterViewClass.id}/attend`, {
                            method: 'POST',
                            body: JSON.stringify({ userId: emp.id, status: e.target.value }),
                          });
                          await onRefresh();
                        }}
                        className="px-2.5 py-1 border border-slate-300 rounded-md bg-white"
                      >
                        <option value="Registered">Registered</option>
                        <option value="Attended">Attended</option>
                        <option value="Missed">Missed</option>
                      </select>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN IMPROVEMENT GOAL MODAL (Admin) */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Assign Developer Improvement Goal</h3>
              <button type="button" onClick={() => setShowGoalModal(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateGoal} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employee / Developer</label>
                <select
                  required
                  value={goalEmpId}
                  onChange={(e) => setGoalEmpId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {staffEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.employeeId} · {emp.designation})
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                value={goalSkill}
                onChange={(e) => setGoalSkill(e.target.value)}
                placeholder="Skill / Work Area (e.g. TypeScript API Integration & State Handling)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder="Current Level"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Target Level"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <textarea
                rows={2}
                required
                value={goalPlan}
                onChange={(e) => setGoalPlan(e.target.value)}
                placeholder="Action Plan (e.g. Complete Module 2 refactoring and write clean error states)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={goalFeedback}
                onChange={(e) => setGoalFeedback(e.target.value)}
                placeholder="Initial Mentor Feedback (optional)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGoalModal(false)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Assign Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PROGRESS & MENTOR REVIEW MODAL */}
      {currentActiveGoal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {currentActiveGoal.goalCode} · {currentActiveGoal.employeeName}
                </div>
                <h3 className="text-base font-semibold text-slate-900">{currentActiveGoal.skillArea}</h3>
              </div>
              <button type="button" onClick={() => setActiveGoal(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            {currentActiveGoal.updates.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 max-h-40 overflow-y-auto">
                <div className="text-xs font-semibold text-slate-800">Improvement Log</div>
                {currentActiveGoal.updates.map((u) => (
                  <div key={u.id} className="text-xs border-b border-slate-200/70 pb-1.5 last:border-0">
                    <div className="font-medium text-slate-900">
                      {u.authorName} · {u.progressPercentage}% ·{' '}
                      <span className="text-slate-500 font-normal">{formatDateTime(u.createdAt)}</span>
                    </div>
                    <div className="text-slate-700">{u.note}</div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleGoalProgressSubmit} className="space-y-3">
              {isAdmin ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                    <select
                      value={goalStatus}
                      onChange={(e) => setGoalStatus(e.target.value as ImprovementGoalStatus)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Assigned">Assigned</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Practicing">Practicing</option>
                      <option value="Improved">Improved</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Mentor Feedback</label>
                    <textarea
                      rows={3}
                      value={adminReviewFeedback}
                      onChange={(e) => setAdminReviewFeedback(e.target.value)}
                      placeholder="Review progress and add guidance for next steps..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Stage</label>
                      <select
                        value={goalStatus}
                        onChange={(e) => setGoalStatus(e.target.value as ImprovementGoalStatus)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="In Progress">In Progress</option>
                        <option value="Practicing">Practicing</option>
                        <option value="Improved">Improved</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Self-Progress ({goalPct}%)
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={goalPct}
                        onChange={(e) => setGoalPct(Number(e.target.value))}
                        className="w-full mt-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Practice / Improvement Note
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={goalUpdateNote}
                      onChange={(e) => setGoalUpdateNote(e.target.value)}
                      placeholder="Describe what you practiced, refactored, or improved..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveGoal(null)}
                  className="px-4 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Save Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
