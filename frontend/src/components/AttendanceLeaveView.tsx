'use client';

import { useState, type FormEvent } from 'react';
import {
  LogIn,
  LogOut,
  CalendarDays,
  Check,
  X,
  AlertCircle,
  Edit3,
  Upload,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatMinutes, readFileAsDataUrl } from '../lib/api';
import { Avatar } from './Avatar';
import type {
  AttendanceRecord,
  LeaveRequest,
  LeaveType,
  UserProfile,
} from '../shared/types';

interface AttendanceLeaveViewProps {
  mode: 'attendance' | 'leave';
  currentUser: UserProfile;
  employees: UserProfile[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  onRefresh: () => Promise<void>;
}

export function AttendanceLeaveView({
  mode,
  currentUser,
  employees,
  attendance,
  leaves,
  onRefresh,
}: AttendanceLeaveViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const today = new Date().toISOString().slice(0, 10);

  // Check-out modal
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [dailySummary, setDailySummary] = useState('');
  const [completedSummary, setCompletedSummary] = useState('');

  // Attendance correction modal (Admin)
  const [correctTarget, setCorrectTarget] = useState<AttendanceRecord | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceRecord['status']>('Checked Out');
  const [corrNote, setCorrNote] = useState('');

  // Leave form
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual Leave');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [leaveReason, setLeaveReason] = useState('');
  const [docData, setDocData] = useState('');
  const [docName, setDocName] = useState('');

  // Leave review modal
  const [reviewLeave, setReviewLeave] = useState<{ item: LeaveRequest; action: 'approve' | 'reject' } | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const openSession = attendance.find(
    (a) => a.userId === currentUser.id && a.status === 'Checked In',
  );
  const todaySession = attendance.find(
    (a) => a.userId === currentUser.id && a.date === today,
  );

  const myAttendance = attendance.filter((a) => a.userId === currentUser.id);
  const presentDays = myAttendance.filter((a) => a.status === 'Checked Out' || a.status === 'Checked In').length;
  const totalMinutes = myAttendance.reduce((s, a) => s + (a.durationMinutes || 0), 0);

  async function handleCheckIn() {
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/attendance/check-in', { method: 'POST' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckOutSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/attendance/check-out', {
        method: 'POST',
        body: JSON.stringify({
          dailyWorkSummary: dailySummary,
          completedTaskSummary: completedSummary,
        }),
      });
      setShowCheckoutModal(false);
      setDailySummary('');
      setCompletedSummary('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-out failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCorrectionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!correctTarget) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/attendance/${correctTarget.id}/correct`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: corrStatus,
          correctionNote: corrNote,
        }),
      });
      setCorrectTarget(null);
      setCorrNote('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correction failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiFetch('/api/leaves', {
        method: 'POST',
        body: JSON.stringify({
          leaveType,
          fromDate,
          toDate,
          reason: leaveReason,
          supportingDocData: docData || undefined,
          supportingDocName: docName || undefined,
        }),
      });
      setShowLeaveModal(false);
      setLeaveReason('');
      setDocData('');
      setDocName('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Leave application failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveDecision(e: FormEvent) {
    e.preventDefault();
    if (!reviewLeave) return;
    setBusy(true);
    try {
      await apiFetch(`/api/leaves/${reviewLeave.item.id}/${reviewLeave.action}`, {
        method: 'PATCH',
        body: JSON.stringify({ remarks: reviewRemarks }),
      });
      setReviewLeave(null);
      setReviewRemarks('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Leave review failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelLeave(id: string) {
    try {
      await apiFetch(`/api/leaves/${id}/cancel`, { method: 'PATCH' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel.');
    }
  }

  if (mode === 'attendance') {
    const displayedRecords = isAdmin ? attendance : myAttendance;
    const empById = new Map(employees.map((e) => [e.id, e]));

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              {isAdmin ? 'Attendance Monitoring' : 'My Attendance'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Verified check-in and check-out timestamps, working durations, and authorized corrections.
            </p>
          </div>

          {!isAdmin && (
            <div className="flex items-center gap-3">
              {!openSession && !todaySession && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckIn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  Check In Now
                </button>
              )}
              {openSession && (
                <button
                  type="button"
                  onClick={() => setShowCheckoutModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  <LogOut className="w-4 h-4" />
                  Check Out &amp; Log Summary
                </button>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">
              {isAdmin ? 'Checked In Today' : "Today's Status"}
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {isAdmin
                ? attendance.filter((a) => a.date === today && a.status === 'Checked In').length
                : todaySession?.status || 'Not Checked In'}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">
              {isAdmin ? 'Checked Out Today' : 'Present Days'}
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {isAdmin
                ? attendance.filter((a) => a.date === today && a.status === 'Checked Out').length
                : presentDays}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">
              {isAdmin ? 'Missing Checkouts Flagged' : 'Total Logged Hours'}
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {isAdmin
                ? attendance.filter((a) => a.status === 'Missing Checkout').length
                : formatMinutes(totalMinutes)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Approved Leave Days</div>
            <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {leaves
                .filter((l) => (isAdmin ? true : l.userId === currentUser.id) && l.status === 'Approved')
                .reduce((s, l) => s + l.daysCount, 0)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Attendance Log</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {displayedRecords.length} records
            </span>
          </div>
          {displayedRecords.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No attendance records recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    {isAdmin && <th className="py-3 px-4">Employee</th>}
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Check In</th>
                    <th className="py-3 px-4">Check Out</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Work Summary</th>
                    {isAdmin && <th className="py-3 px-4 text-right">Correction</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {displayedRecords.map((rec) => {
                    const emp = empById.get(rec.userId);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        {isAdmin && (
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar src={emp?.profilePhotoUrl} name={rec.employeeName} size="sm" />
                              <div>
                                <div className="font-medium text-slate-900">{rec.employeeName}</div>
                                <div className="font-mono text-[11px] text-slate-500">{rec.employeeId}</div>
                              </div>
                            </div>
                          </td>
                        )}
                        <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">{rec.date}</td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                          {formatDateTime(rec.checkInTime)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                          {rec.checkOutTime ? formatDateTime(rec.checkOutTime) : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-900 font-medium tabular-nums">
                          {formatMinutes(rec.durationMinutes)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-medium ${
                              rec.status === 'Checked In'
                                ? 'text-emerald-700'
                                : rec.status === 'Missing Checkout'
                                  ? 'text-red-700'
                                  : 'text-slate-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                          {rec.dailyWorkSummary || rec.correctionNote || '—'}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectTarget(rec);
                                setCorrStatus(rec.status);
                                setCorrNote('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-100"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Correct
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CHECKOUT MODAL */}
        {showCheckoutModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Complete Shift &amp; Check Out</h3>
                <button type="button" onClick={() => setShowCheckoutModal(false)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCheckOutSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Daily Work Summary
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={dailySummary}
                    onChange={(e) => setDailySummary(e.target.value)}
                    placeholder="Summarize work performed during today's session..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Completed Task Summary
                  </label>
                  <input
                    type="text"
                    value={completedSummary}
                    onChange={(e) => setCompletedSummary(e.target.value)}
                    placeholder="Key tasks or client follow-ups completed today"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCheckoutModal(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Confirm Check Out
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ATTENDANCE CORRECTION MODAL */}
        {correctTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  Authorized Attendance Correction
                </h3>
                <button type="button" onClick={() => setCorrectTarget(null)} className="text-slate-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCorrectionSubmit} className="space-y-4">
                <div className="text-xs text-slate-600">
                  Employee: <span className="font-medium text-slate-900">{correctTarget.employeeName}</span> · {correctTarget.date}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Corrected Status</label>
                  <select
                    value={corrStatus}
                    onChange={(e) => setCorrStatus(e.target.value as AttendanceRecord['status'])}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Checked Out">Checked Out</option>
                    <option value="Checked In">Checked In</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Audit Reason <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={corrNote}
                    onChange={(e) => setCorrNote(e.target.value)}
                    placeholder="Reason for attendance adjustment..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCorrectTarget(null)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                  >
                    Save &amp; Log Audit
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // LEAVE MANAGEMENT VIEW
  const visibleLeaves = isAdmin ? leaves : leaves.filter((l) => l.userId === currentUser.id);
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Leave Management</h1>
          <p className="text-sm text-slate-600 mt-1">
            Apply for Casual, Sick, Emergency, or Personal leave with approval workflow and remarks.
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowLeaveModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            <CalendarDays className="w-4 h-4" />
            Apply for Leave
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {visibleLeaves.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No leave applications recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  {isAdmin && <th className="py-3 px-4">Employee</th>}
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Dates</th>
                  <th className="py-3 px-4">Days</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleLeaves.map((lv) => (
                  <tr key={lv.id} className="hover:bg-slate-50">
                    {isAdmin && (
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{lv.employeeName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{lv.employeeId}</div>
                      </td>
                    )}
                    <td className="py-3 px-4 font-medium text-slate-900">{lv.leaveType}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {lv.fromDate} → {lv.toDate}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-900 tabular-nums">{lv.daysCount}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs">
                      <div className="truncate">{lv.reason}</div>
                      {lv.reviewRemarks && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Remark: {lv.reviewRemarks}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
                          lv.status === 'Approved'
                            ? 'text-emerald-700'
                            : lv.status === 'Rejected'
                              ? 'text-red-700'
                              : lv.status === 'Pending'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                        }`}
                      >
                        {lv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isAdmin && lv.status === 'Pending' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReviewLeave({ item: lv, action: 'approve' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200 rounded-md hover:bg-emerald-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewLeave({ item: lv, action: 'reject' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                      {!isAdmin && lv.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => handleCancelLeave(lv.id)}
                          className="text-xs font-medium text-slate-600 hover:text-red-700 underline"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* APPLY LEAVE MODAL */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Apply for Leave</h3>
              <button type="button" onClick={() => setShowLeaveModal(false)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleLeaveSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Leave Type</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Emergency Leave">Emergency Leave</option>
                  <option value="Personal Leave">Personal Leave</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">From Date</label>
                  <input
                    type="date"
                    required
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">To Date</label>
                  <input
                    type="date"
                    required
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Leave Reason</label>
                <textarea
                  rows={3}
                  required
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Provide reason for leave..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supporting Document (optional)
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{docName || 'Attach Medical / Supporting File'}</span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const data = await readFileAsDataUrl(f);
                      setDocData(data);
                      setDocName(f.name);
                    }}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPROVE / REJECT LEAVE MODAL */}
      {reviewLeave && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              {reviewLeave.action === 'approve' ? 'Approve' : 'Reject'} Leave · {reviewLeave.item.employeeName}
            </h3>
            <form onSubmit={handleLeaveDecision} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Remarks</label>
                <textarea
                  rows={2}
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder="Optional remarks for employee..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewLeave(null)}
                  className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={`px-4 py-2 text-xs font-medium text-white rounded-lg ${
                    reviewLeave.action === 'approve' ? 'bg-emerald-700' : 'bg-red-700'
                  }`}
                >
                  Confirm {reviewLeave.action === 'approve' ? 'Approval' : 'Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
