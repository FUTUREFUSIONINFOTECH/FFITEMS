'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Clock,
  CalendarDays,
  Building2,
  Target,
  PhoneCall,
  CalendarClock,
  Megaphone,
  Presentation,
  FileSpreadsheet,
  FolderKanban,
  CheckSquare,
  ClipboardList,
  Upload,
  IndianRupee,
  BarChart3,
  Bell,
  Settings,
  UserCircle,
  LogOut,
  LogIn,
  Plus,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react';
import { apiFetch, formatCurrency, setAuthToken } from '../lib/api';
import { Avatar } from './Avatar';
import { AuthScreen } from './AuthScreen';
import { BrandLogo } from './BrandLogo';
import { EmployeeManagementView } from './EmployeeManagementView';
import { AttendanceLeaveView } from './AttendanceLeaveView';
import { TaskManagementView } from './TaskManagementView';
import { SalesCrmView } from './SalesCrmView';
import { ProjectsFinanceView } from './ProjectsFinanceView';
import { ReportsSettingsView } from './ReportsSettingsView';
import { ClassesGrowthView } from './ClassesGrowthView';
import type {
  AttendanceRecord,
  AuditLogRecord,
  ClientRecord,
  CommunicationRecord,
  CompanySettings,
  DailyWorkReport,
  DemoRecord,
  DeveloperImprovementRecord,
  FileRecord,
  FollowUpRecord,
  LeadRecord,
  LeaveRequest,
  LoginHistoryRecord,
  MarketingActivityRecord,
  NotificationRecord,
  PaymentRecord,
  ProjectModule,
  ProjectRecord,
  ProjectTeamDraft,
  QuotationRecord,
  TaskRecord,
  TrainingClassRecord,
  UserProfile,
} from '../shared/types';

type NavKey =
  | 'dashboard'
  | 'employees'
  | 'attendance'
  | 'leave'
  | 'clients'
  | 'leads'
  | 'communications'
  | 'follow-ups'
  | 'marketing'
  | 'demos'
  | 'quotations'
  | 'projects'
  | 'tasks'
  | 'daily-reports'
  | 'files'
  | 'payments'
  | 'classes-growth'
  | 'reports'
  | 'notifications'
  | 'settings'
  | 'profile';

interface NavItem {
  key: NavKey;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

export function EmsWorkspace() {
  const [bootLoading, setBootLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [companyTitle, setCompanyTitle] = useState('Future Fusion Info Tech');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Domain Data State
  const [employees, setEmployees] = useState<UserProfile[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [communications, setCommunications] = useState<CommunicationRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);
  const [marketingActivities, setMarketingActivities] = useState<MarketingActivityRecord[]>([]);
  const [demos, setDemos] = useState<DemoRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [modules, setModules] = useState<ProjectModule[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyWorkReport[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [trainingClasses, setTrainingClasses] = useState<TrainingClassRecord[]>([]);
  const [improvementGoals, setImprovementGoals] = useState<DeveloperImprovementRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [projectTeamDraft, setProjectTeamDraft] = useState<ProjectTeamDraft | null>(null);

  useEffect(() => {
    apiFetch<{ needsAdminSetup: boolean; companyName: string }>('/api/auth/bootstrap-status')
      .then((res) => {
        setNeedsAdminSetup(res.needsAdminSetup);
        if (res.companyName) setCompanyTitle(res.companyName);
      })
      .finally(() => setBootLoading(false));
  }, []);

  const refreshWorkspace = useCallback(async (userOverride?: UserProfile) => {
    const u = userOverride || currentUser;
    if (!u) return;
    const isAdmin = u.role === 'super_admin';
    const isSales = u.department === 'SALES_MARKETING';
    const isTeamLeader = !isAdmin && u.employeeLevel === 'team_leader';

    const requests: Promise<void>[] = [
      apiFetch<{ settings: CompanySettings }>('/api/settings').then((r) => {
        setSettings(r.settings);
        setCompanyTitle(r.settings.companyName);
      }),
      apiFetch<{ employees: UserProfile[] }>('/api/employees').then((r) => setEmployees(r.employees)),
      apiFetch<{ records: LoginHistoryRecord[] }>('/api/auth/login-history').then((r) =>
        setLoginHistory(r.records),
      ),
      apiFetch<{ records: AttendanceRecord[] }>(
        isAdmin ? '/api/attendance/admin' : '/api/attendance/my-history',
      ).then((r) => setAttendance(r.records)),
      apiFetch<{ records: LeaveRequest[] }>(
        isAdmin ? '/api/leaves/admin' : '/api/leaves/my-requests',
      ).then((r) => setLeaves(r.records)),
      apiFetch<{ projects: ProjectRecord[]; modules: ProjectModule[] }>('/api/projects').then((r) => {
        setProjects(r.projects);
        setModules(r.modules);
      }),
      apiFetch<{ tasks: TaskRecord[] }>(
        isAdmin ? '/api/tasks/admin' : isTeamLeader ? '/api/tasks/team-leader' : '/api/tasks/my-tasks',
      ).then((r) => setTasks(r.tasks)),
      apiFetch<{ records: DailyWorkReport[] }>('/api/daily-work-reports').then((r) =>
        setDailyReports(r.records),
      ),
      apiFetch<{ files: FileRecord[] }>('/api/files').then((r) => setFiles(r.files)),
      apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications').then((r) =>
        setNotifications(r.notifications),
      ),
      apiFetch<{ records: DemoRecord[] }>('/api/demos').then((r) => setDemos(r.records)),
      apiFetch<{ records: TrainingClassRecord[] }>('/api/training-classes').then((r) =>
        setTrainingClasses(r.records),
      ),
      apiFetch<{ records: DeveloperImprovementRecord[] }>('/api/improvement-goals').then((r) =>
        setImprovementGoals(r.records),
      ),
    ];

    if (isAdmin || isSales) {
      requests.push(
        apiFetch<{ clients: ClientRecord[] }>('/api/clients').then((r) => setClients(r.clients)),
        apiFetch<{ leads: LeadRecord[] }>('/api/leads').then((r) => setLeads(r.leads)),
        apiFetch<{ records: CommunicationRecord[] }>('/api/communications').then((r) =>
          setCommunications(r.records),
        ),
        apiFetch<{ records: FollowUpRecord[] }>('/api/follow-ups').then((r) =>
          setFollowUps(r.records),
        ),
        apiFetch<{ records: MarketingActivityRecord[] }>('/api/marketing-activities').then((r) =>
          setMarketingActivities(r.records),
        ),
        apiFetch<{ records: QuotationRecord[] }>('/api/quotations').then((r) =>
          setQuotations(r.records),
        ),
        apiFetch<{ records: PaymentRecord[] }>('/api/payments').then((r) => setPayments(r.records)),
      );
    }

    if (isAdmin) {
      requests.push(
        apiFetch<{ logs: AuditLogRecord[] }>('/api/audit-logs').then((r) => setAuditLogs(r.logs)),
      );
    }

    await Promise.all(requests);
  }, [currentUser]);

  async function handleAuthenticated(user: UserProfile) {
    setCurrentUser(user);
    setNeedsAdminSetup(false);
    setActiveNav('dashboard');
    await refreshWorkspace(user);
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setCurrentUser(null);
    setActiveNav('dashboard');
  }

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        needsAdminSetup={needsAdminSetup}
        companyName={companyTitle}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = currentUser.role === 'super_admin';
  const isSales = currentUser.department === 'SALES_MARKETING';
  const isTeamLeader = !isAdmin && currentUser.employeeLevel === 'team_leader';
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;
  const pendingTaskReviews = tasks.filter(
    (t) => t.approvalStatus === 'pending_review' || t.status === 'Under Review',
  ).length;
  const pendingLeaves = leaves.filter((l) => l.status === 'Pending').length;

  const navItems: NavItem[] = isAdmin
    ? [
        { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { key: 'employees', label: 'Employee Management', icon: Users },
        { key: 'attendance', label: 'Attendance', icon: Clock },
        { key: 'leave', label: 'Leave Requests', icon: CalendarDays, badge: pendingLeaves },
        { key: 'clients', label: 'Clients', icon: Building2 },
        { key: 'leads', label: 'Leads', icon: Target },
        { key: 'communications', label: 'Communications', icon: PhoneCall },
        { key: 'follow-ups', label: 'Follow-ups', icon: CalendarClock },
        { key: 'marketing', label: 'Marketing Activities', icon: Megaphone },
        { key: 'demos', label: 'Demos', icon: Presentation },
        { key: 'quotations', label: 'Quotations', icon: FileSpreadsheet },
        { key: 'projects', label: 'Projects & Modules', icon: FolderKanban },
        { key: 'tasks', label: 'Task Monitoring', icon: CheckSquare, badge: pendingTaskReviews },
        { key: 'daily-reports', label: 'Daily Work Reports', icon: ClipboardList },
        { key: 'files', label: 'File Submissions', icon: Upload },
        { key: 'classes-growth', label: 'Developer Growth & Classes', icon: GraduationCap },
        { key: 'payments', label: 'Payments & Finance', icon: IndianRupee },
        { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
        { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
        { key: 'settings', label: 'Settings', icon: Settings },
      ]
    : isSales
      ? [
          { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { key: 'attendance', label: 'Attendance', icon: Clock },
          { key: 'leave', label: 'Leave Management', icon: CalendarDays },
          { key: 'tasks', label: 'My Tasks', icon: CheckSquare },
          { key: 'clients', label: 'Clients', icon: Building2 },
          { key: 'leads', label: 'Leads', icon: Target },
          { key: 'communications', label: 'Communications', icon: PhoneCall },
          { key: 'follow-ups', label: 'Follow-ups', icon: CalendarClock },
          { key: 'marketing', label: 'Marketing Activities', icon: Megaphone },
          { key: 'demos', label: 'Demos', icon: Presentation },
          { key: 'quotations', label: 'Quotations', icon: FileSpreadsheet },
          { key: 'projects', label: 'Projects & Team', icon: FolderKanban },
          { key: 'payments', label: 'Confirmations & Pay', icon: IndianRupee },
          { key: 'classes-growth', label: 'Classes & Growth', icon: GraduationCap },
          { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
          { key: 'profile', label: 'My Profile', icon: UserCircle },
        ]
      : isTeamLeader
        ? [
            { key: 'dashboard', label: 'Team Leader Dashboard', icon: LayoutDashboard },
            { key: 'attendance', label: 'Attendance', icon: Clock },
            { key: 'leave', label: 'Leave Management', icon: CalendarDays },
            { key: 'projects', label: 'Assigned Projects', icon: FolderKanban },
            { key: 'tasks', label: 'Team Task Board', icon: CheckSquare, badge: pendingTaskReviews },
            { key: 'demos', label: 'Assigned Demos', icon: Presentation },
            { key: 'daily-reports', label: 'Daily Team Work', icon: ClipboardList },
            { key: 'files', label: 'File Reviews', icon: Upload },
            { key: 'classes-growth', label: 'Classes & Skill Growth', icon: GraduationCap },
            { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
            { key: 'profile', label: 'My Profile', icon: UserCircle },
          ]
        : [
            { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { key: 'attendance', label: 'Attendance', icon: Clock },
            { key: 'leave', label: 'Leave Management', icon: CalendarDays },
            { key: 'projects', label: 'Assigned Projects', icon: FolderKanban },
            { key: 'tasks', label: 'My Tasks', icon: CheckSquare },
            { key: 'demos', label: 'Assigned Demos', icon: Presentation },
            { key: 'daily-reports', label: 'Daily Work Report', icon: ClipboardList },
            { key: 'files', label: 'File Submissions', icon: Upload },
            { key: 'classes-growth', label: 'Classes & Skill Growth', icon: GraduationCap },
            { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
            { key: 'profile', label: 'My Profile', icon: UserCircle },
          ];

  const activeNavLabel = navItems.find((n) => n.key === activeNav)?.label || 'Dashboard';
  const today = new Date().toISOString().slice(0, 10);
  const portalLabel = isAdmin
    ? 'Super Admin Portal'
    : isTeamLeader
      ? `Team Leader Portal · ${currentUser.designation}`
      : isSales
        ? 'Sales & Marketing Portal'
        : 'Developer Portal';

  return (
    <div className="min-h-screen w-full bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 lg:w-64 bg-white border-r border-slate-200 flex flex-col transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-20 px-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
          <BrandLogo className="w-44 lg:w-48" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveNav(item.key);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0B3B8C] text-white'
                    : 'text-slate-600 hover:text-[#0B3B8C] hover:bg-blue-50/70'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 shrink-0">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <Avatar src={currentUser.profilePhotoUrl} name={currentUser.name} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{currentUser.name}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {currentUser.employeeId} · {currentUser.designation}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 truncate">
              {portalLabel}
              <span className="mx-2 text-slate-300">/</span>
              <span className="text-slate-900 font-semibold">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('notifications')}
              className="relative p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-600" />
              )}
            </button>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setActiveNav('employees')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
              >
                Manage Team
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveNav('tasks')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {isTeamLeader ? 'Assign Team Task' : 'Add New Task'}
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full px-5 py-6 lg:px-8 min-w-0">
          {activeNav === 'dashboard' && settings && (
            <DashboardOverview
              currentUser={currentUser}
              employees={employees}
              attendance={attendance}
              leaves={leaves}
              clients={clients}
              leads={leads}
              followUps={followUps}
              quotations={quotations}
              projects={projects}
              modules={modules}
              tasks={tasks}
              dailyReports={dailyReports}
              files={files}
              payments={payments}
              trainingClasses={trainingClasses}
              improvementGoals={improvementGoals}
              notifications={notifications}
              settings={settings}
              today={today}
              onNavigate={setActiveNav}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {activeNav === 'employees' && settings && (
            <EmployeeManagementView
              currentUser={currentUser}
              employees={employees}
              settings={settings}
              loginHistory={loginHistory}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {(activeNav === 'attendance' || activeNav === 'leave') && (
            <AttendanceLeaveView
              mode={activeNav}
              currentUser={currentUser}
              employees={employees}
              attendance={attendance}
              leaves={leaves}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {(activeNav === 'tasks' || activeNav === 'daily-reports' || activeNav === 'files') && (
            <TaskManagementView
              mode={activeNav}
              currentUser={currentUser}
              employees={employees}
              projects={projects}
              modules={modules}
              tasks={tasks}
              dailyReports={dailyReports}
              files={files}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {(activeNav === 'clients' ||
            activeNav === 'leads' ||
            activeNav === 'communications' ||
            activeNav === 'follow-ups' ||
            activeNav === 'marketing' ||
            activeNav === 'demos' ||
            activeNav === 'quotations') &&
            settings && (
              <SalesCrmView
                activeSubView={activeNav}
                currentUser={currentUser}
                employees={employees}
                settings={settings}
                clients={clients}
                leads={leads}
                communications={communications}
                followUps={followUps}
                marketingActivities={marketingActivities}
                demos={demos}
                quotations={quotations}
                projects={projects}
                onMoveToProjectTeam={(draft) => {
                  setProjectTeamDraft(draft ?? null);
                  setActiveNav('projects');
                }}
                onRefresh={() => refreshWorkspace()}
              />
            )}

          {(activeNav === 'projects' || activeNav === 'payments') && settings && (
            <ProjectsFinanceView
              mode={activeNav}
              currentUser={currentUser}
              employees={employees}
              clients={clients}
              projects={projects}
              modules={modules}
              payments={payments}
              settings={settings}
              prefillDraft={projectTeamDraft}
              onClearPrefill={() => setProjectTeamDraft(null)}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {activeNav === 'classes-growth' && (
            <ClassesGrowthView
              currentUser={currentUser}
              employees={employees}
              projects={projects}
              tasks={tasks}
              dailyReports={dailyReports}
              trainingClasses={trainingClasses}
              improvementGoals={improvementGoals}
              onRefresh={() => refreshWorkspace()}
            />
          )}

          {(activeNav === 'reports' ||
            activeNav === 'settings' ||
            activeNav === 'notifications' ||
            activeNav === 'profile') &&
            settings && (
              <ReportsSettingsView
                mode={activeNav}
                currentUser={currentUser}
                employees={employees}
                attendance={attendance}
                leads={leads}
                projects={projects}
                tasks={tasks}
                payments={payments}
                notifications={notifications}
                auditLogs={auditLogs}
                settings={settings}
                onRefresh={() => refreshWorkspace()}
                onUserUpdated={(u) => setCurrentUser(u)}
              />
            )}
        </main>
      </div>
    </div>
  );
}

interface DashboardOverviewProps {
  currentUser: UserProfile;
  employees: UserProfile[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  clients: ClientRecord[];
  leads: LeadRecord[];
  followUps: FollowUpRecord[];
  quotations: QuotationRecord[];
  projects: ProjectRecord[];
  modules: ProjectModule[];
  tasks: TaskRecord[];
  dailyReports: DailyWorkReport[];
  files: FileRecord[];
  payments: PaymentRecord[];
  trainingClasses: TrainingClassRecord[];
  improvementGoals: DeveloperImprovementRecord[];
  notifications: NotificationRecord[];
  settings: CompanySettings;
  today: string;
  onNavigate: (key: NavKey) => void;
  onRefresh: () => Promise<void>;
}

function DashboardOverview({
  currentUser,
  employees,
  attendance,
  leaves,
  clients,
  leads,
  followUps,
  quotations,
  projects,
  modules,
  tasks,
  dailyReports,
  files,
  payments,
  trainingClasses,
  improvementGoals,
  notifications,
  settings,
  today,
  onNavigate,
  onRefresh,
}: DashboardOverviewProps) {
  const isAdmin = currentUser.role === 'super_admin';
  const isTeamLeader = !isAdmin && currentUser.employeeLevel === 'team_leader';
  const [busyCheckIn, setBusyCheckIn] = useState(false);

  const staffOnly = employees.filter((e) => e.role !== 'super_admin');
  const activeStaff = staffOnly.filter((e) => e.status === 'Active');
  const salesStaff = staffOnly.filter((e) => e.department === 'SALES_MARKETING');
  const techStaff = staffOnly.filter((e) => e.department === 'TECHNICAL');
  const empById = new Map(employees.map((e) => [e.id, e]));

  const todayAtt = attendance.filter((a) => a.date === today);
  const checkedInNow = todayAtt.filter((a) => a.status === 'Checked In').length;
  const approvedLeavesToday = leaves.filter(
    (l) => l.status === 'Approved' && l.fromDate <= today && l.toDate >= today,
  );

  const verifiedReceived = payments
    .filter((p) => p.status === 'Verified')
    .reduce((s, p) => s + p.amount, 0);
  const confirmedTotal = projects.reduce((s, p) => s + p.confirmedAmount, 0);

  const assignedTasksCount = tasks.filter(
    (t) => t.originalSource === 'admin_assigned' || t.originalSource === 'team_leader_assigned',
  ).length;
  const selfCreatedTasks = tasks.filter((t) => t.originalSource === 'employee_created').length;
  const pendingReviews = tasks.filter(
    (t) => t.approvalStatus === 'pending_review' || t.status === 'Under Review',
  ).length;

  const myTodaySession = attendance.find(
    (a) => a.userId === currentUser.id && a.date === today,
  );

  async function quickCheckIn() {
    setBusyCheckIn(true);
    try {
      await apiFetch('/api/attendance/check-in', { method: 'POST' });
      await onRefresh();
    } finally {
      setBusyCheckIn(false);
    }
  }

  function formatDashboardTaskOrigin(t: TaskRecord) {
    if (t.taskSource === 'team_leader_assigned') {
      return `Team Leader Assigned${t.assignedByTeamLeaderName ? ` (${t.assignedByTeamLeaderName})` : ''}`;
    }
    if (t.taskSource === 'admin_assigned') {
      return `Admin Assigned${t.assignedByName ? ` (${t.assignedByName})` : ''}`;
    }
    return t.instructedBySourceName ? `Self-Entry (${t.instructedBySourceName})` : 'Self-Entry';
  }

  if (isAdmin) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar src={currentUser.profilePhotoUrl} name={currentUser.name} size="lg" />
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                Company Operations Overview
              </h1>
              <p className="text-sm text-slate-600">
                {settings.companyName} · {today} · Real-time visibility across Team Leaders, Developers &amp; Sales
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] whitespace-nowrap shrink-0"
          >
            + Register Employee
          </button>
        </div>

        {/* 4 Primary KPI Groups */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Employees (Active / Total)</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {activeStaff.length} / {staffOnly.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Sales &amp; Mkt: {salesStaff.length} · Technical: {techStaff.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Attendance Today</div>
            <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {checkedInNow} Active
            </div>
            <div className="text-xs text-slate-500 mt-1">
              On Leave: {approvedLeavesToday.length} · Total Logs: {todayAtt.length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Unified Tasks (Assigned / Self)</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {assignedTasksCount} / {selfCreatedTasks}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-medium">
              {pendingReviews} pending review
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Verified Revenue Received</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(verifiedReceived, settings.currencySymbol)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Confirmed: {formatCurrency(confirmedTotal, settings.currencySymbol)}
            </div>
          </div>
        </div>

        {/* Project Delivery & Team Leadership Matrix */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Project Delivery &amp; Team Leadership Matrix</h2>
              <p className="text-xs text-slate-500">
                Shows Frontend &amp; Backend Team Leaders, developer headcount, start &amp; deadline dates, and development stage per project.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[#0B3B8C] hover:underline whitespace-nowrap shrink-0"
            >
              Manage Projects
            </button>
          </div>
          {projects.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No active projects configured yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Project ID &amp; Name</th>
                    <th className="py-3 px-4">Team Leaders (FE / BE)</th>
                    <th className="py-3 px-4">Developers Working</th>
                    <th className="py-3 px-4">Timeline (Start → Deadline)</th>
                    <th className="py-3 px-4">Stage &amp; Status</th>
                    <th className="py-3 px-4 text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {projects.map((p) => {
                    const pMods = modules.filter((m) => m.projectId === p.id);
                    const avgProg =
                      pMods.length > 0
                        ? Math.round(pMods.reduce((s, m) => s + m.progress, 0) / pMods.length)
                        : 0;
                    const teamMembers = p.assignedEmployeeIds
                      .map((id) => empById.get(id))
                      .filter((u): u is UserProfile => Boolean(u));
                    const devOnly = teamMembers.filter(
                      (u) => u.id !== p.frontendTeamLeaderId && u.id !== p.backendTeamLeaderId,
                    );
                    const pTasks = tasks.filter((t) => t.projectId === p.id);
                    const pDoneTasks = pTasks.filter((t) => t.status === 'Completed').length;

                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-mono text-[11px] text-slate-500">{p.projectId}</div>
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-[11px] text-slate-500">{p.clientName}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div>
                            <span className="text-slate-500">FE:</span>{' '}
                            <span className="font-medium text-[#0B3B8C]">
                              {p.frontendTeamLeaderName || 'Unassigned'}
                            </span>
                          </div>
                          <div className="mt-0.5">
                            <span className="text-slate-500">BE:</span>{' '}
                            <span className="font-medium text-[#0B3B8C]">
                              {p.backendTeamLeaderName || 'Unassigned'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-mono font-medium tabular-nums">
                            {devOnly.length} Developers (Total {teamMembers.length})
                          </div>
                          <div className="text-[11px] text-slate-500 max-w-xs truncate">
                            {devOnly.length > 0
                              ? devOnly.map((d) => d.name).join(', ')
                              : teamMembers.length > 0
                                ? teamMembers.map((u) => u.name).join(', ')
                                : 'No developers assigned'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          <div>Start: {p.startDate}</div>
                          <div>Due: {p.expectedCompletionDate}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {p.developmentStage || 'Planning & Requirements'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.status} · Tasks {pDoneTasks}/{pTasks.length}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {avgProg}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Live Employee Monitoring (SRS 17.3) */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Live Employee Monitoring</h2>
              <p className="text-xs text-slate-500">
                Distinguishes active checked-in working sessions from checkout, leave, or absence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 underline"
            >
              View Attendance Log
            </button>
          </div>
          {staffOnly.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No employees registered yet. Click &ldquo;+ Register Employee&rdquo; to add your team with profile photos.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Department &amp; Role</th>
                    <th className="py-3 px-4">Attendance Status</th>
                    <th className="py-3 px-4">Active Task / Focus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {staffOnly.map((emp) => {
                    const att = todayAtt.find((a) => a.userId === emp.id);
                    const onLeave = approvedLeavesToday.some((l) => l.userId === emp.id);
                    const liveStatus = onLeave
                      ? 'On Leave'
                      : att?.status === 'Checked In'
                        ? 'Working Session Active'
                        : att?.status === 'Checked Out'
                          ? 'Checked Out'
                          : 'Absent / Not Checked In';
                    const empTask = tasks.find(
                      (t) => t.assignedEmployeeId === emp.id && t.status === 'In Progress',
                    );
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
                        <td className="py-3 px-4">
                          <span
                            className={`font-medium ${
                              liveStatus === 'Working Session Active'
                                ? 'text-emerald-700'
                                : liveStatus === 'On Leave'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {liveStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {empTask ? `${empTask.projectName} · ${empTask.title}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* CRM & Technical Summary Split */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Sales &amp; Marketing Snapshot</h2>
              <button
                type="button"
                onClick={() => onNavigate('leads')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Open Pipeline
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Clients</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums">{clients.length}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Active Leads</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums">{leads.length}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Quotations</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums">{quotations.length}</div>
              </div>
            </div>
            <div className="text-xs text-slate-600 pt-1">
              Follow-ups scheduled today: {followUps.filter((f) => f.nextFollowUpDate === today).length} · Overdue:{' '}
              {followUps.filter((f) => f.nextFollowUpDate < today && f.status !== 'Completed').length}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Technical Delivery Snapshot</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Task Monitoring
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Projects</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums">{projects.length}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Total Tasks</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums">{tasks.length}</div>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="text-slate-500">Completed</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-emerald-700">
                  {tasks.filter((t) => t.status === 'Completed').length}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-600 pt-1">
              Employee-created entries awaiting review: {tasks.filter((t) => t.approvalStatus === 'pending_review').length}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // TEAM LEADER DEDICATED DASHBOARD
  if (isTeamLeader) {
    const ledProjects = projects.filter(
      (p) =>
        p.frontendTeamLeaderId === currentUser.id ||
        p.backendTeamLeaderId === currentUser.id ||
        p.assignedEmployeeIds.includes(currentUser.id),
    );
    const teamDevIds = new Set<string>();
    for (const p of ledProjects) {
      for (const eid of p.assignedEmployeeIds) {
        if (eid !== currentUser.id) teamDevIds.add(eid);
      }
    }
    for (const t of tasks) {
      if (t.assignedEmployeeId && t.assignedEmployeeId !== currentUser.id) {
        teamDevIds.add(t.assignedEmployeeId);
      }
    }
    const assignedByMeCount = tasks.filter(
      (t) => t.assignedByUserId === currentUser.id || t.assignedByTeamLeaderId === currentUser.id,
    ).length;
    const pendingTeamWork = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled');
    const pendingDailyChecks = dailyReports.filter(
      (r) => !r.verifiedStatus || r.verifiedStatus === 'Pending Check',
    ).length;
    const pendingFilesCount = files.filter((f) => f.status === 'Submitted').length;

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar src={currentUser.profilePhotoUrl} name={currentUser.name} size="lg" />
            <div>
              <div className="text-xs font-medium text-[#0B3B8C]">
                Team Leader Workspace · {currentUser.designation}
              </div>
              <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
                Welcome back, {currentUser.name}
              </h1>
              <div className="text-xs text-slate-600 mt-0.5 font-mono">
                {currentUser.employeeId} · Track: {currentUser.leadTrack || 'TECHNICAL'} · {today}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!myTodaySession ? (
              <button
                type="button"
                disabled={busyCheckIn}
                onClick={quickCheckIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                <LogIn className="w-4 h-4" />
                Check In Now
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-slate-50 text-slate-800 rounded-lg"
              >
                Attendance: {myTodaySession.status}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('daily-reports')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
            >
              Mark Daily Team Work
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
            >
              <Plus className="w-4 h-4" />
              Assign Team Task
            </button>
          </div>
        </div>

        {/* Team Leader KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Assigned Projects Led</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0B3B8C]">
              {ledProjects.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">Assigned by Super Admin</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Developers in My Team</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {teamDevIds.size}
            </div>
            <div className="text-xs text-slate-500 mt-1">Active across projects &amp; tasks</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Assigned / Managed Work</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {tasks.length}
            </div>
            <div className="text-xs text-amber-700 mt-1 font-medium">
              {assignedByMeCount} assigned by you · {pendingReviews} awaiting review
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Daily Work &amp; File Checks</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
              {pendingDailyChecks + pendingFilesCount}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {pendingDailyChecks} daily reports · {pendingFilesCount} files to review
            </div>
          </div>
        </div>

        {/* Led Projects & Team Developers Roster */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">My Projects &amp; Developer Team Roster</h2>
              <p className="text-xs text-slate-500">
                Project IDs, team developers working under you, deadlines, and current development level.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[#0B3B8C] underline"
            >
              Open Projects
            </button>
          </div>
          {ledProjects.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No projects assigned to you as Team Leader yet. Super Admin can assign Frontend/Backend leadership on any project.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Project ID &amp; Title</th>
                    <th className="py-3 px-4">Your Lead Role</th>
                    <th className="py-3 px-4">Assigned Developers</th>
                    <th className="py-3 px-4">Start → Deadline</th>
                    <th className="py-3 px-4">Stage &amp; Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {ledProjects.map((p) => {
                    const roleParts: string[] = [];
                    if (p.frontendTeamLeaderId === currentUser.id) roleParts.push('Frontend Team Leader');
                    if (p.backendTeamLeaderId === currentUser.id) roleParts.push('Backend Team Leader');
                    const devs = p.assignedEmployeeIds
                      .filter((id) => id !== currentUser.id)
                      .map((id) => empById.get(id))
                      .filter((u): u is UserProfile => Boolean(u));

                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-mono text-[11px] text-slate-500">{p.projectId}</div>
                          <div className="font-medium text-slate-900">{p.name}</div>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0B3B8C]">
                          {roleParts.length > 0 ? roleParts.join(' & ') : 'Assigned Lead'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-mono">{devs.length} Developers</div>
                          <div className="text-[11px] text-slate-500">
                            {devs.length > 0 ? devs.map((d) => d.name).join(', ') : 'No other developers assigned'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {p.startDate} → {p.expectedCompletionDate}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-medium">{p.developmentStage || 'Planning & Requirements'}</div>
                          <div className="text-[11px] text-slate-500">{p.status}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Team Work Queue + Daily Verification Queue */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Team Tasks &amp; Pending Reviews</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs font-medium text-[#0B3B8C] underline"
              >
                Open Team Task Board
              </button>
            </div>
            {pendingTeamWork.length === 0 ? (
              <div className="py-6 text-xs text-slate-500">
                No pending team tasks. Assign work to developers by Project ID anytime.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {pendingTeamWork.slice(0, 6).map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{t.title}</div>
                      <div className="text-slate-500 truncate">
                        {t.assignedEmployeeName} · {t.projectCode || t.projectName} · {formatDashboardTaskOrigin(t)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-slate-900 tabular-nums">{t.progressPercentage}%</div>
                      <div className="text-[11px] text-amber-700">{t.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Team Daily Work &amp; File Submissions</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('daily-reports')}
                  className="text-xs font-medium text-emerald-700 underline"
                >
                  Verify Daily Work
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('files')}
                  className="text-xs font-medium text-[#0B3B8C] underline"
                >
                  Check Files
                </button>
              </div>
            </div>
            {dailyReports.length === 0 && files.length === 0 ? (
              <div className="py-6 text-xs text-slate-500">No daily reports or deliverable files submitted yet.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {dailyReports.slice(0, 3).map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {r.employeeName} · {r.projectCode || r.projectName}
                      </div>
                      <div className="text-slate-500 truncate">{r.workDescription}</div>
                    </div>
                    <div className="font-medium text-emerald-700 shrink-0">
                      {r.verifiedStatus || 'Pending Check'}
                    </div>
                  </div>
                ))}
                {files.slice(0, 3).map((f) => (
                  <div key={f.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">File: {f.originalName}</div>
                      <div className="text-slate-500 truncate">
                        {f.employeeName} · {f.projectName} (v{f.version})
                      </div>
                    </div>
                    <div className="font-medium text-[#0B3B8C] shrink-0">{f.status}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // NORMAL DEVELOPER / EMPLOYEE PERSONALIZED DASHBOARD
  const myPendingTasks = tasks.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled');
  const myCompletedTasks = tasks.filter((t) => t.status === 'Completed');
  const assignedWorkCount = tasks.filter(
    (t) => t.taskSource === 'team_leader_assigned' || t.taskSource === 'admin_assigned',
  ).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={currentUser.profilePhotoUrl} name={currentUser.name} size="lg" />
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              Welcome back, {currentUser.name}
            </h1>
            <div className="text-xs text-slate-600 mt-0.5 font-mono">
              {currentUser.employeeId} ·{' '}
              {currentUser.department === 'SALES_MARKETING' ? 'Sales & Marketing' : 'Technical'} ·{' '}
              {currentUser.designation} · {today}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!myTodaySession ? (
            <button
              type="button"
              disabled={busyCheckIn}
              onClick={quickCheckIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
            >
              <LogIn className="w-4 h-4" />
              Check In Now
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="px-3.5 py-2 text-xs font-medium border border-slate-300 bg-slate-50 text-slate-800 rounded-lg"
            >
              Attendance: {myTodaySession.status}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68]"
          >
            <Plus className="w-4 h-4" />
            Add New Task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Assigned Projects</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {projects.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Assigned work tasks: {assignedWorkCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Work</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {myPendingTasks.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Active tasks in queue</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Completed Tasks</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {myCompletedTasks.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Verified deliverables</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Unread Notifications</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {notifications.filter((n) => !n.isRead).length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Team Leader &amp; Admin alerts</div>
        </div>
      </div>

      {/* Developer Assigned Projects & Team Leaders */}
      {projects.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">My Assigned Projects &amp; Team Leaders</h2>
              <p className="text-xs text-slate-500">
                Shows Project ID, Frontend &amp; Backend Team Leaders, project timeline, and your development stage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-medium text-[#0B3B8C] underline"
            >
              View All Projects
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Project ID &amp; Name</th>
                  <th className="py-2.5 px-4">Team Leaders</th>
                  <th className="py-2.5 px-4">Start → Deadline</th>
                  <th className="py-2.5 px-4">Stage &amp; Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <span className="font-mono text-[11px] text-slate-500 mr-1.5">{p.projectId}</span>
                      <span className="font-medium text-slate-900">{p.name}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      FE: <span className="font-medium text-[#0B3B8C]">{p.frontendTeamLeaderName || '—'}</span> · BE:{' '}
                      <span className="font-medium text-[#0B3B8C]">{p.backendTeamLeaderName || '—'}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {p.startDate} → {p.expectedCompletionDate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {p.developmentStage || 'Planning'} · <span className="font-medium">{p.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">My Active &amp; Pending Work</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-slate-600 underline"
            >
              Open Task Board
            </button>
          </div>
          {myPendingTasks.length === 0 ? (
            <div className="py-6 text-xs text-slate-500">
              No pending tasks. Click &ldquo;Add New Task&rdquo; to log self-initiated or Team Leader instructed work.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {myPendingTasks.slice(0, 5).map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{t.title}</div>
                    <div className="text-slate-500">
                      {formatDashboardTaskOrigin(t)} · {t.projectCode || t.projectName} · Due {t.deadline}
                    </div>
                  </div>
                  <div className="font-mono text-slate-700 tabular-nums">{t.progressPercentage}%</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Classes &amp; Skill Improvement</h2>
            <button
              type="button"
              onClick={() => onNavigate('classes-growth')}
              className="text-xs font-medium text-[#0B3B8C] underline"
            >
              Open Classes &amp; Growth
            </button>
          </div>
          {trainingClasses.length === 0 && improvementGoals.length === 0 ? (
            <div className="py-6 text-xs text-slate-500">No upcoming classes or improvement plans assigned yet.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {trainingClasses.slice(0, 3).map((cls) => {
                const attended = cls.attendees.some(
                  (a) => a.userId === currentUser.id && a.status === 'Attended',
                );
                return (
                  <div key={cls.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-medium text-slate-900">{cls.title}</div>
                      <div className="text-slate-500 font-mono">
                        {cls.date} · {cls.startTime}–{cls.endTime} · {cls.mode}
                      </div>
                    </div>
                    <span className={`font-medium ${attended ? 'text-emerald-700' : 'text-[#0B3B8C]'}`}>
                      {attended ? 'Attended' : 'Scheduled'}
                    </span>
                  </div>
                );
              })}
              {improvementGoals.slice(0, 2).map((g) => (
                <div key={g.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">Skill Focus: {g.skillArea}</div>
                    <div className="text-slate-500">
                      {g.currentLevel} → {g.targetLevel}
                    </div>
                  </div>
                  <div className="font-mono text-slate-700 tabular-nums">{g.progressPercentage}%</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Notifications</h2>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="text-xs font-medium text-slate-600 underline"
          >
            View All
          </button>
        </div>
        {notifications.length === 0 ? (
          <div className="py-4 text-xs text-slate-500">No recent notifications.</div>
        ) : (
          <div className="divide-y divide-slate-200">
            {notifications.slice(0, 4).map((n) => (
              <div key={n.id} className="py-2.5 text-xs">
                <div className="font-medium text-slate-900">{n.title}</div>
                <div className="text-slate-600">{n.message}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
