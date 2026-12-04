import mongoose, { Schema, type Model } from 'mongoose';

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    mobile: { type: String, required: true },
    role: { type: String, enum: ['super_admin', 'employee'], required: true },
    department: { type: String, enum: ['ADMIN', 'SALES_MARKETING', 'TECHNICAL'], required: true },
    designation: { type: String, required: true },
    employeeLevel: { type: String, enum: ['team_leader', 'developer', 'staff'] },
    leadTrack: { type: String, enum: ['FRONTEND', 'BACKEND', 'FULLSTACK', 'GENERAL'] },
    joiningDate: { type: String, required: true },
    profilePhotoUrl: { type: String, required: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    passwordHash: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { strict: false, versionKey: false },
);

const ProjectSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    projectId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    clientId: { type: String, required: true, index: true },
    clientName: { type: String, required: true },
    businessType: { type: String, required: true },
    description: { type: String, default: '' },
    requirements: { type: String, default: '' },
    startDate: { type: String, required: true },
    expectedCompletionDate: { type: String, required: true },
    priority: { type: String, enum: ['Low', 'Medium', 'High', 'Urgent'], default: 'Medium' },
    frontendTeamLeaderId: { type: String, index: true },
    frontendTeamLeaderName: { type: String },
    backendTeamLeaderId: { type: String, index: true },
    backendTeamLeaderName: { type: String },
    developmentStage: { type: String, default: 'Planning & Requirements' },
    assignedEmployeeIds: [{ type: String }],
    leadId: { type: String },
    quotationId: { type: String },
    quotationAmount: { type: Number, default: 0 },
    negotiatedAmount: { type: Number, default: 0 },
    confirmedAmount: { type: Number, default: 0 },
    confirmationDate: { type: String },
    confirmationStatus: {
      type: String,
      enum: ['Confirmation Pending', 'Confirmed', 'Cancelled', 'On Hold'],
      default: 'Confirmation Pending',
    },
    teamRosterNotes: { type: String },
    movedToTeamAt: { type: String },
    movedToTeamBy: { type: String },
    status: { type: String, default: 'New' },
    createdAt: { type: String, required: true },
  },
  { strict: false, versionKey: false },
);

const TaskSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    taskId: { type: String, required: true, unique: true, index: true },
    taskSource: { type: String, enum: ['team_leader_assigned', 'admin_assigned', 'employee_created'], required: true },
    originalSource: { type: String, enum: ['team_leader_assigned', 'admin_assigned', 'employee_created'], required: true },
    projectId: { type: String, required: true, index: true },
    moduleId: { type: String },
    title: { type: String, required: true },
    assignedEmployeeId: { type: String, required: true, index: true },
    assignedByUserId: { type: String },
    assignedByTeamLeaderId: { type: String },
    approvalStatus: { type: String, default: 'not_required' },
    completionReviewStatus: { type: String, default: 'not_submitted' },
    priority: { type: String, default: 'Medium' },
    progressPercentage: { type: Number, default: 0 },
    status: { type: String, default: 'Assigned' },
    updates: { type: [Schema.Types.Mixed], default: [] },
    comments: { type: [Schema.Types.Mixed], default: [] },
    history: { type: [Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { strict: false, versionKey: false },
);

function flexSchema(key = 'id') {
  return new Schema(
    {
      [key]: { type: String, required: true, unique: true, index: true },
    },
    { strict: false, versionKey: false },
  );
}

function modelOf(name: string, schema: Schema): Model<Record<string, unknown>> {
  return (mongoose.models[name] as Model<Record<string, unknown>>) || mongoose.model(name, schema);
}

const CommunicationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true, index: true },
    employeeId: { type: String, required: true, index: true },
    sentiment: { type: String },
    priorityCategory: { type: String, index: true },
    ratingScore: { type: Number },
    followUpDate: { type: String },
    reminderDate: { type: String },
    reminderTime: { type: String },
    voiceNoteUrl: { type: String },
  },
  { strict: false, versionKey: false },
);

const FollowUpSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    clientId: { type: String, required: true, index: true },
    assignedEmployeeId: { type: String, required: true, index: true },
    priorityCategory: { type: String, index: true },
    sentiment: { type: String },
    ratingScore: { type: Number },
    nextFollowUpDate: { type: String, index: true },
    nextFollowUpTime: { type: String },
    reminderDate: { type: String, index: true },
    reminderTime: { type: String },
    reminderNotificationSent: { type: Boolean, default: false },
    status: { type: String, index: true },
    voiceNoteUrl: { type: String },
  },
  { strict: false, versionKey: false },
);

export const Models = {
  User: modelOf('User', UserSchema),
  LoginHistory: modelOf('LoginHistory', flexSchema('id')),
  Attendance: modelOf('Attendance', flexSchema('id')),
  LeaveRequest: modelOf('LeaveRequest', flexSchema('id')),
  Client: modelOf('Client', flexSchema('id')),
  Lead: modelOf('Lead', flexSchema('id')),
  Communication: modelOf('Communication', CommunicationSchema),
  FollowUp: modelOf('FollowUp', FollowUpSchema),
  MarketingActivity: modelOf('MarketingActivity', flexSchema('id')),
  Demo: modelOf('Demo', flexSchema('id')),
  Quotation: modelOf('Quotation', flexSchema('id')),
  Project: modelOf('Project', ProjectSchema),
  ProjectModule: modelOf('ProjectModule', flexSchema('id')),
  Task: modelOf('Task', TaskSchema),
  DailyWorkReport: modelOf('DailyWorkReport', flexSchema('id')),
  FileRecord: modelOf('FileRecord', flexSchema('id')),
  Payment: modelOf('Payment', flexSchema('id')),
  TrainingClass: modelOf('TrainingClass', flexSchema('id')),
  ImprovementGoal: modelOf('ImprovementGoal', flexSchema('id')),
  Notification: modelOf('Notification', flexSchema('id')),
  AuditLog: modelOf('AuditLog', flexSchema('id')),
  Settings: modelOf('Settings', flexSchema('key')),
  Counters: modelOf('Counters', flexSchema('key')),
};

export async function connectMongoDB() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('MONGODB_URI is required in backend/.env to connect to MongoDB.');
  }
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB_NAME?.trim() || 'future_fusion_ems',
  });
  console.log('Connected to MongoDB database:', process.env.MONGODB_DB_NAME?.trim() || 'future_fusion_ems');
}
