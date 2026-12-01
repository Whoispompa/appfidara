export type NotificationAudience = "all" | "location";

export type CreateNotificationCampaignRequest = {
  programId: string;
  idempotencyKey: string;
  audience: NotificationAudience;
  locationId: string | null;
  title: string;
  message: string;
};

export type BirthdaySchedule =
  | "birthday_month"
  | "birthday_week"
  | "birthday_day";

export type BirthdayAutomationConfig = {
  id: string;
  programId: string;
  isActive: boolean;
  title: string;
  message: string;
  schedule: BirthdaySchedule;
  leapDayRule: "february-28";
  updatedAt: string;
};

export type SaveBirthdayAutomationRequest = {
  title: string;
  message: string;
  schedule: BirthdaySchedule;
  isActive: boolean;
};

export type BirthdayHistoryStatus =
  | "queued"
  | "processing"
  | "completed"
  | "partial"
  | "failed"
  | "unknown";

export type BirthdayHistoryItem = {
  id: string;
  automationId: string;
  birthdayYear: number;
  scheduledLocalDate: string;
  status: BirthdayHistoryStatus;
  audienceCount: number;
  deliveryCount: number;
  noWalletCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  createdAt: string;
  completedAt: string | null;
};

export type BirthdayHistoryResponse = {
  items: BirthdayHistoryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

export type MembershipExpirationLeadDays = 7 | 3 | 1;

export type MembershipExpirationConfig = {
  id: string;
  programId: string;
  isActive: boolean;
  daysBeforeExpiration: MembershipExpirationLeadDays;
  title: string;
  message: string;
  updatedAtUtc: string;
};

export type SaveMembershipExpirationRequest = {
  daysBeforeExpiration: MembershipExpirationLeadDays;
  title: string;
  message: string;
  isActive: boolean;
};

export type MembershipExpirationHistoryItem = {
  id: string;
  automationId: string;
  scheduledLocalDate: string;
  expirationLocalDate: string;
  status: BirthdayHistoryStatus;
  audienceCount: number;
  deliveryCount: number;
  noWalletCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  createdAt: string;
  completedAt: string | null;
};

export type MembershipExpirationHistoryResponse = {
  items: MembershipExpirationHistoryItem[];
  pagination: BirthdayHistoryResponse["pagination"];
};

