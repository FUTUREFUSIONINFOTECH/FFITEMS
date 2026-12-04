import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import crypto from 'node:crypto';
import cors from 'cors';
import { db } from './store.js';
import { createSessionToken, hashPassword, requireAdmin, requireAuth, revokeSessionToken, toPublicUser, verifyPassword, } from './auth.js';
import { resolveSafeAudioPath, resolveSafeFilePath, resolveSafePhotoPath, saveProfilePhoto, saveUploadedFile, saveVoiceNote, } from './uploads.js';
const PORT = Number(process.env.PORT || 5000);
function pad3(n) {
    return String(n).padStart(3, '0');
}
function todayStr() {
    return new Date().toISOString().slice(0, 10);
}
function nowTimeStr() {
    return new Date().toTimeString().slice(0, 5);
}
function isTeamLeader(u) {
    return u.role === 'employee' && u.employeeLevel === 'team_leader';
}
function getTeamLeaderTrackLabel(u) {
    if (u.role === 'super_admin')
        return 'Super Admin';
    const desigLower = (u.designation || '').toLowerCase();
    if (u.leadTrack === 'FRONTEND' || desigLower.includes('frontend'))
        return 'Frontend Team Leader';
    if (u.leadTrack === 'BACKEND' || desigLower.includes('backend'))
        return 'Backend Team Leader';
    if (u.leadTrack === 'FULLSTACK' || desigLower.includes('full stack'))
        return 'Full Stack Team Leader';
    return u.designation || 'Team Leader';
}
function resolveEmployeeHierarchy(department, designation, requestedLevel, requestedTrack) {
    const lower = designation.toLowerCase();
    let employeeLevel;
    if (department === 'SALES_MARKETING') {
        employeeLevel = requestedLevel === 'team_leader' ? 'team_leader' : 'staff';
    }
    else if (requestedLevel === 'team_leader' || lower.includes('team leader') || lower.includes('lead')) {
        employeeLevel = 'team_leader';
    }
    else {
        employeeLevel = 'developer';
    }
    let leadTrack;
    if (requestedTrack === 'FRONTEND' || requestedTrack === 'BACKEND' || requestedTrack === 'FULLSTACK' || requestedTrack === 'GENERAL') {
        leadTrack = requestedTrack;
    }
    else if (lower.includes('frontend') || lower.includes('ui/ux')) {
        leadTrack = 'FRONTEND';
    }
    else if (lower.includes('backend')) {
        leadTrack = 'BACKEND';
    }
    else if (lower.includes('full stack')) {
        leadTrack = 'FULLSTACK';
    }
    else {
        leadTrack = 'GENERAL';
    }
    return { employeeLevel, leadTrack };
}
function canTeamLeaderAccessProject(u, project) {
    return (project.frontendTeamLeaderId === u.id ||
        project.backendTeamLeaderId === u.id ||
        project.assignedEmployeeIds.includes(u.id));
}
function canTeamLeaderManageTask(u, task, projects) {
    if (task.assignedEmployeeId === u.id ||
        task.createdByUserId === u.id ||
        task.assignedByUserId === u.id ||
        task.assignedByTeamLeaderId === u.id) {
        return true;
    }
    const project = projects.find((p) => p.id === task.projectId);
    if (!project)
        return false;
    return project.frontendTeamLeaderId === u.id || project.backendTeamLeaderId === u.id;
}
async function startServer() {
    await db.initMongo();
    const app = express();
    app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || 'http://localhost:3000', credentials: true }));
    app.use(express.json({ limit: '20mb' }));
    app.get('/api/health', (_req, res) => {
        res.json({ ok: true, service: 'future-fusion-ems-api', database: 'mongodb' });
    });
    // Publicly serve validated UUID-named profile photos with strict path confinement
    app.get('/api/photos/:filename', (req, res) => {
        const safePath = resolveSafePhotoPath(req.params.filename);
        if (!safePath || !fs.existsSync(safePath)) {
            res.status(404).json({ error: 'Photo not found' });
            return;
        }
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.sendFile(safePath);
    });
    // Upload and serve telecalling / marketing voice notes (authenticated Sales & Super Admin)
    app.post('/api/audio/upload', requireAuth, (req, res) => {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Sales & Marketing or Super Admin authorization required.' });
            return;
        }
        const { audioData, originalName } = req.body ?? {};
        if (!audioData || typeof audioData !== 'string') {
            res.status(400).json({ error: 'Audio payload is required.' });
            return;
        }
        try {
            const saved = saveVoiceNote(audioData, typeof originalName === 'string' ? originalName : 'voice-note.webm');
            res.status(201).json(saved);
        }
        catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save voice note.' });
        }
    });
    app.get('/api/audio/:filename', requireAuth, (req, res) => {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Access denied to call voice notes.' });
            return;
        }
        const audioFileName = Array.isArray(req.params.filename)
            ? req.params.filename[0] ?? ''
            : req.params.filename;
        const safePath = resolveSafeAudioPath(audioFileName);
        if (!safePath || !fs.existsSync(safePath)) {
            res.status(404).json({ error: 'Audio recording not found.' });
            return;
        }
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.sendFile(safePath);
    });
    // --- AUTHENTICATION & BOOTSTRAP ---
    app.get('/api/auth/bootstrap-status', (_req, res) => {
        const state = db.get();
        const hasAdmin = state.users.some((u) => u.role === 'super_admin');
        res.json({
            needsAdminSetup: !hasAdmin,
            companyName: state.settings.companyName,
            hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
        });
    });
    app.post('/api/auth/setup-admin', (req, res) => {
        const state = db.get();
        if (state.users.some((u) => u.role === 'super_admin')) {
            res.status(403).json({ error: 'Super Admin account has already been initialized.' });
            return;
        }
        const { name, email, mobile, password, profilePhotoData } = req.body ?? {};
        if (!name || typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ error: 'Full name is required.' });
            return;
        }
        if (!email || typeof email !== 'string' || !email.includes('@')) {
            res.status(400).json({ error: 'Valid company email is required.' });
            return;
        }
        if (!password || typeof password !== 'string' || password.length < 6) {
            res.status(400).json({ error: 'Password must be at least 6 characters.' });
            return;
        }
        if (!profilePhotoData || typeof profilePhotoData !== 'string') {
            res.status(400).json({ error: 'Profile photo upload is required.' });
            return;
        }
        let photoResult;
        try {
            photoResult = saveProfilePhoto(profilePhotoData);
        }
        catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid photo upload.' });
            return;
        }
        const now = new Date().toISOString();
        const adminId = `usr-${crypto.randomUUID().slice(0, 8)}`;
        const newAdmin = {
            id: adminId,
            employeeId: `${state.settings.employeeIdPrefix}000`,
            name: name.trim(),
            email: email.trim().toLowerCase(),
            mobile: typeof mobile === 'string' && mobile.trim() ? mobile.trim() : '+91 00000 00000',
            role: 'super_admin',
            department: 'ADMIN',
            designation: 'Super Admin',
            joiningDate: todayStr(),
            profilePhotoUrl: photoResult.url,
            status: 'Active',
            passwordHash: hashPassword(password),
            createdAt: now,
            updatedAt: now,
        };
        state.users.push(newAdmin);
        const loginHistId = `lh-${crypto.randomUUID().slice(0, 8)}`;
        state.loginHistory.unshift({
            id: loginHistId,
            userId: newAdmin.id,
            employeeId: newAdmin.employeeId,
            employeeName: newAdmin.name,
            role: newAdmin.role,
            department: newAdmin.department,
            loginAt: now,
            status: 'Success',
        });
        db.addAudit(newAdmin.id, newAdmin.name, 'SETUP_ADMIN', 'User', newAdmin.id, 'Initialized Super Admin account.');
        db.save();
        const token = createSessionToken(newAdmin.id, loginHistId);
        res.status(201).json({ token, user: toPublicUser(newAdmin) });
    });
    // Public employee self-registration. Accounts remain inactive until Super Admin approval.
    app.post('/api/auth/employee-signup', (req, res) => {
        const state = db.get();
        const { name, email, mobile, password, department, designation, joiningDate, profilePhotoData, } = req.body ?? {};
        if (!name || typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ error: 'Full name is required.' });
            return;
        }
        if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            res.status(400).json({ error: 'Valid company email is required.' });
            return;
        }
        if (!mobile || typeof mobile !== 'string' || !mobile.trim()) {
            res.status(400).json({ error: 'Mobile number is required.' });
            return;
        }
        if (!password || typeof password !== 'string' || password.length < 6) {
            res.status(400).json({ error: 'Password must be at least 6 characters.' });
            return;
        }
        if (department !== 'SALES_MARKETING' && department !== 'TECHNICAL') {
            res.status(400).json({ error: 'Select a valid department.' });
            return;
        }
        if (!designation || typeof designation !== 'string' || !designation.trim()) {
            res.status(400).json({ error: 'Designation is required.' });
            return;
        }
        if (!joiningDate || typeof joiningDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
            res.status(400).json({ error: 'Valid joining date (YYYY-MM-DD) is required.' });
            return;
        }
        const normEmail = email.trim().toLowerCase();
        const normMobile = mobile.trim();
        if (state.users.some((u) => u.email.toLowerCase() === normEmail)) {
            res.status(409).json({ error: 'An account with this email already exists.' });
            return;
        }
        if (state.users.some((u) => u.mobile.replace(/\s+/g, '') === normMobile.replace(/\s+/g, ''))) {
            res.status(409).json({ error: 'An account with this mobile number already exists.' });
            return;
        }
        let profilePhotoUrl;
        if (typeof profilePhotoData === 'string' && profilePhotoData.trim()) {
            try {
                profilePhotoUrl = saveProfilePhoto(profilePhotoData).url;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid profile photo.' });
                return;
            }
        }
        const hierarchy = resolveEmployeeHierarchy(department, designation.trim());
        const employeeNumber = state.employeeCounter++;
        const employeeId = `${state.settings.employeeIdPrefix}${pad3(employeeNumber)}`;
        const now = new Date().toISOString();
        const newEmployee = {
            id: `usr-${crypto.randomUUID().slice(0, 8)}`,
            employeeId,
            name: name.trim(),
            email: normEmail,
            mobile: normMobile,
            role: 'employee',
            department: department,
            designation: designation.trim(),
            employeeLevel: hierarchy.employeeLevel,
            leadTrack: hierarchy.leadTrack,
            joiningDate,
            profilePhotoUrl: profilePhotoUrl || '',
            status: 'Inactive',
            passwordHash: hashPassword(password),
            createdAt: now,
            updatedAt: now,
        };
        state.users.push(newEmployee);
        db.notifyAdmins('New Employee Registration', `${newEmployee.name} (${employeeId}) submitted a registration request. Review the employee record and activate the account to approve.`, 'EMPLOYEE_SIGNUP', newEmployee.id);
        db.save();
        res.status(201).json({
            message: 'Registration submitted successfully. Your account will be available after Super Admin approval.',
            employeeId,
        });
    });
    app.post('/api/auth/login', (req, res) => {
        const { identifier, password, portalType } = req.body ?? {};
        if (!identifier || typeof identifier !== 'string' || !password || typeof password !== 'string') {
            res.status(400).json({ error: 'Employee ID / Email and password are required.' });
            return;
        }
        const state = db.get();
        const norm = identifier.trim().toLowerCase();
        const user = state.users.find((u) => u.email.toLowerCase() === norm || u.employeeId.toLowerCase() === norm);
        if (!user) {
            res.status(401).json({ error: 'Invalid credentials.' });
            return;
        }
        if (user.status !== 'Active') {
            res.status(403).json({ error: 'This account is deactivated. Contact your Super Admin.' });
            return;
        }
        const envPasscode = process.env.ADMIN_PASSCODE?.trim();
        const envPasscodeMatch = user.role === 'super_admin' &&
            Boolean(envPasscode) &&
            password.length === envPasscode.length &&
            crypto.timingSafeEqual(Buffer.from(password), Buffer.from(envPasscode));
        const validPassword = envPasscodeMatch || verifyPassword(password, user.passwordHash);
        const now = new Date().toISOString();
        if (!validPassword) {
            state.loginHistory.unshift({
                id: `lh-${crypto.randomUUID().slice(0, 8)}`,
                userId: user.id,
                employeeId: user.employeeId,
                employeeName: user.name,
                role: user.role,
                department: user.department,
                loginAt: now,
                status: 'Failed',
            });
            db.save();
            res.status(401).json({ error: 'Invalid credentials.' });
            return;
        }
        if (portalType === 'admin' && user.role !== 'super_admin') {
            res.status(403).json({ error: 'This is an employee account. Switch to Employee / Developer Login.' });
            return;
        }
        if (portalType === 'employee' && user.role === 'super_admin') {
            res.status(403).json({ error: 'This is a Super Admin account. Switch to Admin Login.' });
            return;
        }
        const loginHistId = `lh-${crypto.randomUUID().slice(0, 8)}`;
        state.loginHistory.unshift({
            id: loginHistId,
            userId: user.id,
            employeeId: user.employeeId,
            employeeName: user.name,
            role: user.role,
            department: user.department,
            loginAt: now,
            status: 'Success',
        });
        if (state.loginHistory.length > 500)
            state.loginHistory.length = 500;
        db.save();
        const token = createSessionToken(user.id, loginHistId);
        res.json({ token, user: toPublicUser(user) });
    });
    app.post('/api/auth/logout', requireAuth, (req, res) => {
        const header = req.headers.authorization || '';
        const token = header.slice('Bearer '.length).trim();
        const session = revokeSessionToken(token);
        if (session) {
            const entry = db.get().loginHistory.find((l) => l.id === session.loginHistoryId);
            if (entry) {
                entry.logoutAt = new Date().toISOString();
                db.save();
            }
        }
        res.json({ ok: true });
    });
    app.get('/api/auth/me', requireAuth, (req, res) => {
        res.json({ user: toPublicUser(req.authUser) });
    });
    app.post('/api/auth/change-password', requireAuth, (req, res) => {
        const { currentPassword, newPassword } = req.body ?? {};
        if (!currentPassword || !newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
            res.status(400).json({ error: 'New password must be at least 6 characters.' });
            return;
        }
        const user = req.authUser;
        if (!verifyPassword(String(currentPassword), user.passwordHash)) {
            res.status(400).json({ error: 'Current password is incorrect.' });
            return;
        }
        user.passwordHash = hashPassword(newPassword);
        user.updatedAt = new Date().toISOString();
        db.addAudit(user.id, user.name, 'CHANGE_PASSWORD', 'User', user.id, 'User changed own password.');
        db.save();
        res.json({ ok: true });
    });
    app.post('/api/auth/forgot-password', (req, res) => {
        const { identifier } = req.body ?? {};
        if (!identifier || typeof identifier !== 'string') {
            res.status(400).json({ error: 'Employee ID or Company Email is required.' });
            return;
        }
        const state = db.get();
        const norm = identifier.trim().toLowerCase();
        const user = state.users.find((u) => u.email.toLowerCase() === norm || u.employeeId.toLowerCase() === norm);
        if (user) {
            db.notifyAdmins('Password Reset Requested', `${user.name} (${user.employeeId}) requested a temporary password reset.`, 'PASSWORD_RESET', user.id);
            db.save();
        }
        res.json({
            message: 'If the account exists, Super Admin has been notified to issue a temporary password reset.',
        });
    });
    app.get('/api/auth/login-history', requireAuth, (req, res) => {
        const user = req.authUser;
        const all = db.get().loginHistory;
        const records = user.role === 'super_admin' ? all : all.filter((r) => r.userId === user.id);
        res.json({ records });
    });
    // --- EMPLOYEE MANAGEMENT ---
    app.get('/api/employees', requireAuth, (req, res) => {
        const state = db.get();
        const users = state.users.map(toPublicUser);
        if (req.authUser.role === 'super_admin') {
            res.json({ employees: users });
            return;
        }
        // Non-admin employees receive active colleague directory (basic profile fields)
        res.json({
            employees: users.filter((u) => u.status === 'Active' || u.id === req.authUser.id),
        });
    });
    app.post('/api/employees', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const { name, email, mobile, password, department, designation, employeeLevel, leadTrack, joiningDate, status, profilePhotoData, } = req.body ?? {};
        if (!name || typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ error: 'Employee Name is required.' });
            return;
        }
        if (!email || typeof email !== 'string' || !email.includes('@')) {
            res.status(400).json({ error: 'Valid Company Email is required.' });
            return;
        }
        if (!mobile || typeof mobile !== 'string' || !mobile.trim()) {
            res.status(400).json({ error: 'Mobile Number is required.' });
            return;
        }
        if (!password || typeof password !== 'string' || password.length < 6) {
            res.status(400).json({ error: 'Temporary Password must be at least 6 characters.' });
            return;
        }
        if (department !== 'SALES_MARKETING' && department !== 'TECHNICAL') {
            res.status(400).json({ error: 'Department must be either Sales & Marketing or Technical.' });
            return;
        }
        if (!designation || typeof designation !== 'string' || !designation.trim()) {
            res.status(400).json({ error: 'Designation is required.' });
            return;
        }
        if (!joiningDate || typeof joiningDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
            res.status(400).json({ error: 'Valid Date of Joining (YYYY-MM-DD) is required.' });
            return;
        }
        // MANDATORY PROFILE PHOTO UPLOAD CHECK
        if (!profilePhotoData || typeof profilePhotoData !== 'string') {
            res.status(400).json({
                error: 'Employee profile picture upload is mandatory during registration.',
            });
            return;
        }
        const normEmail = email.trim().toLowerCase();
        if (state.users.some((u) => u.email.toLowerCase() === normEmail)) {
            res.status(409).json({ error: 'An employee with this Company Email already exists.' });
            return;
        }
        let photoResult;
        try {
            photoResult = saveProfilePhoto(profilePhotoData);
        }
        catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid profile photo.' });
            return;
        }
        const hierarchy = resolveEmployeeHierarchy(department, designation.trim(), employeeLevel, leadTrack);
        const empNumber = state.employeeCounter++;
        const employeeId = `${state.settings.employeeIdPrefix}${pad3(empNumber)}`;
        const now = new Date().toISOString();
        const newEmployee = {
            id: `usr-${crypto.randomUUID().slice(0, 8)}`,
            employeeId,
            name: name.trim(),
            email: normEmail,
            mobile: mobile.trim(),
            role: 'employee',
            department: department,
            designation: designation.trim(),
            employeeLevel: hierarchy.employeeLevel,
            leadTrack: hierarchy.leadTrack,
            joiningDate: joiningDate,
            profilePhotoUrl: photoResult.url,
            status: status === 'Inactive' ? 'Inactive' : 'Active',
            passwordHash: hashPassword(password),
            createdAt: now,
            updatedAt: now,
        };
        state.users.push(newEmployee);
        db.notify(newEmployee.id, 'Welcome to ' + state.settings.companyName, `Your account (${employeeId}) is active under ${department === 'SALES_MARKETING' ? 'Sales & Marketing' : 'Technical'} as ${newEmployee.designation}.`, 'ACCOUNT_CREATED', newEmployee.id);
        db.addAudit(req.authUser.id, req.authUser.name, 'CREATE_EMPLOYEE', 'User', newEmployee.id, `Registered ${newEmployee.name} (${employeeId}) as ${newEmployee.designation} (${hierarchy.employeeLevel}).`);
        db.save();
        res.status(201).json({ employee: toPublicUser(newEmployee) });
    });
    app.put('/api/employees/:id', requireAuth, (req, res) => {
        const state = db.get();
        const target = state.users.find((u) => u.id === req.params.id);
        if (!target) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
        }
        const isAdmin = req.authUser.role === 'super_admin';
        const isSelf = req.authUser.id === target.id;
        if (!isAdmin && !isSelf) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const { name, mobile, department, designation, employeeLevel, leadTrack, joiningDate, status, profilePhotoData } = req.body ?? {};
        if (profilePhotoData && typeof profilePhotoData === 'string') {
            try {
                const photoResult = saveProfilePhoto(profilePhotoData);
                target.profilePhotoUrl = photoResult.url;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid profile photo.' });
                return;
            }
        }
        if (typeof mobile === 'string' && mobile.trim()) {
            target.mobile = mobile.trim();
        }
        if (isAdmin) {
            if (typeof name === 'string' && name.trim())
                target.name = name.trim();
            if (department === 'SALES_MARKETING' || department === 'TECHNICAL') {
                target.department = department;
            }
            if (typeof designation === 'string' && designation.trim())
                target.designation = designation.trim();
            if (typeof joiningDate === 'string' && joiningDate)
                target.joiningDate = joiningDate;
            if (status === 'Active' || status === 'Inactive')
                target.status = status;
            if (target.department !== 'ADMIN') {
                const hierarchy = resolveEmployeeHierarchy(target.department, target.designation, employeeLevel ?? target.employeeLevel, leadTrack ?? target.leadTrack);
                target.employeeLevel = hierarchy.employeeLevel;
                target.leadTrack = hierarchy.leadTrack;
            }
        }
        target.updatedAt = new Date().toISOString();
        db.addAudit(req.authUser.id, req.authUser.name, 'UPDATE_EMPLOYEE', 'User', target.id, `Updated profile for ${target.name} (${target.employeeId}).`);
        db.save();
        res.json({ employee: toPublicUser(target) });
    });
    app.patch('/api/employees/:id/status', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const target = state.users.find((u) => u.id === req.params.id);
        if (!target) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
        }
        if (target.id === req.authUser.id) {
            res.status(400).json({ error: 'Cannot deactivate your own Super Admin account.' });
            return;
        }
        const { status } = req.body ?? {};
        if (status !== 'Active' && status !== 'Inactive') {
            res.status(400).json({ error: 'Status must be Active or Inactive.' });
            return;
        }
        target.status = status;
        target.updatedAt = new Date().toISOString();
        db.addAudit(req.authUser.id, req.authUser.name, 'EMPLOYEE_STATUS', 'User', target.id, `Set ${target.employeeId} status to ${status}.`);
        db.save();
        res.json({ employee: toPublicUser(target) });
    });
    app.post('/api/employees/:id/reset-password', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const target = state.users.find((u) => u.id === req.params.id);
        if (!target) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
        }
        const { newPassword } = req.body ?? {};
        if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
            res.status(400).json({ error: 'Temporary password must be at least 6 characters.' });
            return;
        }
        target.passwordHash = hashPassword(newPassword);
        target.updatedAt = new Date().toISOString();
        db.notify(target.id, 'Password Reset', 'Super Admin has reset your account password.', 'PASSWORD_RESET', target.id);
        db.addAudit(req.authUser.id, req.authUser.name, 'RESET_PASSWORD', 'User', target.id, `Reset password for ${target.employeeId}.`);
        db.save();
        res.json({ ok: true });
    });
    // --- ATTENDANCE MANAGEMENT ---
    app.post('/api/attendance/check-in', requireAuth, (req, res) => {
        const state = db.get();
        const user = req.authUser;
        const today = todayStr();
        const activeOpen = state.attendance.find((a) => a.userId === user.id && a.date === today && a.status === 'Checked In');
        if (activeOpen) {
            res.status(400).json({ error: 'You are already checked in for today.' });
            return;
        }
        const alreadyCompletedToday = state.attendance.find((a) => a.userId === user.id && a.date === today && a.status === 'Checked Out');
        if (alreadyCompletedToday) {
            res.status(400).json({ error: 'Duplicate check-in prevented. Todayâ€™s session is already completed.' });
            return;
        }
        const record = {
            id: `att-${crypto.randomUUID().slice(0, 8)}`,
            userId: user.id,
            employeeId: user.employeeId,
            employeeName: user.name,
            department: user.department,
            designation: user.designation,
            date: today,
            checkInTime: new Date().toISOString(),
            status: 'Checked In',
        };
        state.attendance.unshift(record);
        db.save();
        res.status(201).json({ record });
    });
    app.post('/api/attendance/check-out', requireAuth, (req, res) => {
        const state = db.get();
        const user = req.authUser;
        const { dailyWorkSummary, completedTaskSummary } = req.body ?? {};
        const openRecord = state.attendance.find((a) => a.userId === user.id && a.status === 'Checked In');
        if (!openRecord) {
            res.status(400).json({ error: 'No active check-in session found.' });
            return;
        }
        const outIso = new Date().toISOString();
        const diffMs = Math.max(0, new Date(outIso).getTime() - new Date(openRecord.checkInTime).getTime());
        openRecord.checkOutTime = outIso;
        openRecord.durationMinutes = Math.round(diffMs / 60000);
        openRecord.status = 'Checked Out';
        openRecord.dailyWorkSummary = typeof dailyWorkSummary === 'string' ? dailyWorkSummary.trim() : '';
        openRecord.completedTaskSummary = typeof completedTaskSummary === 'string' ? completedTaskSummary.trim() : '';
        db.save();
        res.json({ record: openRecord });
    });
    app.get('/api/attendance/my-history', requireAuth, (req, res) => {
        const records = db.get().attendance.filter((a) => a.userId === req.authUser.id);
        res.json({ records });
    });
    app.get('/api/attendance/admin', requireAuth, requireAdmin, (_req, res) => {
        const state = db.get();
        // Flag previous-day unclosed check-ins as Missing Checkout
        const today = todayStr();
        let changed = false;
        for (const rec of state.attendance) {
            if (rec.date < today && rec.status === 'Checked In') {
                rec.status = 'Missing Checkout';
                changed = true;
            }
        }
        if (changed)
            db.save();
        res.json({ records: state.attendance });
    });
    app.patch('/api/attendance/:id/correct', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const rec = state.attendance.find((a) => a.id === req.params.id);
        if (!rec) {
            res.status(404).json({ error: 'Attendance record not found.' });
            return;
        }
        const { checkInTime, checkOutTime, status, correctionNote } = req.body ?? {};
        if (!correctionNote || typeof correctionNote !== 'string' || !correctionNote.trim()) {
            res.status(400).json({ error: 'Correction reason is mandatory for audit history.' });
            return;
        }
        if (checkInTime)
            rec.checkInTime = String(checkInTime);
        if (checkOutTime) {
            rec.checkOutTime = String(checkOutTime);
            const diffMs = Math.max(0, new Date(rec.checkOutTime).getTime() - new Date(rec.checkInTime).getTime());
            rec.durationMinutes = Math.round(diffMs / 60000);
        }
        if (status)
            rec.status = status;
        rec.correctionNote = correctionNote.trim();
        rec.correctedBy = req.authUser.name;
        db.addAudit(req.authUser.id, req.authUser.name, 'CORRECT_ATTENDANCE', 'Attendance', rec.id, `${rec.employeeId} (${rec.date}): ${correctionNote}`);
        db.save();
        res.json({ record: rec });
    });
    // --- LEAVE MANAGEMENT ---
    app.post('/api/leaves', requireAuth, (req, res) => {
        const state = db.get();
        const user = req.authUser;
        const { leaveType, fromDate, toDate, reason, supportingDocData, supportingDocName } = req.body ?? {};
        if (!leaveType || !fromDate || !toDate || !reason || typeof reason !== 'string' || !reason.trim()) {
            res.status(400).json({ error: 'Leave type, dates, and reason are required.' });
            return;
        }
        const from = new Date(fromDate);
        const to = new Date(toDate);
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
            res.status(400).json({ error: 'Invalid leave date range.' });
            return;
        }
        const today = new Date(todayStr());
        if (leaveType !== 'Emergency Leave' && from <= today) {
            // Allow same-day only for Emergency Leave per SRS 7.3
            const isBeforeToday = from < today;
            if (isBeforeToday) {
                res.status(400).json({ error: 'Regular leave must be applied at least one day in advance. Select Emergency Leave for immediate situations.' });
                return;
            }
        }
        let docUrl;
        let docName;
        if (supportingDocData && typeof supportingDocData === 'string') {
            try {
                const saved = saveUploadedFile(supportingDocData, String(supportingDocName || 'document.pdf'), state.settings.maxFileSizeMb);
                docUrl = saved.fileName;
                docName = saved.originalName;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid supporting document.' });
                return;
            }
        }
        const daysCount = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000) + 1);
        const leave = {
            id: `lv-${crypto.randomUUID().slice(0, 8)}`,
            userId: user.id,
            employeeId: user.employeeId,
            employeeName: user.name,
            department: user.department,
            leaveType,
            fromDate,
            toDate,
            daysCount,
            reason: reason.trim(),
            applicationDate: todayStr(),
            supportingDocUrl: docUrl,
            supportingDocName: docName,
            status: 'Pending',
        };
        state.leaveRequests.unshift(leave);
        db.notifyAdmins('New Leave Application', `${user.name} (${user.employeeId}) applied for ${daysCount} day(s) of ${leaveType}.`, 'LEAVE_APPLIED', leave.id);
        db.save();
        res.status(201).json({ leave });
    });
    app.get('/api/leaves/my-requests', requireAuth, (req, res) => {
        const records = db.get().leaveRequests.filter((l) => l.userId === req.authUser.id);
        res.json({ records });
    });
    app.get('/api/leaves/admin', requireAuth, requireAdmin, (_req, res) => {
        res.json({ records: db.get().leaveRequests });
    });
    app.patch('/api/leaves/:id/approve', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const leave = state.leaveRequests.find((l) => l.id === req.params.id);
        if (!leave) {
            res.status(404).json({ error: 'Leave request not found.' });
            return;
        }
        leave.status = 'Approved';
        leave.reviewedBy = req.authUser.name;
        leave.reviewedAt = new Date().toISOString();
        leave.reviewRemarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';
        db.notify(leave.userId, 'Leave Approved', `Your ${leave.leaveType} (${leave.fromDate} to ${leave.toDate}) was approved.`, 'LEAVE_APPROVED', leave.id);
        db.addAudit(req.authUser.id, req.authUser.name, 'APPROVE_LEAVE', 'LeaveRequest', leave.id, `Approved leave for ${leave.employeeId}.`);
        db.save();
        res.json({ leave });
    });
    app.patch('/api/leaves/:id/reject', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const leave = state.leaveRequests.find((l) => l.id === req.params.id);
        if (!leave) {
            res.status(404).json({ error: 'Leave request not found.' });
            return;
        }
        leave.status = 'Rejected';
        leave.reviewedBy = req.authUser.name;
        leave.reviewedAt = new Date().toISOString();
        leave.reviewRemarks = typeof req.body?.remarks === 'string' ? req.body.remarks.trim() : '';
        db.notify(leave.userId, 'Leave Rejected', `Your ${leave.leaveType} (${leave.fromDate} to ${leave.toDate}) was rejected.`, 'LEAVE_REJECTED', leave.id);
        db.addAudit(req.authUser.id, req.authUser.name, 'REJECT_LEAVE', 'LeaveRequest', leave.id, `Rejected leave for ${leave.employeeId}.`);
        db.save();
        res.json({ leave });
    });
    app.patch('/api/leaves/:id/cancel', requireAuth, (req, res) => {
        const state = db.get();
        const leave = state.leaveRequests.find((l) => l.id === req.params.id);
        if (!leave || leave.userId !== req.authUser.id) {
            res.status(404).json({ error: 'Leave request not found.' });
            return;
        }
        if (leave.status !== 'Pending') {
            res.status(400).json({ error: 'Only pending leave requests can be cancelled.' });
            return;
        }
        leave.status = 'Cancelled';
        db.save();
        res.json({ leave });
    });
    // --- SALES & MARKETING CRM ---
    function assertSalesOrAdmin(req, res) {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Sales & Marketing or Super Admin authorization required.' });
            return false;
        }
        return true;
    }
    app.get('/api/clients', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin' || u.department === 'TECHNICAL') {
            res.json({ clients: state.clients });
            return;
        }
        res.json({ clients: state.clients });
    });
    app.post('/api/clients', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        if (!b.name || !b.businessType || !b.primaryDepartment || !b.contactPerson || !b.phone) {
            res.status(400).json({ error: 'Client Name, Business Type, Department, Contact Person, and Phone are required.' });
            return;
        }
        // Dynamically register new business type or department suggestion if custom
        if (typeof b.businessType === 'string' && !state.settings.businessTypes.includes(b.businessType.trim())) {
            state.settings.businessTypes.push(b.businessType.trim());
        }
        if (typeof b.primaryDepartment === 'string' && !state.settings.clientDepartmentSuggestions.includes(b.primaryDepartment.trim())) {
            state.settings.clientDepartmentSuggestions.push(b.primaryDepartment.trim());
        }
        const clientId = `CLI-${pad3(state.clientCounter++)}`;
        const newClient = {
            id: `cli-${crypto.randomUUID().slice(0, 8)}`,
            clientId,
            name: String(b.name).trim(),
            businessType: String(b.businessType).trim(),
            industry: String(b.industry || b.businessType).trim(),
            primaryDepartment: String(b.primaryDepartment).trim(),
            departments: [String(b.primaryDepartment).trim()],
            contactPerson: String(b.contactPerson).trim(),
            designation: String(b.designation || 'Contact').trim(),
            phone: String(b.phone).trim(),
            alternatePhone: b.alternatePhone ? String(b.alternatePhone).trim() : undefined,
            email: String(b.email || '').trim(),
            website: b.website ? String(b.website).trim() : undefined,
            address: String(b.address || '').trim(),
            city: String(b.city || '').trim(),
            state: String(b.state || '').trim(),
            country: String(b.country || 'India').trim(),
            leadSource: String(b.leadSource || 'Direct Calling').trim(),
            assignedEmployeeId: b.assignedEmployeeId || u.id,
            assignedEmployeeName: b.assignedEmployeeName || u.name,
            requirement: String(b.requirement || '').trim(),
            createdDate: todayStr(),
            contacts: [
                {
                    id: `cc-${crypto.randomUUID().slice(0, 8)}`,
                    name: String(b.contactPerson).trim(),
                    designation: String(b.designation || 'Primary Contact').trim(),
                    department: String(b.primaryDepartment).trim(),
                    phone: String(b.phone).trim(),
                    email: String(b.email || '').trim(),
                    preferredMethod: 'Phone',
                },
            ],
        };
        state.clients.unshift(newClient);
        db.addAudit(u.id, u.name, 'CREATE_CLIENT', 'Client', newClient.id, `Registered client ${newClient.name} (${clientId}).`);
        db.save();
        res.status(201).json({ client: newClient });
    });
    app.post('/api/clients/:id/contacts', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const client = state.clients.find((c) => c.id === req.params.id);
        if (!client) {
            res.status(404).json({ error: 'Client not found.' });
            return;
        }
        const b = req.body ?? {};
        if (!b.name || !b.department || !b.phone) {
            res.status(400).json({ error: 'Contact name, department, and phone are required.' });
            return;
        }
        const dept = String(b.department).trim();
        if (!client.departments.includes(dept))
            client.departments.push(dept);
        if (!state.settings.clientDepartmentSuggestions.includes(dept)) {
            state.settings.clientDepartmentSuggestions.push(dept);
        }
        const contact = {
            id: `cc-${crypto.randomUUID().slice(0, 8)}`,
            name: String(b.name).trim(),
            designation: String(b.designation || 'Representative').trim(),
            department: dept,
            phone: String(b.phone).trim(),
            whatsapp: b.whatsapp ? String(b.whatsapp).trim() : undefined,
            email: String(b.email || '').trim(),
            preferredMethod: (b.preferredMethod || 'Phone'),
            remarks: b.remarks ? String(b.remarks).trim() : undefined,
        };
        client.contacts.push(contact);
        db.save();
        res.status(201).json({ client, contact });
    });
    app.get('/api/leads', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const leads = u.role === 'super_admin' ? state.leads : state.leads.filter((l) => l.assignedEmployeeId === u.id);
        res.json({ leads });
    });
    app.post('/api/leads', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const client = state.clients.find((c) => c.id === b.clientId);
        if (!client) {
            res.status(400).json({ error: 'Valid client selection is required.' });
            return;
        }
        const leadId = `LEAD-${pad3(state.leadCounter++)}`;
        const initialStatus = b.status || 'New Lead';
        const lead = {
            id: `lead-${crypto.randomUUID().slice(0, 8)}`,
            leadId,
            clientId: client.id,
            clientName: client.name,
            clientDepartment: String(b.clientDepartment || client.primaryDepartment),
            contactPerson: String(b.contactPerson || client.contactPerson),
            contactNumber: String(b.contactNumber || client.phone),
            requirement: String(b.requirement || client.requirement || '').trim(),
            projectInterest: String(b.projectInterest || 'Custom Software').trim(),
            leadSource: String(b.leadSource || client.leadSource || 'Direct Calling'),
            assignedEmployeeId: u.id,
            assignedEmployeeName: u.name,
            createdDate: todayStr(),
            expectedValue: Number(b.expectedValue || 0),
            nextFollowUpDate: String(b.nextFollowUpDate || todayStr()),
            status: initialStatus,
            statusHistory: [
                {
                    previousStatus: 'None',
                    newStatus: initialStatus,
                    updatedBy: u.name,
                    updatedAt: new Date().toISOString(),
                    remarks: 'Lead registered.',
                },
            ],
        };
        state.leads.unshift(lead);
        db.save();
        res.status(201).json({ lead });
    });
    app.patch('/api/leads/:id/status', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const lead = state.leads.find((l) => l.id === req.params.id);
        if (!lead) {
            res.status(404).json({ error: 'Lead not found.' });
            return;
        }
        const { status, remarks, nextFollowUpDate } = req.body ?? {};
        if (!status) {
            res.status(400).json({ error: 'New status is required.' });
            return;
        }
        lead.statusHistory.unshift({
            previousStatus: lead.status,
            newStatus: status,
            updatedBy: req.authUser.name,
            updatedAt: new Date().toISOString(),
            remarks: String(remarks || 'Status updated.').trim(),
        });
        lead.status = status;
        if (nextFollowUpDate)
            lead.nextFollowUpDate = String(nextFollowUpDate);
        db.save();
        res.json({ lead });
    });
    function addMonthsToDateStr(baseDate, months) {
        const d = new Date(`${baseDate}T00:00:00`);
        if (Number.isNaN(d.getTime()))
            return todayStr();
        d.setMonth(d.getMonth() + months);
        return d.toISOString().slice(0, 10);
    }
    function processDueFollowUpReminders(clientDate, clientTime) {
        const state = db.get();
        const curDate = typeof clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clientDate) ? clientDate : todayStr();
        const curTime = typeof clientTime === 'string' && /^\d{2}:\d{2}$/.test(clientTime) ? clientTime : nowTimeStr();
        const nowStamp = `${curDate} ${curTime}`;
        let triggered = 0;
        for (const fu of state.followUps) {
            if (fu.status === 'Completed' || fu.reminderNotificationSent)
                continue;
            const rDate = fu.reminderDate || fu.nextFollowUpDate;
            const rTime = fu.reminderTime || fu.nextFollowUpTime || '09:00';
            if (!rDate)
                continue;
            if (`${rDate} ${rTime}` <= nowStamp) {
                fu.reminderNotificationSent = true;
                fu.reminderTriggeredAt = new Date().toISOString();
                triggered++;
                db.notify(fu.assignedEmployeeId, `Call Reminder: ${fu.clientName}`, `Scheduled callback at ${fu.nextFollowUpDate} ${fu.nextFollowUpTime} (${fu.customerPosition || fu.customerResponse || 'Follow-up'}).`, 'TELECALL_REMINDER', fu.id);
            }
        }
        if (triggered > 0) {
            db.save();
        }
        return triggered;
    }
    const VALID_SENTIMENTS = ['Positive', 'Undecided', 'Negative', 'Rejected'];
    const VALID_PRIORITIES = ['FINALIZED', 'ON_PROCESS', 'CONSULTING', 'FUTURE', 'REJECTED'];
    app.get('/api/communications', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin' ? state.communications : state.communications.filter((c) => c.employeeId === u.id);
        res.json({ records });
    });
    app.post('/api/communications', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const client = state.clients.find((c) => c.id === b.clientId);
        if (!client) {
            res.status(400).json({ error: 'Valid client is required.' });
            return;
        }
        const sentiment = VALID_SENTIMENTS.includes(b.sentiment) ? b.sentiment : 'Positive';
        const priorityCategory = VALID_PRIORITIES.includes(b.priorityCategory)
            ? b.priorityCategory
            : sentiment === 'Rejected'
                ? 'REJECTED'
                : 'ON_PROCESS';
        const ratingScore = Math.min(10, Math.max(1, Number(b.ratingScore || 7)));
        const scoreReason = String(b.scoreReason || '').trim();
        const customerPosition = String(b.customerPosition || '').trim();
        const revisitMonths = b.revisitMonths ? Math.max(1, Number(b.revisitMonths)) : undefined;
        let voiceNoteUrl = typeof b.voiceNoteUrl === 'string' && b.voiceNoteUrl.startsWith('/api/audio/') ? b.voiceNoteUrl : undefined;
        let voiceNoteName = typeof b.voiceNoteName === 'string' ? b.voiceNoteName : undefined;
        const voiceNoteDurationSec = b.voiceNoteDurationSec ? Number(b.voiceNoteDurationSec) : undefined;
        if (!voiceNoteUrl && typeof b.voiceNoteData === 'string' && b.voiceNoteData.length > 0) {
            try {
                const saved = saveVoiceNote(b.voiceNoteData, String(b.voiceNoteName || 'telecall-note.webm'));
                voiceNoteUrl = saved.url;
                voiceNoteName = saved.originalName;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid voice note upload.' });
                return;
            }
        }
        const commDate = String(b.date || todayStr());
        const commTime = String(b.time || nowTimeStr());
        const explicitFollowDate = b.followUpDate ? String(b.followUpDate) : undefined;
        const resolvedFollowDate = explicitFollowDate ||
            (priorityCategory === 'FUTURE' && revisitMonths ? addMonthsToDateStr(commDate, revisitMonths) : undefined) ||
            (priorityCategory !== 'REJECTED' && b.scheduleRevisitOnSilent ? addMonthsToDateStr(commDate, 2) : undefined);
        const followUpTime = b.followUpTime ? String(b.followUpTime) : '10:00';
        const reminderDate = b.reminderDate ? String(b.reminderDate) : resolvedFollowDate;
        const reminderTime = b.reminderTime ? String(b.reminderTime) : '09:30';
        const comm = {
            id: `comm-${crypto.randomUUID().slice(0, 8)}`,
            clientId: client.id,
            clientName: client.name,
            clientDepartment: String(b.clientDepartment || client.primaryDepartment),
            contactPerson: String(b.contactPerson || client.contactPerson),
            phoneUsed: String(b.phoneUsed || client.phone),
            employeeId: u.id,
            employeeName: u.name,
            type: b.type || 'Outgoing Call',
            date: commDate,
            time: commTime,
            response: String(b.response || customerPosition || '').trim(),
            sentiment,
            customerPosition: customerPosition || String(b.response || '').trim(),
            priorityCategory,
            ratingScore,
            scoreReason,
            discussionSummary: String(b.discussionSummary || '').trim(),
            nextAction: String(b.nextAction || '').trim(),
            followUpDate: resolvedFollowDate,
            followUpTime: resolvedFollowDate ? followUpTime : undefined,
            reminderDate: resolvedFollowDate ? reminderDate : undefined,
            reminderTime: resolvedFollowDate ? reminderTime : undefined,
            revisitMonths,
            voiceNoteUrl,
            voiceNoteName,
            voiceNoteDurationSec,
            createdAt: new Date().toISOString(),
        };
        state.communications.unshift(comm);
        for (const lead of state.leads) {
            if (lead.clientId === client.id) {
                lead.priorityCategory = priorityCategory;
                lead.ratingScore = ratingScore;
                if (scoreReason)
                    lead.scoreReason = scoreReason;
                if (voiceNoteUrl)
                    lead.latestVoiceNoteUrl = voiceNoteUrl;
                if (resolvedFollowDate)
                    lead.nextFollowUpDate = resolvedFollowDate;
            }
        }
        if (resolvedFollowDate || priorityCategory === 'REJECTED' || priorityCategory === 'FUTURE') {
            const historyEntry = {
                id: `fuh-${crypto.randomUUID().slice(0, 8)}`,
                actionType: priorityCategory === 'FUTURE' ? 'REVISIT_QUEUED' : 'CALLED',
                loggedAt: new Date().toISOString(),
                loggedBy: u.name,
                feedbackSummary: comm.discussionSummary || comm.response || 'Call logged',
                sentiment,
                priorityCategory,
                score: ratingScore,
                scoreReason: scoreReason || undefined,
                scheduledDate: resolvedFollowDate || commDate,
                scheduledTime: followUpTime,
                reminderDate,
                reminderTime,
                voiceNoteUrl,
                voiceNoteName,
                voiceNoteDurationSec,
            };
            const fuRecord = {
                id: `fu-${crypto.randomUUID().slice(0, 8)}`,
                clientId: client.id,
                clientName: client.name,
                contactPerson: comm.contactPerson,
                contactPhone: comm.phoneUsed,
                lastContactDate: comm.date,
                lastCommunication: comm.discussionSummary || comm.type,
                customerResponse: comm.response || customerPosition || 'Follow-up logged',
                sentiment,
                customerPosition: comm.customerPosition,
                priorityCategory,
                ratingScore,
                scoreReason,
                nextFollowUpDate: resolvedFollowDate || commDate,
                nextFollowUpTime: followUpTime,
                reminderDate: reminderDate || resolvedFollowDate || commDate,
                reminderTime,
                reminderNotificationSent: false,
                revisitMonths,
                voiceNoteUrl,
                voiceNoteName,
                voiceNoteDurationSec,
                purpose: comm.nextAction || (priorityCategory === 'REJECTED' ? 'Rejected / Closed Call Log' : 'Telecalling Follow-up'),
                assignedEmployeeId: u.id,
                assignedEmployeeName: u.name,
                status: priorityCategory === 'REJECTED' ? 'Completed' : 'Scheduled',
                completedAt: priorityCategory === 'REJECTED' ? new Date().toISOString() : undefined,
                history: [historyEntry],
            };
            state.followUps.unshift(fuRecord);
        }
        if (priorityCategory === 'FINALIZED' && u.role !== 'super_admin') {
            db.notifyAdmins(`Finalized Priority Call: ${client.name}`, `${u.name} marked ${client.name} as Finalized (${ratingScore}/10). ${scoreReason}`, 'TELECALL_PRIORITY', comm.id);
        }
        db.save();
        res.status(201).json({ communication: comm });
    });
    app.get('/api/follow-ups', requireAuth, (req, res) => {
        processDueFollowUpReminders();
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin' ? state.followUps : state.followUps.filter((f) => f.assignedEmployeeId === u.id);
        res.json({ records });
    });
    app.post('/api/follow-ups/check-reminders', requireAuth, (req, res) => {
        const { currentDate, currentTime } = req.body ?? {};
        const triggered = processDueFollowUpReminders(currentDate, currentTime);
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin' ? state.followUps : state.followUps.filter((f) => f.assignedEmployeeId === u.id);
        res.json({ triggered, records });
    });
    app.patch('/api/follow-ups/:id', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const fu = state.followUps.find((f) => f.id === req.params.id);
        if (!fu) {
            res.status(404).json({ error: 'Follow-up not found.' });
            return;
        }
        if (u.role !== 'super_admin' && fu.assignedEmployeeId !== u.id) {
            res.status(403).json({ error: 'Access denied to modify another employee follow-up.' });
            return;
        }
        const b = req.body ?? {};
        if (!Array.isArray(fu.history))
            fu.history = [];
        let voiceNoteUrl = typeof b.voiceNoteUrl === 'string' && b.voiceNoteUrl.startsWith('/api/audio/') ? b.voiceNoteUrl : undefined;
        let voiceNoteName = typeof b.voiceNoteName === 'string' ? b.voiceNoteName : undefined;
        const voiceNoteDurationSec = b.voiceNoteDurationSec ? Number(b.voiceNoteDurationSec) : undefined;
        if (!voiceNoteUrl && typeof b.voiceNoteData === 'string' && b.voiceNoteData.length > 0) {
            try {
                const saved = saveVoiceNote(b.voiceNoteData, String(b.voiceNoteName || 'followup-note.webm'));
                voiceNoteUrl = saved.url;
                voiceNoteName = saved.originalName;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid voice note.' });
                return;
            }
        }
        const nextSentiment = VALID_SENTIMENTS.includes(b.sentiment)
            ? b.sentiment
            : (fu.sentiment || 'Positive');
        const nextPriority = VALID_PRIORITIES.includes(b.priorityCategory)
            ? b.priorityCategory
            : (fu.priorityCategory || 'ON_PROCESS');
        const nextScore = b.ratingScore !== undefined ? Math.min(10, Math.max(1, Number(b.ratingScore))) : (fu.ratingScore ?? 7);
        const nextScoreReason = b.scoreReason !== undefined ? String(b.scoreReason).trim() : fu.scoreReason;
        if (b.action === 'postpone') {
            if (!b.nextFollowUpDate || !b.postponeReason || !String(b.postponeReason).trim()) {
                res.status(400).json({ error: 'New callback date and postpone reason are required.' });
                return;
            }
            fu.postponedFromDate = fu.nextFollowUpDate;
            fu.postponedFromTime = fu.nextFollowUpTime;
            fu.postponeReason = String(b.postponeReason).trim();
            fu.nextFollowUpDate = String(b.nextFollowUpDate);
            if (b.nextFollowUpTime)
                fu.nextFollowUpTime = String(b.nextFollowUpTime);
            fu.reminderDate = String(b.reminderDate || fu.nextFollowUpDate);
            if (b.reminderTime)
                fu.reminderTime = String(b.reminderTime);
            fu.reminderNotificationSent = false;
            fu.reminderTriggeredAt = undefined;
            fu.status = 'Postponed';
            fu.priorityCategory = nextPriority;
            fu.sentiment = nextSentiment;
            fu.ratingScore = nextScore;
            fu.scoreReason = nextScoreReason;
            if (voiceNoteUrl) {
                fu.voiceNoteUrl = voiceNoteUrl;
                fu.voiceNoteName = voiceNoteName;
                fu.voiceNoteDurationSec = voiceNoteDurationSec;
            }
            fu.history.unshift({
                id: `fuh-${crypto.randomUUID().slice(0, 8)}`,
                actionType: 'POSTPONED',
                loggedAt: new Date().toISOString(),
                loggedBy: u.name,
                feedbackSummary: fu.postponeReason,
                sentiment: nextSentiment,
                priorityCategory: nextPriority,
                score: nextScore,
                scoreReason: nextScoreReason,
                scheduledDate: fu.nextFollowUpDate,
                scheduledTime: fu.nextFollowUpTime,
                reminderDate: fu.reminderDate,
                reminderTime: fu.reminderTime,
                postponeReason: fu.postponeReason,
                voiceNoteUrl,
                voiceNoteName,
                voiceNoteDurationSec,
            });
            db.save();
            res.json({ followUp: fu });
            return;
        }
        if (b.status)
            fu.status = b.status;
        if (b.nextFollowUpDate) {
            fu.nextFollowUpDate = String(b.nextFollowUpDate);
            fu.reminderNotificationSent = false;
            fu.reminderTriggeredAt = undefined;
        }
        if (b.nextFollowUpTime)
            fu.nextFollowUpTime = String(b.nextFollowUpTime);
        if (b.reminderDate)
            fu.reminderDate = String(b.reminderDate);
        if (b.reminderTime)
            fu.reminderTime = String(b.reminderTime);
        if (b.purpose)
            fu.purpose = String(b.purpose);
        if (b.customerResponse)
            fu.customerResponse = String(b.customerResponse);
        if (b.customerPosition)
            fu.customerPosition = String(b.customerPosition);
        if (b.revisitMonths)
            fu.revisitMonths = Number(b.revisitMonths);
        fu.sentiment = nextSentiment;
        fu.priorityCategory = nextPriority;
        fu.ratingScore = nextScore;
        fu.scoreReason = nextScoreReason;
        if (voiceNoteUrl) {
            fu.voiceNoteUrl = voiceNoteUrl;
            fu.voiceNoteName = voiceNoteName;
            fu.voiceNoteDurationSec = voiceNoteDurationSec;
        }
        if (b.feedbackSummary) {
            fu.lastContactDate = todayStr();
            fu.lastCommunication = String(b.feedbackSummary).trim();
        }
        if (fu.status === 'Completed') {
            fu.completedAt = new Date().toISOString();
            fu.completedRemarks = String(b.feedbackSummary || b.completedRemarks || 'Call completed').trim();
        }
        fu.history.unshift({
            id: `fuh-${crypto.randomUUID().slice(0, 8)}`,
            actionType: fu.status === 'Completed' ? 'COMPLETED' : nextPriority === 'FUTURE' ? 'REVISIT_QUEUED' : 'CALLED',
            loggedAt: new Date().toISOString(),
            loggedBy: u.name,
            feedbackSummary: String(b.feedbackSummary || b.purpose || fu.customerResponse || 'Follow-up updated').trim(),
            sentiment: nextSentiment,
            priorityCategory: nextPriority,
            score: nextScore,
            scoreReason: nextScoreReason,
            scheduledDate: fu.nextFollowUpDate,
            scheduledTime: fu.nextFollowUpTime,
            reminderDate: fu.reminderDate,
            reminderTime: fu.reminderTime,
            voiceNoteUrl,
            voiceNoteName,
            voiceNoteDurationSec,
        });
        db.save();
        res.json({ followUp: fu });
    });
    app.get('/api/marketing-activities', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin' ? state.marketingActivities : state.marketingActivities.filter((m) => m.employeeId === u.id);
        res.json({ records });
    });
    app.post('/api/marketing-activities', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const sentiment = VALID_SENTIMENTS.includes(b.sentiment) ? b.sentiment : 'Positive';
        const priorityCategory = VALID_PRIORITIES.includes(b.priorityCategory)
            ? b.priorityCategory
            : sentiment === 'Rejected'
                ? 'REJECTED'
                : 'ON_PROCESS';
        const ratingScore = Math.min(10, Math.max(1, Number(b.ratingScore || 7)));
        const scoreReason = String(b.scoreReason || '').trim();
        const voiceNoteUrl = typeof b.voiceNoteUrl === 'string' && b.voiceNoteUrl.startsWith('/api/audio/') ? b.voiceNoteUrl : undefined;
        const voiceNoteName = typeof b.voiceNoteName === 'string' ? b.voiceNoteName : undefined;
        const voiceNoteDurationSec = b.voiceNoteDurationSec ? Number(b.voiceNoteDurationSec) : undefined;
        const activity = {
            id: `mkt-${crypto.randomUUID().slice(0, 8)}`,
            activityId: `MKT-${pad3(state.activityCounter++)}`,
            employeeId: u.id,
            employeeName: u.name,
            clientId: b.clientId || undefined,
            clientName: String(b.clientName || '').trim(),
            clientDepartment: String(b.clientDepartment || 'General').trim(),
            activityType: String(b.activityType || 'Client Visit'),
            date: String(b.date || todayStr()),
            time: String(b.time || nowTimeStr()),
            location: String(b.location || '').trim(),
            contactPerson: String(b.contactPerson || '').trim(),
            phone: String(b.phone || '').trim(),
            campaign: String(b.campaign || '').trim(),
            discussionDetails: String(b.discussionDetails || '').trim(),
            response: String(b.response || '').trim(),
            sentiment,
            priorityCategory,
            ratingScore,
            scoreReason,
            leadGenerated: Boolean(b.leadGenerated),
            followUpDate: b.followUpDate ? String(b.followUpDate) : undefined,
            followUpTime: b.followUpTime ? String(b.followUpTime) : undefined,
            reminderDate: b.reminderDate ? String(b.reminderDate) : undefined,
            reminderTime: b.reminderTime ? String(b.reminderTime) : undefined,
            voiceNoteUrl,
            voiceNoteName,
            voiceNoteDurationSec,
        };
        state.marketingActivities.unshift(activity);
        if (activity.followUpDate) {
            const fuTime = activity.followUpTime || '10:30';
            const rDate = activity.reminderDate || activity.followUpDate;
            const rTime = activity.reminderTime || '09:30';
            state.followUps.unshift({
                id: `fu-${crypto.randomUUID().slice(0, 8)}`,
                clientId: activity.clientId || activity.id,
                clientName: activity.clientName,
                contactPerson: activity.contactPerson || activity.clientName,
                contactPhone: activity.phone || undefined,
                lastContactDate: activity.date,
                lastCommunication: activity.discussionDetails,
                customerResponse: activity.response || 'Marketing follow-up scheduled',
                sentiment,
                priorityCategory,
                ratingScore,
                scoreReason,
                nextFollowUpDate: activity.followUpDate,
                nextFollowUpTime: fuTime,
                reminderDate: rDate,
                reminderTime: rTime,
                reminderNotificationSent: false,
                voiceNoteUrl,
                voiceNoteName,
                voiceNoteDurationSec,
                purpose: `${activity.activityType} Follow-up`,
                assignedEmployeeId: u.id,
                assignedEmployeeName: u.name,
                status: priorityCategory === 'REJECTED' ? 'Completed' : 'Scheduled',
                history: [
                    {
                        id: `fuh-${crypto.randomUUID().slice(0, 8)}`,
                        actionType: 'SCHEDULED',
                        loggedAt: new Date().toISOString(),
                        loggedBy: u.name,
                        feedbackSummary: activity.discussionDetails,
                        sentiment,
                        priorityCategory,
                        score: ratingScore,
                        scoreReason,
                        scheduledDate: activity.followUpDate,
                        scheduledTime: fuTime,
                        reminderDate: rDate,
                        reminderTime: rTime,
                        voiceNoteUrl,
                        voiceNoteName,
                        voiceNoteDurationSec,
                    },
                ],
            });
        }
        db.save();
        res.status(201).json({ activity });
    });
    app.get('/api/demos', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin') {
            res.json({ records: state.demos });
            return;
        }
        res.json({
            records: state.demos.filter((d) => d.createdByEmployeeId === u.id || d.assignedTechEmployeeId === u.id),
        });
    });
    app.post('/api/demos', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const client = state.clients.find((c) => c.id === b.clientId);
        if (!client) {
            res.status(400).json({ error: 'Valid client is required.' });
            return;
        }
        const techUser = state.users.find((t) => t.id === b.assignedTechEmployeeId);
        const demoAmount = Number(b.demoAmount || 0);
        const paymentReceived = Number(b.paymentReceived || 0);
        const demo = {
            id: `demo-${crypto.randomUUID().slice(0, 8)}`,
            demoId: `DEMO-${pad3(state.demoCounter++)}`,
            clientId: client.id,
            clientName: client.name,
            clientDepartment: String(b.clientDepartment || client.primaryDepartment),
            projectName: String(b.projectName || 'Product Demo').trim(),
            requirements: String(b.requirements || '').trim(),
            date: String(b.date || todayStr()),
            time: String(b.time || '11:00'),
            demoType: (b.demoType || 'Online'),
            assignedTechEmployeeId: techUser?.id,
            assignedTechEmployeeName: techUser?.name,
            createdByEmployeeId: u.id,
            createdByEmployeeName: u.name,
            status: b.status || 'Scheduled',
            demoAmount,
            paymentReceived,
            pendingAmount: Math.max(0, demoAmount - paymentReceived),
            feedback: b.feedback ? String(b.feedback) : undefined,
            nextAction: b.nextAction ? String(b.nextAction) : undefined,
        };
        state.demos.unshift(demo);
        if (techUser) {
            db.notify(techUser.id, 'Demo Assigned', `You are assigned to ${demo.projectName} demo for ${demo.clientName} on ${demo.date}.`, 'DEMO_ASSIGNED', demo.id);
        }
        db.save();
        res.status(201).json({ demo });
    });
    app.patch('/api/demos/:id', requireAuth, (req, res) => {
        const state = db.get();
        const demo = state.demos.find((d) => d.id === req.params.id);
        if (!demo) {
            res.status(404).json({ error: 'Demo not found.' });
            return;
        }
        const b = req.body ?? {};
        if (b.status)
            demo.status = b.status;
        if (b.feedback !== undefined)
            demo.feedback = String(b.feedback);
        if (b.nextAction !== undefined)
            demo.nextAction = String(b.nextAction);
        if (b.paymentReceived !== undefined) {
            demo.paymentReceived = Number(b.paymentReceived);
            demo.pendingAmount = Math.max(0, demo.demoAmount - demo.paymentReceived);
        }
        db.save();
        res.json({ demo });
    });
    app.get('/api/quotations', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin') {
            res.json({ records: state.quotations });
            return;
        }
        if (u.department === 'SALES_MARKETING') {
            res.json({ records: state.quotations.filter((q) => q.preparedById === u.id) });
            return;
        }
        res.status(403).json({ error: 'Financial quotations are restricted to Sales & Super Admin.' });
    });
    app.post('/api/quotations', requireAuth, (req, res) => {
        if (!assertSalesOrAdmin(req, res))
            return;
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const client = state.clients.find((c) => c.id === b.clientId);
        if (!client) {
            res.status(400).json({ error: 'Valid client is required.' });
            return;
        }
        const amount = Number(b.quotationAmount || 0);
        const tax = Number(b.taxAmount || 0);
        const discount = Number(b.discount || 0);
        const finalAmount = Math.max(0, amount + tax - discount);
        const num = state.quotationCounter++;
        const quotation = {
            id: `qt-${crypto.randomUUID().slice(0, 8)}`,
            quotationId: `QT-${pad3(num)}`,
            quotationNumber: `QT-2026-${pad3(num)}`,
            clientId: client.id,
            clientName: client.name,
            projectName: String(b.projectName || 'Software Solution').trim(),
            description: String(b.description || '').trim(),
            date: todayStr(),
            quotationAmount: amount,
            taxAmount: tax,
            discount,
            finalAmount,
            validityDate: String(b.validityDate || '2026-12-31'),
            preparedById: u.id,
            preparedByName: u.name,
            status: u.role === 'super_admin' ? 'Approved' : 'Pending Approval',
            approvedBy: u.role === 'super_admin' ? u.name : undefined,
        };
        state.quotations.unshift(quotation);
        if (u.role !== 'super_admin') {
            db.notifyAdmins('Quotation Pending Approval', `${u.name} created quotation ${quotation.quotationNumber} for ${client.name}.`, 'QUOTATION_APPROVAL', quotation.id);
        }
        db.save();
        res.status(201).json({ quotation });
    });
    app.patch('/api/quotations/:id/status', requireAuth, (req, res) => {
        const state = db.get();
        const qt = state.quotations.find((q) => q.id === req.params.id);
        if (!qt) {
            res.status(404).json({ error: 'Quotation not found.' });
            return;
        }
        const { status } = req.body ?? {};
        if ((status === 'Approved' || status === 'Rejected') && req.authUser.role !== 'super_admin') {
            res.status(403).json({ error: 'Only Super Admin can approve or reject quotations.' });
            return;
        }
        qt.status = status;
        if (status === 'Approved')
            qt.approvedBy = req.authUser.name;
        db.save();
        res.json({ quotation: qt });
    });
    // --- PROJECTS & MODULES ---
    app.get('/api/projects', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const projects = u.role === 'super_admin'
            ? state.projects
            : state.projects.filter((p) => p.frontendTeamLeaderId === u.id ||
                p.backendTeamLeaderId === u.id ||
                p.assignedEmployeeIds.includes(u.id) ||
                p.salesEmployeeId === u.id ||
                state.modules.some((m) => m.projectId === p.id && m.assignedEmployeeIds.includes(u.id)) ||
                state.tasks.some((t) => t.projectId === p.id &&
                    (t.assignedEmployeeId === u.id ||
                        t.assignedByUserId === u.id ||
                        t.assignedByTeamLeaderId === u.id)));
        res.json({ projects, modules: state.modules });
    });
    app.post('/api/projects', requireAuth, (req, res) => {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Only Super Admin or Sales can register projects.' });
            return;
        }
        const state = db.get();
        const b = req.body ?? {};
        const client = state.clients.find((c) => c.id === b.clientId);
        if (!client || !b.name) {
            res.status(400).json({ error: 'Project Name and Client are required.' });
            return;
        }
        const projId = `PRJ-${pad3(state.projectCounter++)}`;
        const feLead = b.frontendTeamLeaderId
            ? state.users.find((x) => x.id === b.frontendTeamLeaderId && x.department === 'TECHNICAL' && x.status === 'Active')
            : undefined;
        const beLead = b.backendTeamLeaderId
            ? state.users.find((x) => x.id === b.backendTeamLeaderId && x.department === 'TECHNICAL' && x.status === 'Active')
            : undefined;
        const validTechIds = new Set(state.users.filter((x) => x.department === 'TECHNICAL' && x.status === 'Active').map((x) => x.id));
        const baseAssigned = Array.isArray(b.assignedEmployeeIds)
            ? Array.from(new Set(b.assignedEmployeeIds.filter((id) => typeof id === 'string' && validTechIds.has(id))))
            : [];
        if (feLead && !baseAssigned.includes(feLead.id))
            baseAssigned.push(feLead.id);
        if (beLead && !baseAssigned.includes(beLead.id))
            baseAssigned.push(beLead.id);
        const confirmationStatus = b.confirmationStatus === 'Confirmation Pending' ? 'Confirmation Pending' : 'Confirmed';
        const isConfirmedAndAssigned = confirmationStatus === 'Confirmed' && baseAssigned.length > 0;
        const newProject = {
            id: `proj-${crypto.randomUUID().slice(0, 8)}`,
            projectId: projId,
            name: String(b.name).trim(),
            clientId: client.id,
            clientName: client.name,
            businessType: client.businessType,
            description: String(b.description || '').trim(),
            requirements: String(b.requirements || '').trim(),
            startDate: String(b.startDate || todayStr()),
            expectedCompletionDate: String(b.expectedCompletionDate || '2027-03-01'),
            priority: (b.priority || 'Medium'),
            projectManagerId: b.projectManagerId || u.id,
            projectManagerName: b.projectManagerName || u.name,
            frontendTeamLeaderId: feLead?.id,
            frontendTeamLeaderName: feLead?.name,
            backendTeamLeaderId: beLead?.id,
            backendTeamLeaderName: beLead?.name,
            developmentStage: String(b.developmentStage || 'Planning & Requirements'),
            assignedEmployeeIds: baseAssigned,
            salesEmployeeId: b.salesEmployeeId || (u.department === 'SALES_MARKETING' ? u.id : undefined),
            salesEmployeeName: b.salesEmployeeName || (u.department === 'SALES_MARKETING' ? u.name : undefined),
            marketingSource: String(b.marketingSource || client.leadSource),
            quotationId: b.quotationId || undefined,
            leadId: b.leadId || undefined,
            quotationAmount: Number(b.quotationAmount || 0),
            negotiatedAmount: Number(b.negotiatedAmount || b.confirmedAmount || 0),
            confirmedAmount: Number(b.confirmedAmount || 0),
            confirmationDate: confirmationStatus === 'Confirmed' ? todayStr() : undefined,
            confirmationStatus,
            teamRosterNotes: b.teamRosterNotes ? String(b.teamRosterNotes).trim() : undefined,
            movedToTeamAt: isConfirmedAndAssigned ? new Date().toISOString() : undefined,
            movedToTeamBy: isConfirmedAndAssigned ? u.name : undefined,
            status: b.status || (confirmationStatus === 'Confirmation Pending' ? 'New' : 'Active'),
            createdAt: new Date().toISOString(),
        };
        state.projects.unshift(newProject);
        for (const empId of baseAssigned) {
            db.notify(empId, 'Project Moved to Your Team', `You have been assigned to project ${newProject.name} (${projId}).`, 'PROJECT_ASSIGNED', newProject.id);
        }
        db.addAudit(u.id, u.name, isConfirmedAndAssigned ? 'CONFIRM_AND_MOVE_PROJECT' : 'CREATE_PROJECT', 'Project', newProject.id, `Created project ${newProject.name} (${projId}) [${confirmationStatus}].`);
        db.save();
        res.status(201).json({ project: newProject });
    });
    app.put('/api/projects/:id', requireAuth, (req, res) => {
        const u = req.authUser;
        const state = db.get();
        const project = state.projects.find((p) => p.id === req.params.id);
        if (!project) {
            res.status(404).json({ error: 'Project not found.' });
            return;
        }
        const isProjectLead = isTeamLeader(u) && (project.frontendTeamLeaderId === u.id || project.backendTeamLeaderId === u.id);
        const isAdminOrSales = u.role === 'super_admin' || u.department === 'SALES_MARKETING';
        if (!isAdminOrSales && !isProjectLead) {
            res.status(403).json({ error: 'Only Super Admin, Sales, or assigned Team Leaders can update this project.' });
            return;
        }
        const b = req.body ?? {};
        const prevAssigned = new Set(project.assignedEmployeeIds);
        const validTechIds = new Set(state.users.filter((x) => x.department === 'TECHNICAL' && x.status === 'Active').map((x) => x.id));
        if (b.status)
            project.status = b.status;
        if (b.developmentStage)
            project.developmentStage = String(b.developmentStage);
        if (b.teamRosterNotes !== undefined) {
            project.teamRosterNotes = String(b.teamRosterNotes).trim() || undefined;
        }
        if (isAdminOrSales) {
            if (b.confirmationStatus) {
                project.confirmationStatus = b.confirmationStatus;
                if (b.confirmationStatus === 'Confirmed' && !project.confirmationDate) {
                    project.confirmationDate = todayStr();
                }
            }
            if (b.confirmedAmount !== undefined)
                project.confirmedAmount = Number(b.confirmedAmount);
            if (b.startDate)
                project.startDate = String(b.startDate);
            if (b.expectedCompletionDate)
                project.expectedCompletionDate = String(b.expectedCompletionDate);
            if (b.frontendTeamLeaderId !== undefined) {
                const feLead = b.frontendTeamLeaderId
                    ? state.users.find((x) => x.id === b.frontendTeamLeaderId && x.department === 'TECHNICAL' && x.status === 'Active')
                    : undefined;
                project.frontendTeamLeaderId = feLead?.id;
                project.frontendTeamLeaderName = feLead?.name;
                if (feLead) {
                    db.notify(feLead.id, 'Frontend Team Leader Assigned', `You are assigned as Frontend Team Leader for ${project.name} (${project.projectId}).`, 'PROJECT_ASSIGNED', project.id);
                }
            }
            if (b.backendTeamLeaderId !== undefined) {
                const beLead = b.backendTeamLeaderId
                    ? state.users.find((x) => x.id === b.backendTeamLeaderId && x.department === 'TECHNICAL' && x.status === 'Active')
                    : undefined;
                project.backendTeamLeaderId = beLead?.id;
                project.backendTeamLeaderName = beLead?.name;
                if (beLead) {
                    db.notify(beLead.id, 'Backend Team Leader Assigned', `You are assigned as Backend Team Leader for ${project.name} (${project.projectId}).`, 'PROJECT_ASSIGNED', project.id);
                }
            }
        }
        if (Array.isArray(b.assignedEmployeeIds)) {
            const nextIds = new Set(b.assignedEmployeeIds.filter((id) => typeof id === 'string' && validTechIds.has(id)));
            if (project.frontendTeamLeaderId)
                nextIds.add(project.frontendTeamLeaderId);
            if (project.backendTeamLeaderId)
                nextIds.add(project.backendTeamLeaderId);
            project.assignedEmployeeIds = Array.from(nextIds);
            for (const empId of project.assignedEmployeeIds) {
                if (!prevAssigned.has(empId)) {
                    db.notify(empId, 'Added to Project Team', `You have been added to ${project.name} (${project.projectId}) by ${u.name}.`, 'PROJECT_ASSIGNED', project.id);
                }
            }
        }
        if (b.moveToTeam && isAdminOrSales) {
            project.confirmationStatus = 'Confirmed';
            project.confirmationDate = project.confirmationDate || todayStr();
            if (project.status === 'New')
                project.status = 'Active';
            project.movedToTeamAt = new Date().toISOString();
            project.movedToTeamBy = u.name;
            db.addAudit(u.id, u.name, 'MOVE_PROJECT_TO_TEAM', 'Project', project.id, `Confirmed ${project.name} (${project.projectId}) and moved to team (${project.assignedEmployeeIds.length} member(s)).`);
        }
        db.save();
        res.json({ project });
    });
    app.post('/api/projects/:id/modules', requireAuth, (req, res) => {
        const state = db.get();
        const project = state.projects.find((p) => p.id === req.params.id);
        if (!project) {
            res.status(404).json({ error: 'Project not found.' });
            return;
        }
        const u = req.authUser;
        const canAddModule = u.role === 'super_admin' ||
            (isTeamLeader(u) && canTeamLeaderAccessProject(u, project));
        if (!canAddModule) {
            res.status(403).json({ error: 'Super Admin or assigned Team Leader authorization required.' });
            return;
        }
        const b = req.body ?? {};
        if (!b.name || typeof b.name !== 'string') {
            res.status(400).json({ error: 'Module name is required.' });
            return;
        }
        const assignedIds = Array.isArray(b.assignedEmployeeIds) ? b.assignedEmployeeIds : [];
        for (const eid of assignedIds) {
            if (!project.assignedEmployeeIds.includes(eid)) {
                project.assignedEmployeeIds.push(eid);
            }
        }
        const mod = {
            id: `mod-${crypto.randomUUID().slice(0, 8)}`,
            projectId: project.id,
            name: b.name.trim(),
            description: String(b.description || '').trim(),
            assignedEmployeeIds: assignedIds,
            assignedDate: todayStr(),
            startDate: String(b.startDate || todayStr()),
            expectedCompletionDate: String(b.expectedCompletionDate || project.expectedCompletionDate),
            priority: (b.priority || 'Medium'),
            estimatedHours: Number(b.estimatedHours || 16),
            status: 'Not Started',
            progress: 0,
        };
        state.modules.push(mod);
        db.save();
        res.status(201).json({ module: mod });
    });
    // --- UNIFIED DUAL-SOURCE TASK MANAGEMENT (TEAM LEADER + ADMIN + SELF-ENTRY) ---
    app.post('/api/tasks', requireAuth, (req, res) => {
        const state = db.get();
        const actor = req.authUser;
        const actorIsAdmin = actor.role === 'super_admin';
        const actorIsLeader = isTeamLeader(actor);
        if (!actorIsAdmin && !actorIsLeader) {
            res.status(403).json({ error: 'Only Team Leaders or Super Admin can officially assign tasks.' });
            return;
        }
        const b = req.body ?? {};
        const assignee = state.users.find((u) => u.id === b.assignedEmployeeId);
        const projectLookup = String(b.projectId || b.projectCode || '').trim();
        const project = state.projects.find((p) => p.id === projectLookup || p.projectId.toLowerCase() === projectLookup.toLowerCase());
        const mod = project
            ? state.modules.find((m) => m.id === b.moduleId && m.projectId === project.id) ||
                state.modules.find((m) => m.projectId === project.id)
            : undefined;
        if (!assignee || !project || !b.title || typeof b.title !== 'string' || !b.title.trim()) {
            res.status(400).json({ error: 'Target employee, valid project (or Project ID), and task title are required.' });
            return;
        }
        if (actorIsLeader && !canTeamLeaderAccessProject(actor, project) && !b.isOutsideProjectWork) {
            res.status(403).json({ error: 'You are not assigned to lead this project. Enable cross-project assignment if assigning external support.' });
            return;
        }
        const wasAlreadyOnProject = project.assignedEmployeeIds.includes(assignee.id);
        const isOutsideProjectWork = Boolean(b.isOutsideProjectWork) || !wasAlreadyOnProject;
        if (!wasAlreadyOnProject && !b.isOutsideProjectWork) {
            project.assignedEmployeeIds.push(assignee.id);
        }
        const now = new Date().toISOString();
        const taskId = `TSK-${pad3(state.taskCounter++)}`;
        const assignerTrack = getTeamLeaderTrackLabel(actor);
        const sourceType = actorIsAdmin ? 'admin_assigned' : 'team_leader_assigned';
        const task = {
            id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
            taskId,
            taskSource: sourceType,
            originalSource: sourceType,
            createdByUserId: actor.id,
            createdByName: actor.name,
            createdByRole: actor.role,
            projectId: project.id,
            projectName: project.name,
            projectCode: project.projectId,
            moduleId: mod?.id || 'general-module',
            moduleName: mod?.name || 'General Development',
            title: b.title.trim(),
            description: String(b.description || '').trim(),
            taskType: String(b.taskType || (actorIsLeader ? assignerTrack : 'Development')),
            assignedEmployeeId: assignee.id,
            assignedEmployeeName: assignee.name,
            assignedByUserId: actor.id,
            assignedByName: actor.name,
            assignedByTeamLeaderId: actorIsLeader ? actor.id : undefined,
            assignedByTeamLeaderName: actorIsLeader ? actor.name : undefined,
            assignedByTeamLeaderTrack: assignerTrack,
            instructedBySourceName: `${assignerTrack} Â· ${actor.name}`,
            isOutsideProjectWork,
            outsideProjectNote: b.outsideProjectNote ? String(b.outsideProjectNote).trim() : undefined,
            approvalStatus: 'not_required',
            completionReviewStatus: 'not_submitted',
            priority: (b.priority || 'Medium'),
            assignedDate: todayStr(),
            startDate: String(b.startDate || todayStr()),
            deadline: String(b.deadline || mod?.expectedCompletionDate || project.expectedCompletionDate),
            estimatedHours: Number(b.estimatedHours || 8),
            progressPercentage: 0,
            status: 'Assigned',
            updates: [],
            comments: [],
            history: [
                {
                    id: `th-${crypto.randomUUID().slice(0, 8)}`,
                    actorId: actor.id,
                    actorName: actor.name,
                    action: 'TASK_ASSIGNED',
                    details: `${assignerTrack} (${actor.name}) assigned ${taskId} to ${assignee.name} on ${project.projectId}${isOutsideProjectWork ? ' [Cross-Project / Outside Core Team]' : ''}.`,
                    createdAt: now,
                },
            ],
            createdAt: now,
            updatedAt: now,
        };
        state.tasks.unshift(task);
        db.notify(assignee.id, 'New Task Assigned', `${assignerTrack} (${actor.name}) assigned "${task.title}" under ${project.projectId} Â· ${project.name}.`, 'TASK_ASSIGNED', task.id);
        if (!actorIsAdmin) {
            db.notifyAdmins('Team Leader Assigned Task', `${actor.name} (${assignerTrack}) assigned "${task.title}" to ${assignee.name} on ${project.projectId}.`, 'TASK_ASSIGNED', task.id);
        }
        db.addAudit(actor.id, actor.name, 'ASSIGN_TASK', 'Task', task.id, `Assigned ${taskId} to ${assignee.employeeId} (${assignerTrack}).`);
        db.save();
        res.status(201).json({ task });
    });
    app.post('/api/tasks/self', requireAuth, (req, res) => {
        const state = db.get();
        const emp = req.authUser;
        const b = req.body ?? {};
        if (!b.title || typeof b.title !== 'string' || !b.title.trim()) {
            res.status(400).json({ error: 'Task title is required.' });
            return;
        }
        const project = state.projects.find((p) => p.id === b.projectId);
        const mod = project ? state.modules.find((m) => m.id === b.moduleId && m.projectId === project.id) : undefined;
        const hasValidLink = Boolean(project);
        if (!hasValidLink && (!b.proposedProjectNote || !String(b.proposedProjectNote).trim())) {
            res.status(400).json({ error: 'Select an accessible Project, or enter a Project/Module Access Request note.' });
            return;
        }
        const instructedLeader = b.instructedByTeamLeaderId
            ? state.users.find((u) => u.id === b.instructedByTeamLeaderId)
            : undefined;
        const trackLabel = b.assignedByTeamLeaderTrack
            ? String(b.assignedByTeamLeaderTrack).trim()
            : instructedLeader
                ? getTeamLeaderTrackLabel(instructedLeader)
                : String(b.selfEntryReason || 'Self-Initiated');
        const sourceDisplayName = b.instructedBySourceName
            ? String(b.instructedBySourceName).trim()
            : instructedLeader
                ? `${trackLabel} Â· ${instructedLeader.name}`
                : trackLabel;
        const now = new Date().toISOString();
        const taskId = `TSK-${pad3(state.taskCounter++)}`;
        const task = {
            id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
            taskId,
            taskSource: 'employee_created',
            originalSource: 'employee_created',
            createdByUserId: emp.id,
            createdByName: emp.name,
            createdByRole: emp.role,
            projectId: project ? project.id : 'unlinked-review',
            projectName: project ? project.name : 'Pending Project Link',
            projectCode: project ? project.projectId : undefined,
            moduleId: mod ? mod.id : 'general-module',
            moduleName: mod ? mod.name : project ? 'General Development' : 'Pending Module Link',
            proposedProjectNote: b.proposedProjectNote ? String(b.proposedProjectNote).trim() : undefined,
            title: b.title.trim(),
            description: String(b.description || '').trim(),
            taskType: String(b.taskType || 'Self-Initiated Work'),
            assignedEmployeeId: emp.id,
            assignedEmployeeName: emp.name,
            assignedByTeamLeaderId: instructedLeader?.id,
            assignedByTeamLeaderName: instructedLeader?.name,
            assignedByTeamLeaderTrack: trackLabel,
            instructedBySourceName: sourceDisplayName,
            selfEntryReason: String(b.selfEntryReason || trackLabel),
            approvalStatus: 'pending_review',
            completionReviewStatus: 'not_submitted',
            priority: (b.priority || 'Medium'),
            assignedDate: todayStr(),
            startDate: String(b.startDate || todayStr()),
            deadline: String(b.deadline || todayStr()),
            estimatedHours: Number(b.estimatedHours || 4),
            progressPercentage: Number(b.progressPercentage || 0),
            status: (b.status || 'In Progress'),
            updates: [],
            comments: [],
            history: [
                {
                    id: `th-${crypto.randomUUID().slice(0, 8)}`,
                    actorId: emp.id,
                    actorName: emp.name,
                    action: 'SELF_TASK_CREATED',
                    details: `Employee created task entry (${sourceDisplayName}). Pending review.`,
                    createdAt: now,
                },
            ],
            createdAt: now,
            updatedAt: now,
        };
        state.tasks.unshift(task);
        db.notifyAdmins('New Employee Self-Entry Task', `${emp.name} (${emp.employeeId}) logged "${task.title}" (${sourceDisplayName}).`, 'SELF_TASK_CREATED', task.id);
        if (instructedLeader && instructedLeader.id !== emp.id) {
            db.notify(instructedLeader.id, 'Developer Logged Task Under Your Guidance', `${emp.name} logged "${task.title}" citing ${sourceDisplayName}.`, 'SELF_TASK_CREATED', task.id);
        }
        if (project) {
            for (const leadId of [project.frontendTeamLeaderId, project.backendTeamLeaderId]) {
                if (leadId && leadId !== emp.id && leadId !== instructedLeader?.id) {
                    db.notify(leadId, 'Project Self-Entry Task Logged', `${emp.name} logged "${task.title}" on ${project.projectId}.`, 'SELF_TASK_CREATED', task.id);
                }
            }
        }
        db.addAudit(emp.id, emp.name, 'CREATE_SELF_TASK', 'Task', task.id, `Employee self-entered task ${taskId} (${sourceDisplayName}).`);
        db.save();
        res.status(201).json({ task });
    });
    app.get('/api/tasks/my-tasks', requireAuth, (req, res) => {
        const u = req.authUser;
        const tasks = db.get().tasks.filter((t) => t.assignedEmployeeId === u.id || t.createdByUserId === u.id);
        res.json({ tasks });
    });
    app.get('/api/tasks/team-leader', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin') {
            res.json({ tasks: state.tasks });
            return;
        }
        if (!isTeamLeader(u)) {
            res.status(403).json({ error: 'Team Leader authorization required.' });
            return;
        }
        const ledProjectIds = new Set(state.projects
            .filter((p) => p.frontendTeamLeaderId === u.id || p.backendTeamLeaderId === u.id)
            .map((p) => p.id));
        const tasks = state.tasks.filter((t) => t.assignedEmployeeId === u.id ||
            t.createdByUserId === u.id ||
            t.assignedByUserId === u.id ||
            t.assignedByTeamLeaderId === u.id ||
            ledProjectIds.has(t.projectId));
        res.json({ tasks });
    });
    app.get('/api/tasks/admin', requireAuth, requireAdmin, (_req, res) => {
        res.json({ tasks: db.get().tasks });
    });
    app.put('/api/tasks/:id', requireAuth, (req, res) => {
        const state = db.get();
        const task = state.tasks.find((t) => t.id === req.params.id);
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const u = req.authUser;
        const isAdmin = u.role === 'super_admin';
        const isLeaderManager = isTeamLeader(u) && canTeamLeaderManageTask(u, task, state.projects);
        if (!isAdmin && !isLeaderManager && task.assignedEmployeeId !== u.id && task.createdByUserId !== u.id) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const b = req.body ?? {};
        const now = new Date().toISOString();
        const changes = [];
        if (isAdmin || isLeaderManager) {
            if (b.title) {
                task.title = String(b.title).trim();
                changes.push('title');
            }
            if (b.description !== undefined) {
                task.description = String(b.description);
                changes.push('description');
            }
            if (b.priority) {
                task.priority = b.priority;
                changes.push(`priority -> ${b.priority}`);
            }
            if (b.deadline) {
                task.deadline = String(b.deadline);
                changes.push(`deadline -> ${b.deadline}`);
            }
            if (b.assignedEmployeeId) {
                const emp = state.users.find((x) => x.id === b.assignedEmployeeId);
                if (emp) {
                    task.assignedEmployeeId = emp.id;
                    task.assignedEmployeeName = emp.name;
                    changes.push(`owner -> ${emp.name}`);
                }
            }
        }
        else if (task.taskSource === 'employee_created') {
            if (b.title) {
                task.title = String(b.title).trim();
                changes.push('title');
            }
            if (b.description !== undefined) {
                task.description = String(b.description);
                changes.push('description');
            }
        }
        if (b.status && ['Not Started', 'In Progress', 'Waiting', 'Blocked'].includes(b.status)) {
            task.status = b.status;
            changes.push(`status -> ${b.status}`);
        }
        if (b.progressPercentage !== undefined) {
            task.progressPercentage = Math.min(100, Math.max(0, Number(b.progressPercentage)));
            changes.push(`progress -> ${task.progressPercentage}%`);
        }
        if (changes.length > 0) {
            task.updatedAt = now;
            task.history.unshift({
                id: `th-${crypto.randomUUID().slice(0, 8)}`,
                actorId: u.id,
                actorName: u.name,
                action: 'TASK_UPDATED',
                details: `Updated: ${changes.join(', ')}`,
                createdAt: now,
            });
            db.save();
        }
        res.json({ task });
    });
    app.post('/api/tasks/:id/updates', requireAuth, (req, res) => {
        const state = db.get();
        const task = state.tasks.find((t) => t.id === req.params.id);
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const u = req.authUser;
        const isLeaderManager = isTeamLeader(u) && canTeamLeaderManageTask(u, task, state.projects);
        if (u.role !== 'super_admin' && !isLeaderManager && task.assignedEmployeeId !== u.id) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const b = req.body ?? {};
        const now = new Date().toISOString();
        const pct = Math.min(100, Math.max(0, Number(b.progressPercentage ?? task.progressPercentage)));
        const update = {
            id: `tu-${crypto.randomUUID().slice(0, 8)}`,
            authorId: u.id,
            authorName: u.name,
            progressPercentage: pct,
            completedWork: String(b.completedWork || '').trim(),
            pendingWork: String(b.pendingWork || '').trim(),
            issues: String(b.issues || '').trim(),
            nextSteps: String(b.nextSteps || '').trim(),
            createdAt: now,
        };
        task.updates.unshift(update);
        task.progressPercentage = pct;
        if (b.status)
            task.status = b.status;
        else if (task.status === 'Assigned' || task.status === 'Not Started')
            task.status = 'In Progress';
        task.updatedAt = now;
        task.history.unshift({
            id: `th-${crypto.randomUUID().slice(0, 8)}`,
            actorId: u.id,
            actorName: u.name,
            action: 'PROGRESS_UPDATE',
            details: `Progress updated to ${pct}% (${task.status}).`,
            createdAt: now,
        });
        db.save();
        res.status(201).json({ task, update });
    });
    app.post('/api/tasks/:id/submit', requireAuth, (req, res) => {
        const state = db.get();
        const task = state.tasks.find((t) => t.id === req.params.id);
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const u = req.authUser;
        if (u.role !== 'super_admin' && task.assignedEmployeeId !== u.id) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const now = new Date().toISOString();
        const b = req.body ?? {};
        task.progressPercentage = Number(b.progressPercentage ?? 100);
        task.status = 'Under Review';
        task.completionReviewStatus =
            task.completionReviewStatus === 'changes_requested' ? 'resubmitted' : 'submitted';
        task.updatedAt = now;
        if (b.completedWork) {
            task.updates.unshift({
                id: `tu-${crypto.randomUUID().slice(0, 8)}`,
                authorId: u.id,
                authorName: u.name,
                progressPercentage: task.progressPercentage,
                completedWork: String(b.completedWork).trim(),
                pendingWork: '',
                issues: '',
                nextSteps: 'Submitted for Team Leader & Super Admin review.',
                createdAt: now,
            });
        }
        task.history.unshift({
            id: `th-${crypto.randomUUID().slice(0, 8)}`,
            actorId: u.id,
            actorName: u.name,
            action: 'SUBMITTED_FOR_REVIEW',
            details: 'Submitted task deliverables for completion review.',
            createdAt: now,
        });
        db.notifyAdmins('Task Submitted for Review', `${u.name} submitted "${task.title}" (${task.taskId}) for approval.`, 'TASK_SUBMITTED', task.id);
        const project = state.projects.find((p) => p.id === task.projectId);
        const notifyLeads = new Set([task.assignedByTeamLeaderId, project?.frontendTeamLeaderId, project?.backendTeamLeaderId].filter((x) => Boolean(x) && x !== u.id));
        for (const lid of notifyLeads) {
            db.notify(lid, 'Team Deliverable Submitted', `${u.name} submitted "${task.title}" (${task.taskId}) for review.`, 'TASK_SUBMITTED', task.id);
        }
        db.save();
        res.json({ task });
    });
    app.patch('/api/tasks/:id/review', requireAuth, (req, res) => {
        const state = db.get();
        const task = state.tasks.find((t) => t.id === req.params.id);
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const reviewer = req.authUser;
        const reviewerIsAdmin = reviewer.role === 'super_admin';
        const reviewerIsLeader = isTeamLeader(reviewer) && canTeamLeaderManageTask(reviewer, task, state.projects);
        if (!reviewerIsAdmin && !reviewerIsLeader) {
            res.status(403).json({ error: 'Only Super Admin or the responsible Team Leader can review this task.' });
            return;
        }
        const { reviewType, decision, remarks, convertToAdminAssigned } = req.body ?? {};
        const now = new Date().toISOString();
        const reviewerTrack = getTeamLeaderTrackLabel(reviewer);
        if (reviewType === 'entry') {
            const validEntry = ['approved', 'rejected', 'changes_requested'];
            if (!validEntry.includes(decision)) {
                res.status(400).json({ error: 'Invalid entry review decision.' });
                return;
            }
            task.approvalStatus = decision;
            task.reviewedBy = reviewer.name;
            task.reviewedAt = now;
            task.reviewRemarks = String(remarks || '').trim();
            if (convertToAdminAssigned && decision === 'approved') {
                task.taskSource = reviewerIsAdmin ? 'admin_assigned' : 'team_leader_assigned';
                task.assignedByUserId = reviewer.id;
                task.assignedByName = reviewer.name;
                task.assignedByTeamLeaderTrack = reviewerTrack;
                if (!reviewerIsAdmin) {
                    task.assignedByTeamLeaderId = reviewer.id;
                    task.assignedByTeamLeaderName = reviewer.name;
                }
            }
            if (decision === 'rejected') {
                task.status = 'Cancelled';
            }
            task.history.unshift({
                id: `th-${crypto.randomUUID().slice(0, 8)}`,
                actorId: reviewer.id,
                actorName: reviewer.name,
                action: 'ENTRY_REVIEW',
                details: `${reviewerTrack} (${reviewer.name}) marked entry as ${decision}${convertToAdminAssigned ? ' (converted to official task)' : ''}. ${remarks || ''}`,
                createdAt: now,
            });
            db.notify(task.assignedEmployeeId, 'Task Entry Reviewed', `${reviewerTrack} (${reviewer.name}) marked "${task.title}" as ${decision}.`, 'TASK_REVIEWED', task.id);
        }
        else if (reviewType === 'completion') {
            const validComp = ['approved', 'changes_requested', 'under_review'];
            if (!validComp.includes(decision)) {
                res.status(400).json({ error: 'Invalid completion review decision.' });
                return;
            }
            task.completionReviewStatus = decision;
            task.reviewedBy = reviewer.name;
            task.reviewedAt = now;
            task.reviewRemarks = String(remarks || '').trim();
            if (decision === 'approved') {
                task.status = 'Completed';
                task.progressPercentage = 100;
                const mod = state.modules.find((m) => m.id === task.moduleId);
                if (mod) {
                    const modTasks = state.tasks.filter((t) => t.moduleId === mod.id && t.status !== 'Cancelled');
                    if (modTasks.length > 0) {
                        const avg = Math.round(modTasks.reduce((s, t) => s + t.progressPercentage, 0) / modTasks.length);
                        mod.progress = avg;
                        if (avg >= 100)
                            mod.status = 'Completed';
                        else if (avg > 0)
                            mod.status = 'In Progress';
                    }
                }
            }
            else if (decision === 'changes_requested') {
                task.status = 'Changes Requested';
            }
            else {
                task.status = 'Under Review';
            }
            task.history.unshift({
                id: `th-${crypto.randomUUID().slice(0, 8)}`,
                actorId: reviewer.id,
                actorName: reviewer.name,
                action: 'COMPLETION_REVIEW',
                details: `${reviewerTrack} (${reviewer.name}): Deliverable ${decision}. ${remarks || ''}`,
                createdAt: now,
            });
            db.notify(task.assignedEmployeeId, 'Deliverable Review Update', `"${task.title}" review by ${reviewer.name}: ${decision}.`, 'WORK_REVIEWED', task.id);
        }
        else {
            res.status(400).json({ error: 'reviewType must be entry or completion.' });
            return;
        }
        task.updatedAt = now;
        db.save();
        res.json({ task });
    });
    app.post('/api/tasks/:id/comments', requireAuth, (req, res) => {
        const task = db.get().tasks.find((t) => t.id === req.params.id);
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const u = req.authUser;
        const { message } = req.body ?? {};
        if (!message || typeof message !== 'string' || !message.trim()) {
            res.status(400).json({ error: 'Comment message cannot be empty.' });
            return;
        }
        const comment = {
            id: `tc-${crypto.randomUUID().slice(0, 8)}`,
            authorId: u.id,
            authorName: u.name,
            authorRole: u.role,
            message: message.trim(),
            createdAt: new Date().toISOString(),
        };
        task.comments.push(comment);
        task.updatedAt = new Date().toISOString();
        db.save();
        res.status(201).json({ task, comment });
    });
    // --- DAILY WORK REPORTS & TEAM LEADER DAILY COMPLETION MARKING ---
    app.get('/api/daily-work-reports', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin') {
            res.json({ records: state.dailyWorkReports });
            return;
        }
        if (isTeamLeader(u)) {
            const ledProjectIds = new Set(state.projects
                .filter((p) => p.frontendTeamLeaderId === u.id || p.backendTeamLeaderId === u.id)
                .map((p) => p.id));
            const teamTaskIds = new Set(state.tasks
                .filter((t) => t.assignedByUserId === u.id || t.assignedByTeamLeaderId === u.id)
                .map((t) => t.id));
            const records = state.dailyWorkReports.filter((r) => r.employeeId === u.id || ledProjectIds.has(r.projectId) || teamTaskIds.has(r.taskId));
            res.json({ records });
            return;
        }
        res.json({ records: state.dailyWorkReports.filter((r) => r.employeeId === u.id) });
    });
    app.post('/api/daily-work-reports', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        const project = state.projects.find((p) => p.id === b.projectId);
        const mod = state.modules.find((m) => m.id === b.moduleId);
        const task = state.tasks.find((t) => t.id === b.taskId);
        if (!project || !b.workDescription) {
            res.status(400).json({ error: 'Project and Work Description are required.' });
            return;
        }
        let attachmentUrl;
        let attachmentName;
        if (b.attachmentData && typeof b.attachmentData === 'string') {
            try {
                const saved = saveUploadedFile(b.attachmentData, String(b.attachmentName || 'report-file.zip'), state.settings.maxFileSizeMb);
                attachmentUrl = saved.fileName;
                attachmentName = saved.originalName;
            }
            catch (err) {
                res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid attachment.' });
                return;
            }
        }
        const report = {
            id: `dwr-${crypto.randomUUID().slice(0, 8)}`,
            employeeId: u.id,
            employeeName: u.name,
            designation: u.designation,
            date: String(b.date || todayStr()),
            projectId: project.id,
            projectName: project.name,
            projectCode: project.projectId,
            moduleId: mod?.id || '',
            moduleName: mod?.name || 'General',
            taskId: task?.id || '',
            taskTitle: task?.title || String(b.taskTitle || 'Daily Task'),
            workStartTime: String(b.workStartTime || '09:30'),
            workEndTime: String(b.workEndTime || '18:30'),
            workDescription: String(b.workDescription).trim(),
            progressPercentage: Math.min(100, Math.max(0, Number(b.progressPercentage || 0))),
            estimatedHours: Number(b.estimatedHours || 8),
            actualHours: Number(b.actualHours || 8),
            issues: String(b.issues || 'None').trim(),
            nextDayPlan: String(b.nextDayPlan || '').trim(),
            attachmentUrl,
            attachmentName,
            verifiedStatus: 'Pending Check',
            createdAt: new Date().toISOString(),
        };
        state.dailyWorkReports.unshift(report);
        for (const lid of [project.frontendTeamLeaderId, project.backendTeamLeaderId]) {
            if (lid && lid !== u.id) {
                db.notify(lid, 'Daily Work Report Submitted', `${u.name} logged daily work on ${project.projectId} (${report.progressPercentage}%).`, 'DAILY_REPORT', report.id);
            }
        }
        db.save();
        res.status(201).json({ report });
    });
    app.post('/api/daily-work-reports/team-mark', requireAuth, (req, res) => {
        const state = db.get();
        const actor = req.authUser;
        if (actor.role !== 'super_admin' && !isTeamLeader(actor)) {
            res.status(403).json({ error: 'Only Team Leaders or Super Admin can mark team daily work.' });
            return;
        }
        const b = req.body ?? {};
        const emp = state.users.find((u) => u.id === b.employeeId);
        const projectLookup = String(b.projectId || b.projectCode || '').trim();
        const project = state.projects.find((p) => p.id === projectLookup || p.projectId.toLowerCase() === projectLookup.toLowerCase());
        const task = state.tasks.find((t) => t.id === b.taskId);
        const mod = project ? state.modules.find((m) => m.id === (b.moduleId || task?.moduleId)) : undefined;
        if (!emp || !project || !b.workDescription || !String(b.workDescription).trim()) {
            res.status(400).json({ error: 'Employee, Project, and Completed Work summary are required.' });
            return;
        }
        const now = new Date().toISOString();
        const verifiedStatus = ['Marked Complete', 'In Progress', 'Needs Follow-up'].includes(b.verifiedStatus)
            ? b.verifiedStatus
            : 'Marked Complete';
        const report = {
            id: `dwr-${crypto.randomUUID().slice(0, 8)}`,
            employeeId: emp.id,
            employeeName: emp.name,
            designation: emp.designation,
            date: String(b.date || todayStr()),
            projectId: project.id,
            projectName: project.name,
            projectCode: project.projectId,
            moduleId: mod?.id || '',
            moduleName: mod?.name || 'General',
            taskId: task?.id || '',
            taskTitle: task?.title || String(b.taskTitle || 'Team Leader Marked Daily Work'),
            workStartTime: String(b.workStartTime || '09:30'),
            workEndTime: String(b.workEndTime || '18:30'),
            workDescription: String(b.workDescription).trim(),
            progressPercentage: Math.min(100, Math.max(0, Number(b.progressPercentage ?? 100))),
            estimatedHours: Number(b.estimatedHours || 8),
            actualHours: Number(b.actualHours || 8),
            issues: String(b.issues || 'None').trim(),
            nextDayPlan: String(b.nextDayPlan || '').trim(),
            verifiedStatus,
            markedByTeamLeaderId: actor.id,
            markedByTeamLeaderName: actor.name,
            teamLeaderRemarks: String(b.teamLeaderRemarks || '').trim(),
            verifiedAt: now,
            createdAt: now,
        };
        state.dailyWorkReports.unshift(report);
        db.notifyAdmins('Team Daily Work Marked', `${actor.name} marked ${verifiedStatus} for ${emp.name} on ${project.projectId}.`, 'DAILY_REPORT', report.id);
        db.notify(emp.id, 'Daily Work Verified by Team Leader', `${actor.name} marked your work on ${project.projectId} as ${verifiedStatus}.`, 'DAILY_REPORT', report.id);
        db.save();
        res.status(201).json({ report });
    });
    app.patch('/api/daily-work-reports/:id/verify', requireAuth, (req, res) => {
        const state = db.get();
        const actor = req.authUser;
        if (actor.role !== 'super_admin' && !isTeamLeader(actor)) {
            res.status(403).json({ error: 'Only Team Leaders or Super Admin can verify daily work.' });
            return;
        }
        const report = state.dailyWorkReports.find((r) => r.id === req.params.id);
        if (!report) {
            res.status(404).json({ error: 'Daily work report not found.' });
            return;
        }
        const { verifiedStatus, teamLeaderRemarks } = req.body ?? {};
        if (!['Marked Complete', 'In Progress', 'Needs Follow-up'].includes(verifiedStatus)) {
            res.status(400).json({ error: 'Invalid daily work verification status.' });
            return;
        }
        report.verifiedStatus = verifiedStatus;
        report.markedByTeamLeaderId = actor.id;
        report.markedByTeamLeaderName = actor.name;
        report.teamLeaderRemarks = typeof teamLeaderRemarks === 'string' ? teamLeaderRemarks.trim() : report.teamLeaderRemarks;
        report.verifiedAt = new Date().toISOString();
        db.notify(report.employeeId, 'Daily Work Status Updated', `${actor.name} marked your ${report.date} report on ${report.projectName} as ${verifiedStatus}.`, 'DAILY_REPORT', report.id);
        db.save();
        res.json({ report });
    });
    // --- FILE SUBMISSIONS ---
    app.get('/api/files', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        if (u.role === 'super_admin') {
            res.json({ files: state.files });
            return;
        }
        if (isTeamLeader(u)) {
            const ledProjectIds = new Set(state.projects
                .filter((p) => p.frontendTeamLeaderId === u.id || p.backendTeamLeaderId === u.id)
                .map((p) => p.id));
            const teamTaskIds = new Set(state.tasks
                .filter((t) => t.assignedByUserId === u.id || t.assignedByTeamLeaderId === u.id)
                .map((t) => t.id));
            const files = state.files.filter((f) => f.employeeId === u.id || ledProjectIds.has(f.projectId) || teamTaskIds.has(f.taskId));
            res.json({ files });
            return;
        }
        res.json({ files: state.files.filter((f) => f.employeeId === u.id) });
    });
    app.post('/api/files/upload', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const b = req.body ?? {};
        if (!b.fileData || !b.originalName) {
            res.status(400).json({ error: 'File payload and original filename are required.' });
            return;
        }
        let saved;
        try {
            saved = saveUploadedFile(b.fileData, String(b.originalName), state.settings.maxFileSizeMb);
        }
        catch (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
            return;
        }
        const project = state.projects.find((p) => p.id === b.projectId);
        const mod = state.modules.find((m) => m.id === b.moduleId);
        const task = state.tasks.find((t) => t.id === b.taskId);
        const prevVersions = state.files.filter((f) => f.taskId === (task?.id || '') && f.originalName === saved.originalName).length;
        const record = {
            id: `fil-${crypto.randomUUID().slice(0, 8)}`,
            fileName: saved.fileName,
            originalName: saved.originalName,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
            url: `/api/files/${saved.fileName}`,
            employeeId: u.id,
            employeeName: u.name,
            projectId: project?.id || '',
            projectName: project?.name || 'General',
            moduleId: mod?.id || '',
            moduleName: mod?.name || 'General',
            taskId: task?.id || '',
            taskTitle: task?.title || 'Deliverable',
            version: prevVersions + 1,
            description: String(b.description || '').trim(),
            status: 'Submitted',
            uploadedAt: new Date().toISOString(),
        };
        state.files.unshift(record);
        db.notifyAdmins('New File Submission', `${u.name} uploaded ${saved.originalName} (v${record.version}) for ${record.projectName}.`, 'FILE_UPLOAD', record.id);
        if (project) {
            for (const lid of [project.frontendTeamLeaderId, project.backendTeamLeaderId]) {
                if (lid && lid !== u.id) {
                    db.notify(lid, 'Team Deliverable File Uploaded', `${u.name} uploaded ${saved.originalName} on ${project.projectId} for review.`, 'FILE_UPLOAD', record.id);
                }
            }
        }
        db.save();
        res.status(201).json({ file: record });
    });
    app.get('/api/files/:id/download', requireAuth, (req, res) => {
        const state = db.get();
        const file = state.files.find((f) => f.id === req.params.id);
        if (!file) {
            res.status(404).json({ error: 'File not found.' });
            return;
        }
        const u = req.authUser;
        const project = state.projects.find((p) => p.id === file.projectId);
        const task = state.tasks.find((t) => t.id === file.taskId);
        const isTeamLeadReviewer = isTeamLeader(u) &&
            (project?.frontendTeamLeaderId === u.id ||
                project?.backendTeamLeaderId === u.id ||
                task?.assignedByUserId === u.id ||
                task?.assignedByTeamLeaderId === u.id);
        if (u.role !== 'super_admin' && !isTeamLeadReviewer && file.employeeId !== u.id) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const safePath = resolveSafeFilePath(file.fileName);
        if (!safePath || !fs.existsSync(safePath)) {
            res.status(404).json({ error: 'Stored file missing.' });
            return;
        }
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.download(safePath, file.originalName);
    });
    app.patch('/api/files/:id/status', requireAuth, (req, res) => {
        const state = db.get();
        const file = state.files.find((f) => f.id === req.params.id);
        if (!file) {
            res.status(404).json({ error: 'File not found.' });
            return;
        }
        const actor = req.authUser;
        const project = state.projects.find((p) => p.id === file.projectId);
        const task = state.tasks.find((t) => t.id === file.taskId);
        const isTeamLeadReviewer = isTeamLeader(actor) &&
            (project?.frontendTeamLeaderId === actor.id ||
                project?.backendTeamLeaderId === actor.id ||
                task?.assignedByUserId === actor.id ||
                task?.assignedByTeamLeaderId === actor.id ||
                file.employeeId === actor.id);
        if (actor.role !== 'super_admin' && !isTeamLeadReviewer) {
            res.status(403).json({ error: 'Super Admin or responsible Team Leader authorization required.' });
            return;
        }
        const { status, reviewRemarks } = req.body ?? {};
        if (!['Submitted', 'Reviewed', 'Changes Requested', 'Approved'].includes(status)) {
            res.status(400).json({ error: 'Invalid file status.' });
            return;
        }
        file.status = status;
        file.reviewedByName = actor.name;
        file.reviewRemarks = typeof reviewRemarks === 'string' ? reviewRemarks.trim() : file.reviewRemarks;
        file.reviewedAt = new Date().toISOString();
        db.notify(file.employeeId, 'Deliverable File Checked', `${actor.name} marked "${file.originalName}" as ${status}.`, 'FILE_REVIEWED', file.id);
        db.save();
        res.json({ file });
    });
    app.delete('/api/files/:id', requireAuth, (req, res) => {
        const state = db.get();
        const idx = state.files.findIndex((f) => f.id === req.params.id);
        if (idx === -1) {
            res.status(404).json({ error: 'File not found.' });
            return;
        }
        const file = state.files[idx];
        const u = req.authUser;
        if (u.role !== 'super_admin' && (file.employeeId !== u.id || file.status === 'Approved')) {
            res.status(403).json({ error: 'Permission denied to delete this file.' });
            return;
        }
        state.files.splice(idx, 1);
        db.addAudit(u.id, u.name, 'DELETE_FILE', 'File', file.id, `Removed ${file.originalName} (v${file.version}).`);
        db.save();
        res.json({ ok: true });
    });
    // --- PAYMENTS & FINANCIALS ---
    app.get('/api/payments', requireAuth, (req, res) => {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Financial records are restricted to Sales & Super Admin.' });
            return;
        }
        res.json({ records: db.get().payments });
    });
    app.post('/api/payments', requireAuth, (req, res) => {
        const u = req.authUser;
        if (u.role !== 'super_admin' && u.department !== 'SALES_MARKETING') {
            res.status(403).json({ error: 'Only Sales or Super Admin can log payments.' });
            return;
        }
        const state = db.get();
        const b = req.body ?? {};
        const project = state.projects.find((p) => p.id === b.projectId);
        const amount = Number(b.amount || 0);
        if (!project || amount <= 0) {
            res.status(400).json({ error: 'Valid project and positive payment amount are required.' });
            return;
        }
        const payment = {
            id: `pay-${crypto.randomUUID().slice(0, 8)}`,
            paymentId: `PAY-${pad3(state.paymentCounter++)}`,
            projectId: project.id,
            projectName: project.name,
            clientId: project.clientId,
            clientName: project.clientName,
            paymentDate: String(b.paymentDate || todayStr()),
            amount,
            paymentMode: b.paymentMode || 'Bank Transfer',
            transactionRef: String(b.transactionRef || '').trim(),
            status: u.role === 'super_admin' ? 'Verified' : 'Pending Verification',
            verifiedBy: u.role === 'super_admin' ? u.name : undefined,
            verifiedAt: u.role === 'super_admin' ? new Date().toISOString() : undefined,
            remarks: String(b.remarks || '').trim(),
            createdBy: u.name,
            createdAt: new Date().toISOString(),
        };
        state.payments.unshift(payment);
        if (u.role !== 'super_admin') {
            db.notifyAdmins('Payment Pending Verification', `${u.name} recorded ${state.settings.currencySymbol}${amount} for ${project.name}.`, 'PAYMENT_VERIFY', payment.id);
        }
        db.save();
        res.status(201).json({ payment });
    });
    app.patch('/api/payments/:id/verify', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const payment = state.payments.find((p) => p.id === req.params.id);
        if (!payment) {
            res.status(404).json({ error: 'Payment not found.' });
            return;
        }
        const { status } = req.body ?? {};
        if (!['Verified', 'Rejected', 'Refunded'].includes(status)) {
            res.status(400).json({ error: 'Invalid payment verification status.' });
            return;
        }
        payment.status = status;
        payment.verifiedBy = req.authUser.name;
        payment.verifiedAt = new Date().toISOString();
        db.addAudit(req.authUser.id, req.authUser.name, 'VERIFY_PAYMENT', 'Payment', payment.id, `Set ${payment.paymentId} status to ${status}.`);
        db.save();
        res.json({ payment });
    });
    // --- NOTIFICATIONS, AUDIT LOGS & SETTINGS ---
    app.get('/api/notifications', requireAuth, (req, res) => {
        const records = db.get().notifications.filter((n) => n.recipientUserId === req.authUser.id);
        res.json({ notifications: records });
    });
    app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
        const n = db.get().notifications.find((x) => x.id === req.params.id && x.recipientUserId === req.authUser.id);
        if (n) {
            n.isRead = true;
            db.save();
        }
        res.json({ ok: true });
    });
    app.post('/api/notifications/read-all', requireAuth, (req, res) => {
        for (const n of db.get().notifications) {
            if (n.recipientUserId === req.authUser.id)
                n.isRead = true;
        }
        db.save();
        res.json({ ok: true });
    });
    // --- TRAINING CLASSES & DEVELOPER GROWTH ---
    app.get('/api/training-classes', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin'
            ? state.trainingClasses
            : state.trainingClasses.filter((c) => c.targetDepartment === 'ALL' || c.targetDepartment === u.department);
        res.json({ records });
    });
    app.post('/api/training-classes', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const admin = req.authUser;
        const b = req.body ?? {};
        if (!b.title || typeof b.title !== 'string' || !b.title.trim()) {
            res.status(400).json({ error: 'Class title is required.' });
            return;
        }
        const targetDept = b.targetDepartment === 'TECHNICAL' || b.targetDepartment === 'SALES_MARKETING'
            ? b.targetDepartment
            : 'ALL';
        const eligibleEmployees = state.users.filter((u) => u.role !== 'super_admin' &&
            u.status === 'Active' &&
            (targetDept === 'ALL' || u.department === targetDept));
        const newClass = {
            id: `cls-${crypto.randomUUID().slice(0, 8)}`,
            classCode: `CLS-${pad3(state.classCounter++)}`,
            title: b.title.trim(),
            topic: String(b.topic || b.title).trim(),
            instructorName: String(b.instructorName || admin.name).trim(),
            mode: (['Online', 'In-Person', 'Workshop'].includes(b.mode) ? b.mode : 'Online'),
            date: String(b.date || todayStr()),
            startTime: String(b.startTime || '16:00'),
            endTime: String(b.endTime || '17:00'),
            meetingLinkOrRoom: String(b.meetingLinkOrRoom || 'Engineering Training Room').trim(),
            targetDepartment: targetDept,
            description: String(b.description || '').trim(),
            status: 'Scheduled',
            attendees: eligibleEmployees.map((emp) => ({
                userId: emp.id,
                employeeId: emp.employeeId,
                employeeName: emp.name,
                department: emp.department,
                designation: emp.designation,
                status: 'Registered',
            })),
            createdBy: admin.name,
            createdAt: new Date().toISOString(),
        };
        state.trainingClasses.unshift(newClass);
        for (const emp of eligibleEmployees) {
            db.notify(emp.id, 'New Training Class Scheduled', `${newClass.title} on ${newClass.date} (${newClass.startTime}â€“${newClass.endTime}).`, 'CLASS_SCHEDULED', newClass.id);
        }
        db.addAudit(admin.id, admin.name, 'CREATE_CLASS', 'TrainingClass', newClass.id, `Scheduled class ${newClass.classCode}: ${newClass.title}.`);
        db.save();
        res.status(201).json({ trainingClass: newClass });
    });
    app.patch('/api/training-classes/:id', requireAuth, requireAdmin, (req, res) => {
        const cls = db.get().trainingClasses.find((c) => c.id === req.params.id);
        if (!cls) {
            res.status(404).json({ error: 'Training class not found.' });
            return;
        }
        const { status } = req.body ?? {};
        const validStatuses = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
        if (!validStatuses.includes(status)) {
            res.status(400).json({ error: 'Invalid class status.' });
            return;
        }
        cls.status = status;
        db.save();
        res.json({ trainingClass: cls });
    });
    app.post('/api/training-classes/:id/attend', requireAuth, (req, res) => {
        const state = db.get();
        const cls = state.trainingClasses.find((c) => c.id === req.params.id);
        if (!cls) {
            res.status(404).json({ error: 'Training class not found.' });
            return;
        }
        const actor = req.authUser;
        const b = req.body ?? {};
        const targetUserId = actor.role === 'super_admin' && b.userId ? String(b.userId) : actor.id;
        const targetUser = state.users.find((u) => u.id === targetUserId);
        if (!targetUser) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
        }
        if (actor.role !== 'super_admin' &&
            cls.targetDepartment !== 'ALL' &&
            cls.targetDepartment !== actor.department) {
            res.status(403).json({ error: 'This class is assigned to another department.' });
            return;
        }
        const nextStatus = ['Registered', 'Attended', 'Missed'].includes(b.status)
            ? b.status
            : 'Attended';
        const now = new Date().toISOString();
        let entry = cls.attendees.find((a) => a.userId === targetUser.id);
        if (!entry) {
            entry = {
                userId: targetUser.id,
                employeeId: targetUser.employeeId,
                employeeName: targetUser.name,
                department: targetUser.department,
                designation: targetUser.designation,
                status: nextStatus,
                attendedAt: nextStatus === 'Attended' ? now : undefined,
                takeaways: b.takeaways ? String(b.takeaways).trim() : undefined,
            };
            cls.attendees.push(entry);
        }
        else {
            entry.status = nextStatus;
            if (nextStatus === 'Attended')
                entry.attendedAt = now;
            if (b.takeaways !== undefined)
                entry.takeaways = String(b.takeaways).trim();
        }
        if (actor.role !== 'super_admin' && nextStatus === 'Attended') {
            db.notifyAdmins('Class Attendance Logged', `${actor.name} (${actor.employeeId}) attended "${cls.title}".`, 'CLASS_ATTENDED', cls.id);
        }
        db.save();
        res.json({ trainingClass: cls });
    });
    app.get('/api/improvement-goals', requireAuth, (req, res) => {
        const state = db.get();
        const u = req.authUser;
        const records = u.role === 'super_admin'
            ? state.improvementGoals
            : state.improvementGoals.filter((g) => g.employeeId === u.id);
        res.json({ records });
    });
    app.post('/api/improvement-goals', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const admin = req.authUser;
        const b = req.body ?? {};
        const emp = state.users.find((u) => u.id === b.employeeId && u.role !== 'super_admin');
        if (!emp || !b.skillArea || typeof b.skillArea !== 'string' || !b.skillArea.trim()) {
            res.status(400).json({ error: 'Valid employee and skill improvement area are required.' });
            return;
        }
        const now = new Date().toISOString();
        const goal = {
            id: `goal-${crypto.randomUUID().slice(0, 8)}`,
            goalCode: `IMP-${pad3(state.goalCounter++)}`,
            employeeId: emp.id,
            employeeCode: emp.employeeId,
            employeeName: emp.name,
            designation: emp.designation,
            skillArea: b.skillArea.trim(),
            currentLevel: String(b.currentLevel || 'Developing').trim(),
            targetLevel: String(b.targetLevel || 'Production Ready').trim(),
            actionPlan: String(b.actionPlan || '').trim(),
            mentorFeedback: String(b.mentorFeedback || '').trim(),
            status: 'Assigned',
            progressPercentage: 0,
            updates: [],
            createdByName: admin.name,
            createdAt: now,
            updatedAt: now,
        };
        state.improvementGoals.unshift(goal);
        db.notify(emp.id, 'New Skill Improvement Goal', `${admin.name} assigned "${goal.skillArea}" (${goal.currentLevel} â†’ ${goal.targetLevel}).`, 'IMPROVEMENT_GOAL', goal.id);
        db.addAudit(admin.id, admin.name, 'CREATE_IMPROVEMENT_GOAL', 'ImprovementGoal', goal.id, `Assigned ${goal.goalCode} (${goal.skillArea}) to ${emp.employeeId}.`);
        db.save();
        res.status(201).json({ goal });
    });
    app.post('/api/improvement-goals/:id/progress', requireAuth, (req, res) => {
        const state = db.get();
        const goal = state.improvementGoals.find((g) => g.id === req.params.id);
        if (!goal) {
            res.status(404).json({ error: 'Improvement goal not found.' });
            return;
        }
        const u = req.authUser;
        if (u.role !== 'super_admin' && goal.employeeId !== u.id) {
            res.status(403).json({ error: 'Access denied.' });
            return;
        }
        const b = req.body ?? {};
        const pct = Math.min(100, Math.max(0, Number(b.progressPercentage ?? goal.progressPercentage)));
        const allowedStatuses = ['Assigned', 'In Progress', 'Practicing', 'Improved', 'Completed'];
        const nextStatus = allowedStatuses.includes(b.status)
            ? (u.role !== 'super_admin' && b.status === 'Completed' ? 'Improved' : b.status)
            : pct >= 100
                ? 'Improved'
                : 'Practicing';
        const now = new Date().toISOString();
        const note = String(b.note || '').trim();
        if (note) {
            goal.updates.unshift({
                id: `imp-u-${crypto.randomUUID().slice(0, 8)}`,
                authorId: u.id,
                authorName: u.name,
                note,
                progressPercentage: pct,
                createdAt: now,
            });
        }
        goal.progressPercentage = pct;
        goal.status = nextStatus;
        goal.updatedAt = now;
        if (u.role !== 'super_admin') {
            db.notifyAdmins('Developer Improvement Update', `${u.name} updated "${goal.skillArea}" to ${pct}% (${nextStatus}).`, 'IMPROVEMENT_UPDATE', goal.id);
        }
        db.save();
        res.json({ goal });
    });
    app.patch('/api/improvement-goals/:id/review', requireAuth, requireAdmin, (req, res) => {
        const goal = db.get().improvementGoals.find((g) => g.id === req.params.id);
        if (!goal) {
            res.status(404).json({ error: 'Improvement goal not found.' });
            return;
        }
        const b = req.body ?? {};
        if (b.mentorFeedback !== undefined)
            goal.mentorFeedback = String(b.mentorFeedback).trim();
        if (b.status && ['Assigned', 'In Progress', 'Practicing', 'Improved', 'Completed'].includes(b.status)) {
            goal.status = b.status;
            if (b.status === 'Completed')
                goal.progressPercentage = 100;
        }
        goal.updatedAt = new Date().toISOString();
        db.notify(goal.employeeId, 'Mentor Feedback Updated', `Super Admin reviewed your "${goal.skillArea}" goal (${goal.status}).`, 'IMPROVEMENT_REVIEWED', goal.id);
        db.save();
        res.json({ goal });
    });
    app.get('/api/audit-logs', requireAuth, requireAdmin, (_req, res) => {
        res.json({ logs: db.get().auditLogs });
    });
    app.get('/api/settings', requireAuth, (_req, res) => {
        res.json({ settings: db.get().settings });
    });
    app.put('/api/settings', requireAuth, requireAdmin, (req, res) => {
        const state = db.get();
        const b = req.body ?? {};
        if (typeof b.companyName === 'string' && b.companyName.trim())
            state.settings.companyName = b.companyName.trim();
        if (typeof b.companyEmail === 'string' && b.companyEmail.trim())
            state.settings.companyEmail = b.companyEmail.trim();
        if (typeof b.companyPhone === 'string')
            state.settings.companyPhone = b.companyPhone.trim();
        if (typeof b.companyAddress === 'string')
            state.settings.companyAddress = b.companyAddress.trim();
        if (typeof b.employeeIdPrefix === 'string' && b.employeeIdPrefix.trim())
            state.settings.employeeIdPrefix = b.employeeIdPrefix.trim();
        if (typeof b.currencySymbol === 'string' && b.currencySymbol.trim())
            state.settings.currencySymbol = b.currencySymbol.trim();
        if (typeof b.timeZone === 'string' && b.timeZone.trim())
            state.settings.timeZone = b.timeZone.trim();
        if (typeof b.workingHoursStart === 'string')
            state.settings.workingHoursStart = b.workingHoursStart;
        if (typeof b.workingHoursEnd === 'string')
            state.settings.workingHoursEnd = b.workingHoursEnd;
        if (b.maxFileSizeMb !== undefined)
            state.settings.maxFileSizeMb = Math.min(25, Math.max(1, Number(b.maxFileSizeMb)));
        if (Array.isArray(b.businessTypes))
            state.settings.businessTypes = b.businessTypes;
        if (Array.isArray(b.clientDepartmentSuggestions))
            state.settings.clientDepartmentSuggestions = b.clientDepartmentSuggestions;
        if (Array.isArray(b.designations))
            state.settings.designations = b.designations;
        db.addAudit(req.authUser.id, req.authUser.name, 'UPDATE_SETTINGS', 'CompanySettings', 'global', 'Updated company settings & configuration.');
        db.save();
        res.json({ settings: state.settings });
    });
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Future Fusion Info Tech EMS API listening on http://localhost:${PORT}`);
    });
}
startServer();
