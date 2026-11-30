import type { ActionType, CustomFieldType, DisplayWidgetType, EntityType, InputType } from "./types";

/**
 * Canonical catalogs of what a manifest can target. B1Admin wires screens and tables to these exact ids, the
 * validator rejects anything not listed here, and the AI guide is generated from the same data.
 */

// ---------------------------------------------------------------------------------------------------------------
// Value catalogs
// ---------------------------------------------------------------------------------------------------------------

export const ENTITY_TYPES: readonly EntityType[] = [
  "person",
  "household",
  "group",
  "groupMember",
  "fund",
  "donation",
  "donationBatch",
  "campaign",
  "event",
  "plan",
  "task",
  "song",
  "campus"
];

export const CUSTOM_FIELD_TYPES: readonly CustomFieldType[] = [
  "text",
  "textarea",
  "number",
  "decimal",
  "currency",
  "boolean",
  "date",
  "dateTime",
  "select",
  "multiSelect",
  "email",
  "phone",
  "url",
  "rating",
  "personRef",
  "groupRef",
  "fundRef",
  "file"
];

export const DISPLAY_WIDGET_TYPES: readonly DisplayWidgetType[] = [
  "text",
  "badge",
  "date",
  "relativeDate",
  "age",
  "currency",
  "number",
  "percent",
  "boolean",
  "email",
  "phone",
  "link",
  "tagList",
  "rating",
  "progress",
  "image",
  "markdown",
  "entityLink"
];

export const LAYOUT_BLOCK_TYPES = ["card", "grid", "stack", "keyValueGrid", "stat", "alert", "divider"] as const;
export const INTERACTIVE_BLOCK_TYPES = ["action", "actionGroup", "form", "inlineEdit"] as const;

export const INPUT_TYPES: readonly InputType[] = [
  "text",
  "textarea",
  "number",
  "decimal",
  "currency",
  "email",
  "phone",
  "url",
  "markdown",
  "select",
  "multiSelect",
  "radio",
  "checkbox",
  "switch",
  "yesNo",
  "consentCheckbox",
  "date",
  "dateTime",
  "rating",
  "slider",
  "color",
  "file",
  "campusSelect",
  "personLookup",
  "groupLookup",
  "fundLookup",
  "heading",
  "divider",
  "infoText"
];

/** Inputs that only lay out a form and never bind a value. */
export const STATIC_INPUT_TYPES: readonly InputType[] = ["heading", "divider", "infoText"];
/** Inputs that need `choices` (or a bound custom field that declares them). */
export const CHOICE_INPUT_TYPES: readonly InputType[] = ["select", "multiSelect", "radio"];

export const ACTION_TYPES: readonly ActionType[] = ["openUrl", "navigate", "copyToClipboard", "openModal", "startWorkflow", "triggerWebhook"];

export const BLOCK_COLORS = ["default", "primary", "secondary", "success", "warning", "error", "info"] as const;

/** The input a custom field gets when a form binds it without saying which. */
export const DEFAULT_INPUT_FOR_FIELD_TYPE: Readonly<Record<CustomFieldType, InputType>> = {
  text: "text",
  textarea: "textarea",
  number: "number",
  decimal: "decimal",
  currency: "currency",
  boolean: "switch",
  date: "date",
  dateTime: "dateTime",
  select: "select",
  multiSelect: "multiSelect",
  email: "email",
  phone: "phone",
  url: "url",
  rating: "rating",
  personRef: "personLookup",
  groupRef: "groupLookup",
  fundRef: "fundLookup",
  file: "file"
};

/** The display widget a custom field gets in tables and key/value grids when none is given. */
export const DEFAULT_DISPLAY_FOR_FIELD_TYPE: Readonly<Record<CustomFieldType, DisplayWidgetType>> = {
  text: "text",
  textarea: "text",
  number: "number",
  decimal: "number",
  currency: "currency",
  boolean: "boolean",
  date: "date",
  dateTime: "date",
  select: "badge",
  multiSelect: "tagList",
  email: "email",
  phone: "phone",
  url: "link",
  rating: "rating",
  personRef: "entityLink",
  groupRef: "entityLink",
  fundRef: "entityLink",
  file: "link"
};

/** Legacy B1Admin person-field types (the old /personfields store) → engine field types, for migrating existing values. */
export const LEGACY_PERSON_FIELD_TYPE_MAP: Readonly<Record<string, CustomFieldType>> = {
  "Textbox": "text",
  "Whole Number": "number",
  "Decimal": "decimal",
  "Date": "date",
  "Yes/No": "boolean",
  "Multiple Choice": "select"
};

/** Engine field types → the closest legacy person-field type, for writing back to /personfields. */
export const LEGACY_PERSON_FIELD_TYPE_REVERSE_MAP: Readonly<Partial<Record<CustomFieldType, string>>> = {
  text: "Textbox",
  textarea: "Textbox",
  email: "Textbox",
  phone: "Textbox",
  url: "Textbox",
  number: "Whole Number",
  rating: "Whole Number",
  decimal: "Decimal",
  currency: "Decimal",
  date: "Date",
  dateTime: "Date",
  boolean: "Yes/No",
  select: "Multiple Choice"
};

// ---------------------------------------------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------------------------------------------

/**
 * Permissions that can appear in a signed-in user's token, as "<Api>.<ContentType>.<Action>": the roles catalog the
 * API assigns from, plus the ones B1Admin itself checks. A block or field guarded by anything else never shows.
 */
export const KNOWN_PERMISSIONS: readonly string[] = [
  "AttendanceApi.Attendance.Checkin",
  "AttendanceApi.Attendance.Edit",
  "AttendanceApi.Attendance.View",
  "AttendanceApi.Attendance.View Summary",
  "AttendanceApi.Services.Edit",
  "ContentApi.Calendars.Admin",
  "ContentApi.Chat.Host",
  "ContentApi.Content.Edit",
  "ContentApi.Registrations.Edit",
  "ContentApi.Registrations.View",
  "ContentApi.Settings.Edit",
  "ContentApi.StreamingServices.Edit",
  "DoingApi.Plans.Edit",
  "DoingApi.Tasks.Admin",
  "DoingApi.Tasks.Edit",
  "DoingApi.Tasks.View",
  "GivingApi.Donations.Edit",
  "GivingApi.Donations.Enter",
  "GivingApi.Donations.View",
  "GivingApi.Donations.View Summary",
  "GivingApi.Settings.Edit",
  "GivingApi.Settings.View",
  "LessonsApi.Content.Edit",
  "LessonsApi.Schedules.Edit",
  "MembershipApi.Forms.Admin",
  "MembershipApi.Forms.Edit",
  "MembershipApi.Group Members.Edit",
  "MembershipApi.Group Members.View",
  "MembershipApi.Groups.Edit",
  "MembershipApi.Households.Edit",
  "MembershipApi.People.Edit",
  "MembershipApi.People.Edit Self",
  "MembershipApi.People.View",
  "MembershipApi.People.View Confidential Notes",
  "MembershipApi.People.View Members",
  "MembershipApi.People.View Names",
  "MembershipApi.Plans.Edit",
  "MembershipApi.Roles.Edit",
  "MembershipApi.Roles.View",
  "MembershipApi.Server.Admin",
  "MembershipApi.Settings.Edit",
  "MessagingApi.Messaging.Admin",
  "MessagingApi.Texting.Send"
];

/** Permissions that exist in role setup but never reach a token, with what to use instead. */
export const DEPRECATED_PERMISSIONS: Readonly<Record<string, string>> = { "MembershipApi.Domain.Admin": "Domain admin is expanded into the individual permissions at sign-in, so tokens never contain it; use the specific permission you need (e.g. \"MembershipApi.Settings.Edit\")" };

// ---------------------------------------------------------------------------------------------------------------
// Objects
// ---------------------------------------------------------------------------------------------------------------

export interface NativeFieldMeta {
  /** Full dotted path as expressions and binds read it, e.g. "person.contactInfo.email". */
  path: string;
  label: string;
  type: CustomFieldType;
  choices?: string[];
  /** Computed or system-managed; forms can show it but not write it. */
  readOnly?: boolean;
}

export interface ObjectTypeMeta {
  label: string;
  pluralLabel: string;
  /** "<Api>.<ContentType>.<Action>" strings checked by default for custom field values on this object. */
  defaultPermissions: { view: string; edit: string };
  nativeFields: NativeFieldMeta[];
}

const f = (path: string, label: string, type: CustomFieldType, extra: Partial<NativeFieldMeta> = {}): NativeFieldMeta => ({ path, label, type, ...extra });

const PEOPLE = { view: "MembershipApi.People.View", edit: "MembershipApi.People.Edit" };
const GROUPS = { view: "MembershipApi.People.View", edit: "MembershipApi.Groups.Edit" };
const DONATIONS = { view: "GivingApi.Donations.View", edit: "GivingApi.Donations.Edit" };

export const OBJECT_TYPES: Readonly<Record<EntityType, ObjectTypeMeta>> = {
  person: {
    label: "Person",
    pluralLabel: "People",
    defaultPermissions: PEOPLE,
    nativeFields: [
      f("person.id", "Id", "text", { readOnly: true }),
      f("person.name.display", "Display Name", "text", { readOnly: true }),
      f("person.name.first", "First Name", "text"),
      f("person.name.middle", "Middle Name", "text"),
      f("person.name.last", "Last Name", "text"),
      f("person.name.nick", "Nickname", "text"),
      f("person.name.prefix", "Prefix", "text"),
      f("person.name.suffix", "Suffix", "text"),
      f("person.contactInfo.email", "Email", "email"),
      f("person.contactInfo.workEmail", "Work Email", "email"),
      f("person.contactInfo.mobilePhone", "Mobile Phone", "phone"),
      f("person.contactInfo.homePhone", "Home Phone", "phone"),
      f("person.contactInfo.workPhone", "Work Phone", "phone"),
      f("person.contactInfo.address1", "Address Line 1", "text"),
      f("person.contactInfo.address2", "Address Line 2", "text"),
      f("person.contactInfo.city", "City", "text"),
      f("person.contactInfo.state", "State", "text"),
      f("person.contactInfo.zip", "Zip", "text"),
      f("person.membershipStatus", "Membership Status", "select", { choices: ["Visitor", "Regular Attendee", "Member", "Staff", "Inactive"] }),
      f("person.gender", "Gender", "select", { choices: ["Unspecified", "Male", "Female"] }),
      f("person.birthDate", "Birth Date", "date"),
      f("person.maritalStatus", "Marital Status", "select", { choices: ["Unknown", "Single", "Married", "Divorced", "Widowed"] }),
      f("person.anniversary", "Anniversary", "date"),
      f("person.photo", "Photo", "url", { readOnly: true }),
      f("person.householdId", "Household Id", "text", { readOnly: true }),
      f("person.householdRole", "Household Role", "select", { choices: ["Head", "Spouse", "Child", "Other"] }),
      f("person.campusId", "Campus", "text"),
      f("person.school", "School", "text"),
      f("person.grade", "Grade", "text"),
      f("person.graduationDate", "Graduation Date", "date"),
      f("person.employer", "Employer", "text"),
      f("person.nametagNotes", "Name Tag Notes", "text"),
      f("person.donorNumber", "Donor Number", "text"),
      f("person.inactiveReason", "Inactive Reason", "text"),
      f("person.inactiveDate", "Inactive Date", "date"),
      f("person.optedOut", "Opted Out", "boolean"),
      f("person.child", "Child", "boolean", { readOnly: true }),
      f("person.dateAdded", "Date Added", "dateTime", { readOnly: true }),
      f("person.userId", "User Id", "text", { readOnly: true })
    ]
  },
  household: {
    label: "Household",
    pluralLabel: "Households",
    defaultPermissions: PEOPLE,
    nativeFields: [f("household.id", "Id", "text", { readOnly: true }), f("household.name", "Name", "text")]
  },
  group: {
    label: "Group",
    pluralLabel: "Groups",
    defaultPermissions: GROUPS,
    nativeFields: [
      f("group.id", "Id", "text", { readOnly: true }),
      f("group.name", "Name", "text"),
      f("group.categoryName", "Category", "text"),
      f("group.memberCount", "Member Count", "number", { readOnly: true }),
      f("group.about", "About", "textarea"),
      f("group.photoUrl", "Photo", "url"),
      f("group.tags", "Tags", "text"),
      f("group.meetingTime", "Meeting Time", "text"),
      f("group.meetingLocation", "Meeting Location", "text"),
      f("group.campusId", "Campus", "text"),
      f("group.joinPolicy", "Join Policy", "select", { choices: ["open", "request", "closed"] }),
      f("group.trackAttendance", "Track Attendance", "boolean"),
      f("group.parentPickup", "Parent Pickup", "boolean"),
      f("group.printNametag", "Print Name Tag", "boolean"),
      f("group.capacity", "Capacity", "number"),
      f("group.minGrade", "Minimum Grade", "text"),
      f("group.maxGrade", "Maximum Grade", "text"),
      f("group.archived", "Archived", "boolean", { readOnly: true }),
      f("group.confidential", "Confidential", "boolean"),
      f("group.slug", "Slug", "text")
    ]
  },
  groupMember: {
    label: "Group Member",
    pluralLabel: "Group Members",
    defaultPermissions: { view: "MembershipApi.Group Members.View", edit: "MembershipApi.Group Members.Edit" },
    nativeFields: [
      f("groupMember.id", "Id", "text", { readOnly: true }),
      f("groupMember.personId", "Person", "personRef", { readOnly: true }),
      f("groupMember.groupId", "Group", "groupRef", { readOnly: true }),
      f("groupMember.leader", "Leader", "boolean"),
      f("groupMember.joinDate", "Join Date", "date"),
      f("groupMember.person.name.display", "Name", "text", { readOnly: true }),
      f("groupMember.person.contactInfo.email", "Email", "email", { readOnly: true }),
      f("groupMember.person.contactInfo.mobilePhone", "Mobile Phone", "phone", { readOnly: true })
    ]
  },
  fund: {
    label: "Fund",
    pluralLabel: "Funds",
    defaultPermissions: DONATIONS,
    nativeFields: [
      f("fund.id", "Id", "text", { readOnly: true }),
      f("fund.name", "Name", "text"),
      f("fund.description", "Description", "textarea"),
      f("fund.taxDeductible", "Tax Deductible", "boolean"),
      f("fund.visible", "Visible Online", "boolean")
    ]
  },
  donation: {
    label: "Donation",
    pluralLabel: "Donations",
    defaultPermissions: DONATIONS,
    nativeFields: [
      f("donation.id", "Id", "text", { readOnly: true }),
      f("donation.batchId", "Batch", "text", { readOnly: true }),
      f("donation.personId", "Donor", "personRef"),
      f("donation.donationDate", "Date", "date"),
      f("donation.amount", "Amount", "currency"),
      f("donation.currency", "Currency", "text"),
      f("donation.method", "Method", "select", { choices: ["Check", "Cash", "Card", "In-Kind", "ACH", "Other"] }),
      f("donation.methodDetails", "Method Details", "text"),
      f("donation.notes", "Notes", "textarea"),
      f("donation.memo", "Memo", "text"),
      f("donation.status", "Status", "text", { readOnly: true }),
      f("donation.person.name.display", "Donor Name", "text", { readOnly: true })
    ]
  },
  donationBatch: {
    label: "Donation Batch",
    pluralLabel: "Donation Batches",
    defaultPermissions: DONATIONS,
    nativeFields: [
      f("donationBatch.id", "Id", "text", { readOnly: true }),
      f("donationBatch.name", "Name", "text"),
      f("donationBatch.batchDate", "Batch Date", "date"),
      f("donationBatch.status", "Status", "select", { choices: ["open", "closed"] }),
      f("donationBatch.closedDate", "Closed Date", "dateTime", { readOnly: true }),
      f("donationBatch.donationCount", "Donation Count", "number", { readOnly: true }),
      f("donationBatch.totalAmount", "Total Amount", "currency", { readOnly: true })
    ]
  },
  campaign: {
    label: "Campaign",
    pluralLabel: "Campaigns",
    defaultPermissions: DONATIONS,
    nativeFields: [
      f("campaign.id", "Id", "text", { readOnly: true }),
      f("campaign.fundId", "Fund", "fundRef"),
      f("campaign.name", "Name", "text"),
      f("campaign.description", "Description", "textarea"),
      f("campaign.goalAmount", "Goal Amount", "currency"),
      f("campaign.startDate", "Start Date", "date"),
      f("campaign.endDate", "End Date", "date"),
      f("campaign.showPublic", "Show Publicly", "boolean"),
      f("campaign.allowSelfPledge", "Allow Self Pledge", "boolean")
    ]
  },
  event: {
    label: "Event",
    pluralLabel: "Events",
    defaultPermissions: { view: "ContentApi.Content.Edit", edit: "ContentApi.Content.Edit" },
    nativeFields: [
      f("event.id", "Id", "text", { readOnly: true }),
      f("event.groupId", "Group", "groupRef", { readOnly: true }),
      f("event.title", "Title", "text"),
      f("event.description", "Description", "textarea"),
      f("event.start", "Start", "dateTime"),
      f("event.end", "End", "dateTime"),
      f("event.allDay", "All Day", "boolean"),
      f("event.visibility", "Visibility", "select", { choices: ["public", "private", "hidden"] }),
      f("event.registrationEnabled", "Registration Enabled", "boolean"),
      f("event.capacity", "Capacity", "number"),
      f("event.waitlistEnabled", "Waitlist Enabled", "boolean"),
      f("event.registrationOpenDate", "Registration Opens", "dateTime"),
      f("event.registrationCloseDate", "Registration Closes", "dateTime"),
      f("event.tags", "Tags", "text"),
      f("event.photoUrl", "Photo", "url")
    ]
  },
  plan: {
    label: "Plan",
    pluralLabel: "Plans",
    defaultPermissions: { view: "MembershipApi.Plans.Edit", edit: "MembershipApi.Plans.Edit" },
    nativeFields: [
      f("plan.id", "Id", "text", { readOnly: true }),
      f("plan.name", "Name", "text"),
      f("plan.ministryId", "Ministry", "groupRef", { readOnly: true }),
      f("plan.campusId", "Campus", "text"),
      f("plan.serviceDate", "Service Date", "date"),
      f("plan.notes", "Notes", "textarea"),
      f("plan.signupDeadlineHours", "Signup Deadline (hours)", "number"),
      f("plan.showVolunteerNames", "Show Volunteer Names", "boolean")
    ]
  },
  task: {
    label: "Task",
    pluralLabel: "Tasks",
    defaultPermissions: { view: "DoingApi.Tasks.View", edit: "DoingApi.Tasks.Edit" },
    nativeFields: [
      f("task.id", "Id", "text", { readOnly: true }),
      f("task.taskNumber", "Task Number", "number", { readOnly: true }),
      f("task.taskType", "Task Type", "text", { readOnly: true }),
      f("task.title", "Title", "text"),
      f("task.status", "Status", "select", { choices: ["Open", "Closed"] }),
      f("task.dateCreated", "Created", "dateTime", { readOnly: true }),
      f("task.dateClosed", "Closed", "dateTime", { readOnly: true }),
      f("task.dueDate", "Due Date", "date"),
      f("task.associatedWithType", "Associated With Type", "text", { readOnly: true }),
      f("task.associatedWithId", "Associated With", "text", { readOnly: true }),
      f("task.associatedWithLabel", "Associated With Name", "text", { readOnly: true }),
      f("task.assignedToType", "Assigned To Type", "text", { readOnly: true }),
      f("task.assignedToId", "Assigned To", "text", { readOnly: true }),
      f("task.assignedToLabel", "Assigned To Name", "text", { readOnly: true }),
      f("task.createdByLabel", "Created By", "text", { readOnly: true })
    ]
  },
  song: {
    label: "Song",
    pluralLabel: "Songs",
    defaultPermissions: { view: "MembershipApi.Plans.Edit", edit: "ContentApi.Content.Edit" },
    nativeFields: [
      f("song.id", "Id", "text", { readOnly: true }),
      f("song.title", "Title", "text"),
      f("song.artist", "Artist", "text"),
      f("song.album", "Album", "text"),
      f("song.language", "Language", "text"),
      f("song.releaseDate", "Release Date", "date"),
      f("song.seconds", "Length (seconds)", "number"),
      f("song.thumbnail", "Thumbnail", "url")
    ]
  },
  campus: {
    label: "Campus",
    pluralLabel: "Campuses",
    defaultPermissions: { view: "MembershipApi.People.View", edit: "MembershipApi.Settings.Edit" },
    nativeFields: [
      f("campus.id", "Id", "text", { readOnly: true }),
      f("campus.name", "Name", "text"),
      f("campus.address1", "Address Line 1", "text"),
      f("campus.address2", "Address Line 2", "text"),
      f("campus.city", "City", "text"),
      f("campus.state", "State", "text"),
      f("campus.zip", "Zip", "text"),
      f("campus.timezone", "Time Zone", "text"),
      f("campus.website", "Website", "url")
    ]
  }
};

// ---------------------------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------------------------

export interface ScreenMeta {
  label: string;
  /** The record the screen shows. Its native fields are in scope as `<entityType>.*` and its custom values as `custom.*`. */
  entityType: EntityType | null;
  /** Slot name → where it renders. */
  slots: Record<string, string>;
  /** Built-in section ids that `sections.order` / `hidden` / `labels` can reference. */
  sections: string[];
  /** Edit/create screens render slot inputs inside the native form and save them with it. */
  isEditScreen: boolean;
  /** The slot whose top-level cards (with an `id`) become reorderable `custom:<id>` sections. */
  sectionSlot?: string;
  /** Whether `customViews` (drill-in pages at ?view=custom:<id>) are supported. */
  customViews?: boolean;
}

const HEADER = {
  "header.badges": "Chips beside the record title",
  "header.actions": "Buttons in the record header"
};

export const SCREEN_REGISTRY: Readonly<Record<string, ScreenMeta>> = {
  "person.overview": {
    label: "Person record",
    entityType: "person",
    isEditScreen: false,
    slots: {
      "identity.header": "Under the person's name in the identity card",
      "identity.badges": "Chips beside the membership status in the identity card",
      "identity.details": "Extra rows in the identity card's contact details",
      "identity.actions": "Buttons at the bottom of the identity card",
      "summary.top": "Above the summary cards (alerts, banners)",
      "summary.sections": "Cards among the summary sections; give each card an id to order it with custom:<id>",
      "summary.bottom": "Below the summary cards"
    },
    sections: [
      "attendance", "giving", "groups", "notes", "deliveryProblems", "documents", "forms", "requests", "tasks"
    ],
    sectionSlot: "summary.sections",
    customViews: true
  },
  "person.edit": {
    label: "Edit person",
    entityType: "person",
    isEditScreen: true,
    slots: {
      "before.name": "Inputs above the name fields",
      "after.contact": "Inputs after the contact fields",
      "after.demographics": "Inputs after membership status, birth date, gender and other demographics",
      "custom.sections": "Extra cards of inputs at the end of the form",
      "actions": "Buttons beside Save / Cancel"
    },
    sections: []
  },
  "person.create": {
    label: "Add person",
    entityType: "person",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in name and email fields" },
    sections: []
  },
  "person.giving": {
    label: "Person giving",
    entityType: "person",
    isEditScreen: false,
    slots: {
      "header.actions": "Buttons in the giving header",
      "summary.top": "Above the donation list",
      "summary.bottom": "Below the donation list"
    },
    sections: []
  },
  "group.overview": {
    label: "Group record",
    entityType: "group",
    isEditScreen: false,
    slots: {
      ...HEADER,
      "overview.top": "Above the group overview",
      "overview.sections": "Cards among the overview sections; give each card an id to order it with custom:<id>",
      "overview.bottom": "Below the group overview"
    },
    sections: ["members", "sessions", "calendar", "health", "notes"],
    sectionSlot: "overview.sections",
    customViews: true
  },
  "group.edit": {
    label: "Edit group",
    entityType: "group",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in group fields", "custom.sections": "Extra cards of inputs at the end of the form" },
    sections: []
  },
  "fund.overview": {
    label: "Fund record",
    entityType: "fund",
    isEditScreen: false,
    slots: { ...HEADER, "overview.top": "Above the fund's donations", "overview.details": "Key/value details under the fund name", "overview.bottom": "Below the fund's donations" },
    sections: []
  },
  "fund.edit": {
    label: "Edit fund",
    entityType: "fund",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in fund fields" },
    sections: []
  },
  "donationBatch.overview": {
    label: "Donation batch",
    entityType: "donationBatch",
    isEditScreen: false,
    slots: { "header.actions": "Buttons in the batch header", "summary.top": "Above the batch's donations", "summary.bottom": "Below the batch's donations" },
    sections: []
  },
  "donation.edit": {
    label: "Edit donation",
    entityType: "donation",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in donation fields" },
    sections: []
  },
  "campaign.overview": {
    label: "Campaign record",
    entityType: "campaign",
    isEditScreen: false,
    slots: { ...HEADER, "overview.top": "Above the pledge progress", "overview.bottom": "Below the pledge progress" },
    sections: []
  },
  "campaign.edit": {
    label: "Edit campaign",
    entityType: "campaign",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in campaign fields" },
    sections: []
  },
  "plan.overview": {
    label: "Service plan",
    entityType: "plan",
    isEditScreen: false,
    slots: { ...HEADER, "overview.top": "Above the plan's items and teams", "overview.bottom": "Below the plan's items and teams" },
    sections: []
  },
  "task.overview": {
    label: "Task",
    entityType: "task",
    isEditScreen: false,
    slots: { ...HEADER, "details.extra": "Extra rows in the task details", "overview.bottom": "Below the task conversation" },
    sections: []
  },
  "task.edit": {
    label: "Edit task",
    entityType: "task",
    isEditScreen: true,
    slots: { "fields.extra": "Inputs after the built-in task fields" },
    sections: []
  },
  "dashboard": {
    label: "Dashboard",
    entityType: null,
    isEditScreen: false,
    slots: { "top": "Above the dashboard cards", "sections": "Cards among the dashboard cards; give each card an id to order it with custom:<id>", "bottom": "Below the dashboard cards" },
    sections: ["plans", "tasks", "groups"],
    sectionSlot: "sections"
  },
  "event.overview": {
    label: "Event",
    entityType: "event",
    isEditScreen: false,
    slots: { "header.actions": "Buttons in the event header", "details.extra": "Extra rows in the event details", "overview.bottom": "Below the event details" },
    sections: []
  },
  "registrations.overview": {
    label: "Event registrations",
    entityType: "event",
    isEditScreen: false,
    slots: { "header.actions": "Buttons in the registrations header", "summary.top": "Above the registration list", "summary.bottom": "Below the registration list" },
    sections: []
  }
};

// ---------------------------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------------------------

export interface BuiltInColumnMeta {
  id: string;
  label: string;
  /** What the column shows, when it maps to a single field. */
  bind?: string;
  sortable?: boolean;
}

export interface TableMeta {
  label: string;
  /** Each row is one of these; `row` (and `<entityType>`) is the row record, `custom` its custom values. */
  entityType: EntityType;
  builtInColumns: BuiltInColumnMeta[];
}

const col = (id: string, label: string, bind?: string, sortable = false): BuiltInColumnMeta => ({ id, label, ...(bind ? { bind } : {}), ...(sortable ? { sortable } : {}) });

export const TABLE_REGISTRY: Readonly<Record<string, TableMeta>> = {
  "people.directory": {
    label: "People directory",
    entityType: "person",
    builtInColumns: [
      col("photo", "Photo", "person.photo"),
      col("displayName", "Name", "person.name.display", true),
      col("lastName", "Last Name", "person.name.last", true),
      col("firstName", "First Name", "person.name.first", true),
      col("middleName", "Middle Name", "person.name.middle", true),
      col("address", "Address", "person.contactInfo.address1", true),
      col("city", "City", "person.contactInfo.city", true),
      col("state", "State", "person.contactInfo.state", true),
      col("zip", "Zip", "person.contactInfo.zip", true),
      col("email", "Email", "person.contactInfo.email", true),
      col("phone", "Phone", "person.contactInfo.mobilePhone", true),
      col("birthDate", "Birth Date", "person.birthDate", true),
      col("birthDay", "Birthday", undefined, true),
      col("age", "Age", undefined, true),
      col("gender", "Gender", "person.gender", true),
      col("grade", "Grade", "person.grade", true),
      col("school", "School", "person.school", true),
      col("membershipStatus", "Membership Status", "person.membershipStatus", true),
      col("donorNumber", "Donor Number", "person.donorNumber", true),
      col("campus", "Campus", undefined, true),
      col("maritalStatus", "Marital Status", "person.maritalStatus", true),
      col("anniversary", "Anniversary", "person.anniversary", true),
      col("nametagNotes", "Name Tag Notes", "person.nametagNotes", true),
      col("dateAdded", "Date Added", "person.dateAdded", true),
      col("deleteOption", "Delete")
    ]
  },
  "groups.list": {
    label: "Groups",
    entityType: "group",
    builtInColumns: [col("name", "Name", "group.name", true), col("memberCount", "People", "group.memberCount", true), col("actions", "")]
  },
  "group.members": {
    label: "Group members",
    entityType: "groupMember",
    builtInColumns: [
      col("photo", "Photo"),
      col("name", "Name", "groupMember.person.name.display", true),
      col("leader", "Leader", "groupMember.leader", true),
      col("email", "Email", "groupMember.person.contactInfo.email"),
      col("phone", "Phone", "groupMember.person.contactInfo.mobilePhone"),
      col("actions", "")
    ]
  },
  "funds.list": {
    label: "Funds",
    entityType: "fund",
    builtInColumns: [col("name", "Name", "fund.name", true), col("taxDeductible", "Tax Status", "fund.taxDeductible"), col("edit", "")]
  },
  "fund.donations": {
    label: "Fund donations",
    entityType: "donation",
    builtInColumns: [
      col("date", "Date", "donation.donationDate", true),
      col("donor", "Donor", "donation.person.name.display", true),
      col("batch", "Batch", "donation.batchId"),
      col("amount", "Amount", "donation.amount", true)
    ]
  },
  "donations.batches": {
    label: "Donation batches",
    entityType: "donationBatch",
    builtInColumns: [
      col("name", "Name", "donationBatch.name", true),
      col("batchDate", "Date", "donationBatch.batchDate", true),
      col("donationCount", "Donations", "donationBatch.donationCount"),
      col("totalAmount", "Total", "donationBatch.totalAmount"),
      col("status", "Status", "donationBatch.status"),
      col("edit", "")
    ]
  },
  "donations.batchItems": {
    label: "Batch donations",
    entityType: "donation",
    builtInColumns: [
      col("donor", "Donor", "donation.person.name.display", true),
      col("date", "Date", "donation.donationDate", true),
      col("method", "Method", "donation.method", true),
      col("memo", "Memo", "donation.memo"),
      col("notes", "Notes", "donation.notes"),
      col("amount", "Amount", "donation.amount", true),
      col("edit", "")
    ]
  },
  "person.donations": {
    label: "Person donations",
    entityType: "donation",
    builtInColumns: [
      col("date", "Date", "donation.donationDate", true),
      col("batch", "Batch", "donation.batchId"),
      col("method", "Method", "donation.method", true),
      col("fund", "Fund"),
      col("notes", "Notes", "donation.notes"),
      col("amount", "Amount", "donation.amount", true)
    ]
  },
  "campaigns.list": {
    label: "Campaigns",
    entityType: "campaign",
    builtInColumns: [
      col("name", "Name", "campaign.name", true),
      col("fund", "Fund"),
      col("startDate", "Dates", "campaign.startDate", true),
      col("goal", "Goal", "campaign.goalAmount"),
      col("pledged", "Pledged"),
      col("given", "Given"),
      col("progress", "Progress"),
      col("edit", "")
    ]
  },
  "tasks.list": {
    label: "Tasks",
    entityType: "task",
    builtInColumns: [
      col("title", "Title", "task.title", true),
      col("associatedWith", "Associated With", "task.associatedWithLabel", true),
      col("assignedTo", "Assigned To", "task.assignedToLabel", true),
      col("opened", "Opened", "task.dateCreated", true),
      col("status", "Status", "task.status", true)
    ]
  },
  "plans.list": {
    label: "Service plans",
    entityType: "plan",
    builtInColumns: [col("name", "Name", "plan.name", true), col("serviceDate", "Service Date", "plan.serviceDate", true), col("serviceOrder", "Order of Service"), col("actions", "")]
  },
  "registrations.list": {
    label: "Event registrations",
    entityType: "event",
    builtInColumns: [
      col("name", "Name", undefined, true),
      col("email", "Email"),
      col("status", "Status", undefined, true),
      col("registeredDate", "Registered", undefined, true),
      col("actions", "")
    ]
  }
};

// ---------------------------------------------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------------------------------------------

/** MUI icon names (from @mui/icons-material) blocks may use. B1Admin maps each to its component. */
export const ALLOWED_ICONS: readonly string[] = [
  "Add",
  "Assignment",
  "AttachMoney",
  "AutoAwesome",
  "Badge",
  "Block",
  "Bolt",
  "Bookmark",
  "Cake",
  "CalendarMonth",
  "Call",
  "Campaign",
  "CheckCircle",
  "ChildCare",
  "Church",
  "Close",
  "Cloud",
  "ContentCopy",
  "CreditCard",
  "Delete",
  "Description",
  "Download",
  "Edit",
  "Email",
  "Error",
  "Event",
  "Favorite",
  "Flag",
  "Folder",
  "Group",
  "Groups",
  "Handshake",
  "Help",
  "History",
  "Home",
  "Info",
  "Label",
  "Launch",
  "Link",
  "LocalHospital",
  "LocationOn",
  "Lock",
  "MenuBook",
  "Message",
  "MusicNote",
  "Notes",
  "Notifications",
  "OpenInNew",
  "People",
  "Person",
  "Phone",
  "Print",
  "Receipt",
  "Schedule",
  "School",
  "Search",
  "Security",
  "Send",
  "Settings",
  "Share",
  "Shield",
  "Star",
  "Sync",
  "Task",
  "ThumbUp",
  "Upload",
  "VerifiedUser",
  "Visibility",
  "VolunteerActivism",
  "Warning",
  "Webhook",
  "Work"
];
