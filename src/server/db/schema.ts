import { sql } from "drizzle-orm";
import {
  customType,
  type AnyPgColumn, boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", [
  "applicant", "participant", "instructor", "assistant_instructor", "jury", "organizer", "admin",
]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "published", "archived"]);
/** Başvuru kategorisi (ödev 03): programcı ya da tasarımcı. */
export const applicationCategoryEnum = pgEnum("application_category", ["programmer", "designer"]);
export const tokenPurposeEnum = pgEnum("token_purpose", ["activation", "password_reset"]);
export const outboxStatusEnum = pgEnum("outbox_status", ["pending", "sent", "failed"]);
export const jobStatusEnum = pgEnum("job_status", ["pending", "done", "failed"]);
export const attendanceStatusEnum = pgEnum("attendance_status", ["present", "late", "excused", "absent"]);
export const attendanceMethodEnum = pgEnum("attendance_method", ["qr", "manual"]);
export const workRoleEnum = pgEnum("work_role", ["instructor", "assistant_instructor"]);
export const workStatusEnum = pgEnum("work_status", ["pending", "approved"]);
export const payoutKindEnum = pgEnum("payout_kind", ["regular", "correction"]);
export const payoutStatusEnum = pgEnum("payout_status", ["approved", "paid"]);
export const jamSkillEnum = pgEnum("jam_skill", ["developer", "designer", "artist", "audio"]);
export const teamChangeEnum = pgEnum("team_change", ["generated", "moved", "removed", "added", "reset"]);
export const taskStatusEnum = pgEnum("task_status", ["todo", "doing", "done"]);
export const ticketStatusEnum = pgEnum("ticket_status", ["open", "answered", "closed"]);
export const gameStatusEnum = pgEnum("game_status", ["draft", "submitted", "published"]);
export const gameBuildKindEnum = pgEnum("game_build_kind", ["html", "zip", "link"]);
export const gameMediaKindEnum = pgEnum("game_media_kind", ["cover", "screenshot", "trailer"]);
export const juryScoreStatusEnum = pgEnum("jury_score_status", ["draft", "submitted"]);
export const awardKindEnum = pgEnum("award_kind", ["rank", "criterion", "special", "public"]);
export const materialKindEnum = pgEnum("material_kind", ["file", "link"]);
export const formFieldTypeEnum = pgEnum("form_field_type", ["text", "textarea", "select", "checkbox", "url"]);
export const creativeKindEnum = pgEnum("creative_kind", ["concept", "color", "sentence"]);
export const certificateKindEnum = pgEnum("certificate_kind", ["participation", "award", "instructor", "jury"]);
export const mediaKindEnum = pgEnum("media_kind", ["photo", "video"]);
export const mediaStatusEnum = pgEnum("media_status", ["pending", "approved", "rejected", "hidden"]);
/** Ödev 15: herkese açık ya da yalnızca etkinlik üyelerine. */
export const mediaVisibilityEnum = pgEnum("media_visibility", ["public", "event"]);
export const sponsorTierEnum = pgEnum("sponsor_tier", ["main", "gold", "silver", "supporter"]);
export const budgetKindEnum = pgEnum("budget_kind", ["income", "expense"]);
export const inventoryCategoryEnum = pgEnum("inventory_category", ["equipment", "catering", "prize", "stationery", "other"]);
export const inventoryStatusEnum = pgEnum("inventory_status", ["planned", "ready", "distributed"]);
export const mealKindEnum = pgEnum("meal_kind", ["breakfast", "lunch", "dinner", "snack"]);
export const filePurposeEnum = pgEnum("file_purpose", ["transcript"]);
export const applicationStatusEnum = pgEnum("application_status", [
  "submitted", "under_review", "accepted", "waitlisted", "rejected", "confirmed", "declined",
]);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ── Kimlik ────────────────────────────────────────────────
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  passwordHash: text("password_hash"),
  isActive: boolean("is_active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  /** Profil (ödev 01). Telefon yalnızca kendisine ve yöneticilere görünür. */
  phone: text("phone"),
  /** Unvan ve kısa tanıtım; yalnızca publicProfile açıksa ve kişi ekipteyse vitrinde/arşivde görünür. */
  title: text("title"),
  bio: text("bio"),
  publicProfile: boolean("public_profile").notNull().default(false),
  createdAt: createdAt(),
});

/** Yetkiler etkinlik bazlıdır. eventId NULL ise rol tüm sistemde geçerlidir (yalnızca admin). */
export const eventRoleAssignments = pgTable("event_role_assignments", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("era_unique").on(t.userId, t.eventId, t.role)]);

/** Oturum: istemcide ham belirteç, burada yalnızca SHA-256 özeti. Aktif etkinlik + rol "karakter seç" ile değişir. */
export const sessions = pgTable("sessions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  activeEventId: uuid("active_event_id"),
  activeRole: roleEnum("active_role"),
  createdAt: createdAt(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Aktivasyon ve şifre sıfırlama belirteçleri: tek kullanımlık, süreli (AT-05). */
export const oneTimeTokens = pgTable("one_time_tokens", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: tokenPurposeEnum("purpose").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Başarısız giriş sayacı ve geçici kilit (anahtar: küçük harf e-posta). */
export const authThrottle = pgTable("auth_throttle", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/** Giden e-posta kuyruğu: istek içinde e-posta gönderilmez (FEAT-05 işçi). */
export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  toAddress: text("to_address").notNull(),
  template: text("template").notNull(),
  payload: jsonb("payload").$type<Record<string, string>>().notNull(),
  status: outboxStatusEnum("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  /** Bir sonraki gönderim denemesi (FR-05.3). */
  runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
  /** SCR-23'te e-posta durumunu göstermek için; sistem e-postalarında boş. */
  eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
  applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, (t) => [index("email_outbox_status_run_at").on(t.status, t.runAt), index("email_outbox_application").on(t.applicationId)]);

// ── Etkinlik ve tema ──────────────────────────────────────
export const events = pgTable("events", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  year: integer("year").notNull(),
  status: eventStatusEnum("status").notNull().default("draft"),
  tagline: text("tagline"),
  quota: integer("quota").notNull().default(40),
  /** Kategori kontenjanları (ödev 02); ikisi de doluysa toplamları kontenjana eşittir. */
  /** Etkinlik bilgileri (ödev 02): konum, iletişim e-postası, kurallar. */
  location: text("location"),
  contactEmail: text("contact_email"),
  rules: text("rules"),
  programmerQuota: integer("programmer_quota"),
  designerQuota: integer("designer_quota"),
  /** Aktif tema sürümü. Tema satırları değişmez; yeni tema = yeni sürüm. */
  currentThemeId: uuid("current_theme_id"),
  applicationOpensAt: timestamp("application_opens_at", { withTimezone: true }),
  applicationClosesAt: timestamp("application_closes_at", { withTimezone: true }),
  jamStartsAt: timestamp("jam_starts_at", { withTimezone: true }),
  /** Yarışma teması: themeRevealAt'ten önce hiçbir API'de okunamaz (AT-11). */
  jamTheme: text("jam_theme"),
  themeRevealAt: timestamp("theme_reveal_at", { withTimezone: true }),
  /** Jam bitişi; uzatmalar bunu ileri alır (FR-11.2). */
  jamEndsAt: timestamp("jam_ends_at", { withTimezone: true }),
  resultsRevealAt: timestamp("results_reveal_at", { withTimezone: true }),
  votingClosesAt: timestamp("voting_closes_at", { withTimezone: true }),
  /** Yaratıcı girdi son tarihi (FR-09.1); boşsa tema açıklama zamanı. */
  inputsCloseAt: timestamp("inputs_close_at", { withTimezone: true }),
  inputsDrawnAt: timestamp("inputs_drawn_at", { withTimezone: true }),
  /** Otomatik sertifika tanımlamasının çalıştığı an (FR-16.1); zamanlayıcı etkinlik başına bir kez çalışır. */
  certificatesIssuedAt: timestamp("certificates_issued_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const eventThemes = pgTable("event_themes", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  /** tokens.json ile aynı yapıda, yalnızca ezilen renkler. */
  tokens: jsonb("tokens").$type<Record<string, string>>().notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("event_theme_version").on(t.eventId, t.version)]);

export const eventStages = pgTable("event_stages", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  code: text("code").notNull(),
  title: text("title").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
}, (t) => [uniqueIndex("event_stage_position").on(t.eventId, t.position)]);

/** Etkinlik bazlı yapılandırma (FR-20.1). Değer eventSettingsSchema ile doğrulanır. */
export const eventSettings = pgTable("event_settings", {
  eventId: uuid("event_id").primaryKey().references(() => events.id, { onDelete: "cascade" }),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by").references(() => users.id),
});

export const eventFaqs = pgTable("event_faqs", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
}, (t) => [uniqueIndex("event_faq_position").on(t.eventId, t.position)]);

/** Duyuru (FR-14.1). published_at planlı yayın zamanıdır; boşsa taslak. audience boşsa etkinlikteki herkes. */
export const announcements = pgTable("announcements", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  audience: roleEnum("audience").array().notNull().default(sql`'{}'::role[]`),
  isPublic: boolean("is_public").notNull().default(true),
  sendEmail: boolean("send_email").notNull().default(false),
  emailedAt: timestamp("emailed_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("announcements_event_published").on(t.eventId, t.publishedAt)]);

export const announcementReads = pgTable("announcement_reads", {
  announcementId: uuid("announcement_id").notNull().references(() => announcements.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.announcementId, t.userId] })]);

/** Etkinliğe özel e-posta şablonu (FR-14.2). Satır yoksa koddaki varsayılan kullanılır. */
export const emailTemplates = pgTable("email_templates", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.eventId, t.key] })]);

/** Son tarih hatırlatması: aynı son tarih için kişiye bir kez. */
export const reminderSends = pgTable("reminder_sends", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.eventId, t.kind, t.userId, t.deadlineAt] })]);

// ── Başvuru ───────────────────────────────────────────────
export const applications = pgTable("applications", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: uuid("user_id").references(() => users.id),
  studentNo: text("student_no").notNull(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  faculty: text("faculty").notNull(),
  department: text("department").notNull(),
  classYear: integer("class_year").notNull(),
  category: applicationCategoryEnum("category").notNull().default("programmer"),
  /** Genel not ortalaması × 100 (3,25 → 325). Eski kayıtlarda boş; yeni başvuruda servis zorunlu tutar. */
  gpaCenti: integer("gpa_centi"),
  githubUrl: text("github_url"),
  portfolioUrl: text("portfolio_url"),
  experience: text("experience"),
  technologies: text("technologies"),
  motivation: text("motivation"),
  status: applicationStatusEnum("status").notNull().default("submitted"),
  /** Etkinliğe özel dinamik alan yanıtları (FR-03.4). */
  extra: jsonb("extra").$type<Record<string, string | boolean>>().notNull().default({}),
  transcriptFileId: uuid("transcript_file_id").references(() => files.id),
  /** KVKK açık rıza zamanı; eski kayıtlarda boş olabilir, servis yeni başvuruda zorunlu tutar. */
  kvkkConsentAt: timestamp("kvkk_consent_at", { withTimezone: true }),
  /** Lobi takip bağlantısının SHA-256 özeti; ham değer yalnızca e-postada. */
  trackingTokenHash: text("tracking_token_hash").unique(),
  /** Kabul/yedek/ret kararının anı (FR-05). */
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  /** Katılım onayının son anı (FR-05.4). */
  confirmDeadline: timestamp("confirm_deadline", { withTimezone: true }),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  /** Yedek sırası; 1 ilk davet edilecek yedektir. */
  waitlistRank: integer("waitlist_rank"),
  /** Takip bağlantısı (yalnızca e-postaya gider) ilk açıldığında: e-posta adresinin sahibi doğrulandı. */
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  /** Organizatör transkripti inceleyip öğrenciliği onayladı (OBS entegrasyonu yok). */
  studentVerifiedAt: timestamp("student_verified_at", { withTimezone: true }),
  studentVerifiedBy: uuid("student_verified_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("application_event_student").on(t.eventId, t.studentNo),
  index("applications_event_category").on(t.eventId, t.category, t.status),
  check("applications_gpa", sql`${t.gpaCenti} IS NULL OR ${t.gpaCenti} BETWEEN 0 AND 400`),
]);

/** Organizatörün bağımsız aday puanı (FR-04.2). */
export const applicationReviews = pgTable("application_reviews", {
  id: id(),
  applicationId: uuid("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id),
  scores: jsonb("scores").$type<Record<string, number>>().notNull(),
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("review_application_reviewer").on(t.applicationId, t.reviewerId)]);

/** GitHub profil özeti (FR-04.4); arka plan işiyle doldurulur. */
export const githubSnapshots = pgTable("github_snapshots", {
  applicationId: uuid("application_id").primaryKey().references(() => applications.id, { onDelete: "cascade" }),
  login: text("login").notNull(),
  publicRepos: integer("public_repos").notNull(),
  /** Katkı takvimi ("yeşil kareler"): son bir yıldaki katkı ve aktif gün sayısı; okunamazsa boş. */
  contributionsLastYear: integer("contributions_last_year"),
  activeDaysLastYear: integer("active_days_last_year"),
  accountCreatedAt: timestamp("account_created_at", { withTimezone: true }),
  topLanguages: jsonb("top_languages").$type<string[]>().notNull().default([]),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Etkinlik bazlı başvuru formu alanları (FR-03.4). Düzenleme ekranı FEAT-03. */
export const eventFormFields = pgTable("event_form_fields", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  type: formFieldTypeEnum("type").notNull(),
  required: boolean("required").notNull().default(false),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  help: text("help"),
  position: integer("position").notNull().default(0),
}, (t) => [uniqueIndex("form_field_event_key").on(t.eventId, t.key)]);

// ── Dosyalar (ADR-0005) ───────────────────────────────────
export const files = pgTable("files", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  purpose: filePurposeEnum("purpose").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  createdAt: createdAt(),
});

// ── Arka plan işleri ─────────────────────────────────────
export const jobs = pgTable("jobs", {
  id: id(),
  type: text("type").notNull(),
  payload: jsonb("payload").$type<Record<string, string>>().notNull(),
  status: jobStatusEnum("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("jobs_status_run_at").on(t.status, t.runAt)]);

// ── Yoklama (FR-08) ───────────────────────────────────────
/** Eğitim oturumu (FR-06, FR-08). instructor_id baş eğitmen; tüm eğitmenler session_instructors içinde. */
export const trainingSessions = pgTable("training_sessions", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  instructorId: uuid("instructor_id").references(() => users.id, { onDelete: "set null" }),
  location: text("location"),
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("training_sessions_event").on(t.eventId, t.startsAt), check("training_sessions_order", sql`${t.endsAt} > ${t.startsAt}`)]);

/** Süreli QR kodu: ham değer yalnızca ekranda, burada SHA-256 özeti (FR-08.1). */
export const attendanceCodes = pgTable("attendance_codes", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** Oturum başına kişi başına tek yoklama: veritabanı kısıtı (FR-08.2, AT-09). */
export const attendance = pgTable("attendance", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: attendanceStatusEnum("status").notNull(),
  method: attendanceMethodEnum("method").notNull(),
  recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
}, (t) => [uniqueIndex("attendance_session_user").on(t.sessionId, t.userId)]);

/** Yoklama değişiklik geçmişi (FR-08.3). */
export const attendanceChanges = pgTable("attendance_changes", {
  id: id(),
  attendanceId: uuid("attendance_id").notNull().references(() => attendance.id, { onDelete: "cascade" }),
  changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
  fromStatus: attendanceStatusEnum("from_status").notNull(),
  toStatus: attendanceStatusEnum("to_status").notNull(),
  note: text("note"),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Hakediş (FR-07) ───────────────────────────────────────
/** Saat ücreti (kuruş). Kapsam: kişi, oturum ya da ikisi; ikisi de boşsa kullanılmaz (varsayılan ayarlardan). */
export const payRates = pgTable("pay_rates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id").references(() => trainingSessions.id, { onDelete: "cascade" }),
  hourlyKurus: integer("hourly_kurus").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [unique("pay_rates_scope").on(t.eventId, t.userId, t.sessionId).nullsNotDistinct(), check("pay_rates_positive", sql`${t.hourlyKurus} >= 0`)]);

/** Eğitmenin oturumdaki gerçekleşen süresi; onaylanınca hakediş yazılır. */
export const workLogs = pgTable("work_logs", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  role: workRoleEnum("role").notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  minutes: integer("minutes").notNull(),
  status: workStatusEnum("status").notNull().default("pending"),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("work_logs_session_user").on(t.sessionId, t.userId), check("work_logs_minutes", sql`${t.minutes} >= 0 AND ${t.minutes} <= 1440`)]);

/** Hakediş: tutar ve saat ücreti onay anında dondurulur; düzeltme yeni satırdır (FR-07.2). */
export const payouts = pgTable("payouts", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  workLogId: uuid("work_log_id").notNull().references(() => workLogs.id, { onDelete: "restrict" }),
  kind: payoutKindEnum("kind").notNull(),
  minutes: integer("minutes").notNull(),
  hourlyKurus: integer("hourly_kurus").notNull(),
  amountKurus: integer("amount_kurus").notNull(),
  status: payoutStatusEnum("status").notNull().default("approved"),
  reason: text("reason"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
}, (t) => [index("payouts_event_user").on(t.eventId, t.userId)]);

// ── Takımlar (FR-10) ──────────────────────────────────────
export const participantSkills = pgTable("participant_skills", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  skill: jamSkillEnum("skill").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.eventId, t.userId] })]);

/** Salon, laboratuvar ya da masa grubu (ödev 17). Kapasite takım sayısıdır; boşsa sınırsız. */
export const workspaces = pgTable("workspaces", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  capacity: integer("capacity"),
  note: text("note").notNull().default(""),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("workspaces_event_name").on(t.eventId, t.name), check("workspaces_capacity", sql`${t.capacity} IS NULL OR ${t.capacity} > 0`)]);

export const teams = pgTable("teams", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull(),
  workspaceId: uuid("workspace_id").references((): AnyPgColumn => workspaces.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("teams_event_name").on(t.eventId, t.name)]);

/** Bir etkinlikte herkesin tek takımı; takım alanı yetkisi her istekte buradan okunur (AT-12). */
export const teamMembers = pgTable("team_members", {
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  /** Oyundaki görevi (ödev 12), ör. "Programlama, seviye tasarımı". */
  gameRole: text("game_role"),
}, (t) => [primaryKey({ columns: [t.teamId, t.userId] }), uniqueIndex("team_members_event_user").on(t.eventId, t.userId)]);

/** Takım değişiklik geçmişi (FR-10.3). Takım silinse de ad metin olarak kalır. */
export const teamChanges = pgTable("team_changes", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: teamChangeEnum("action").notNull(),
  fromTeam: text("from_team"),
  toTeam: text("to_team"),
  reason: text("reason"),
  changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("team_changes_event").on(t.eventId, t.changedAt)]);

/** Jam süresi uzatmaları (FR-11.2). */
export const jamExtensions = pgTable("jam_extensions", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  minutes: integer("minutes").notNull(),
  reason: text("reason").notNull(),
  fromEndsAt: timestamp("from_ends_at", { withTimezone: true }).notNull(),
  toEndsAt: timestamp("to_ends_at", { withTimezone: true }).notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("jam_extensions_event").on(t.eventId, t.createdAt), check("jam_extensions_positive", sql`${t.minutes} > 0`)]);

/** Takım görevleri (FR-11.3). */
export const teamTasks = pgTable("team_tasks", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: taskStatusEnum("status").notNull().default("todo"),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("team_tasks_team").on(t.teamId, t.createdAt)]);

export const devlogs = pgTable("devlogs", {
  id: id(),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("devlogs_team").on(t.teamId, t.createdAt)]);

export const supportTickets = pgTable("support_tickets", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: ticketStatusEnum("status").notNull().default("open"),
  reply: text("reply"),
  repliedBy: uuid("replied_by").references(() => users.id, { onDelete: "set null" }),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("support_tickets_event").on(t.eventId, t.status, t.createdAt)]);

// ── Oyun teslimi (FEAT-10) ────────────────────────────────
export const games = pgTable("games", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  // Oyun kaydı ayrıntıları (ödev 12, FEAT-25)
  genre: text("genre"),
  engine: text("engine"),
  technologies: text("technologies"),
  howToPlay: text("how_to_play").notNull().default(""),
  sourceUrl: text("source_url"),
  trailerUrl: text("trailer_url"),
  status: gameStatusEnum("status").notNull().default("draft"),
  finalVersionId: uuid("final_version_id").references((): AnyPgColumn => gameVersions.id, { onDelete: "set null" }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  publishedBy: uuid("published_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("games_team").on(t.teamId), index("games_event").on(t.eventId, t.status)]);

export const gameVersions = pgTable("game_versions", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  kind: gameBuildKindEnum("kind").notNull(),
  entryPath: text("entry_path"),
  externalUrl: text("external_url"),
  notes: text("notes").notNull().default(""),
  playKey: text("play_key").notNull(),
  totalBytes: integer("total_bytes").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("game_versions_number").on(t.gameId, t.number),
  uniqueIndex("game_versions_play_key").on(t.playKey),
  check("game_versions_build", sql`(${t.kind} = 'link' AND ${t.externalUrl} IS NOT NULL) OR (${t.kind} <> 'link' AND ${t.entryPath} IS NOT NULL)`),
]);

/** Kapak, ekran görüntüleri ve tanıtım videosu (ödev 12). Dosyalar meta verisi silinmiş olarak saklanır. */
export const gameMedia = pgTable("game_media", {
  id: id(),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  kind: gameMediaKindEnum("kind").notNull(),
  storageKey: text("storage_key").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  position: integer("position").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("game_media_game").on(t.gameId, t.kind, t.position)]);

export const gameAssets = pgTable("game_assets", {
  versionId: uuid("version_id").notNull().references(() => gameVersions.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  storageKey: text("storage_key").notNull(),
  contentType: text("content_type").notNull(),
  contentEncoding: text("content_encoding"),
  sizeBytes: integer("size_bytes").notNull(),
}, (t) => [primaryKey({ columns: [t.versionId, t.path] })]);

// ── Jüri ve sonuçlar (FEAT-11) ────────────────────────────
export const juryScores = pgTable("jury_scores", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  juryId: uuid("jury_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  scores: jsonb("scores").$type<Record<string, number>>().notNull(),
  feedback: text("feedback").notNull().default(""),
  status: juryScoreStatusEnum("status").notNull().default("draft"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("jury_scores_game_jury").on(t.gameId, t.juryId), index("jury_scores_event").on(t.eventId)]);

export const awards = pgTable("awards", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: awardKindEnum("kind").notNull(),
  rank: integer("rank"),
  criterion: text("criterion"),
  gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  index("awards_event").on(t.eventId, t.position),
  check("awards_kind_fields", sql`(${t.kind} <> 'rank' OR ${t.rank} BETWEEN 1 AND 10) AND (${t.kind} <> 'criterion' OR ${t.criterion} IS NOT NULL)`),
]);

export const publicVotes = pgTable("public_votes", {
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index("public_votes_game").on(t.gameId)]);

// ── Eğitim kampı (FEAT-12) ────────────────────────────────
export const sessionInstructors = pgTable("session_instructors", {
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.sessionId, t.userId] })]);

export const sessionMaterials = pgTable("session_materials", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  kind: materialKindEnum("kind").notNull(),
  title: text("title").notNull(),
  storageKey: text("storage_key"),
  contentType: text("content_type"),
  sizeBytes: integer("size_bytes"),
  url: text("url"),
  uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("session_materials_session").on(t.sessionId, t.createdAt),
  check("session_materials_kind", sql`(${t.kind} = 'file' AND ${t.storageKey} IS NOT NULL) OR (${t.kind} = 'link' AND ${t.url} IS NOT NULL)`),
]);

export const sessionQuestions = pgTable("session_questions", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  answer: text("answer"),
  answeredBy: uuid("answered_by").references(() => users.id, { onDelete: "set null" }),
  answeredAt: timestamp("answered_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("session_questions_session").on(t.sessionId, t.createdAt)]);

export const sessionFeedback = pgTable("session_feedback", {
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.sessionId, t.userId] }), check("session_feedback_rating", sql`${t.rating} BETWEEN 1 AND 5`)]);

// ── Yaratıcı girdiler (FR-09.1) ───────────────────────────
/** Katılımcının girdisi. Yazan dışında yalnızca organizatör görür; takım sandığında yazan gizlidir. */
export const creativeInputs = pgTable("creative_inputs", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: creativeKindEnum("kind").notNull(),
  slot: integer("slot").notNull(),
  value: text("value").notNull(),
  hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  hiddenBy: uuid("hidden_by").references(() => users.id, { onDelete: "set null" }),
  hiddenReason: text("hidden_reason"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("creative_inputs_slot").on(t.eventId, t.userId, t.kind, t.slot), check("creative_inputs_slot_range", sql`${t.slot} BETWEEN 0 AND 9`)]);

/** Takım sandığı: dağıtılan girdiler. */
export const creativeDraws = pgTable("creative_draws", {
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  inputId: uuid("input_id").notNull().references(() => creativeInputs.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
}, (t) => [primaryKey({ columns: [t.teamId, t.inputId] }), uniqueIndex("creative_draws_position").on(t.teamId, t.position)]);

// ── Sertifika (FR-16) ─────────────────────────────────────
/**
 * Belge metni tanımlandığı anda dondurulur. Aynı belgenin (etkinlik, kişi, tür, kapsam) yalnızca bir geçerli kopyası olur;
 * iptal edilen satır silinmez, doğrulamada "geçersiz" görünür (FR-16.2, AT-22).
 */
export const certificates = pgTable("certificates", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  kind: certificateKindEnum("kind").notNull(),
  awardId: uuid("award_id").references(() => awards.id, { onDelete: "set null" }),
  /** Ödül belgesinde ödül kimliği, diğerlerinde boş. */
  scope: text("scope").notNull().default(""),
  code: text("code").notNull().unique(),
  holderName: text("holder_name").notNull(),
  eventName: text("event_name").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  /** Etkinlik şablonundan üretilen gövde metni (ödev 16); boşsa varsayılan cümle. Tanımlanınca dondurulur. */
  body: text("body"),
  signerName: text("signer_name").notNull(),
  signerTitle: text("signer_title").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull(),
  issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
  revokeReason: text("revoke_reason"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("certificates_active").on(t.eventId, t.userId, t.kind, t.scope).where(sql`${t.revokedAt} IS NULL`),
  index("certificates_user").on(t.userId),
  check("certificates_revoke", sql`(${t.revokedAt} IS NULL) = (${t.revokeReason} IS NULL)`),
]);

// ── Medya ve sosyal (FEAT-20) ─────────────────────────────
export const mediaItems = pgTable("media_items", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  kind: mediaKindEnum("kind").notNull(),
  storageKey: text("storage_key").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  caption: text("caption").notNull().default(""),
  album: text("album"),
  status: mediaStatusEnum("status").notNull().default("pending"),
  visibility: mediaVisibilityEnum("visibility").notNull().default("public"),
  moderatedBy: uuid("moderated_by").references(() => users.id, { onDelete: "set null" }),
  moderatedAt: timestamp("moderated_at", { withTimezone: true }),
  reason: text("reason"),
  createdAt: createdAt(),
}, (t) => [index("media_items_event").on(t.eventId, t.status, t.createdAt), index("media_items_user").on(t.userId, t.createdAt)]);

export const mediaLikes = pgTable("media_likes", {
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.mediaId, t.userId] })]);

export const mediaComments = pgTable("media_comments", {
  id: id(),
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  hidden: boolean("hidden").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("media_comments_media").on(t.mediaId, t.createdAt)]);

export const mediaTags = pgTable("media_tags", {
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  tag: text("tag").notNull(),
}, (t) => [primaryKey({ columns: [t.mediaId, t.tag] }), index("media_tags_tag").on(t.tag)]);

/** Kişi etiketi (ödev 15). Etiketlenen kişi etiketini kaldırabilir. */
export const mediaPeople = pgTable("media_people", {
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  taggedBy: uuid("tagged_by").references(() => users.id, { onDelete: "set null" }),
}, (t) => [primaryKey({ columns: [t.mediaId, t.userId] }), index("media_people_user").on(t.userId)]);

/** Takım etiketi (ödev 15). */
export const mediaTeams = pgTable("media_teams", {
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  teamId: uuid("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.mediaId, t.teamId] }), index("media_teams_team").on(t.teamId)]);

export const mediaReports = pgTable("media_reports", {
  mediaId: uuid("media_id").notNull().references(() => mediaItems.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.mediaId, t.userId] })]);

// ── Sponsor, bütçe ve envanter (FEAT-21) ──────────────────
export const sponsors = pgTable("sponsors", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tier: sponsorTierEnum("tier").notNull().default("supporter"),
  websiteUrl: text("website_url"),
  cashKurus: integer("cash_kurus").notNull().default(0),
  inKind: text("in_kind").notNull().default(""),
  isPublic: boolean("is_public").notNull().default(true),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("sponsors_event_name").on(t.eventId, t.name), check("sponsors_cash", sql`${t.cashKurus} >= 0`)]);

export const budgetEntries = pgTable("budget_entries", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  kind: budgetKindEnum("kind").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  amountKurus: integer("amount_kurus").notNull(),
  occurredOn: timestamp("occurred_on", { withTimezone: true }).notNull(),
  sponsorId: uuid("sponsor_id").references(() => sponsors.id, { onDelete: "set null" }),
  note: text("note").notNull().default(""),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("budget_entries_event").on(t.eventId, t.occurredOn), check("budget_entries_amount", sql`${t.amountKurus} > 0`)]);

/** Organizatörler arası görev dağılımı (ödev 17). Atanan kişi etkinlikte ekip rolü taşır. */
export const staffTasks = pgTable("staff_tasks", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  note: text("note").notNull().default(""),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  status: taskStatusEnum("status").notNull().default("todo"),
  dueAt: timestamp("due_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("staff_tasks_event").on(t.eventId, t.status), index("staff_tasks_assignee").on(t.assigneeId, t.status)]);

export const inventoryItems = pgTable("inventory_items", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: inventoryCategoryEnum("category").notNull(),
  quantity: integer("quantity").notNull().default(1),
  unit: text("unit").notNull().default("adet"),
  unitCostKurus: integer("unit_cost_kurus"),
  sponsorId: uuid("sponsor_id").references(() => sponsors.id, { onDelete: "set null" }),
  responsibleId: uuid("responsible_id").references(() => users.id, { onDelete: "set null" }),
  location: text("location").notNull().default(""),
  status: inventoryStatusEnum("status").notNull().default("planned"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("inventory_items_event").on(t.eventId, t.category),
  check("inventory_items_qty", sql`${t.quantity} >= 0 AND (${t.unitCostKurus} IS NULL OR ${t.unitCostKurus} >= 0)`),
]);

export const cateringPlans = pgTable("catering_plans", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  servedAt: timestamp("served_at", { withTimezone: true }).notNull(),
  meal: mealKindEnum("meal").notNull(),
  headcount: integer("headcount").notNull(),
  unitCostKurus: integer("unit_cost_kurus").notNull().default(0),
  supplier: text("supplier").notNull().default(""),
  sponsorId: uuid("sponsor_id").references(() => sponsors.id, { onDelete: "set null" }),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("catering_plans_event").on(t.eventId, t.servedAt), check("catering_plans_nums", sql`${t.headcount} > 0 AND ${t.unitCostKurus} >= 0`)]);

// ── Denetim ───────────────────────────────────────────────
export const auditLogs = pgTable("audit_logs", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id),
  eventId: uuid("event_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  data: jsonb("data"),
  createdAt: createdAt(),
});

// ── Dosya içerikleri (FILE_STORE=db) ──────────────────────
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });

/** Kalıcı diski olmayan barındırmada (Render ücretsiz) dosyalar Postgres'te tutulur. Anahtarlar sunucuda üretilir. */
export const blobs = pgTable("blobs", {
  key: text("key").primaryKey(),
  bytes: bytea("bytes").notNull(),
  createdAt: createdAt(),
});
