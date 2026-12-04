export type DepartmentId = 'SALES_MARKETING' | 'TECHNICAL';
export type UserRole = 'super_admin' | 'employee';
export type EmployeeStatus = 'Active' | 'Inactive';

export type EmployeeLevel = 'team_leader' | 'developer' | 'staff';
export type LeadTrack = 'FRONTEND' | 'BACKEND' | 'FULLSTACK' | 'GENERAL';

export interface DesignationConfig {
  id: string;
  department: DepartmentId;
  name: string;
}

export interface UserProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  department: DepartmentId | 'ADMIN';
  designation: string;
  employeeLevel?: EmployeeLevel;
  leadTrack?: LeadTrack;
  joiningDate: string;
  profilePhotoUrl: string;
  status: EmployeeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LoginHistoryRecord {
  id: string;
  userId: string;
  employeeId: string;
  employeeName: string;
  role: UserRole;
  department: string;
  loginAt: string;
  logoutAt?: string;
  status: 'Success' | 'Failed';
}

export type AttendanceStatus =
  | 'Checked In'
  | 'Checked Out'
  | 'Missing Checkout'
  | 'On Leave'
  | 'Absent';

export interface AttendanceRecord {
  id: string;
  userId: string;
  employeeId: string;
  employeeName: string;
  department: DepartmentId | 'ADMIN';
  designation: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  durationMinutes?: number;
  status: AttendanceStatus;
  dailyWorkSummary?: string;
  completedTaskSummary?: string;
  correctionNote?: string;
  correctedBy?: string;
}

export type LeaveType =
  | 'Casual Leave'
  | 'Sick Leave'
  | 'Emergency Leave'
  | 'Personal Leave'
  | 'Other';

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export interface LeaveRequest {
  id: string;
  userId: string;
  employeeId: string;
  employeeName: string;
  department: DepartmentId | 'ADMIN';
  leaveType: LeaveType;
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason: string;
  applicationDate: string;
  supportingDocUrl?: string;
  supportingDocName?: string;
  status: LeaveStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
}

export interface ClientContact {
  id: string;
  name: string;
  designation: string;
  department: string;
  phone: string;
  whatsapp?: string;
  email: string;
  preferredMethod: 'Phone' | 'WhatsApp' | 'Email' | 'In-Person';
  remarks?: string;
}

export interface ClientRecord {
  id: string;
  clientId: string;
  name: string;
  businessType: string;
  industry: string;
  primaryDepartment: string;
  departments: string[];
  contactPerson: string;
  designation: string;
  phone: string;
  alternatePhone?: string;
  email: string;
  website?: string;
  address: string;
  city: string;
  state: string;
  country: string;
  leadSource: string;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  requirement: string;
  createdDate: string;
  contacts: ClientContact[];
}

export type LeadStatus =
  | 'New Lead'
  | 'Contacted'
  | 'Interested'
  | 'Call Back'
  | 'Follow-up Required'
  | 'Waiting for Response'
  | 'On Hold'
  | 'Demo Requested'
  | 'Demo Scheduled'
  | 'Demo Completed'
  | 'Not Interested'
  | 'Quotation Pending'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Project Confirmed'
  | 'Project Lost';

export interface LeadStatusChange {
  previousStatus: string;
  newStatus: string;
  updatedBy: string;
  updatedAt: string;
  remarks: string;
}

export interface LeadRecord {
  id: string;
  leadId: string;
  clientId: string;
  clientName: string;
  clientDepartment: string;
  contactPerson: string;
  contactNumber: string;
  requirement: string;
  projectInterest: string;
  leadSource: string;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  createdDate: string;
  expectedValue: number;
  nextFollowUpDate: string;
  status: LeadStatus;
  statusHistory: LeadStatusChange[];
  priorityCategory?: TelecallPriorityCategory;
  ratingScore?: number;
  scoreReason?: string;
  latestVoiceNoteUrl?: string;
}

export type CommunicationType =
  | 'Incoming Call'
  | 'Outgoing Call'
  | 'WhatsApp'
  | 'Email'
  | 'Direct Meeting'
  | 'Online Meeting'
  | 'Client Visit';

export interface CommunicationRecord {
  id: string;
  clientId: string;
  clientName: string;
  clientDepartment: string;
  contactPerson: string;
  phoneUsed: string;
  employeeId: string;
  employeeName: string;
  type: CommunicationType;
  date: string;
  time: string;
  response: string;
  discussionSummary: string;
  nextAction: string;
  followUpDate?: string;
  followUpTime?: string;
  createdAt: string;
}

export type CallSentiment = 'Positive' | 'Undecided' | 'Negative' | 'Rejected';

export type TelecallPriorityCategory =
  | 'FINALIZED'
  | 'ON_PROCESS'
  | 'CONSULTING'
  | 'FUTURE'
  | 'REJECTED';

export interface FollowUpHistoryEntry {
  id: string;
  actionType: string;
  loggedAt: string;
  loggedBy: string;
  feedbackSummary: string;
  sentiment?: CallSentiment;
  priorityCategory?: TelecallPriorityCategory;
  score?: number;
  scoreReason?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  reminderDate?: string;
  reminderTime?: string;
  postponeReason?: string;
  voiceNoteUrl?: string;
  voiceNoteName?: string;
  voiceNoteDurationSec?: number;
}

export interface FollowUpRecord {
  id: string;
  clientId: string;
  clientName: string;
  contactPerson: string;
  contactPhone?: string;
  lastContactDate: string;
  lastCommunication: string;
  customerResponse: string;
  sentiment?: CallSentiment;
  customerPosition?: string;
  priorityCategory?: TelecallPriorityCategory;
  ratingScore?: number;
  scoreReason?: string;
  nextFollowUpDate: string;
  nextFollowUpTime: string;
  reminderDate?: string;
  reminderTime?: string;
  reminderNotificationSent?: boolean;
  reminderTriggeredAt?: string;
  revisitMonths?: number;
  postponedFromDate?: string;
  postponedFromTime?: string;
  postponeReason?: string;
  voiceNoteUrl?: string;
  voiceNoteName?: string;
  voiceNoteDurationSec?: number;
  purpose: string;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Postponed';
  completedAt?: string;
  completedRemarks?: string;
  history: FollowUpHistoryEntry[];
}

export interface MarketingActivityRecord {
  id: string;
  activityId: string;
  employeeId: string;
  employeeName: string;
  clientId?: string;
  clientName: string;
  clientDepartment: string;
  activityType: string;
  date: string;
  time: string;
  location: string;
  contactPerson: string;
  phone: string;
  campaign: string;
  discussionDetails: string;
  response: string;
  leadGenerated: boolean;
  followUpDate?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

export type DemoStatus =
  | 'Requested'
  | 'Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Rescheduled'
  | 'Cancelled';

export interface DemoRecord {
  id: string;
  demoId: string;
  clientId: string;
  clientName: string;
  clientDepartment: string;
  projectName: string;
  requirements: string;
  date: string;
  time: string;
  demoType: 'Online' | 'On-Site' | 'Office Visit';
  assignedTechEmployeeId?: string;
  assignedTechEmployeeName?: string;
  createdByEmployeeId: string;
  createdByEmployeeName: string;
  status: DemoStatus;
  demoAmount: number;
  paymentReceived: number;
  pendingAmount: number;
  feedback?: string;
  nextAction?: string;
}

export type QuotationStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Sent'
  | 'Revised'
  | 'Accepted'
  | 'Rejected'
  | 'Expired';

export interface QuotationRecord {
  id: string;
  quotationId: string;
  quotationNumber: string;
  clientId: string;
  clientName: string;
  projectName: string;
  description: string;
  date: string;
  quotationAmount: number;
  taxAmount: number;
  discount: number;
  finalAmount: number;
  validityDate: string;
  preparedById: string;
  preparedByName: string;
  approvedBy?: string;
  status: QuotationStatus;
}

export type ProjectStatus =
  | 'New'
  | 'Active'
  | 'On Hold'
  | 'Under Review'
  | 'Awaiting Client Approval'
  | 'Completed'
  | 'Delayed';

export type ProjectConfirmationStatus =
  | 'Confirmation Pending'
  | 'Confirmed'
  | 'Cancelled'
  | 'On Hold';

export interface ProjectRecord {
  id: string;
  projectId: string;
  name: string;
  clientId: string;
  clientName: string;
  businessType: string;
  description: string;
  requirements: string;
  startDate: string;
  expectedCompletionDate: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  projectManagerId?: string;
  projectManagerName?: string;
  frontendTeamLeaderId?: string;
  frontendTeamLeaderName?: string;
  backendTeamLeaderId?: string;
  backendTeamLeaderName?: string;
  developmentStage?: string;
  assignedEmployeeIds: string[];
  salesEmployeeId?: string;
  salesEmployeeName?: string;
  marketingSource?: string;
  quotationId?: string;
  leadId?: string;
  quotationAmount: number;
  negotiatedAmount: number;
  confirmedAmount: number;
  confirmationDate?: string;
  confirmationStatus: ProjectConfirmationStatus;
  teamRosterNotes?: string;
  movedToTeamAt?: string;
  movedToTeamBy?: string;
  status: ProjectStatus;
  createdAt: string;
}

export interface ProjectTeamDraft {
  name: string;
  clientId: string;
  description: string;
  requirements?: string;
  quotationAmount: number;
  confirmedAmount: number;
  leadId?: string;
  quotationId?: string;
  sourceLabel?: string;
}

export interface ProjectModule {
  id: string;
  projectId: string;
  name: string;
  description: string;
  assignedEmployeeIds: string[];
  assignedDate: string;
  startDate: string;
  expectedCompletionDate: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  estimatedHours: number;
  status: 'Not Started' | 'In Progress' | 'Completed' | 'On Hold';
  progress: number;
}

export type TaskSource = 'team_leader_assigned' | 'admin_assigned' | 'employee_created';

export type TaskEntryApprovalStatus =
  | 'not_required'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'changes_requested';

export type TaskCompletionReviewStatus =
  | 'not_submitted'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'changes_requested'
  | 'resubmitted';

export type TaskStatus =
  | 'Assigned'
  | 'Not Started'
  | 'In Progress'
  | 'Waiting'
  | 'Blocked'
  | 'Under Review'
  | 'Changes Requested'
  | 'Completed'
  | 'Cancelled';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface TaskUpdateItem {
  id: string;
  authorId: string;
  authorName: string;
  progressPercentage: number;
  completedWork: string;
  pendingWork: string;
  issues: string;
  nextSteps: string;
  createdAt: string;
}

export interface TaskCommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAt: string;
}

export interface TaskActivityLogItem {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  taskId: string;
  taskSource: TaskSource;
  originalSource: TaskSource;
  createdByUserId: string;
  createdByName: string;
  createdByRole: UserRole;
  projectId: string;
  projectName: string;
  projectCode?: string;
  moduleId: string;
  moduleName: string;
  proposedProjectNote?: string;
  title: string;
  description: string;
  taskType: string;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  assignedByUserId?: string;
  assignedByName?: string;
  assignedByTeamLeaderId?: string;
  assignedByTeamLeaderName?: string;
  assignedByTeamLeaderTrack?: string;
  instructedBySourceName?: string;
  isOutsideProjectWork?: boolean;
  outsideProjectNote?: string;
  selfEntryReason?: string;
  approvalStatus: TaskEntryApprovalStatus;
  completionReviewStatus: TaskCompletionReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  priority: TaskPriority;
  assignedDate: string;
  startDate: string;
  deadline: string;
  estimatedHours: number;
  progressPercentage: number;
  status: TaskStatus;
  updates: TaskUpdateItem[];
  comments: TaskCommentItem[];
  history: TaskActivityLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyWorkReport {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  date: string;
  projectId: string;
  projectName: string;
  projectCode?: string;
  moduleId: string;
  moduleName: string;
  taskId: string;
  taskTitle: string;
  workStartTime: string;
  workEndTime: string;
  workDescription: string;
  progressPercentage: number;
  estimatedHours: number;
  actualHours: number;
  issues: string;
  nextDayPlan: string;
  attachmentUrl?: string;
  attachmentName?: string;
  verifiedStatus?: 'Pending Check' | 'Marked Complete' | 'In Progress' | 'Needs Follow-up';
  markedByTeamLeaderId?: string;
  markedByTeamLeaderName?: string;
  teamLeaderRemarks?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface FileRecord {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  employeeId: string;
  employeeName: string;
  projectId: string;
  projectName: string;
  moduleId: string;
  moduleName: string;
  taskId: string;
  taskTitle: string;
  version: number;
  description: string;
  status: 'Submitted' | 'Reviewed' | 'Changes Requested' | 'Approved';
  reviewedByName?: string;
  reviewRemarks?: string;
  reviewedAt?: string;
  uploadedAt: string;
}

export type PaymentMode = 'Bank Transfer' | 'UPI' | 'Cash' | 'Cheque' | 'Other';
export type PaymentStatus = 'Pending Verification' | 'Verified' | 'Rejected' | 'Refunded';

export interface PaymentRecord {
  id: string;
  paymentId: string;
  projectId: string;
  projectName: string;
  clientId: string;
  clientName: string;
  paymentDate: string;
  amount: number;
  paymentMode: PaymentMode;
  transactionRef: string;
  receiptUrl?: string;
  receiptName?: string;
  status: PaymentStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  remarks: string;
  createdBy: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  recipientUserId: string;
  title: string;
  message: string;
  type: string;
  relatedId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export type TrainingClassStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
export type ClassAttendanceStatus = 'Registered' | 'Attended' | 'Missed';

export interface ClassAttendeeRecord {
  userId: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  status: ClassAttendanceStatus;
  attendedAt?: string;
  takeaways?: string;
}

export interface TrainingClassRecord {
  id: string;
  classCode: string;
  title: string;
  topic: string;
  instructorName: string;
  mode: 'Online' | 'In-Person' | 'Workshop';
  date: string;
  startTime: string;
  endTime: string;
  meetingLinkOrRoom: string;
  targetDepartment: 'ALL' | DepartmentId;
  description: string;
  status: TrainingClassStatus;
  attendees: ClassAttendeeRecord[];
  createdBy: string;
  createdAt: string;
}

export type ImprovementGoalStatus =
  | 'Assigned'
  | 'In Progress'
  | 'Practicing'
  | 'Improved'
  | 'Completed';

export interface ImprovementProgressItem {
  id: string;
  authorId: string;
  authorName: string;
  note: string;
  progressPercentage: number;
  createdAt: string;
}

export interface DeveloperImprovementRecord {
  id: string;
  goalCode: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  skillArea: string;
  currentLevel: string;
  targetLevel: string;
  actionPlan: string;
  mentorFeedback: string;
  status: ImprovementGoalStatus;
  progressPercentage: number;
  updates: ImprovementProgressItem[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanySettings {
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  employeeIdPrefix: string;
  currencySymbol: string;
  timeZone: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  maxFileSizeMb: number;
  businessTypes: string[];
  clientDepartmentSuggestions: string[];
  designations: DesignationConfig[];
}
