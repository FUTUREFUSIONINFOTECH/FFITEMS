import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { connectMongoDB, Models } from './models/index.js';
// --------------------------------------------------
// DATA AND UPLOAD STORAGE DIRECTORIES
// --------------------------------------------------
export const DATA_DIR = path.resolve(process.cwd(), 'data');
// Local development:
//   <project>/data/uploads
//
// Render production:
//   Set UPLOAD_DIR=/var/data/uploads
//
export const UPLOADS_DIR = path.resolve(process.env.UPLOAD_DIR ||
    path.join(DATA_DIR, 'uploads'));
export const PHOTOS_DIR = path.join(UPLOADS_DIR, 'photos');
export const FILES_DIR = path.join(UPLOADS_DIR, 'files');
export const AUDIO_DIR = path.join(UPLOADS_DIR, 'audio');
function ensureDirs() {
    for (const dir of [
        DATA_DIR,
        UPLOADS_DIR,
        PHOTOS_DIR,
        FILES_DIR,
        AUDIO_DIR,
    ]) {
        fs.mkdirSync(dir, { recursive: true });
    }
}
function createInitialSettings() {
    return {
        companyName: 'Future Fusion Info Tech',
        companyEmail: 'operations@futurefusioninfotech.com',
        companyPhone: '+91 80 4120 8800',
        companyAddress: 'Future Fusion Info Tech Campus, India',
        employeeIdPrefix: 'FFIT-EMP-',
        currencySymbol: '₹',
        timeZone: 'Asia/Kolkata',
        workingHoursStart: '09:30',
        workingHoursEnd: '18:30',
        maxFileSizeMb: 10,
        businessTypes: [
            'Hospital',
            'Restaurant',
            'Hotel',
            'Travel Agency',
            'Educational Institution',
            'Retail Business',
            'Manufacturing Company',
            'Corporate Office',
            'Startup',
            'Government Organization',
        ],
        clientDepartmentSuggestions: [
            'Administration',
            'Billing',
            'Operations',
            'Management',
            'Finance',
            'HR',
            'IT',
            'Pharmacy',
            'Kitchen',
            'Ticketing',
            'Booking',
            'Accounts',
        ],
        designations: [
            { id: 'desig-1', department: 'SALES_MARKETING', name: 'Sales Executive' },
            { id: 'desig-2', department: 'SALES_MARKETING', name: 'Marketing Executive' },
            { id: 'desig-tl-fe', department: 'TECHNICAL', name: 'Frontend Team Leader' },
            { id: 'desig-tl-be', department: 'TECHNICAL', name: 'Backend Team Leader' },
            { id: 'desig-3', department: 'TECHNICAL', name: 'Frontend Developer' },
            { id: 'desig-4', department: 'TECHNICAL', name: 'Backend Developer' },
            { id: 'desig-5', department: 'TECHNICAL', name: 'Full Stack Developer' },
            { id: 'desig-6', department: 'TECHNICAL', name: 'UI/UX Designer' },
            { id: 'desig-7', department: 'TECHNICAL', name: 'Junior Developer' },
        ],
    };
}
function createInitialState() {
    const today = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const sampleClientId1 = 'cli-1';
    const sampleClientId2 = 'cli-2';
    const sampleProjId1 = 'proj-1';
    const sampleProjId2 = 'proj-2';
    return {
        users: [],
        loginHistory: [],
        attendance: [],
        leaveRequests: [],
        clients: [
            {
                id: sampleClientId1,
                clientId: 'CLI-001',
                name: 'Horizon Global Travels',
                businessType: 'Travel Agency',
                industry: 'Travel & Hospitality',
                primaryDepartment: 'Ticketing & Booking',
                departments: ['Ticketing & Booking', 'Accounts', 'Operations'],
                contactPerson: 'Vikram Menon',
                designation: 'Head of Operations',
                phone: '+91 98450 11223',
                email: 'vikram@horizontravels.example',
                website: 'https://horizontravels.example',
                address: '42 MG Road, Indiranagar',
                city: 'Bengaluru',
                state: 'Karnataka',
                country: 'India',
                leadSource: 'Referral',
                assignedEmployeeId: 'admin',
                assignedEmployeeName: 'Super Admin',
                requirement: 'End-to-end corporate travel booking portal with automated invoicing and agent commission tracking.',
                createdDate: today,
                contacts: [],
            },
            {
                id: sampleClientId2,
                clientId: 'CLI-002',
                name: 'BistroFlow Hospitality Group',
                businessType: 'Restaurant',
                industry: 'Food & Beverage',
                primaryDepartment: 'Operations',
                departments: ['Kitchen', 'Billing', 'Management', 'Operations'],
                contactPerson: 'Rohan Deshmukh',
                designation: 'Managing Director',
                phone: '+91 98201 44556',
                email: 'rohan@bistroflow.example',
                address: '19 Linking Road, Bandra West',
                city: 'Mumbai',
                state: 'Maharashtra',
                country: 'India',
                leadSource: 'Website',
                assignedEmployeeId: 'admin',
                assignedEmployeeName: 'Super Admin',
                requirement: 'Multi-outlet kitchen display, table POS billing, and central inventory management system.',
                createdDate: today,
                contacts: [],
            },
        ],
        leads: [
            {
                id: 'lead-1',
                leadId: 'LEAD-001',
                clientId: sampleClientId1,
                clientName: 'Horizon Global Travels',
                clientDepartment: 'Ticketing & Booking',
                contactPerson: 'Vikram Menon',
                contactNumber: '+91 98450 11223',
                requirement: 'Corporate travel booking & settlement platform',
                projectInterest: 'Travel Booking Application',
                leadSource: 'Referral',
                assignedEmployeeId: 'admin',
                assignedEmployeeName: 'Super Admin',
                createdDate: today,
                expectedValue: 450000,
                nextFollowUpDate: today,
                status: 'Project Confirmed',
                statusHistory: [],
            },
            {
                id: 'lead-2',
                leadId: 'LEAD-002',
                clientId: sampleClientId2,
                clientName: 'BistroFlow Hospitality Group',
                clientDepartment: 'Operations',
                contactPerson: 'Rohan Deshmukh',
                contactNumber: '+91 98201 44556',
                requirement: 'Multi-branch POS & Kitchen Display platform',
                projectInterest: 'Restaurant Management System',
                leadSource: 'Website',
                assignedEmployeeId: 'admin',
                assignedEmployeeName: 'Super Admin',
                createdDate: today,
                expectedValue: 320000,
                nextFollowUpDate: today,
                status: 'Quotation Sent',
                statusHistory: [],
            },
        ],
        communications: [],
        followUps: [],
        marketingActivities: [],
        demos: [],
        quotations: [
            {
                id: 'qt-1',
                quotationId: 'QT-001',
                quotationNumber: 'QT-2026-001',
                clientId: sampleClientId1,
                clientName: 'Horizon Global Travels',
                projectName: 'Travel Booking Application',
                description: 'Booking engine, agent ledger, authentication, and analytics reports.',
                date: today,
                quotationAmount: 500000,
                taxAmount: 0,
                discount: 50000,
                finalAmount: 450000,
                validityDate: '2026-12-31',
                preparedById: 'admin',
                preparedByName: 'Super Admin',
                approvedBy: 'Super Admin',
                status: 'Accepted',
            },
        ],
        projects: [
            {
                id: sampleProjId1,
                projectId: 'PRJ-001',
                name: 'Travel Booking Application',
                clientId: sampleClientId1,
                clientName: 'Horizon Global Travels',
                businessType: 'Travel Agency',
                description: 'Full-featured corporate travel booking, itinerary management, and settlement portal.',
                requirements: 'Role-based agent portal, live booking module, customer CRM, and automated GST reporting.',
                startDate: today,
                expectedCompletionDate: '2027-02-15',
                priority: 'High',
                developmentStage: 'Frontend & Backend Development',
                assignedEmployeeIds: [],
                marketingSource: 'Referral',
                quotationId: 'qt-1',
                quotationAmount: 500000,
                negotiatedAmount: 450000,
                confirmedAmount: 450000,
                confirmationDate: today,
                confirmationStatus: 'Confirmed',
                status: 'Active',
                createdAt: nowIso,
            },
            {
                id: sampleProjId2,
                projectId: 'PRJ-002',
                name: 'Restaurant Management System',
                clientId: sampleClientId2,
                clientName: 'BistroFlow Hospitality Group',
                businessType: 'Restaurant',
                description: 'Cloud POS, kitchen order display, and multi-outlet stock management.',
                requirements: 'Offline-resilient billing UI, REST APIs for KOT routing, and daily sales reports.',
                startDate: today,
                expectedCompletionDate: '2027-03-01',
                priority: 'Medium',
                developmentStage: 'Planning & Requirements',
                assignedEmployeeIds: [],
                marketingSource: 'Website',
                quotationId: 'qt-2',
                quotationAmount: 350000,
                negotiatedAmount: 320000,
                confirmedAmount: 320000,
                confirmationStatus: 'Confirmation Pending',
                status: 'New',
                createdAt: nowIso,
            },
        ],
        modules: [
            {
                id: 'mod-1',
                projectId: sampleProjId1,
                name: 'Authentication & Role Access',
                description: 'Agent login, SSO hooks, and permission guards.',
                assignedEmployeeIds: [],
                assignedDate: today,
                startDate: today,
                expectedCompletionDate: '2026-12-20',
                priority: 'High',
                estimatedHours: 24,
                status: 'In Progress',
                progress: 65,
            },
            {
                id: 'mod-4',
                projectId: sampleProjId2,
                name: 'POS Billing UI',
                description: 'Fast table layout and split-check checkout screen.',
                assignedEmployeeIds: [],
                assignedDate: today,
                startDate: today,
                expectedCompletionDate: '2027-01-15',
                priority: 'Medium',
                estimatedHours: 36,
                status: 'Not Started',
                progress: 0,
            },
        ],
        tasks: [],
        dailyWorkReports: [],
        files: [],
        payments: [],
        trainingClasses: [],
        improvementGoals: [],
        notifications: [],
        auditLogs: [],
        settings: createInitialSettings(),
        employeeCounter: 1,
        clientCounter: 3,
        leadCounter: 3,
        projectCounter: 3,
        taskCounter: 1,
        quotationCounter: 3,
        demoCounter: 2,
        paymentCounter: 2,
        activityCounter: 1,
        classCounter: 1,
        goalCounter: 1,
    };
}
function stripMongo(doc) {
    const { _id: _ignored, ...rest } = doc;
    return rest;
}
class MongoDataStore {
    state = createInitialState();
    syncQueue = Promise.resolve();
    async initMongo() {
        ensureDirs();
        await connectMongoDB();
        const countersDoc = await Models.Counters.findOne({ key: 'global' }).lean();
        if (!countersDoc) {
            await this.flushToMongo();
            return;
        }
        const [users, loginHistory, attendance, leaveRequests, clients, leads, communications, followUps, marketingActivities, demos, quotations, projects, modules, tasks, dailyWorkReports, files, payments, trainingClasses, improvementGoals, notifications, auditLogs, settingsDoc,] = await Promise.all([
            Models.User.find().lean(),
            Models.LoginHistory.find().lean(),
            Models.Attendance.find().lean(),
            Models.LeaveRequest.find().lean(),
            Models.Client.find().lean(),
            Models.Lead.find().lean(),
            Models.Communication.find().lean(),
            Models.FollowUp.find().lean(),
            Models.MarketingActivity.find().lean(),
            Models.Demo.find().lean(),
            Models.Quotation.find().lean(),
            Models.Project.find().lean(),
            Models.ProjectModule.find().lean(),
            Models.Task.find().lean(),
            Models.DailyWorkReport.find().lean(),
            Models.FileRecord.find().lean(),
            Models.Payment.find().lean(),
            Models.TrainingClass.find().lean(),
            Models.ImprovementGoal.find().lean(),
            Models.Notification.find().lean(),
            Models.AuditLog.find().lean(),
            Models.Settings.findOne({ key: 'global' }).lean(),
        ]);
        const c = stripMongo(countersDoc);
        const s = settingsDoc ? stripMongo(settingsDoc) : this.state.settings;
        if ('key' in s)
            delete s.key;
        this.state = {
            users: users.map((d) => stripMongo(d)),
            loginHistory: loginHistory.map((d) => stripMongo(d)),
            attendance: attendance.map((d) => stripMongo(d)),
            leaveRequests: leaveRequests.map((d) => stripMongo(d)),
            clients: clients.map((d) => stripMongo(d)),
            leads: leads.map((d) => stripMongo(d)),
            communications: communications.map((d) => stripMongo(d)),
            followUps: followUps.map((d) => stripMongo(d)),
            marketingActivities: marketingActivities.map((d) => stripMongo(d)),
            demos: demos.map((d) => stripMongo(d)),
            quotations: quotations.map((d) => stripMongo(d)),
            projects: projects.map((d) => stripMongo(d)),
            modules: modules.map((d) => stripMongo(d)),
            tasks: tasks.map((d) => stripMongo(d)),
            dailyWorkReports: dailyWorkReports.map((d) => stripMongo(d)),
            files: files.map((d) => stripMongo(d)),
            payments: payments.map((d) => stripMongo(d)),
            trainingClasses: trainingClasses.map((d) => stripMongo(d)),
            improvementGoals: improvementGoals.map((d) => stripMongo(d)),
            notifications: notifications.map((d) => stripMongo(d)),
            auditLogs: auditLogs.map((d) => stripMongo(d)),
            settings: s,
            employeeCounter: c.employeeCounter ?? 1,
            clientCounter: c.clientCounter ?? 3,
            leadCounter: c.leadCounter ?? 3,
            projectCounter: c.projectCounter ?? 3,
            taskCounter: c.taskCounter ?? 1,
            quotationCounter: c.quotationCounter ?? 3,
            demoCounter: c.demoCounter ?? 2,
            paymentCounter: c.paymentCounter ?? 2,
            activityCounter: c.activityCounter ?? 1,
            classCounter: c.classCounter ?? 1,
            goalCounter: c.goalCounter ?? 1,
        };
    }
    get() {
        return this.state;
    }
    save() {
        this.syncQueue = this.syncQueue.then(() => this.flushToMongo()).catch((err) => {
            console.error('MongoDB save error:', err);
        });
    }
    async replaceMany(model, rows) {
        await model.deleteMany({});
        if (rows.length > 0) {
            await model.insertMany(rows);
        }
    }
    async flushToMongo() {
        const snap = JSON.parse(JSON.stringify(this.state));
        await Promise.all([
            this.replaceMany(Models.User, snap.users),
            this.replaceMany(Models.LoginHistory, snap.loginHistory),
            this.replaceMany(Models.Attendance, snap.attendance),
            this.replaceMany(Models.LeaveRequest, snap.leaveRequests),
            this.replaceMany(Models.Client, snap.clients),
            this.replaceMany(Models.Lead, snap.leads),
            this.replaceMany(Models.Communication, snap.communications),
            this.replaceMany(Models.FollowUp, snap.followUps),
            this.replaceMany(Models.MarketingActivity, snap.marketingActivities),
            this.replaceMany(Models.Demo, snap.demos),
            this.replaceMany(Models.Quotation, snap.quotations),
            this.replaceMany(Models.Project, snap.projects),
            this.replaceMany(Models.ProjectModule, snap.modules),
            this.replaceMany(Models.Task, snap.tasks),
            this.replaceMany(Models.DailyWorkReport, snap.dailyWorkReports),
            this.replaceMany(Models.FileRecord, snap.files),
            this.replaceMany(Models.Payment, snap.payments),
            this.replaceMany(Models.TrainingClass, snap.trainingClasses),
            this.replaceMany(Models.ImprovementGoal, snap.improvementGoals),
            this.replaceMany(Models.Notification, snap.notifications),
            this.replaceMany(Models.AuditLog, snap.auditLogs),
            Models.Settings.findOneAndUpdate({ key: 'global' }, { ...snap.settings, key: 'global' }, { upsert: true }),
            Models.Counters.findOneAndUpdate({ key: 'global' }, {
                key: 'global',
                employeeCounter: snap.employeeCounter,
                clientCounter: snap.clientCounter,
                leadCounter: snap.leadCounter,
                projectCounter: snap.projectCounter,
                taskCounter: snap.taskCounter,
                quotationCounter: snap.quotationCounter,
                demoCounter: snap.demoCounter,
                paymentCounter: snap.paymentCounter,
                activityCounter: snap.activityCounter,
                classCounter: snap.classCounter,
                goalCounter: snap.goalCounter,
            }, { upsert: true }),
        ]);
    }
    addAudit(actorUserId, actorName, action, entityType, entityId, details) {
        this.state.auditLogs.unshift({
            id: `aud-${crypto.randomUUID().slice(0, 8)}`,
            actorUserId,
            actorName,
            action,
            entityType,
            entityId,
            details,
            createdAt: new Date().toISOString(),
        });
        if (this.state.auditLogs.length > 500)
            this.state.auditLogs.length = 500;
    }
    notify(recipientUserId, title, message, type, relatedId) {
        this.state.notifications.unshift({
            id: `notif-${crypto.randomUUID().slice(0, 8)}`,
            recipientUserId,
            title,
            message,
            type,
            relatedId,
            isRead: false,
            createdAt: new Date().toISOString(),
        });
        if (this.state.notifications.length > 500)
            this.state.notifications.length = 500;
    }
    notifyAdmins(title, message, type, relatedId) {
        for (const admin of this.state.users.filter((u) => u.role === 'super_admin' && u.status === 'Active')) {
            this.notify(admin.id, title, message, type, relatedId);
        }
    }
}
export const db = new MongoDataStore();
