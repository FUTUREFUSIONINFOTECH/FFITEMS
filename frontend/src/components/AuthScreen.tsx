'use client';

import { useState, type FormEvent } from 'react';
import { Lock, Mail, UserCheck, ShieldCheck, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import { PhotoUploadField } from './PhotoUploadField';
import { BrandLogo } from './BrandLogo';
import type { UserProfile } from '../shared/types';

interface AuthScreenProps {
  needsAdminSetup: boolean;
  companyName: string;
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({ needsAdminSetup, companyName, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'setup' | 'forgot' | 'signup'>(needsAdminSetup ? 'setup' : 'login');
  const [portalType, setPortalType] = useState<'admin' | 'employee'>('admin');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Setup Admin state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPhoto, setAdminPhoto] = useState('');

  // Employee signup state
  const [employeeName, setEmployeeName] = useState('');
  const [employeeEmail, setEmployeeEmail] = useState('');
  const [employeeMobile, setEmployeeMobile] = useState('');
  const [employeePassword, setEmployeePassword] = useState('');
  const [confirmEmployeePassword, setConfirmEmployeePassword] = useState('');
  const [employeeDepartment, setEmployeeDepartment] = useState('TECHNICAL');
  const [employeeDesignation, setEmployeeDesignation] = useState('');
  const [employeeJoiningDate, setEmployeeJoiningDate] = useState('');
  const [employeePhoto, setEmployeePhoto] = useState('');

  // Forgot password state
  const [forgotId, setForgotId] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, portalType }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!adminPhoto) {
      setError('Profile photo upload is required to initialize the Super Admin account.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          name: adminName,
          email: adminEmail,
          mobile: adminMobile,
          password: adminPassword,
          profilePhotoData: adminPhoto,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEmployeeSignup(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (employeePassword !== confirmEmployeePassword) {
      setError('Password and confirm password do not match.');
      return;
    }
    if (employeePassword.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/employee-signup', {
        method: 'POST',
        body: JSON.stringify({
          name: employeeName.trim(),
          email: employeeEmail.trim().toLowerCase(),
          mobile: employeeMobile.trim(),
          password: employeePassword,
          department: employeeDepartment,
          designation: employeeDesignation.trim(),
          joiningDate: employeeJoiningDate,
          profilePhotoData: employeePhoto || undefined,
        }),
      });
      setForgotMessage(res.message || 'Registration submitted successfully. Please contact the Super Admin for account activation.');
      setIdentifier(employeeEmail);
      setPassword('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Employee registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError('');
    setForgotMessage('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: forgotId }),
      });
      setForgotMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 grid md:grid-cols-12">
      {/* Left Context Panel */}
      <div className="md:col-span-5 bg-gradient-to-br from-[#082B68] via-[#0B3B8C] to-[#1565C0] text-white p-6 md:p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="inline-block bg-white rounded-xl px-4 py-2.5 shadow-sm">
            <BrandLogo className="w-48 lg:w-56" />
          </div>
          <p className="mt-4 text-sm text-blue-100">
            Unified Employee Portal &amp; Super Admin Operations Platform
          </p>

          <div className="mt-8 lg:mt-10 space-y-4">
            <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight leading-tight text-balance">
              Connecting ideas across every team, client, and deliverable.
            </h1>
            <p className="text-xs lg:text-sm text-blue-100/90 leading-relaxed max-w-md">
              Built for {companyName} Sales &amp; Marketing pipelines, Developer project delivery, classes &amp; skill growth, attendance verification, and milestone accounting.
            </p>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-2 gap-4 text-xs lg:text-sm">
          <div>
            <div className="text-blue-200 text-xs">Portals</div>
            <div className="mt-1 font-medium text-white">Super Admin · Developer · Sales</div>
          </div>
          <div>
            <div className="text-blue-200 text-xs">Access Control</div>
            <div className="mt-1 font-medium text-white">Role &amp; Photo Verified</div>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="md:col-span-7 flex items-center justify-center p-5 md:p-8 lg:p-12">
        <div className="w-full max-w-md lg:max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          {mode === 'setup' && (
            <form onSubmit={handleAdminSetup} className="space-y-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-slate-900" />
                  <span>First-Time System Initialization</span>
                </div>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900 tracking-tight">
                  Claim Super Admin Account
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Set up the primary Super Admin credentials to manage employees, developers, classes, projects, and approvals. Employee accounts are created inside the Admin Portal and can sign in immediately once registered.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <PhotoUploadField
                value={adminPhoto}
                onChange={(dataUrl) => setAdminPhoto(dataUrl)}
                required={true}
                label="Super Admin Profile Photo"
              />

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g. Rajesh Kulkarni"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    required
                    value={adminMobile}
                    onChange={(e) => setAdminMobile(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Official Company Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@futurefusioninfotech.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Create a strong admin password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] disabled:opacity-60 transition-colors"
              >
                <span>{loading ? 'Initializing System...' : 'Create Super Admin & Enter Portal'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setPortalType('admin');
                    setError('');
                  }}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    portalType === 'admin'
                      ? 'bg-[#0B3B8C] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Admin Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalType('employee');
                    setError('');
                  }}
                  className={`flex-1 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    portalType === 'employee'
                      ? 'bg-[#0B3B8C] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Employee / Developer Login
                </button>
              </div>

              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  {portalType === 'admin' ? (
                    <ShieldCheck className="w-4 h-4 text-[#0B3B8C]" />
                  ) : (
                    <UserCheck className="w-4 h-4 text-[#0B3B8C]" />
                  )}
                  <span>
                    {portalType === 'admin'
                      ? 'Super Admin Operations Portal'
                      : 'Developer & Sales Staff Portal'}
                  </span>
                </div>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900 tracking-tight">
                  {portalType === 'admin' ? 'Admin Sign In' : 'Employee Sign In'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {portalType === 'admin'
                    ? 'Enter your Super Admin ID (e.g. FFIT-EMP-000) or official Admin Email.'
                    : 'Enter your assigned Employee ID (e.g. FFIT-EMP-001) or official Company Email.'}
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  {portalType === 'admin' ? 'Admin ID or Company Email' : 'Employee ID or Company Email'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      portalType === 'admin'
                        ? 'FFIT-EMP-000 or admin@futurefusioninfotech.com'
                        : 'FFIT-EMP-001 or name@futurefusioninfotech.com'
                    }
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-800">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setMode('forgot');
                    }}
                    className="text-xs font-medium text-[#0B3B8C] hover:text-[#082B68] underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] disabled:opacity-60 transition-colors"
              >
                <span>
                  {loading
                    ? 'Signing in...'
                    : portalType === 'admin'
                      ? 'Sign In to Admin Portal'
                      : 'Sign In to Employee Portal'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {portalType === 'employee' && (
                <p className="text-sm text-center text-slate-600">
                  New employee?{' '}
                  <button type="button" onClick={() => { setError(''); setMode('signup'); }}
                    className="font-semibold text-[#0B3B8C] hover:underline">
                    Sign up
                  </button>
                </p>
              )}

              <p className="text-xs text-slate-500 text-center">
                Authorized Login Only · Registered employees sign in immediately with assigned credentials.
              </p>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleEmployeeSignup} className="space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <UserCheck className="w-4 h-4 text-[#0B3B8C]" />
                  <span>Employee Registration</span>
                </div>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900 tracking-tight">Create Employee Account</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Submit your details. Your account will be available after Super Admin approval.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <PhotoUploadField
                value={employeePhoto}
                onChange={(dataUrl) => setEmployeePhoto(dataUrl)}
                required={false}
                label="Profile Photo (Optional)"
              />

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Full Name</label>
                <input required value={employeeName} onChange={(e) => setEmployeeName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Company Email</label>
                  <input type="email" required value={employeeEmail} onChange={(e) => setEmployeeEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Mobile Number</label>
                  <input type="tel" required value={employeeMobile} onChange={(e) => setEmployeeMobile(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Department</label>
                  <select required value={employeeDepartment} onChange={(e) => setEmployeeDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]">
                    <option value="SALES_MARKETING">Sales &amp; Marketing</option>
                    <option value="TECHNICAL">Technical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Designation</label>
                  <input required value={employeeDesignation} onChange={(e) => setEmployeeDesignation(e.target.value)}
                    placeholder="e.g. Frontend Developer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">Joining Date</label>
                <input type="date" required value={employeeJoiningDate} onChange={(e) => setEmployeeJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Password</label>
                  <input type="password" required minLength={6} value={employeePassword} onChange={(e) => setEmployeePassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">Confirm Password</label>
                  <input type="password" required minLength={6} value={confirmEmployeePassword} onChange={(e) => setConfirmEmployeePassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]" />
                </div>
              </div>

              <button type="submit" disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] disabled:opacity-60 transition-colors">
                <span>{loading ? 'Submitting...' : 'Submit Registration'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-xs text-slate-500 text-center">
                Registration does not grant immediate access. Super Admin approval is required.
              </p>
              <button type="button" onClick={() => { setError(''); setMode('login'); }}
                className="w-full text-sm font-medium text-[#0B3B8C] hover:underline">
                Back to Sign In
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-5">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                  Request Password Reset
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Submit your Employee ID or Company Email. Super Admin will be notified to issue a temporary password reset.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {forgotMessage && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{forgotMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-800 mb-1">
                  Employee ID or Company Email
                </label>
                <input
                  type="text"
                  required
                  value={forgotId}
                  onChange={(e) => setForgotId(e.target.value)}
                  placeholder="FFIT-EMP-001 or employee@futurefusioninfotech.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B3B8C]"
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setForgotMessage('');
                    setMode('login');
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] disabled:opacity-60"
                >
                  {loading ? 'Sending...' : 'Notify Super Admin'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
