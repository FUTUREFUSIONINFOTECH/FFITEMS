'use client';

import { useState, type FormEvent } from 'react';
import { Download, Bell, Check, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch, formatCurrency, formatDateTime } from '../lib/api';
import { Avatar } from './Avatar';
import { PhotoUploadField } from './PhotoUploadField';
import type {
  AttendanceRecord,
  AuditLogRecord,
  CompanySettings,
  DepartmentId,
  LeadRecord,
  NotificationRecord,
  PaymentRecord,
  ProjectRecord,
  TaskRecord,
  UserProfile,
} from '../shared/types';

interface ReportsSettingsViewProps {
  mode: 'reports' | 'settings' | 'notifications' | 'profile';
  currentUser: UserProfile;
  employees: UserProfile[];
  attendance: AttendanceRecord[];
  leads: LeadRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  payments: PaymentRecord[];
  notifications: NotificationRecord[];
  auditLogs: AuditLogRecord[];
  settings: CompanySettings;
  onRefresh: () => Promise<void>;
  onUserUpdated: (user: UserProfile) => void;
}

export function ReportsSettingsView({
  mode,
  currentUser,
  employees,
  attendance,
  leads,
  projects,
  tasks,
  payments,
  notifications,
  auditLogs,
  settings,
  onRefresh,
  onUserUpdated,
}: ReportsSettingsViewProps) {
  const isAdmin = currentUser.role === 'super_admin';

  // Settings Form State
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [companyEmail, setCompanyEmail] = useState(settings.companyEmail);
  const [empPrefix, setEmpPrefix] = useState(settings.employeeIdPrefix);
  const [currency, setCurrency] = useState(settings.currencySymbol);
  const [workStart, setWorkStart] = useState(settings.workingHoursStart);
  const [workEnd, setWorkEnd] = useState(settings.workingHoursEnd);
  const [maxFileMb, setMaxFileMb] = useState(String(settings.maxFileSizeMb));
  const [designations, setDesignations] = useState(settings.designations);
  const [newDesigDept, setNewDesigDept] = useState<DepartmentId>('TECHNICAL');
  const [newDesigName, setNewDesigName] = useState('');

  // Profile Self-Service State
  const [profMobile, setProfMobile] = useState(currentUser.mobile);
  const [profPhoto, setProfPhoto] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          companyName,
          companyEmail,
          employeeIdPrefix: empPrefix,
          currencySymbol: currency,
          workingHoursStart: workStart,
          workingHoursEnd: workEnd,
          maxFileSizeMb: Number(maxFileMb),
          designations,
        }),
      });
      setMessage('Company settings and department designations updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const res = await apiFetch<{ employee: UserProfile }>(`/api/employees/${currentUser.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          mobile: profMobile,
          profilePhotoData: profPhoto || undefined,
        }),
      });
      setProfPhoto('');
      onUserUpdated(res.employee);
      setMessage('Your profile and photo have been updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currPass, newPassword: newPass }),
      });
      setCurrPass('');
      setNewPass('');
      setMessage('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'notifications') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Notifications</h1>
            <p className="text-sm text-slate-600 mt-1">
              Task assignments, self-entry alerts, leave approvals, and payment verification notices.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/api/notifications/read-all', { method: 'POST' });
              await onRefresh();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Check className="w-3.5 h-3.5" />
            Mark All Read
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-slate-50'}`}
              >
                <div className="flex items-start gap-3">
                  <Bell className={`w-4 h-4 mt-0.5 ${n.isRead ? 'text-slate-400' : 'text-slate-900'}`} />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{n.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      {formatDateTime(n.createdAt)}
                    </div>
                  </div>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                      await onRefresh();
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (mode === 'profile') {
    return (
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">My Profile</h1>
          <p className="text-sm text-slate-600 mt-1">
            View official employment details, update your profile photo, or rotate your password.
          </p>
        </div>

        {message && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar src={currentUser.profilePhotoUrl} name={currentUser.name} size="xl" />
          <div className="space-y-1">
            <div className="text-xl font-semibold text-slate-900">{currentUser.name}</div>
            <div className="text-xs font-mono text-slate-600">
              {currentUser.employeeId} · {currentUser.email}
            </div>
            <div className="text-xs text-slate-600">
              {currentUser.department === 'SALES_MARKETING'
                ? 'Sales & Marketing'
                : currentUser.department === 'TECHNICAL'
                  ? 'Technical'
                  : 'Management'}{' '}
              · {currentUser.designation} · Joined {currentUser.joiningDate}
            </div>
          </div>
        </div>

        <form onSubmit={handleUpdateProfile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Update Photo &amp; Contact</h2>
          <PhotoUploadField
            value={profPhoto}
            existingUrl={currentUser.profilePhotoUrl}
            onChange={(d) => setProfPhoto(d)}
            required={false}
            label="Profile Picture"
          />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
            <input
              type="tel"
              required
              value={profMobile}
              onChange={(e) => setProfMobile(e.target.value)}
              className="w-full max-w-sm px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
          >
            Save Profile Changes
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <input
              type="password"
              required
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder="Current Password"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New Password (min 6 chars)"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
          >
            Update Password
          </button>
        </form>
      </div>
    );
  }

  if (mode === 'settings') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            System Settings &amp; Department Designations
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure company metadata, employee ID prefix, working hours, and designations under the two fixed departments.
          </p>
        </div>

        {message && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            {message}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Email</label>
              <input
                type="email"
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Employee ID Prefix</label>
              <input
                type="text"
                value={empPrefix}
                onChange={(e) => setEmpPrefix(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency Symbol</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Working Hours Start / End</label>
              <div className="flex gap-2">
                <input
                  type="time"
                  value={workStart}
                  onChange={(e) => setWorkStart(e.target.value)}
                  className="flex-1 px-2 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="time"
                  value={workEnd}
                  onChange={(e) => setWorkEnd(e.target.value)}
                  className="flex-1 px-2 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Max File Upload (MB)</label>
              <input
                type="number"
                min="1"
                max="25"
                value={maxFileMb}
                onChange={(e) => setMaxFileMb(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div className="text-sm font-semibold text-slate-900">
              Department Designations (Two Fixed Departments: Sales &amp; Marketing, Technical)
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={newDesigDept}
                onChange={(e) => setNewDesigDept(e.target.value as DepartmentId)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="SALES_MARKETING">Sales &amp; Marketing</option>
                <option value="TECHNICAL">Technical</option>
              </select>
              <input
                type="text"
                value={newDesigName}
                onChange={(e) => setNewDesigName(e.target.value)}
                placeholder="Add new designation (e.g. QA Engineer, Business Analyst)"
                className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newDesigName.trim()) return;
                  setDesignations((prev) => [
                    ...prev,
                    { id: `desig-${Date.now()}`, department: newDesigDept, name: newDesigName.trim() },
                  ]);
                  setNewDesigName('');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-slate-100 text-slate-900 rounded-lg hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Designation
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              {(['SALES_MARKETING', 'TECHNICAL'] as const).map((dept) => (
                <div key={dept} className="p-4 border border-slate-200 rounded-xl space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    {dept === 'SALES_MARKETING' ? 'Department 1: Sales & Marketing' : 'Department 2: Technical'}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {designations
                      .filter((d) => d.department === dept)
                      .map((d) => (
                        <div key={d.id} className="py-1.5 flex items-center justify-between text-xs text-slate-700">
                          <span>{d.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDesignations((prev) => prev.filter((x) => x.id !== d.id))
                            }
                            className="text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
            >
              Save System Settings
            </button>
          </div>
        </form>

        {isAdmin && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
              System Audit Logs
            </div>
            <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto text-xs">
              {auditLogs.slice(0, 40).map((log) => (
                <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-medium text-slate-900">{log.actorName}</span> ·{' '}
                    <span className="font-mono text-[11px] text-slate-500">{log.action}</span> —{' '}
                    <span className="text-slate-700">{log.details}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // REPORTS & ANALYTICS VIEW
  const adminAssignedCount = tasks.filter(
    (t) => t.originalSource === 'admin_assigned' || t.originalSource === 'team_leader_assigned',
  ).length;
  const selfCreatedCount = tasks.filter((t) => t.originalSource === 'employee_created').length;
  const completedTasksCount = tasks.filter((t) => t.status === 'Completed').length;
  const verifiedTotal = payments
    .filter((p) => p.status === 'Verified')
    .reduce((s, p) => s + p.amount, 0);
  const confirmedTotal = projects.reduce((s, p) => s + p.confirmedAmount, 0);
  const wonLeads = leads.filter((l) => l.status === 'Project Confirmed').length;
  const conversionPct = leads.length > 0 ? Math.round((wonLeads / leads.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time company performance across Employees, Sales &amp; Marketing, Technical Delivery, and Financials.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              exportCsv(
                'ems-tasks-report.csv',
                ['Task ID', 'Title', 'Source', 'Project', 'Module', 'Owner', 'Progress %', 'Status', 'Deadline'],
                tasks.map((t) => [
                  t.taskId,
                  t.title,
                  t.originalSource,
                  t.projectName,
                  t.moduleName,
                  t.assignedEmployeeName,
                  t.progressPercentage,
                  t.status,
                  t.deadline,
                ]),
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Tasks CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportCsv(
                'ems-financial-report.csv',
                ['Payment ID', 'Project', 'Client', 'Date', 'Mode', 'Amount', 'Status'],
                payments.map((p) => [
                  p.paymentId,
                  p.projectName,
                  p.clientName,
                  p.paymentDate,
                  p.paymentMode,
                  p.amount,
                  p.status,
                ]),
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B3B8C] text-white rounded-lg hover:bg-[#082B68]"
          >
            <Download className="w-3.5 h-3.5" />
            Export Financials CSV
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Sales Conversion Rate</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {conversionPct}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {wonLeads} confirmed of {leads.length} leads
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Task Source Split</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {adminAssignedCount} / {selfCreatedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Assigned (Leader/Admin) vs Self-Entry</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Approved Completed Tasks</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {completedTasksCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Out of {tasks.length} total tasks</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Revenue Collected</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatCurrency(verifiedTotal, settings.currencySymbol)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Of {formatCurrency(confirmedTotal, settings.currencySymbol)} confirmed
          </div>
        </div>
      </div>

      {/* Employee Contribution Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
          Employee Activity &amp; Contribution Summary
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-right">Attendance Days</th>
                <th className="py-3 px-4 text-right">Tasks Assigned / Self</th>
                <th className="py-3 px-4 text-right">Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {employees
                .filter((e) => e.role !== 'super_admin')
                .map((emp) => {
                  const empTasks = tasks.filter((t) => t.assignedEmployeeId === emp.id);
                  const adminT = empTasks.filter(
                    (t) => t.originalSource === 'admin_assigned' || t.originalSource === 'team_leader_assigned',
                  ).length;
                  const selfT = empTasks.filter((t) => t.originalSource === 'employee_created').length;
                  const doneT = empTasks.filter((t) => t.status === 'Completed').length;
                  const attDays = attendance.filter((a) => a.userId === emp.id).length;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={emp.profilePhotoUrl} name={emp.name} size="sm" />
                          <div>
                            <div className="font-medium text-slate-900">{emp.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{emp.employeeId}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {emp.department === 'SALES_MARKETING' ? 'Sales & Marketing' : 'Technical'} · {emp.designation}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{attDays}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {adminT} / {selfT}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                        {doneT}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
