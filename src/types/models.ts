import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'bn';
export type ThemeMode = 'light' | 'dark';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export type JobType =
  | 'government'
  | 'private'
  | 'bank'
  | 'ngo'
  | 'academic'
  | 'internship'
  | 'remote'
  | 'other';

export type CircularStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'archived';

export type ActivityAction =
  | 'task_created'
  | 'task_updated'
  | 'task_completed'
  | 'task_reopened'
  | 'task_deleted'
  | 'task_restored'
  | 'event_created'
  | 'event_updated'
  | 'event_deleted'
  | 'event_restored'
  | 'profile_updated'
  | 'bookmark_added'
  | 'bookmark_removed'
  | 'document_uploaded'
  | 'document_deleted'
  | 'source_bookmarked'
  | 'source_unbookmarked'
  | 'data_exported';

export type ActivityEntityType =
  | 'task'
  | 'event'
  | 'profile'
  | 'circular'
  | 'source'
  | 'document'
  | 'account';

export interface UserAccount {
  uid: string;
  displayName: string;
  photoUrl?: string;
  language: Language;
  theme: ThemeMode;
  timezone: string;
  onboardingCompleted: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  pushEnabled?: boolean;
  googleCalendarConnected?: boolean;
  googleCalendarConnectedAt?: Timestamp | null;
  googleDriveConnected?: boolean;
  googleDriveConnectedAt?: Timestamp | null;
  googleDriveFolderId?: string | null;
  profilePhotoDriveFileId?: string | null;
  profilePhotoObjectKey?: string | null;
  profilePhotoFileName?: string | null;
  signatureDriveFileId?: string | null;
  signatureObjectKey?: string | null;
  signatureFileName?: string | null;
  role?: 'user' | 'admin';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPrivateProfile {
  uid: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  bio?: string;
  updatedAt: Timestamp;
}

export interface TaskRecord {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  timezone: string;
  startAt?: Timestamp | null;
  dueAt: Timestamp;
  completedAt?: Timestamp | null;
  isDeleted: boolean;
  deletedAt?: Timestamp | null;
  googleCalendarEventId?: string | null;
  googleCalendarSyncEnabled?: boolean;
  reminderOffsetsMinutes?: number[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CalendarEventRecord {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  location: string;
  category: string;
  timezone: string;
  startAt: Timestamp;
  endAt: Timestamp;
  allDay: boolean;
  isDeleted: boolean;
  deletedAt?: Timestamp | null;
  googleCalendarEventId?: string | null;
  googleCalendarSyncEnabled?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  itemType: 'task' | 'event' | 'system';
  itemId?: string;
  idempotencyKey?: string;
  scheduledFor?: Timestamp | null;
  read: boolean;
  snoozedUntil?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ActivityLogRecord {
  id: string;
  ownerId: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId?: string;
  summary: string;
  createdAt: Timestamp;
}

export interface BookmarkRecord {
  id: string;
  ownerId: string;
  circularId: string;
  title: string;
  organization: string;
  createdAt: Timestamp;
}

export interface JobCircularRecord {
  id: string;
  title: string;
  organization: string;
  category: string;
  jobType: JobType;
  location?: string;
  summary?: string;
  sourceName: string;
  sourceUrl: string;
  dedupeHash?: string;
  status: CircularStatus;
  publishedAt?: Timestamp | null;
  deadlineAt: Timestamp;
  collectedAt: Timestamp;
  lastCheckedAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TaskInput {
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  timezone: string;
  startAt?: Date | null;
  dueAt: Date;
  googleCalendarEventId?: string | null;
  googleCalendarSyncEnabled?: boolean;
  reminderOffsetsMinutes?: number[];
}

export interface EventInput {
  title: string;
  description: string;
  location: string;
  category: string;
  timezone: string;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  googleCalendarEventId?: string | null;
  googleCalendarSyncEnabled?: boolean;
}

export interface JobCircularInput {
  title: string;
  organization: string;
  category: string;
  jobType: JobType;
  location: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  status: CircularStatus;
  deadlineAt: Date;
}

export type DocumentCategory =
  | 'academic'
  | 'career'
  | 'personal'
  | 'identity'
  | 'receipt'
  | 'profile_photo'
  | 'signature'
  | 'other';

export interface UserDocumentRecord {
  id: string;
  ownerId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  driveFileId: string;
  webViewLink?: string;
  category: DocumentCategory;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserDocumentInput {
  name: string;
  mimeType: string;
  sizeBytes: number;
  driveFileId: string;
  webViewLink?: string;
  category: DocumentCategory;
  notes?: string;
}

export type JobSourceCategory =
  | 'bcs_psc'
  | 'ministries'
  | 'divisions'
  | 'directorates'
  | 'departments'
  | 'banks'
  | 'universities'
  | 'autonomous'
  | 'city_corp'
  | 'district_admin'
  | 'defence_security'
  | 'health'
  | 'education_boards'
  | 'judiciary'
  | 'railways'
  | 'power_energy'
  | 'telecom_it'
  | 'agriculture'
  | 'fisheries_livestock'
  | 'environment'
  | 'social_welfare'
  | 'youth_sports'
  | 'cultural'
  | 'research'
  | 'regulatory';

export type JobSourceType =
  | 'portal'
  | 'commission'
  | 'ministry'
  | 'division'
  | 'directorate'
  | 'department'
  | 'bank'
  | 'university'
  | 'autonomous'
  | 'city_corporation'
  | 'district'
  | 'defence'
  | 'health'
  | 'board'
  | 'judiciary'
  | 'transport'
  | 'energy'
  | 'telecom'
  | 'research'
  | 'regulatory'
  | 'soe';

export type BdDivision =
  | 'National'
  | 'Dhaka'
  | 'Chattogram'
  | 'Rajshahi'
  | 'Khulna'
  | 'Barishal'
  | 'Sylhet'
  | 'Rangpur'
  | 'Mymensingh';

export type EducationRelevance =
  | 'any'
  | 'ssc_hsc'
  | 'graduate'
  | 'honours_masters'
  | 'technical'
  | 'medical'
  | 'teaching';

export type SourceVerificationStatus = 'verified' | 'to_verify';

export interface JobSourceRecord {
  id: string;
  nameEn: string;
  nameBn: string;
  category: JobSourceCategory;
  orgType: JobSourceType;
  officialUrl: string;
  circularUrl?: string;
  division: BdDivision;
  district?: string;
  educationLevel: EducationRelevance;
  verificationStatus: SourceVerificationStatus;
  enabled: boolean;
  notes?: string;
  lastCheckedAt: string; // ISO date string YYYY-MM-DD for curated + Firestore sync
  isSeeded?: boolean;
  origin?: 'curated' | 'firestore';
}

export interface JobSourceInput {
  id?: string;
  nameEn: string;
  nameBn: string;
  category: JobSourceCategory;
  orgType: JobSourceType;
  officialUrl: string;
  circularUrl?: string;
  division: BdDivision;
  district?: string;
  educationLevel: EducationRelevance;
  verificationStatus: SourceVerificationStatus;
  enabled: boolean;
  notes?: string;
  lastCheckedAt: string;
}

export interface SourceBookmarkRecord {
  id: string;
  ownerId: string;
  sourceId: string;
  nameEn: string;
  nameBn: string;
  category: JobSourceCategory;
  officialUrl: string;
  createdAt: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  ownerId: string;
  place: string;
  amountBdt: number;
  date: string; // YYYY-MM-DD
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExpenseInput {
  place: string;
  amountBdt: number;
  date: string; // YYYY-MM-DD
}

export interface ExamRecord {
  id: string;
  ownerId: string;
  title: string;
  subject?: string;
  room?: string;
  notes?: string;
  startAt: Timestamp;
  reminderOffsetsMinutes: number[];
  googleCalendarEventId?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExamInput {
  title: string;
  subject?: string;
  room?: string;
  notes?: string;
  startAt: Date;
  reminderOffsetsMinutes: number[];
  googleCalendarEventId?: string | null;
}

export interface AlarmRecord {
  id: string;
  ownerId: string;
  title: string;
  timeHHMM: string;
  dateYmd?: string;
  repeat: 'once' | 'daily' | 'weekdays' | 'weekends';
  enabled: boolean;
  kind: 'wake' | 'exam' | 'task';
  leadMinutes?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AlarmInput {
  title: string;
  timeHHMM: string;
  dateYmd?: string;
  repeat: 'once' | 'daily' | 'weekdays' | 'weekends';
  enabled: boolean;
  kind: 'wake' | 'exam' | 'task';
  leadMinutes?: number;
}

export interface NoteRecord {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  pinned?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NoteInput {
  title: string;
  body: string;
  pinned?: boolean;
}

export interface JobApplicationRecord {
  id: string;
  ownerId: string;
  title: string;
  organization: string;
  status: 'saved' | 'applied' | 'admit_card' | 'written' | 'viva' | 'rejected' | 'selected';
  deadlineYmd?: string;
  sourceUrl?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface JobApplicationInput {
  title: string;
  organization: string;
  status: 'saved' | 'applied' | 'admit_card' | 'written' | 'viva' | 'rejected' | 'selected';
  deadlineYmd?: string;
  sourceUrl?: string;
  notes?: string;
}

export interface SavedJobRecord {
  id: string;
  ownerId: string;
  title: string;
  organization: string;
  sourceUrl?: string;
  deadlineYmd?: string;
  createdAt: Timestamp;
}

export interface SavedJobInput {
  title: string;
  organization: string;
  sourceUrl?: string;
  deadlineYmd?: string;
}

export interface AnnouncementRecord {
  id: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  status: 'published' | 'draft';
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AnnouncementInput {
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  status: 'published' | 'draft';
}

