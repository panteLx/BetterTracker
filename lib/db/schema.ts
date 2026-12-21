import { relations, sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => new Date())
    .notNull(),
};

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .default(false)
    .notNull(),
  image: text("image"),
  role: text("role", { enum: ["user", "admin", "superadmin"] })
    .default("user")
    .notNull(),
  banned: integer("banned", { mode: "boolean" }).default(false).notNull(),
  banReason: text("ban_reason"),
  banExpires: integer("ban_expires", { mode: "timestamp_ms" }),
  canAccessTrackers: integer("can_access_trackers", { mode: "boolean" })
    .default(true)
    .notNull(),
  canAccessCases: integer("can_access_cases", { mode: "boolean" })
    .default(true)
    .notNull(),
  ...timestamps,
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
    ...timestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  ...timestamps,
});

export const trackers = sqliteTable(
  "trackers",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    color: text("color").notNull().default("#0f766e"),
    currency: text("currency").notNull().default("EUR"),
    discordWebhookUrl: text("discord_webhook_url").notNull().default(""),
    discordDebugEnabled: integer("discord_debug_enabled", { mode: "boolean" })
      .default(false)
      .notNull(),
    discordPingRoleId: text("discord_ping_role_id").notNull().default(""),
    weightTrackingEnabled: integer("weight_tracking_enabled", { mode: "boolean" })
      .default(false)
      .notNull(),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    isHidden: integer("is_hidden", { mode: "boolean" }).default(false).notNull(),
    isPublic: integer("is_public", { mode: "boolean" }).default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("trackers_slug_idx").on(table.slug)]
);

export const trackerMembers = sqliteTable(
  "tracker_members",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    permission: text("permission", {
      enum: ["owner", "admin", "write", "read"],
    })
      .notNull()
      .default("read"),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index("tracker_members_tracker_idx").on(table.trackerId),
    index("tracker_members_user_idx").on(table.userId),
    uniqueIndex("tracker_members_unique_idx").on(table.trackerId, table.userId),
  ]
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type", { enum: ["expense", "income", "transfer"] })
      .notNull()
      .default("expense"),
    color: text("color").notNull().default("#475569"),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    index("categories_tracker_idx").on(table.trackerId),
    uniqueIndex("categories_tracker_name_idx").on(table.trackerId, table.name),
  ]
);

export const payees = sqliteTable(
  "payees",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    notes: text("notes"),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    trackWeight: integer("track_weight", { mode: "boolean" }).default(false).notNull(),
    ...timestamps,
  },
  (table) => [
    index("payees_tracker_idx").on(table.trackerId),
    uniqueIndex("payees_tracker_name_idx").on(table.trackerId, table.name),
  ]
);

export const schedules = sqliteTable(
  "schedules",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    amountCents: integer("amount_cents").notNull(),
    direction: text("direction", { enum: ["expense", "income"] }).notNull(),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    payeeId: text("payee_id").references(() => payees.id, {
      onDelete: "set null",
    }),
    customPayeeName: text("custom_payee_name"),
    notesTemplate: text("notes_template"),
    frequency: text("frequency", {
      enum: ["monthly", "yearly", "custom_days"],
    })
      .notNull()
      .default("monthly"),
    intervalValue: integer("interval_value").notNull().default(1),
    nextDueDate: text("next_due_date").notNull(),
    lastCompletedDate: text("last_completed_date"),
    lastSkippedDate: text("last_skipped_date"),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    autoCreateDisabled: integer("auto_create_disabled", { mode: "boolean" })
      .default(true)
      .notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [index("schedules_tracker_idx").on(table.trackerId)]
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    trackerId: text("tracker_id")
      .notNull()
      .references(() => trackers.id, { onDelete: "cascade" }),
    accountName: text("account_name").notNull().default(""),
    date: text("date").notNull(),
    amountCents: integer("amount_cents").notNull(),
    weightGrams: integer("weight_grams"),
    direction: text("direction", { enum: ["expense", "income"] }).notNull(),
    categoryId: text("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    payeeId: text("payee_id").references(() => payees.id, {
      onDelete: "set null",
    }),
    customPayeeName: text("custom_payee_name"),
    notes: text("notes"),
    source: text("source", { enum: ["manual", "schedule"] })
      .notNull()
      .default("manual"),
    scheduleId: text("schedule_id").references(() => schedules.id, {
      onDelete: "set null",
    }),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    index("transactions_tracker_idx").on(table.trackerId),
    index("transactions_date_idx").on(table.date),
  ]
);

// ---------------------------------------------------------------------------
// Cases module (PVS-Aktenverwaltung) — standalone from the finance trackers
// above. Mirrors trackers/trackerMembers shape but its own domain.
// ---------------------------------------------------------------------------

export const caseWorkspaces = sqliteTable(
  "case_workspaces",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    color: text("color").notNull().default("#0f766e"),
    isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
    isHidden: integer("is_hidden", { mode: "boolean" }).default(false).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("case_workspaces_slug_idx").on(table.slug)]
);

export const caseWorkspaceMembers = sqliteTable(
  "case_workspace_members",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    permission: text("permission", {
      enum: ["owner", "admin", "write", "read"],
    })
      .notNull()
      .default("read"),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index("case_workspace_members_workspace_idx").on(table.workspaceId),
    index("case_workspace_members_user_idx").on(table.userId),
    uniqueIndex("case_workspace_members_unique_idx").on(
      table.workspaceId,
      table.userId
    ),
  ]
);

export const pvsSubmissionBatches = sqliteTable(
  "pvs_submission_batches",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    submittedOn: text("submitted_on").notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    isHidden: integer("is_hidden", { mode: "boolean" }).default(false).notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index("pvs_submission_batches_workspace_idx").on(table.workspaceId),
    index("pvs_submission_batches_submitted_on_idx").on(table.submittedOn),
  ]
);

export const caseInvoices = sqliteTable(
  "case_invoices",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    originalFileName: text("original_file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    // Null only for invoices uploaded before types existed.
    invoiceType: text("invoice_type", {
      enum: ["ambulant", "stationaer", "konsil"],
    }),
    uploadedByUserId: text("uploaded_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    // Set when the user marks the invoice as finished (no more patients to assign).
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [index("case_invoices_workspace_idx").on(table.workspaceId)]
);

export const caseFiles = sqliteTable(
  "case_files",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    patientName: text("patient_name").notNull(),
    fileNumber: text("file_number").notNull(),
    dateOfBirth: text("date_of_birth"),
    caseType: text("case_type", {
      enum: ["ambulant", "stationaer", "konsil"],
    }).notNull(),
    status: text("status", {
      enum: [
        "needs_processing",
        "medizin_controlling",
        "queued_for_pvs",
        "sent_to_pvs",
        "awaiting_invoice",
        "done",
      ],
    })
      .notNull()
      .default("needs_processing"),
    submissionBatchId: text("submission_batch_id").references(
      () => pvsSubmissionBatches.id,
      { onDelete: "set null" }
    ),
    invoiceId: text("invoice_id").references(() => caseInvoices.id, {
      onDelete: "set null",
    }),
    returnCount: integer("return_count").default(0).notNull(),
    lastReturnedAt: integer("last_returned_at", { mode: "timestamp_ms" }),
    isArchived: integer("is_archived", { mode: "boolean" }).default(false).notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("case_files_workspace_idx").on(table.workspaceId),
    index("case_files_status_idx").on(table.status),
    index("case_files_batch_idx").on(table.submissionBatchId),
    index("case_files_invoice_idx").on(table.invoiceId),
    index("case_files_file_number_idx").on(table.fileNumber),
    uniqueIndex("case_files_workspace_file_number_idx").on(
      table.workspaceId,
      table.fileNumber
    ),
  ]
);

// Permanent history of every batch a case file was ever part of — separate
// from caseFiles.submissionBatchId (which only tracks the current/latest
// batch), so a batch's PDF/detail view stays accurate even after a case file
// is returned by PVS and resubmitted into a new batch.
export const caseFileSubmissions = sqliteTable(
  "case_file_submissions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    caseFileId: text("case_file_id")
      .notNull()
      .references(() => caseFiles.id, { onDelete: "cascade" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => pvsSubmissionBatches.id, { onDelete: "cascade" }),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index("case_file_submissions_case_file_idx").on(table.caseFileId),
    index("case_file_submissions_batch_idx").on(table.batchId),
  ]
);

export const caseFileComments = sqliteTable(
  "case_file_comments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    caseFileId: text("case_file_id")
      .notNull()
      .references(() => caseFiles.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index("case_file_comments_case_file_idx").on(table.caseFileId)]
);

export const caseFileStatusHistory = sqliteTable(
  "case_file_status_history",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    caseFileId: text("case_file_id")
      .notNull()
      .references(() => caseFiles.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        "needs_processing",
        "medizin_controlling",
        "queued_for_pvs",
        "sent_to_pvs",
        "awaiting_invoice",
        "done",
      ],
    }).notNull(),
    changedByUserId: text("changed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamps.createdAt,
  },
  (table) => [index("case_file_status_history_case_file_idx").on(table.caseFileId)]
);

// Pathology lab patient lists — intentionally unrelated to case files/PVS.
export const pathologyLists = sqliteTable(
  "pathology_lists",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    sourceFileName: text("source_file_name").notNull(),
    isArchived: integer("is_archived", { mode: "boolean" }).default(false).notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("pathology_lists_workspace_idx").on(table.workspaceId)]
);

export const pathologyListEntries = sqliteTable(
  "pathology_list_entries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    listId: text("list_id")
      .notNull()
      .references(() => pathologyLists.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    sampleNumber: text("sample_number").notNull(),
    patientName: text("patient_name").notNull(),
    dateOfBirth: text("date_of_birth"),
    receivedDate: text("received_date"),
    liquid: text("liquid"),
    sender: text("sender"),
    material: text("material"),
    isCancerRegistry: integer("is_cancer_registry", { mode: "boolean" })
      .default(false)
      .notNull(),
    treatmentType: text("treatment_type", { enum: ["stat", "hybrid", "aop"] }),
    insurer: text("insurer"),
    insuranceNumber: text("insurance_number"),
    note: text("note"),
    ...timestamps,
  },
  (table) => [
    index("pathology_entries_list_idx").on(table.listId),
    uniqueIndex("pathology_entries_workspace_sample_idx").on(
      table.workspaceId,
      table.sampleNumber
    ),
  ]
);

export const todoLists = sqliteTable(
  "todo_lists",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isArchived: integer("is_archived", { mode: "boolean" }).default(false).notNull(),
    position: integer("position").notNull().default(0),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("todo_lists_workspace_idx").on(table.workspaceId)]
);

export const todoItems = sqliteTable(
  "todo_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    listId: text("list_id")
      .notNull()
      .references(() => todoLists.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    isDone: integer("is_done", { mode: "boolean" }).default(false).notNull(),
    dueDate: text("due_date"),
    priority: text("priority", { enum: ["low", "normal", "high"] })
      .notNull()
      .default("normal"),
    position: integer("position").notNull().default(0),
    assigneeUserId: text("assignee_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [index("todo_items_list_idx").on(table.listId)]
);

export const todoComments = sqliteTable(
  "todo_comments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    itemId: text("item_id")
      .notNull()
      .references(() => todoItems.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index("todo_comments_item_idx").on(table.itemId)]
);

export const letterChecks = sqliteTable(
  "letter_checks",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => caseWorkspaces.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    checkedByUserId: text("checked_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [uniqueIndex("letter_checks_workspace_date_idx").on(table.workspaceId, table.date)]
);

export const opsCodes = sqliteTable(
  "ops_codes",
  {
    year: integer("year").notNull(),
    opsCode: text("ops_code").notNull(),
    description: text("description").notNull(),
    operation: text("operation"),
    monitoring: text("monitoring"),
    anesthesia: text("anesthesia"),
    funding: text("funding"),
    hygiene: text("hygiene"),
    aop115b: integer("aop_115b", { mode: "boolean" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.year, table.opsCode] }),
    index("ops_codes_ops_code_idx").on(table.opsCode),
  ]
);

export const opsHybridCodes = sqliteTable(
  "ops_hybrid_codes",
  {
    year: integer("year").notNull(),
    opsCode: text("ops_code").notNull(),
    description: text("description").notNull(),
  },
  (table) => [primaryKey({ columns: [table.year, table.opsCode] })]
);

export const opsFavorites = sqliteTable("ops_favorites", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  opsCode: text("ops_code").notNull(),
  description: text("description").notNull(),
  isHybrid: integer("is_hybrid", { mode: "boolean" }).default(false).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  ...timestamps,
});

export const doctors = sqliteTable("doctors", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  phone: text("phone"),
  fax: text("fax"),
  email: text("email"),
  ...timestamps,
});

export const appSettings = sqliteTable("app_settings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  key: text("key").notNull().unique(),
  valueJson: text("value_json").notNull(),
  updatedByUserId: text("updated_by_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamps.updatedAt,
});

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    severity: text("severity", {
      enum: ["info", "warning", "error", "critical"],
    })
      .notNull()
      .default("info"),
    metadataJson: text("metadata_json"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    isUserVisible: integer("is_user_visible", { mode: "boolean" })
      .default(false)
      .notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index("audit_logs_actor_idx").on(table.actorUserId),
    index("audit_logs_action_idx").on(table.action),
  ]
);

export const notificationEvents = sqliteTable("notification_events", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  type: text("type", {
    enum: ["transaction_created", "schedule_attention", "admin_test"],
  }).notNull(),
  status: text("status", { enum: ["pending", "sent", "failed"] })
    .notNull()
    .default("pending"),
  payloadJson: text("payload_json").notNull(),
  responseCode: integer("response_code"),
  errorMessage: text("error_message"),
  createdByUserId: text("created_by_user_id").references(() => user.id, {
    onDelete: "set null",
  }),
  createdAt: timestamps.createdAt,
});

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  trackerMemberships: many(trackerMembers),
  caseWorkspaceMemberships: many(caseWorkspaceMembers),
}));

export const trackerRelations = relations(trackers, ({ many }) => ({
  members: many(trackerMembers),
  categories: many(categories),
  payees: many(payees),
  schedules: many(schedules),
  transactions: many(transactions),
}));

export const trackerMemberRelations = relations(trackerMembers, ({ one }) => ({
  tracker: one(trackers, {
    fields: [trackerMembers.trackerId],
    references: [trackers.id],
  }),
  user: one(user, {
    fields: [trackerMembers.userId],
    references: [user.id],
  }),
}));

export const caseWorkspaceRelations = relations(caseWorkspaces, ({ many }) => ({
  members: many(caseWorkspaceMembers),
  caseFiles: many(caseFiles),
  batches: many(pvsSubmissionBatches),
  todoLists: many(todoLists),
}));

export const todoListRelations = relations(todoLists, ({ one, many }) => ({
  workspace: one(caseWorkspaces, {
    fields: [todoLists.workspaceId],
    references: [caseWorkspaces.id],
  }),
  items: many(todoItems),
}));

export const todoItemRelations = relations(todoItems, ({ one, many }) => ({
  list: one(todoLists, {
    fields: [todoItems.listId],
    references: [todoLists.id],
  }),
  comments: many(todoComments),
}));

export const todoCommentRelations = relations(todoComments, ({ one }) => ({
  item: one(todoItems, {
    fields: [todoComments.itemId],
    references: [todoItems.id],
  }),
}));

export const caseWorkspaceMemberRelations = relations(
  caseWorkspaceMembers,
  ({ one }) => ({
    workspace: one(caseWorkspaces, {
      fields: [caseWorkspaceMembers.workspaceId],
      references: [caseWorkspaces.id],
    }),
    user: one(user, {
      fields: [caseWorkspaceMembers.userId],
      references: [user.id],
    }),
  })
);

export const pvsSubmissionBatchRelations = relations(
  pvsSubmissionBatches,
  ({ one, many }) => ({
    workspace: one(caseWorkspaces, {
      fields: [pvsSubmissionBatches.workspaceId],
      references: [caseWorkspaces.id],
    }),
    caseFiles: many(caseFiles),
    submissions: many(caseFileSubmissions),
  })
);

export const caseFileRelations = relations(caseFiles, ({ one, many }) => ({
  workspace: one(caseWorkspaces, {
    fields: [caseFiles.workspaceId],
    references: [caseWorkspaces.id],
  }),
  batch: one(pvsSubmissionBatches, {
    fields: [caseFiles.submissionBatchId],
    references: [pvsSubmissionBatches.id],
  }),
  comments: many(caseFileComments),
  submissions: many(caseFileSubmissions),
  statusHistory: many(caseFileStatusHistory),
}));

export const caseFileCommentRelations = relations(caseFileComments, ({ one }) => ({
  caseFile: one(caseFiles, {
    fields: [caseFileComments.caseFileId],
    references: [caseFiles.id],
  }),
}));

export const caseFileStatusHistoryRelations = relations(caseFileStatusHistory, ({ one }) => ({
  caseFile: one(caseFiles, {
    fields: [caseFileStatusHistory.caseFileId],
    references: [caseFiles.id],
  }),
}));

export const caseFileSubmissionRelations = relations(caseFileSubmissions, ({ one }) => ({
  caseFile: one(caseFiles, {
    fields: [caseFileSubmissions.caseFileId],
    references: [caseFiles.id],
  }),
  batch: one(pvsSubmissionBatches, {
    fields: [caseFileSubmissions.batchId],
    references: [pvsSubmissionBatches.id],
  }),
}));

export type AppUser = typeof user.$inferSelect;
export type NewAppUser = typeof user.$inferInsert;
export type Tracker = typeof trackers.$inferSelect;
export type NewTracker = typeof trackers.$inferInsert;
export type TrackerMember = typeof trackerMembers.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Payee = typeof payees.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Schedule = typeof schedules.$inferSelect;
export type NewSchedule = typeof schedules.$inferInsert;
export type AppSetting = typeof appSettings.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type CaseWorkspace = typeof caseWorkspaces.$inferSelect;
export type NewCaseWorkspace = typeof caseWorkspaces.$inferInsert;
export type CaseWorkspaceMember = typeof caseWorkspaceMembers.$inferSelect;
export type CaseFile = typeof caseFiles.$inferSelect;
export type NewCaseFile = typeof caseFiles.$inferInsert;
export type CaseFileComment = typeof caseFileComments.$inferSelect;
export type PvsSubmissionBatch = typeof pvsSubmissionBatches.$inferSelect;
export type CaseFileSubmission = typeof caseFileSubmissions.$inferSelect;
export type CaseFileStatusHistory = typeof caseFileStatusHistory.$inferSelect;
export type TodoList = typeof todoLists.$inferSelect;
export type NewTodoList = typeof todoLists.$inferInsert;
export type TodoItem = typeof todoItems.$inferSelect;
export type NewTodoItem = typeof todoItems.$inferInsert;
export type LetterCheck = typeof letterChecks.$inferSelect;
export type TodoComment = typeof todoComments.$inferSelect;
export type NewTodoComment = typeof todoComments.$inferInsert;
