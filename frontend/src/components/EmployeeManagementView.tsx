'use client';

import { useState, type FormEvent } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  KeyRound,
  UserCheck,
  UserX,
  X,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import { Avatar } from './Avatar';
import { PhotoUploadField } from './PhotoUploadField';
import type {
  CompanySettings,
  DepartmentId,
  EmployeeLevel,
  LeadTrack,
  LoginHistoryRecord,
  UserProfile,
} from '../shared/types';

function inferHierarchy(
  dept: DepartmentId,
  designation: string,
): { employeeLevel: EmployeeLevel; leadTrack: LeadTrack } {
  const lower = designation.toLowerCase();
  if (dept === 'SALES_MARKETING') {
    return { employeeLevel: 'staff', leadTrack: 'GENERAL' };
  }
  const track: LeadTrack = lower.includes('frontend')
    ? 'FRONTEND'
    : lower.includes('backend')
      ? 'BACKEND'
      : lower.includes('full')
        ? 'FULLSTACK'
        : 'GENERAL';
  if (lower.includes('team leader') || lower.includes('team lead')) {
    return { employeeLevel: 'team_leader', leadTrack: track };
  }
  return { employeeLevel: 'developer', leadTrack: track };
}

function formatTrackLabel(track?: LeadTrack) {
  if (track === 'FRONTEND') return 'Frontend';
  if (track === 'BACKEND') return 'Backend';
  if (track === 'FULLSTACK') return 'Full Stack';
  return 'General';
}

interface EmployeeManagementViewProps {
  currentUser: UserProfile;
  employees: UserProfile[];
  settings: CompanySettings;
  loginHistory: LoginHistoryRecord[];
  onRefresh: () => Promise<void>;
}

export function EmployeeManagementView({
  currentUser,
  employees,
  settings,
  loginHistory,
  onRefresh,
}: EmployeeManagementViewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const [tab, setTab] = useState<'directory' | 'login-history'>('directory');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'ALL' | DepartmentId>('ALL');
  const [levelFilter, setLevelFilter] = useState<'ALL' | EmployeeLevel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Inactive'>('ALL');

  // Register Employee Modal
  const [showRegister, setShowRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regDepartment, setRegDepartment] = useState<DepartmentId>('TECHNICAL');
  const [regDesignation, setRegDesignation] = useState('');
  const [regLevel, setRegLevel] = useState<EmployeeLevel>('developer');
  const [regTrack, setRegTrack] = useState<LeadTrack>('FRONTEND');
  const [regJoiningDate, setRegJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [regStatus, setRegStatus] = useState<'Active' | 'Inactive'>('Active');
  const [regPhotoData, setRegPhotoData] = useState('');
  const [regPhotoError, setRegPhotoError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit Employee Modal
  const [editingEmployee, setEditingEmployee] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editDept, setEditDept] = useState<DepartmentId>('TECHNICAL');
  const [editDesig, setEditDesig] = useState('');
  const [editLevel, setEditLevel] = useState<EmployeeLevel>('developer');
  const [editTrack, setEditTrack] = useState<LeadTrack>('GENERAL');
  const [editJoiningDate, setEditJoiningDate] = useState('');
  const [editPhotoData, setEditPhotoData] = useState('');

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [newTempPassword, setNewTempPassword] = useState('');
  const [toast, setToast] = useState('');

  const deptDesignations = settings.designations.filter((d) => d.department === regDepartment);
  const effectiveRegDesig = regDesignation || deptDesignations[0]?.name || '';

  const editDeptDesignations = settings.designations.filter((d) => d.department === editDept);

  const visibleEmployees = employees
    .filter((e) => e.role !== 'super_admin')
    .filter((e) => (deptFilter === 'ALL' ? true : e.department === deptFilter))
    .filter((e) => {
      if (levelFilter === 'ALL') return true;
      const lvl =
        e.employeeLevel ||
        (e.department === 'SALES_MARKETING'
          ? 'staff'
          : e.designation.toLowerCase().includes('team lead')
            ? 'team_leader'
            : 'developer');
      return lvl === levelFilter;
    })
    .filter((e) => (statusFilter === 'ALL' ? true : e.status === statusFilter))
    .filter((e) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.employeeId.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q)
      );
    });

  function openRegisterModal() {
    setRegName('');
    setRegEmail('');
    setRegMobile('');
    setRegPassword('');
    setRegDepartment('TECHNICAL');
    const firstDesig = settings.designations.find((d) => d.department === 'TECHNICAL')?.name || '';
    setRegDesignation(firstDesig);
    const inferred = inferHierarchy('TECHNICAL', firstDesig);
    setRegLevel(inferred.employeeLevel);
    setRegTrack(inferred.leadTrack);
    setRegJoiningDate(new Date().toISOString().slice(0, 10));
    setRegStatus('Active');
    setRegPhotoData('');
    setRegPhotoError('');
    setFormError('');
    setShowRegister(true);
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setRegPhotoError('');

    if (!regPhotoData) {
      setRegPhotoError('Employee profile picture upload is mandatory to complete registration.');
      return;
    }

    if (!regJoiningDate) {
      setFormError('Date of Joining is required for employee registration.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ employee: UserProfile }>('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          mobile: regMobile,
          password: regPassword,
          department: regDepartment,
          designation: effectiveRegDesig,
          employeeLevel: regDepartment === 'SALES_MARKETING' ? 'staff' : regLevel,
          leadTrack: regDepartment === 'SALES_MARKETING' ? 'GENERAL' : regTrack,
          joiningDate: regJoiningDate,
          status: regStatus,
          profilePhotoData: regPhotoData,
        }),
      });
      setShowRegister(false);
      setToast(`Registered ${res.employee.name} (${res.employee.employeeId}) · Joined ${res.employee.joiningDate}.`);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register employee.');
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(emp: UserProfile) {
    setEditingEmployee(emp);
    setEditName(emp.name);
    setEditMobile(emp.mobile);
    const dept = emp.department === 'SALES_MARKETING' ? 'SALES_MARKETING' : 'TECHNICAL';
    setEditDept(dept);
    setEditDesig(emp.designation);
    const inferred = inferHierarchy(dept, emp.designation);
    setEditLevel(emp.employeeLevel || inferred.employeeLevel);
    setEditTrack(emp.leadTrack || inferred.leadTrack);
    setEditJoiningDate(emp.joiningDate);
    setEditPhotoData('');
    setFormError('');
  }

  async function handleEditSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingEmployee) return;
    setSaving(true);
    setFormError('');
    try {
      await apiFetch(`/api/employees/${editingEmployee.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName,
          mobile: editMobile,
          department: editDept,
          designation: editDesig,
          employeeLevel: editDept === 'SALES_MARKETING' ? 'staff' : editLevel,
          leadTrack: editDept === 'SALES_MARKETING' ? 'GENERAL' : editTrack,
          joiningDate: editJoiningDate,
          profilePhotoData: editPhotoData || undefined,
        }),
      });
      setEditingEmployee(null);
      setToast(`Updated ${editName}'s employee profile.`);
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(emp: UserProfile) {
    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiFetch(`/api/employees/${emp.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setToast(`${emp.name} (${emp.employeeId}) marked ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function handleResetPasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/api/employees/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newTempPassword }),
      });
      setToast(`Password reset for ${resetTarget.name} (${resetTarget.employeeId}).`);
      setResetTarget(null);
      setNewTempPassword('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Employee Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Register staff with mandatory profile photo verification, assign departments &amp; designations, and monitor login sessions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'directory' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Employee Directory
            </button>
            <button
              type="button"
              onClick={() => setTab('login-history')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'login-history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Login History
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openRegisterModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Register Employee
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast('')} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tab === 'directory' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, Employee ID, email, or designation..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'ALL', label: 'All Departments' },
                    { id: 'SALES_MARKETING', label: 'Sales & Marketing' },
                    { id: 'TECHNICAL', label: 'Technical' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDeptFilter(item.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      deptFilter === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as 'ALL' | EmployeeLevel)}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="ALL">All Role Levels</option>
                <option value="team_leader">Team Leaders</option>
                <option value="developer">Developers</option>
                <option value="staff">Sales Staff</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Active' | 'Inactive')}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active Only</option>
                <option value="Inactive">Inactive Only</option>
              </select>
            </div>
          </div>

          {visibleEmployees.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-900">No employees registered matching these filters</p>
              <p className="text-xs text-slate-500 mt-1">
                Employee self-registration is disabled. Use Register Employee to provision accounts with profile photos.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openRegisterModal}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  <UserPlus className="w-4 h-4" />
                  Register First Employee
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Employee ID</th>
                    <th className="py-3 px-4">Department &amp; Designation</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Joining Date</th>
                    <th className="py-3 px-4">Status</th>
                    {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visibleEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar src={emp.profilePhotoUrl} name={emp.name} size="md" />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate">{emp.name}</div>
                            <div className="text-xs text-slate-500 truncate">{emp.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {emp.employeeId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900 font-medium text-xs">
                          {emp.department === 'SALES_MARKETING' ? 'Sales & Marketing' : 'Technical'}
                          {emp.department === 'TECHNICAL' && (
                            <>
                              {' · '}
                              <span
                                className={
                                  emp.employeeLevel === 'team_leader'
                                    ? 'text-[#0B3B8C] font-semibold'
                                    : 'text-slate-700'
                                }
                              >
                                {emp.employeeLevel === 'team_leader' ? 'Team Leader' : 'Developer'} (
                                {formatTrackLabel(emp.leadTrack)})
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{emp.designation}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {emp.mobile}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {emp.joiningDate}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-medium ${
                            emp.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              title="Edit Employee & Photo"
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(emp);
                                setNewTempPassword('');
                                setFormError('');
                              }}
                              title="Reset Temporary Password"
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(emp)}
                              title={emp.status === 'Active' ? 'Deactivate Account' : 'Activate Account'}
                              className={`p-1.5 rounded-md ${
                                emp.status === 'Active'
                                  ? 'text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {emp.status === 'Active' ? (
                                <UserX className="w-4 h-4" />
                              ) : (
                                <UserCheck className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'login-history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
              <Clock className="w-4 h-4 text-slate-500" />
              <span>Employee Authentication &amp; Session Audit</span>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {loginHistory.length} recorded events
            </span>
          </div>
          {loginHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No login history recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Login Time</th>
                    <th className="py-3 px-4">Logout Time</th>
                    <th className="py-3 px-4">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {loginHistory.slice(0, 50).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{item.employeeName}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">{item.employeeId}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {item.department === 'SALES_MARKETING'
                          ? 'Sales & Marketing'
                          : item.department === 'TECHNICAL'
                            ? 'Technical'
                            : 'Super Admin'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                        {formatDateTime(item.loginAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                        {item.logoutAt ? formatDateTime(item.logoutAt) : 'Active / Session Open'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            item.status === 'Success' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* REGISTER EMPLOYEE MODAL (WITH MANDATORY PHOTO UPLOAD) */}
      {showRegister && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Register New Employee</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-assigns unique ID ({settings.employeeIdPrefix}###). Profile photo upload is mandatory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <PhotoUploadField
                value={regPhotoData}
                onChange={(dataUrl) => {
                  setRegPhotoData(dataUrl);
                  if (dataUrl) setRegPhotoError('');
                }}
                required={true}
                label="Profile Picture Upload"
                error={regPhotoError}
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Employee Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Arun Krishnan"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Official Company Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="arun@futurefusioninfotech.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={regMobile}
                    onChange={(e) => setRegMobile(e.target.value)}
                    placeholder="+91 98450 00000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Temporary Password <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department (Fixed Structure) <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={regDepartment}
                    onChange={(e) => {
                      const next = e.target.value as DepartmentId;
                      setRegDepartment(next);
                      const firstDesig = settings.designations.find((d) => d.department === next)?.name || '';
                      setRegDesignation(firstDesig);
                      const inf = inferHierarchy(next, firstDesig);
                      setRegLevel(inf.employeeLevel);
                      setRegTrack(inf.leadTrack);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  >
                    <option value="SALES_MARKETING">Sales &amp; Marketing</option>
                    <option value="TECHNICAL">Technical</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designation <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={effectiveRegDesig}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRegDesignation(val);
                      const inf = inferHierarchy(regDepartment, val);
                      setRegLevel(inf.employeeLevel);
                      setRegTrack(inf.leadTrack);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  >
                    {deptDesignations.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {regDepartment === 'TECHNICAL' && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Technical Role Level <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={regLevel}
                      onChange={(e) => setRegLevel(e.target.value as EmployeeLevel)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                    >
                      <option value="developer">Developer (Reports to Team Leader)</option>
                      <option value="team_leader">Team Leader (Manages Project Team)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Technical Track / Specialty <span className="text-red-600">*</span>
                    </label>
                    <select
                      value={regTrack}
                      onChange={(e) => setRegTrack(e.target.value as LeadTrack)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                    >
                      <option value="FRONTEND">Frontend</option>
                      <option value="BACKEND">Backend</option>
                      <option value="FULLSTACK">Full Stack</option>
                      <option value="GENERAL">General / QA / DevOps</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date of Joining <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={regJoiningDate}
                    onChange={(e) => setRegJoiningDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account Status</label>
                  <select
                    value={regStatus}
                    onChange={(e) => setRegStatus(e.target.value as 'Active' | 'Inactive')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] disabled:opacity-60"
                >
                  {saving ? 'Registering Employee...' : 'Register Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT EMPLOYEE MODAL */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Edit Employee · {editingEmployee.employeeId}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <PhotoUploadField
                value={editPhotoData}
                existingUrl={editingEmployee.profilePhotoUrl}
                onChange={(dataUrl) => setEditPhotoData(dataUrl)}
                required={false}
                label="Update Profile Photo"
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    required
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={editDept}
                    onChange={(e) => {
                      const next = e.target.value as DepartmentId;
                      setEditDept(next);
                      const first = settings.designations.find((d) => d.department === next)?.name || '';
                      setEditDesig(first);
                      const inf = inferHierarchy(next, first);
                      setEditLevel(inf.employeeLevel);
                      setEditTrack(inf.leadTrack);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="SALES_MARKETING">Sales &amp; Marketing</option>
                    <option value="TECHNICAL">Technical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Designation</label>
                  <select
                    value={editDesig}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditDesig(val);
                      const inf = inferHierarchy(editDept, val);
                      setEditLevel(inf.employeeLevel);
                      setEditTrack(inf.leadTrack);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {editDeptDesignations.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editDept === 'TECHNICAL' && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Technical Role Level</label>
                    <select
                      value={editLevel}
                      onChange={(e) => setEditLevel(e.target.value as EmployeeLevel)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="developer">Developer</option>
                      <option value="team_leader">Team Leader</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Technical Track / Specialty</label>
                    <select
                      value={editTrack}
                      onChange={(e) => setEditTrack(e.target.value as LeadTrack)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="FRONTEND">Frontend</option>
                      <option value="BACKEND">Backend</option>
                      <option value="FULLSTACK">Full Stack</option>
                      <option value="GENERAL">General / QA / DevOps</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Date of Joining <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={editJoiningDate}
                  onChange={(e) => setEditJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Reset Password · {resetTarget.name}
              </h3>
              <button type="button" onClick={() => setResetTarget(null)} className="text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Temporary Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newTempPassword}
                  onChange={(e) => setNewTempPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
                >
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
