import type { CustomizationManifest } from "./types";

/**
 * Built-in starter packs a church can install from Settings → Customizations and then edit. Each one validates with
 * zero errors and zero warnings on its own (see tests/starters.test.ts).
 */

const backgroundChecks: CustomizationManifest = {
  engine: 1,
  id: "background-checks",
  name: "Child Safety & Background Checks",
  description: "Track background check status and dates on each person, show a status badge and renewal alert, and link to Protect My Ministry to view or order checks.",
  version: "1.0.0",
  allowedHosts: ["app.protectmyministry.com"],
  objects: {
    person: {
      fields: [
        {
          key: "bg_check_status",
          label: "Background Check",
          type: "select",
          choices: [
            { value: "Not Started", color: "default" },
            { value: "Pending", color: "warning" },
            { value: "Cleared", color: "success" },
            { value: "Expired", color: "error" }
          ],
          permissions: { view: "MembershipApi.People.View", edit: "MembershipApi.People.Edit" },
          sort: 1
        },
        { key: "bg_check_date", label: "Background Check Date", type: "date", helperText: "Date the most recent check cleared", sort: 2 },
        { key: "pmm_applicant_id", label: "PMM Applicant ID", type: "text", validation: { maxLength: 50 }, sort: 3 }
      ]
    }
  },
  screens: {
    "person.overview": {
      sections: { order: ["attendance", "giving", "groups", "custom:safety"] },
      slots: {
        "identity.badges": [
          {
            type: "badge",
            bind: "custom.bg_check_status",
            showIf: "isNotEmpty(custom.bg_check_status)",
            colorMap: { "Cleared": "success", "Pending": "warning", "Expired": "error" },
            defaultColor: "default"
          }
        ],
        "identity.actions": [
          {
            type: "action",
            label: "View Background Check",
            icon: "VerifiedUser",
            variant: "outlined",
            action: "openUrl",
            url: "https://app.protectmyministry.com/applicants/{custom.pmm_applicant_id}",
            target: "_blank",
            showIf: "isNotEmpty(custom.pmm_applicant_id)",
            permissions: ["MembershipApi.People.View"]
          },
          {
            type: "action",
            label: "Order Background Check",
            icon: "OpenInNew",
            variant: "text",
            action: "openUrl",
            url: "https://app.protectmyministry.com/new?email={person.contactInfo.email}&name={person.name.display}",
            target: "_blank",
            showIf: "isEmpty(custom.pmm_applicant_id)",
            permissions: ["MembershipApi.People.Edit"]
          }
        ],
        "summary.top": [
          {
            type: "alert",
            severity: "warning",
            title: "Background Check Expiring",
            text: "Last cleared on {formatDate(custom.bg_check_date)}. Renewal is required every 2 years.",
            showIf: "custom.bg_check_status == 'Cleared' && isNotEmpty(custom.bg_check_date) && daysSince(custom.bg_check_date) > 700"
          },
          {
            type: "alert",
            severity: "error",
            title: "Background Check Expired",
            text: "This person shouldn't serve with children until a new background check clears.",
            showIf: "custom.bg_check_status == 'Expired'"
          }
        ],
        "summary.sections": [
          {
            id: "safety",
            type: "card",
            title: "Child Safety & Screening",
            icon: "Shield",
            children: [
              {
                type: "form",
                submitLabel: "Update Screening",
                permissions: ["MembershipApi.People.Edit"],
                fields: [
                  { bind: "custom.bg_check_status", input: "select", grid: { xs: 12, sm: 4 } },
                  { bind: "custom.bg_check_date", input: "date", grid: { xs: 12, sm: 4 } },
                  { bind: "custom.pmm_applicant_id", input: "text", grid: { xs: 12, sm: 4 } }
                ]
              }
            ]
          }
        ]
      }
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        {
          id: "bgStatus",
          label: "BG Check",
          bind: "custom.bg_check_status",
          display: "badge",
          colorMap: { "Cleared": "success", "Pending": "warning", "Expired": "error" },
          after: "membershipStatus",
          sortable: true,
          defaultVisible: true
        },
        { id: "bgDate", label: "BG Check Date", bind: "custom.bg_check_date", display: "date", after: "bgStatus", sortable: true, defaultVisible: false }
      ]
    }
  }
};

const accountingGlCodes: CustomizationManifest = {
  engine: 1,
  id: "accounting-gl-codes",
  name: "Fund GL Account Codes & Restriction Flags",
  description: "Map each fund to a general-ledger account code and department, flag restricted funds, and show them on the fund page and funds list.",
  version: "1.0.0",
  objects: {
    fund: {
      fields: [
        {
          key: "gl_account_code",
          label: "GL Account Code",
          type: "text",
          placeholder: "4010-100",
          validation: { pattern: "^[A-Za-z0-9.-]{1,20}$", message: "Use up to 20 letters, digits, dots or dashes" },
          sort: 1
        },
        { key: "restricted_fund", label: "Restricted Fund", type: "boolean", helperText: "Donor-restricted gifts that may only be spent on this fund's purpose", defaultValue: false, sort: 2 },
        {
          key: "department",
          label: "Department",
          type: "select",
          choices: ["General", "Missions", "Youth", "Children", "Worship", "Facilities", "Benevolence"],
          sort: 3
        }
      ]
    }
  },
  screens: {
    "fund.overview": {
      slots: {
        "header.badges": [
          { type: "badge", expr: "custom.restricted_fund ? 'Restricted' : 'Unrestricted'", colorMap: { "Restricted": "warning" }, defaultColor: "default", variant: "outlined" },
          { type: "badge", bind: "custom.department", showIf: "isNotEmpty(custom.department)", defaultColor: "info" }
        ],
        "header.actions": [
          {
            type: "action",
            label: "Copy GL Code",
            icon: "ContentCopy",
            variant: "text",
            action: "copyToClipboard",
            text: "{custom.gl_account_code}",
            showIf: "isNotEmpty(custom.gl_account_code)"
          }
        ],
        "overview.details": [
          {
            type: "keyValueGrid",
            columns: 3,
            items: [
              { type: "text", label: "GL Account Code", bind: "custom.gl_account_code", variant: "monospace", copyable: true, emptyText: "Not set" },
              { type: "text", label: "Department", bind: "custom.department", emptyText: "Not set" },
              { type: "boolean", label: "Restricted", bind: "custom.restricted_fund", trueLabel: "Restricted", falseLabel: "Unrestricted" }
            ]
          }
        ]
      }
    },
    "fund.edit": {
      slots: {
        "fields.extra": [
          { input: "heading", text: "Accounting" },
          { bind: "custom.gl_account_code", input: "text", grid: { xs: 12, sm: 6 } },
          { bind: "custom.department", input: "select", grid: { xs: 12, sm: 6 } },
          { bind: "custom.restricted_fund", input: "switch", grid: { xs: 12 } }
        ]
      }
    }
  },
  tables: {
    "funds.list": {
      mode: "patch",
      columns: [
        { id: "glCode", label: "GL Code", bind: "custom.gl_account_code", display: "text", after: "name", sortable: true },
        { id: "department", label: "Department", bind: "custom.department", display: "badge", defaultColor: "info", after: "glCode", sortable: true },
        { id: "restricted", label: "Restricted", bind: "custom.restricted_fund", display: "boolean", trueLabel: "Restricted", falseLabel: "", after: "department", align: "center" }
      ],
      defaultSort: { column: "name", direction: "asc" }
    }
  }
};

const smallGroupDetails: CustomizationManifest = {
  engine: 1,
  id: "small-group-details",
  name: "Small Group Care & Curriculum",
  description: "Record whether each small group provides childcare, link its curriculum, and keep leader-facing meeting notes.",
  version: "1.0.0",
  objects: {
    group: {
      fields: [
        { key: "childcare_provided", label: "Childcare Provided", type: "boolean", defaultValue: false, sort: 1 },
        { key: "curriculum_url", label: "Curriculum Link", type: "url", placeholder: "https://", validation: { pattern: "^https://", message: "Use an https:// link" }, sort: 2 },
        { key: "meeting_notes", label: "Meeting Notes", type: "textarea", helperText: "Directions, parking, what to bring", validation: { maxLength: 2000 }, sort: 3 }
      ]
    }
  },
  screens: {
    "group.overview": {
      slots: {
        "header.badges": [{ type: "badge", expr: "'Childcare Provided'", showIf: "custom.childcare_provided == true", defaultColor: "success" }],
        "header.actions": [
          {
            type: "action",
            label: "Copy Curriculum Link",
            icon: "Link",
            variant: "text",
            action: "copyToClipboard",
            text: "{custom.curriculum_url}",
            showIf: "isNotEmpty(custom.curriculum_url)"
          }
        ],
        "overview.sections": [
          {
            id: "group-details",
            type: "card",
            title: "Group Details",
            icon: "MenuBook",
            children: [
              {
                type: "keyValueGrid",
                columns: 2,
                items: [
                  { type: "boolean", label: "Childcare", bind: "custom.childcare_provided", trueLabel: "Provided", falseLabel: "Not provided" },
                  { type: "link", label: "Curriculum", bind: "custom.curriculum_url", target: "_blank", emptyText: "None linked" }
                ]
              },
              { type: "markdown", label: "Meeting Notes", bind: "custom.meeting_notes", showIf: "isNotEmpty(custom.meeting_notes)" }
            ]
          }
        ]
      }
    },
    "group.edit": {
      slots: {
        "fields.extra": [
          { bind: "custom.childcare_provided", input: "switch", grid: { xs: 12, sm: 4 } },
          { bind: "custom.curriculum_url", input: "url", grid: { xs: 12, sm: 8 } },
          { bind: "custom.meeting_notes", input: "textarea", grid: { xs: 12 } }
        ]
      }
    }
  },
  tables: {
    "groups.list": {
      mode: "patch",
      columns: [
        { id: "childcare", label: "Childcare", bind: "custom.childcare_provided", display: "boolean", trueLabel: "Yes", falseLabel: "No", after: "memberCount", align: "center" },
        { id: "curriculum", label: "Curriculum", bind: "custom.curriculum_url", display: "link", target: "_blank", after: "childcare", defaultVisible: false }
      ]
    }
  }
};

const pastoralCare: CustomizationManifest = {
  engine: 1,
  id: "pastoral-care",
  name: "Pastoral Care & Membership Milestones",
  description: "Record baptism and salvation dates, a pastoral care priority and an assigned shepherd for each person.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        { key: "baptism_date", label: "Baptism Date", type: "date", sort: 10 },
        { key: "salvation_date", label: "Salvation Date", type: "date", sort: 11 },
        {
          key: "care_priority",
          label: "Care Priority",
          type: "select",
          choices: [
            { value: "Low", color: "default" },
            { value: "Normal", color: "info" },
            { value: "High", color: "warning" },
            { value: "Urgent", color: "error" }
          ],
          permissions: { view: "MembershipApi.People.Edit", edit: "MembershipApi.People.Edit" },
          sort: 12
        },
        {
          key: "pastoral_shepherd",
          label: "Pastoral Shepherd",
          type: "personRef",
          helperText: "The elder, deacon or leader who cares for this person",
          permissions: { view: "MembershipApi.People.Edit", edit: "MembershipApi.People.Edit" },
          sort: 13
        }
      ]
    }
  },
  screens: {
    "person.edit": {
      slots: {
        "after.demographics": [
          { bind: "custom.baptism_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.salvation_date", input: "date", grid: { xs: 12, sm: 6 } }
        ],
        "custom.sections": [
          { input: "heading", text: "Pastoral Care", permissions: ["MembershipApi.People.Edit"] },
          { bind: "custom.care_priority", input: "select", grid: { xs: 12, sm: 6 }, permissions: ["MembershipApi.People.Edit"] },
          { bind: "custom.pastoral_shepherd", input: "personLookup", grid: { xs: 12, sm: 6 }, permissions: ["MembershipApi.People.Edit"] }
        ]
      }
    },
    "person.overview": {
      slots: {
        "identity.badges": [
          {
            type: "badge",
            bind: "custom.care_priority",
            showIf: "custom.care_priority == 'High' || custom.care_priority == 'Urgent'",
            colorMap: { "High": "warning", "Urgent": "error" },
            permissions: ["MembershipApi.People.Edit"]
          }
        ],
        "summary.sections": [
          {
            id: "pastoral-care",
            type: "card",
            title: "Pastoral Care",
            icon: "VolunteerActivism",
            permissions: ["MembershipApi.People.Edit"],
            children: [
              {
                type: "keyValueGrid",
                columns: 2,
                items: [
                  { type: "date", label: "Baptized", bind: "custom.baptism_date", emptyText: "Not recorded" },
                  { type: "date", label: "Salvation", bind: "custom.salvation_date", emptyText: "Not recorded" },
                  { type: "badge", label: "Care Priority", bind: "custom.care_priority", colorMap: { "Normal": "info", "High": "warning", "Urgent": "error" }, emptyText: "Not set" },
                  { type: "entityLink", label: "Shepherd", bind: "custom.pastoral_shepherd", entityType: "person", emptyText: "Unassigned" }
                ]
              },
              {
                type: "text",
                expr: "'Baptized ' + yearsSince(custom.baptism_date) + (yearsSince(custom.baptism_date) == 1 ? ' year' : ' years') + ' ago'",
                variant: "muted",
                showIf: "yearsSince(custom.baptism_date) >= 1"
              }
            ]
          }
        ]
      }
    }
  }
};

const kidsMedical: CustomizationManifest = {
  engine: 1,
  id: "kids-medical",
  name: "Kids Allergies, Medical Notes & Emergency Contacts",
  description: "Record allergies, medical notes and an emergency or pickup contact for each child, flag allergies on the person page, and add an allergy column to the people directory.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        {
          key: "allergies",
          label: "Allergies",
          type: "multiSelect",
          choices: [
            "Peanuts", "Tree Nuts", "Dairy", "Eggs", "Gluten", "Shellfish", "Soy", "Insect Stings", "Latex", "Medication"
          ],
          helperText: "Shown to check-in and classroom leaders on the person page",
          sort: 20
        },
        { key: "medical_notes", label: "Medical Notes", type: "textarea", helperText: "Conditions, medications and care instructions", validation: { maxLength: 1000 }, sort: 21 },
        { key: "emergency_contact_name", label: "Emergency Contact", type: "text", validation: { maxLength: 100 }, sort: 22 },
        {
          key: "emergency_contact_relationship",
          label: "Relationship",
          type: "select",
          choices: ["Parent", "Guardian", "Grandparent", "Relative", "Family Friend", "Other"],
          sort: 23
        },
        { key: "emergency_contact_phone", label: "Emergency Contact Phone", type: "phone", helperText: "Also used as the pickup contact number", sort: 24 }
      ]
    }
  },
  screens: {
    "person.edit": {
      slots: {
        "custom.sections": [
          { input: "heading", text: "Allergies & Medical" },
          { bind: "custom.allergies", input: "multiSelect", grid: { xs: 12 } },
          { bind: "custom.medical_notes", input: "textarea", grid: { xs: 12 } },
          { input: "heading", text: "Emergency & Pickup Contact" },
          { bind: "custom.emergency_contact_name", input: "text", grid: { xs: 12, sm: 5 } },
          { bind: "custom.emergency_contact_relationship", input: "select", grid: { xs: 12, sm: 3 } },
          { bind: "custom.emergency_contact_phone", input: "phone", grid: { xs: 12, sm: 4 } }
        ]
      }
    },
    "person.overview": {
      slots: {
        "identity.badges": [{ type: "badge", expr: "'Allergies'", showIf: "isNotEmpty(custom.allergies)", defaultColor: "error" }],
        "identity.actions": [
          {
            type: "action",
            label: "Call Emergency Contact",
            icon: "Call",
            variant: "outlined",
            color: "error",
            action: "openUrl",
            url: "tel:{custom.emergency_contact_phone}",
            showIf: "isNotEmpty(custom.emergency_contact_phone)"
          }
        ],
        "summary.top": [
          {
            type: "alert",
            severity: "error",
            title: "Allergies",
            text: "{person.name.first} is allergic to: {join(custom.allergies)}. Check snacks and craft supplies before class.",
            showIf: "isNotEmpty(custom.allergies)"
          }
        ],
        "summary.sections": [
          {
            id: "medical-emergency",
            type: "card",
            title: "Medical & Emergency",
            icon: "LocalHospital",
            children: [
              {
                type: "keyValueGrid",
                columns: 2,
                items: [
                  { type: "tagList", label: "Allergies", bind: "custom.allergies", defaultColor: "error", emptyText: "None recorded" },
                  { type: "text", label: "Emergency Contact", bind: "custom.emergency_contact_name", emptyText: "Not set" },
                  { type: "badge", label: "Relationship", bind: "custom.emergency_contact_relationship", defaultColor: "default", emptyText: "Not set" },
                  { type: "phone", label: "Contact Phone", bind: "custom.emergency_contact_phone", copyable: true, emptyText: "Not set" }
                ]
              },
              { type: "markdown", label: "Medical Notes", bind: "custom.medical_notes", showIf: "isNotEmpty(custom.medical_notes)" }
            ]
          }
        ]
      }
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        { id: "allergies", label: "Allergies", bind: "custom.allergies", display: "tagList", defaultColor: "error", after: "nametagNotes" },
        { id: "emergencyPhone", label: "Emergency Phone", bind: "custom.emergency_contact_phone", display: "phone", after: "allergies", defaultVisible: false }
      ]
    }
  }
};

const guestFollowUp: CustomizationManifest = {
  engine: 1,
  id: "guest-follow-up",
  name: "First-Time Guest Follow-Up",
  description: "Capture a guest's first visit, how they heard about the church and who invited them, track follow-up status and next steps, and call, email or log a follow-up from the person page.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        { key: "first_visit_date", label: "First Visit", type: "date", sort: 30 },
        {
          key: "how_heard",
          label: "How They Heard About Us",
          type: "select",
          choices: ["Friend or Family", "Drove By", "Website", "Social Media", "Online Service", "Community Event", "Other"],
          sort: 31
        },
        { key: "invited_by", label: "Invited By", type: "personRef", helperText: "The person who invited them, for follow-up if they become hard to reach", sort: 32 },
        { key: "inviter_relationship", label: "Relationship to Inviter", type: "select", choices: ["Friend", "Family", "Coworker", "Neighbor", "Church Member", "Other"], sort: 33 },
        {
          key: "follow_up_status",
          label: "Follow-Up Status",
          type: "select",
          choices: [
            { value: "New", color: "info" },
            { value: "Contacted", color: "primary" },
            { value: "Second Visit", color: "secondary" },
            { value: "Connected", color: "success" },
            { value: "No Response", color: "warning" }
          ],
          sort: 34
        },
        { key: "last_contact_date", label: "Last Contacted", type: "date", sort: 35 },
        {
          key: "next_steps",
          label: "Interested In",
          type: "multiSelect",
          choices: ["Membership Class", "Baptism", "Small Group", "Serving", "Prayer", "Meet a Pastor"],
          sort: 36
        }
      ]
    }
  },
  screens: {
    "person.create": {
      slots: {
        "fields.extra": [
          { bind: "custom.first_visit_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.how_heard", input: "select", grid: { xs: 12, sm: 6 } }
        ]
      }
    },
    "person.edit": {
      slots: {
        "custom.sections": [
          { input: "heading", text: "Guest Follow-Up" },
          { bind: "custom.first_visit_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.how_heard", input: "select", grid: { xs: 12, sm: 6 } },
          { bind: "custom.invited_by", input: "personLookup", grid: { xs: 12, sm: 6 } },
          { bind: "custom.inviter_relationship", input: "select", grid: { xs: 12, sm: 6 } },
          { bind: "custom.follow_up_status", input: "select", grid: { xs: 12, sm: 6 } },
          { bind: "custom.last_contact_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.next_steps", input: "multiSelect", grid: { xs: 12 } }
        ]
      }
    },
    "person.overview": {
      slots: {
        "identity.header": [{ type: "relativeDate", label: "First visit", bind: "custom.first_visit_date", showIf: "isNotEmpty(custom.first_visit_date)" }],
        "identity.badges": [
          {
            type: "badge",
            bind: "custom.follow_up_status",
            showIf: "isNotEmpty(custom.follow_up_status) && custom.follow_up_status != 'Connected'",
            colorMap: { "New": "info", "Contacted": "primary", "Second Visit": "secondary", "No Response": "warning" }
          }
        ],
        "identity.actions": [
          {
            type: "actionGroup",
            label: "Follow Up",
            variant: "menu",
            icon: "Handshake",
            actions: [
              {
                type: "action",
                label: "Call",
                icon: "Call",
                action: "openUrl",
                url: "tel:{person.contactInfo.mobilePhone}",
                showIf: "isNotEmpty(person.contactInfo.mobilePhone)"
              },
              {
                type: "action",
                label: "Email",
                icon: "Email",
                action: "openUrl",
                url: "mailto:{person.contactInfo.email}",
                showIf: "isNotEmpty(person.contactInfo.email)"
              },
              {
                type: "action",
                label: "Log Follow-Up",
                icon: "Edit",
                action: "openModal",
                permissions: ["MembershipApi.People.Edit"],
                modal: {
                  title: "Follow-up with {person.name.display}",
                  maxWidth: "sm",
                  blocks: [
                    {
                      type: "form",
                      submitLabel: "Save Follow-Up",
                      fields: [
                        { bind: "custom.follow_up_status", input: "select", grid: { xs: 12, sm: 6 } },
                        { bind: "custom.last_contact_date", input: "date", grid: { xs: 12, sm: 6 } },
                        { bind: "custom.next_steps", input: "multiSelect", grid: { xs: 12 } }
                      ]
                    }
                  ]
                }
              }
            ]
          }
        ],
        "summary.top": [
          {
            type: "alert",
            severity: "warning",
            title: "Guest Needs Follow-Up",
            text: "{person.name.first} first visited on {formatDate(custom.first_visit_date)} and hasn't been contacted yet.",
            showIf: "custom.follow_up_status == 'New' && daysSince(custom.first_visit_date) > 3"
          }
        ],
        "summary.sections": [
          {
            id: "guest-follow-up",
            type: "card",
            title: "Guest Follow-Up",
            icon: "Handshake",
            showIf: "isNotEmpty(custom.first_visit_date) || isNotEmpty(custom.follow_up_status)",
            children: [
              {
                type: "keyValueGrid",
                columns: 2,
                items: [
                  { type: "date", label: "First Visit", bind: "custom.first_visit_date", emptyText: "Not recorded" },
                  { type: "text", label: "Heard About Us", bind: "custom.how_heard", emptyText: "Unknown" },
                  { type: "entityLink", label: "Invited By", bind: "custom.invited_by", entityType: "person", emptyText: "Nobody recorded" },
                  { type: "text", label: "Relationship", bind: "custom.inviter_relationship", emptyText: "Not set" },
                  { type: "badge", label: "Status", bind: "custom.follow_up_status", colorMap: { "New": "info", "Contacted": "primary", "Second Visit": "secondary", "Connected": "success", "No Response": "warning" } },
                  { type: "relativeDate", label: "Last Contacted", bind: "custom.last_contact_date", emptyText: "Not yet" }
                ]
              },
              { type: "tagList", label: "Interested In", bind: "custom.next_steps", defaultColor: "primary", showIf: "isNotEmpty(custom.next_steps)" }
            ]
          }
        ]
      }
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        { id: "firstVisit", label: "First Visit", bind: "custom.first_visit_date", display: "date", after: "dateAdded", sortable: true },
        {
          id: "followUpStatus",
          label: "Follow-Up",
          bind: "custom.follow_up_status",
          display: "badge",
          colorMap: { "New": "info", "Contacted": "primary", "Second Visit": "secondary", "Connected": "success", "No Response": "warning" },
          after: "firstVisit",
          sortable: true
        }
      ]
    }
  }
};

const volunteerOnboarding: CustomizationManifest = {
  engine: 1,
  id: "volunteer-onboarding",
  name: "Volunteer Skills, Availability & Onboarding",
  description: "Record each volunteer's skills, serving frequency, time away and shirt size, track orientation and agreement steps with a progress bar, and open a Volunteer Profile view.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        {
          key: "volunteer_skills",
          label: "Skills",
          type: "multiSelect",
          choices: [
            "Vocals",
            "Keys",
            "Acoustic Guitar",
            "Electric Guitar",
            "Bass",
            "Drums",
            "Sound",
            "Lighting",
            "Livestream / Camera",
            "Slides / Lyrics",
            "Kids Ministry",
            "Greeting / Hospitality",
            "Parking",
            "Setup / Teardown"
          ],
          helperText: "Roles this person can fill, so they're only scheduled where they fit",
          sort: 40
        },
        { key: "serving_frequency", label: "Preferred Frequency", type: "select", choices: ["Weekly", "Every Other Week", "Monthly", "As Needed", "On Break"], sort: 41 },
        { key: "unavailable_until", label: "Unavailable Until", type: "date", helperText: "Leave blank when they're available to serve", sort: 42 },
        { key: "shirt_size", label: "Shirt Size", type: "select", choices: ["XS", "S", "M", "L", "XL", "2XL", "3XL"], sort: 43 },
        { key: "volunteer_orientation_date", label: "Orientation Completed", type: "date", sort: 44 },
        { key: "volunteer_agreement_signed", label: "Volunteer Agreement Signed", type: "boolean", defaultValue: false, sort: 45 }
      ]
    }
  },
  screens: {
    "person.edit": {
      slots: {
        "custom.sections": [
          { input: "heading", text: "Serving" },
          { bind: "custom.volunteer_skills", input: "multiSelect", grid: { xs: 12 } },
          { bind: "custom.serving_frequency", input: "select", grid: { xs: 12, sm: 4 } },
          { bind: "custom.unavailable_until", input: "date", grid: { xs: 12, sm: 4 } },
          { bind: "custom.shirt_size", input: "select", grid: { xs: 12, sm: 4 } },
          { input: "heading", text: "Volunteer Onboarding" },
          { bind: "custom.volunteer_orientation_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.volunteer_agreement_signed", input: "checkbox", grid: { xs: 12, sm: 6 } }
        ]
      }
    },
    "person.overview": {
      slots: {
        "identity.badges": [
          {
            type: "badge",
            expr: "'Not Serving Right Now'",
            showIf: "custom.serving_frequency == 'On Break' || daysUntil(custom.unavailable_until) > 0",
            defaultColor: "warning",
            variant: "outlined"
          }
        ],
        "summary.sections": [
          {
            id: "volunteer",
            type: "card",
            title: "Serving & Onboarding",
            icon: "Badge",
            showIf: "isNotEmpty(custom.volunteer_skills) || isNotEmpty(custom.volunteer_orientation_date) || custom.volunteer_agreement_signed == true",
            children: [
              {
                type: "progress",
                label: "Onboarding steps complete (skills, orientation, agreement)",
                expr: "(isNotEmpty(custom.volunteer_skills) ? 1 : 0) + (isNotEmpty(custom.volunteer_orientation_date) ? 1 : 0) + (custom.volunteer_agreement_signed == true ? 1 : 0)",
                max: 3
              },
              { type: "tagList", label: "Skills", bind: "custom.volunteer_skills", defaultColor: "primary", emptyText: "No skills recorded" },
              {
                type: "action",
                label: "Open Volunteer Profile",
                icon: "OpenInNew",
                variant: "text",
                action: "navigate",
                to: "/people/{person.id}?view=custom:volunteer-profile"
              }
            ]
          }
        ]
      },
      customViews: [
        {
          id: "volunteer-profile",
          label: "Volunteer Profile",
          icon: "Badge",
          blocks: [
            {
              type: "alert",
              severity: "info",
              title: "Away",
              text: "{person.name.first} is unavailable to serve until {formatDate(custom.unavailable_until, 'long')}.",
              showIf: "daysUntil(custom.unavailable_until) > 0"
            },
            {
              type: "keyValueGrid",
              columns: 3,
              items: [
                { type: "tagList", label: "Skills", bind: "custom.volunteer_skills", defaultColor: "primary", emptyText: "None recorded" },
                { type: "badge", label: "Frequency", bind: "custom.serving_frequency", colorMap: { "On Break": "warning" }, defaultColor: "info", emptyText: "Not set" },
                { type: "date", label: "Unavailable Until", bind: "custom.unavailable_until", emptyText: "Available" },
                { type: "badge", label: "Shirt Size", bind: "custom.shirt_size", defaultColor: "default", emptyText: "Not set" },
                { type: "date", label: "Orientation", bind: "custom.volunteer_orientation_date", emptyText: "Not completed" },
                { type: "boolean", label: "Agreement", bind: "custom.volunteer_agreement_signed", trueLabel: "Signed", falseLabel: "Not signed" }
              ]
            },
            {
              type: "form",
              title: "Update Volunteer Info",
              submitLabel: "Save",
              permissions: ["MembershipApi.People.Edit"],
              fields: [
                { bind: "custom.volunteer_skills", input: "multiSelect", grid: { xs: 12 } },
                { bind: "custom.serving_frequency", input: "select", grid: { xs: 12, sm: 4 } },
                { bind: "custom.unavailable_until", input: "date", grid: { xs: 12, sm: 4 } },
                { bind: "custom.shirt_size", input: "select", grid: { xs: 12, sm: 4 } },
                { bind: "custom.volunteer_orientation_date", input: "date", grid: { xs: 12, sm: 6 } },
                { bind: "custom.volunteer_agreement_signed", input: "switch", grid: { xs: 12, sm: 6 } }
              ]
            }
          ]
        }
      ]
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        { id: "volunteerSkills", label: "Skills", bind: "custom.volunteer_skills", display: "tagList", after: "phone", defaultVisible: false },
        { id: "shirtSize", label: "Shirt Size", bind: "custom.shirt_size", display: "text", after: "volunteerSkills", sortable: true, defaultVisible: false }
      ]
    }
  }
};

const membershipLeadership: CustomizationManifest = {
  engine: 1,
  id: "membership-leadership",
  name: "Membership Journey & Leadership Terms",
  description: "Track membership class, join date, how someone joined and the church they transferred from, plus deacon, elder and other leadership roles with term dates and a term-ending alert.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        { key: "membership_class_date", label: "Membership Class Completed", type: "date", sort: 50 },
        { key: "membership_date", label: "Member Since", type: "date", sort: 51 },
        {
          key: "joined_by",
          label: "Joined By",
          type: "select",
          choices: ["Profession of Faith", "Baptism", "Transfer of Letter", "Statement of Faith", "Restoration"],
          sort: 52
        },
        { key: "previous_church", label: "Previous Church", type: "text", validation: { maxLength: 150 }, sort: 53 },
        { key: "membership_certificate_url", label: "Certificate Link", type: "url", helperText: "Link to the scanned membership or baptism certificate", validation: { pattern: "^https://", message: "Use an https:// link" }, sort: 54 },
        {
          key: "leadership_role",
          label: "Leadership Role",
          type: "select",
          choices: ["Deacon", "Deaconess", "Elder", "Trustee", "Ministry Leader", "Pastor"],
          sort: 55
        },
        { key: "leadership_term_start", label: "Term Start", type: "date", sort: 56 },
        { key: "leadership_term_end", label: "Term End", type: "date", sort: 57 }
      ]
    }
  },
  screens: {
    "person.edit": {
      fieldOverrides: { "person.name.prefix": { label: "Title", helperText: "Mr., Mrs., Dr., Rev., Pastor, Deacon, Elder" } },
      slots: {
        "after.demographics": [
          { bind: "custom.membership_class_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.membership_date", input: "date", grid: { xs: 12, sm: 6 } },
          { bind: "custom.joined_by", input: "select", grid: { xs: 12, sm: 6 } },
          { bind: "custom.previous_church", input: "text", grid: { xs: 12, sm: 6 } },
          { bind: "custom.membership_certificate_url", input: "url", grid: { xs: 12 } }
        ],
        "custom.sections": [
          { input: "heading", text: "Leadership" },
          { bind: "custom.leadership_role", input: "select", grid: { xs: 12, sm: 4 } },
          { bind: "custom.leadership_term_start", input: "date", grid: { xs: 12, sm: 4 } },
          { bind: "custom.leadership_term_end", input: "date", grid: { xs: 12, sm: 4 } }
        ]
      }
    },
    "person.overview": {
      slots: {
        "identity.badges": [{ type: "badge", bind: "custom.leadership_role", showIf: "isNotEmpty(custom.leadership_role)", defaultColor: "primary" }],
        "identity.details": [{ type: "date", label: "Member Since", bind: "custom.membership_date", showIf: "isNotEmpty(custom.membership_date)" }],
        "summary.top": [
          {
            type: "alert",
            severity: "info",
            title: "Leadership Term Ending",
            text: "{person.name.first}'s term as {custom.leadership_role} ends on {formatDate(custom.leadership_term_end, 'long')}.",
            showIf: "isNotEmpty(custom.leadership_role) && daysUntil(custom.leadership_term_end) >= 0 && daysUntil(custom.leadership_term_end) <= 90"
          },
          {
            type: "alert",
            severity: "warning",
            title: "Leadership Term Ended",
            text: "The {custom.leadership_role} term ended on {formatDate(custom.leadership_term_end)}. Renew it or clear the role.",
            showIf: "isNotEmpty(custom.leadership_role) && daysUntil(custom.leadership_term_end) < 0"
          }
        ],
        "summary.sections": [
          {
            id: "membership-journey",
            type: "card",
            title: "Membership & Leadership",
            icon: "Church",
            children: [
              {
                type: "keyValueGrid",
                columns: 2,
                items: [
                  { type: "date", label: "Membership Class", bind: "custom.membership_class_date", emptyText: "Not completed" },
                  { type: "date", label: "Member Since", bind: "custom.membership_date", emptyText: "Not a member" },
                  { type: "text", label: "Joined By", bind: "custom.joined_by", emptyText: "Not recorded" },
                  { type: "text", label: "Previous Church", bind: "custom.previous_church", emptyText: "None" },
                  { type: "badge", label: "Leadership Role", bind: "custom.leadership_role", defaultColor: "primary", emptyText: "None" },
                  {
                    type: "text",
                    label: "Term",
                    expr: "isNotEmpty(custom.leadership_term_start) ? formatDate(custom.leadership_term_start, 'monthYear') + ' to ' + coalesce(formatDate(custom.leadership_term_end, 'monthYear'), 'open') : ''",
                    emptyText: "No term set"
                  },
                  { type: "link", label: "Certificate", bind: "custom.membership_certificate_url", target: "_blank", emptyText: "Not on file" }
                ]
              }
            ]
          }
        ]
      }
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        { id: "memberSince", label: "Member Since", bind: "custom.membership_date", display: "date", before: "campus", sortable: true, defaultVisible: false },
        { id: "leadershipRole", label: "Leadership Role", bind: "custom.leadership_role", display: "badge", defaultColor: "primary", after: "memberSince", sortable: true }
      ]
    }
  }
};

const givingStatements: CustomizationManifest = {
  engine: 1,
  id: "giving-statements",
  name: "Giving Statements, Receipts & In-Kind Gifts",
  description: "Set how each donor receives statements and where to send them, mark gifts that need a single-gift receipt, and describe in-kind gifts on the donation form, batch and giving history.",
  version: "1.0.0",
  objects: {
    person: {
      fields: [
        {
          key: "statement_delivery",
          label: "Statement Delivery",
          type: "select",
          choices: [
            { value: "Email", color: "info" },
            { value: "Mail", color: "secondary" },
            { value: "Email and Mail", color: "primary" },
            { value: "Do Not Send", color: "warning" }
          ],
          permissions: { view: "GivingApi.Donations.View", edit: "GivingApi.Donations.Edit" },
          sort: 60
        },
        { key: "statement_email", label: "Statement Email", type: "email", helperText: "Only if statements go somewhere other than their main email", sort: 61 },
        { key: "statement_addressee", label: "Statement Addressee", type: "text", placeholder: "John & Jane Smith", validation: { maxLength: 100 }, sort: 62 }
      ]
    },
    donation: {
      fields: [
        { key: "in_kind_item", label: "In-Kind Item", type: "text", helperText: "For non-cash gifts: what was given. Enter its fair market value as the amount.", validation: { maxLength: 200 }, sort: 1 },
        { key: "receipt_requested", label: "Single-Gift Receipt Needed", type: "boolean", defaultValue: false, sort: 2 }
      ]
    }
  },
  screens: {
    "person.edit": {
      slots: {
        "after.contact": [
          { input: "heading", text: "Giving Statements", permissions: ["GivingApi.Donations.Edit"] },
          { bind: "custom.statement_delivery", input: "select", grid: { xs: 12, sm: 4 }, permissions: ["GivingApi.Donations.Edit"] },
          { bind: "custom.statement_email", input: "email", grid: { xs: 12, sm: 4 }, permissions: ["GivingApi.Donations.Edit"] },
          { bind: "custom.statement_addressee", input: "text", grid: { xs: 12, sm: 4 }, permissions: ["GivingApi.Donations.Edit"] }
        ]
      }
    },
    "person.giving": {
      slots: {
        "header.actions": [
          {
            type: "action",
            label: "Copy Donor Number",
            icon: "ContentCopy",
            variant: "text",
            action: "copyToClipboard",
            text: "{person.donorNumber}",
            showIf: "isNotEmpty(person.donorNumber)"
          },
          {
            type: "action",
            label: "Email Statement",
            icon: "Email",
            variant: "outlined",
            action: "openUrl",
            url: "mailto:{coalesce(custom.statement_email, person.contactInfo.email)}",
            showIf: "custom.statement_delivery != 'Do Not Send' && custom.statement_delivery != 'Mail' && isNotEmpty(coalesce(custom.statement_email, person.contactInfo.email))"
          }
        ],
        "summary.top": [
          {
            type: "alert",
            severity: "warning",
            title: "No Statements",
            text: "{person.name.display} asked not to receive giving statements.",
            showIf: "custom.statement_delivery == 'Do Not Send'"
          },
          {
            type: "card",
            title: "Statement Preferences",
            icon: "Receipt",
            children: [
              {
                type: "keyValueGrid",
                columns: 3,
                items: [
                  { type: "text", label: "Donor Number", bind: "person.donorNumber", variant: "monospace", emptyText: "Not assigned" },
                  { type: "badge", label: "Delivery", bind: "custom.statement_delivery", colorMap: { "Email": "info", "Mail": "secondary", "Email and Mail": "primary", "Do Not Send": "warning" }, emptyText: "Email (default)" },
                  { type: "email", label: "Send To", expr: "coalesce(custom.statement_email, person.contactInfo.email)", emptyText: "No email" },
                  { type: "text", label: "Addressed To", expr: "coalesce(custom.statement_addressee, person.name.display)" }
                ]
              }
            ]
          }
        ]
      }
    },
    "donation.edit": {
      slots: {
        "fields.extra": [
          { bind: "custom.in_kind_item", input: "text", grid: { xs: 12, sm: 8 } },
          { bind: "custom.receipt_requested", input: "switch", grid: { xs: 12, sm: 4 } }
        ]
      }
    }
  },
  tables: {
    "people.directory": {
      mode: "patch",
      columns: [
        {
          id: "statementDelivery",
          label: "Statements",
          bind: "custom.statement_delivery",
          display: "badge",
          colorMap: { "Do Not Send": "warning" },
          defaultColor: "default",
          after: "donorNumber",
          defaultVisible: false,
          permissions: ["GivingApi.Donations.View"]
        }
      ]
    },
    "donations.batchItems": {
      mode: "patch",
      columns: [
        { id: "inKindItem", label: "In-Kind Item", bind: "custom.in_kind_item", display: "text", after: "notes" },
        { id: "receipt", label: "Receipt", bind: "custom.receipt_requested", display: "boolean", trueLabel: "Needed", falseLabel: "", after: "amount", align: "center" }
      ]
    },
    "person.donations": {
      mode: "patch",
      columns: [
        { id: "inKindItem", label: "In-Kind Item", bind: "custom.in_kind_item", display: "text", after: "notes", defaultVisible: false },
        { id: "receipt", label: "Receipt", bind: "custom.receipt_requested", display: "boolean", trueLabel: "Needed", falseLabel: "", after: "amount", align: "center" }
      ]
    }
  }
};

const batchDeposits: CustomizationManifest = {
  engine: 1,
  id: "batch-deposits",
  name: "Batch Counting & Deposit Reconciliation",
  description: "Record the hand-counted total, both counters, the deposit date and slip number on each donation batch, flag batches whose entered total doesn't match the count, and add a counting checklist to the dashboard.",
  version: "1.0.0",
  objects: {
    donationBatch: {
      fields: [
        { key: "counted_total", label: "Counted Total", type: "currency", helperText: "Cash and checks as counted by hand", validation: { min: 0 }, sort: 1 },
        { key: "counted_by", label: "Counted By", type: "personRef", sort: 2 },
        { key: "verified_by", label: "Second Counter", type: "personRef", helperText: "A second, unrelated person who verified the count", sort: 3 },
        { key: "deposit_date", label: "Deposit Date", type: "date", sort: 4 },
        { key: "deposit_reference", label: "Deposit Slip #", type: "text", validation: { maxLength: 50 }, sort: 5 },
        { key: "ministry_group", label: "Ministry", type: "groupRef", helperText: "Optional: the group this batch was collected for, e.g. a youth fundraiser", sort: 6 },
        { key: "reconciled", label: "Reconciled", type: "boolean", defaultValue: false, sort: 7 }
      ]
    }
  },
  screens: {
    "donationBatch.overview": {
      slots: {
        "header.actions": [
          {
            type: "action",
            label: "Record Count & Deposit",
            icon: "Receipt",
            variant: "contained",
            action: "openModal",
            permissions: ["GivingApi.Donations.Edit"],
            modal: {
              title: "Count & deposit: {donationBatch.name}",
              maxWidth: "md",
              blocks: [
                {
                  type: "form",
                  submitLabel: "Save",
                  fields: [
                    { input: "infoText", text: "Entered in B1: {formatCurrency(donationBatch.totalAmount)} across {donationBatch.donationCount} donations." },
                    { bind: "custom.counted_total", input: "currency", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.counted_by", input: "personLookup", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.verified_by", input: "personLookup", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.deposit_date", input: "date", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.deposit_reference", input: "text", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.ministry_group", input: "groupLookup", grid: { xs: 12, sm: 4 } },
                    { bind: "custom.reconciled", input: "switch", grid: { xs: 12 } }
                  ]
                }
              ]
            }
          },
          {
            type: "action",
            label: "Copy Deposit Slip #",
            icon: "ContentCopy",
            variant: "text",
            action: "copyToClipboard",
            text: "{custom.deposit_reference}",
            showIf: "isNotEmpty(custom.deposit_reference)"
          }
        ],
        "summary.top": [
          {
            type: "grid",
            spacing: 2,
            children: [
              { type: "stat", label: "Entered in B1", bind: "donationBatch.totalAmount", display: "currency", icon: "AttachMoney", grid: { xs: 12, sm: 4 } },
              { type: "stat", label: "Counted by Hand", bind: "custom.counted_total", display: "currency", icon: "Receipt", color: "info", grid: { xs: 12, sm: 4 } },
              {
                type: "stat",
                label: "Difference",
                expr: "isNotEmpty(custom.counted_total) ? custom.counted_total - donationBatch.totalAmount : null",
                display: "currency",
                icon: "Sync",
                color: "warning",
                helperText: "Counted minus entered",
                grid: { xs: 12, sm: 4 }
              }
            ]
          },
          {
            type: "alert",
            severity: "error",
            title: "Count Doesn't Match",
            text: "Counted {formatCurrency(custom.counted_total)} but {formatCurrency(donationBatch.totalAmount)} is entered. Find the difference before closing this batch.",
            showIf: "isNotEmpty(custom.counted_total) && abs(custom.counted_total - donationBatch.totalAmount) >= 0.01"
          },
          {
            type: "alert",
            severity: "warning",
            title: "Use Two Counters",
            text: "The same person is recorded as both counters.",
            showIf: "isNotEmpty(custom.counted_by) && custom.counted_by == custom.verified_by"
          },
          {
            type: "alert",
            severity: "success",
            title: "Reconciled",
            text: "Deposited on {formatDate(custom.deposit_date)}{isNotEmpty(custom.deposit_reference) ? ', slip ' + custom.deposit_reference : ''}.",
            showIf: "custom.reconciled == true"
          }
        ],
        "summary.bottom": [
          {
            type: "card",
            title: "Count & Deposit",
            icon: "Receipt",
            children: [
              {
                type: "keyValueGrid",
                columns: 3,
                items: [
                  { type: "entityLink", label: "Counted By", bind: "custom.counted_by", entityType: "person", emptyText: "Not recorded" },
                  { type: "entityLink", label: "Second Counter", bind: "custom.verified_by", entityType: "person", emptyText: "Not recorded" },
                  { type: "entityLink", label: "Ministry", bind: "custom.ministry_group", entityType: "group", emptyText: "General" },
                  { type: "date", label: "Deposit Date", bind: "custom.deposit_date", emptyText: "Not deposited" },
                  { type: "text", label: "Deposit Slip #", bind: "custom.deposit_reference", variant: "monospace", copyable: true, emptyText: "Not recorded" },
                  { type: "boolean", label: "Reconciled", bind: "custom.reconciled", trueLabel: "Yes", falseLabel: "Not yet" }
                ]
              }
            ]
          }
        ]
      }
    },
    "dashboard": {
      sections: { order: ["plans", "tasks", "groups", "custom:counting-checklist"] },
      slots: {
        "sections": [
          {
            id: "counting-checklist",
            type: "card",
            title: "Offering Counting Checklist",
            icon: "Task",
            permissions: ["GivingApi.Donations.Edit"],
            children: [
              {
                type: "markdown",
                expr: "'1. Two unrelated people count every offering together.\\n2. Enter each gift into an open batch.\\n3. Record the counted total, both counters and the deposit slip # with **Record Count & Deposit**.\\n4. Close the batch once the counted and entered totals match.'"
              },
              { type: "action", label: "Open Donations", icon: "AttachMoney", variant: "text", action: "navigate", to: "/donations" }
            ]
          }
        ]
      }
    }
  },
  tables: {
    "donations.batches": {
      mode: "patch",
      columns: [
        { id: "countedTotal", label: "Counted", bind: "custom.counted_total", display: "currency", after: "totalAmount", align: "right" },
        {
          id: "difference",
          label: "Difference",
          expr: "isNotEmpty(custom.counted_total) ? custom.counted_total - row.totalAmount : null",
          display: "currency",
          after: "countedTotal",
          align: "right"
        },
        { id: "depositDate", label: "Deposited", bind: "custom.deposit_date", display: "date", after: "status", sortable: true },
        { id: "depositSlip", label: "Deposit Slip #", bind: "custom.deposit_reference", display: "text", after: "depositDate", defaultVisible: false },
        { id: "reconciled", label: "Reconciled", bind: "custom.reconciled", display: "boolean", trueLabel: "Yes", falseLabel: "", after: "depositSlip", align: "center" }
      ],
      defaultSort: { column: "batchDate", direction: "desc" }
    }
  }
};

const servicePlanProduction: CustomizationManifest = {
  engine: 1,
  id: "service-plan-production",
  name: "Service Plan Sermon & Production Notes",
  description: "Add the sermon title, series, speaker, stage setup, livestream link and production notes (lighting, video cues, announcements) to each service plan, and show sermon details in the plans list.",
  version: "1.0.0",
  objects: {
    plan: {
      fields: [
        { key: "sermon_title", label: "Sermon Title", type: "text", validation: { maxLength: 150 }, sort: 1 },
        { key: "sermon_series", label: "Series", type: "text", validation: { maxLength: 100 }, sort: 2 },
        { key: "speaker", label: "Speaker", type: "personRef", sort: 3 },
        { key: "stage_setup", label: "Stage Setup", type: "select", choices: ["Full Band", "Acoustic", "Choir", "Youth Band", "Special Service"], sort: 4 },
        { key: "livestream_url", label: "Livestream Link", type: "url", placeholder: "https://", validation: { pattern: "^https://", message: "Use an https:// link" }, sort: 5 },
        { key: "production_notes", label: "Production Notes", type: "textarea", helperText: "Lighting, stage, video cues, announcements and anything else the tech team needs", validation: { maxLength: 4000 }, sort: 6 }
      ]
    }
  },
  screens: {
    "plan.overview": {
      slots: {
        "header.badges": [
          { type: "badge", bind: "custom.stage_setup", showIf: "isNotEmpty(custom.stage_setup)", defaultColor: "secondary" },
          { type: "badge", expr: "'Livestreamed'", showIf: "isNotEmpty(custom.livestream_url)", defaultColor: "info", variant: "outlined" }
        ],
        "header.actions": [
          {
            type: "action",
            label: "Copy Sermon Info",
            icon: "ContentCopy",
            variant: "text",
            action: "copyToClipboard",
            text: "{custom.sermon_title}{isNotEmpty(custom.sermon_series) ? ' (' + custom.sermon_series + ')' : ''}",
            showIf: "isNotEmpty(custom.sermon_title)"
          },
          {
            type: "action",
            label: "Production Details",
            icon: "Edit",
            variant: "outlined",
            action: "openModal",
            permissions: ["MembershipApi.Plans.Edit"],
            modal: {
              title: "Production details: {plan.name}",
              maxWidth: "md",
              blocks: [
                {
                  type: "form",
                  submitLabel: "Save",
                  fields: [
                    { bind: "custom.sermon_title", input: "text", grid: { xs: 12, sm: 6 } },
                    { bind: "custom.sermon_series", input: "text", grid: { xs: 12, sm: 6 } },
                    { bind: "custom.speaker", input: "personLookup", grid: { xs: 12, sm: 6 } },
                    { bind: "custom.stage_setup", input: "select", grid: { xs: 12, sm: 6 } },
                    { bind: "custom.livestream_url", input: "url", grid: { xs: 12 } },
                    { bind: "custom.production_notes", input: "textarea", grid: { xs: 12 } }
                  ]
                }
              ]
            }
          }
        ],
        "overview.top": [
          {
            id: "sermon",
            type: "card",
            title: "Sermon",
            icon: "MenuBook",
            children: [
              {
                type: "stack",
                direction: "row",
                spacing: 2,
                children: [
                  { type: "inlineEdit", bind: "custom.sermon_title", input: "text", label: "Title", emptyText: "Add a sermon title" },
                  { type: "inlineEdit", bind: "custom.sermon_series", input: "text", label: "Series", emptyText: "No series" }
                ]
              },
              {
                type: "keyValueGrid",
                columns: 3,
                items: [
                  { type: "text", label: "Sermon", bind: "custom.sermon_title", variant: "bold", emptyText: "Not set" },
                  { type: "text", label: "Series", bind: "custom.sermon_series", emptyText: "None" },
                  { type: "entityLink", label: "Speaker", bind: "custom.speaker", entityType: "person", emptyText: "Not assigned" },
                  { type: "badge", label: "Stage Setup", bind: "custom.stage_setup", defaultColor: "secondary", emptyText: "Not set" },
                  { type: "link", label: "Livestream", bind: "custom.livestream_url", target: "_blank", emptyText: "Not streamed" }
                ]
              }
            ]
          }
        ],
        "overview.bottom": [
          {
            id: "production-notes",
            type: "card",
            title: "Production Notes",
            icon: "Notes",
            children: [{ type: "markdown", bind: "custom.production_notes", emptyText: "No production notes yet. Use Production Details to add them." }]
          }
        ]
      }
    }
  },
  tables: {
    "plans.list": {
      mode: "patch",
      columns: [
        { id: "sermonTitle", label: "Sermon", bind: "custom.sermon_title", display: "text", after: "serviceDate" },
        { id: "sermonSeries", label: "Series", bind: "custom.sermon_series", display: "badge", defaultColor: "default", after: "sermonTitle", sortable: true },
        { id: "stageSetup", label: "Stage Setup", bind: "custom.stage_setup", display: "badge", defaultColor: "secondary", after: "sermonSeries", defaultVisible: false }
      ],
      defaultSort: { column: "serviceDate", direction: "desc" }
    }
  }
};

const taskEventTracking: CustomizationManifest = {
  engine: 1,
  id: "task-event-tracking",
  name: "Task Priority & Event Setup Tracking",
  description: "Give tasks a priority and category and let assignees acknowledge them, and record setup needs, expected attendance, a setup lead, facility terms and a post-event room condition rating on calendar events.",
  version: "1.0.0",
  objects: {
    task: {
      fields: [
        {
          key: "task_priority",
          label: "Priority",
          type: "select",
          choices: [
            { value: "Urgent", color: "error" },
            { value: "High", color: "warning" },
            { value: "Normal", color: "info" },
            { value: "Low", color: "default" }
          ],
          defaultValue: "Normal",
          sort: 1
        },
        {
          key: "task_category",
          label: "Category",
          type: "select",
          choices: ["Follow-Up", "Pastoral Visit", "Facilities", "Event Setup", "Communications", "Admin"],
          sort: 2
        },
        { key: "task_acknowledged", label: "Acknowledged", type: "boolean", helperText: "The assignee has seen the task and is working on it", defaultValue: false, sort: 3 },
        { key: "task_reference_url", label: "Reference Link", type: "url", helperText: "A document, form or photo the assignee needs", validation: { pattern: "^https://", message: "Use an https:// link" }, sort: 4 },
        { key: "estimated_hours", label: "Estimated Hours", type: "decimal", validation: { min: 0, max: 200 }, sort: 5 }
      ]
    },
    event: {
      fields: [
        {
          key: "setup_needs",
          label: "Setup Needs",
          type: "multiSelect",
          choices: [
            "Tables", "Chairs", "Projector", "Sound System", "Microphones", "Stage", "Childcare", "Coffee / Food", "Decorations"
          ],
          sort: 1
        },
        { key: "expected_attendance", label: "Expected Attendance", type: "number", validation: { min: 0 }, sort: 2 },
        { key: "setup_lead", label: "Setup Lead", type: "personRef", sort: 3 },
        { key: "facility_terms_agreed", label: "Facility Terms Agreed", type: "boolean", helperText: "The requester agreed to leave rooms clean and return equipment", defaultValue: false, sort: 4 },
        { key: "room_condition", label: "Room Condition After Event", type: "rating", validation: { min: 1, max: 5 }, sort: 5 },
        { key: "room_condition_notes", label: "Cleanup & Damage Notes", type: "textarea", validation: { maxLength: 1000 }, sort: 6 }
      ]
    }
  },
  screens: {
    "task.edit": {
      slots: {
        "fields.extra": [
          { bind: "custom.task_priority", input: "select", grid: { xs: 12, sm: 4 } },
          { bind: "custom.task_category", input: "select", grid: { xs: 12, sm: 4 } },
          { bind: "custom.estimated_hours", input: "number", step: 0.5, grid: { xs: 12, sm: 4 } },
          { bind: "custom.task_reference_url", input: "url", grid: { xs: 12 } }
        ]
      }
    },
    "task.overview": {
      slots: {
        "header.badges": [
          {
            type: "badge",
            bind: "custom.task_priority",
            showIf: "isNotEmpty(custom.task_priority) && custom.task_priority != 'Normal'",
            colorMap: { "Urgent": "error", "High": "warning", "Low": "default" }
          },
          { type: "badge", expr: "'Acknowledged'", showIf: "custom.task_acknowledged == true && task.status == 'Open'", defaultColor: "success", variant: "outlined" }
        ],
        "header.actions": [
          {
            type: "action",
            label: "Open Person",
            icon: "Person",
            variant: "text",
            action: "navigate",
            to: "/people/{task.associatedWithId}",
            showIf: "task.associatedWithType == 'person' && isNotEmpty(task.associatedWithId)"
          }
        ],
        "details.extra": [
          { type: "inlineEdit", bind: "custom.task_acknowledged", input: "switch", display: "boolean", label: "Acknowledged" },
          {
            type: "keyValueGrid",
            columns: 2,
            items: [
              { type: "badge", label: "Priority", bind: "custom.task_priority", colorMap: { "Urgent": "error", "High": "warning", "Normal": "info" }, emptyText: "Normal" },
              { type: "text", label: "Category", bind: "custom.task_category", emptyText: "None" },
              { type: "number", label: "Estimated Hours", bind: "custom.estimated_hours", emptyText: "Not estimated" },
              { type: "link", label: "Reference", bind: "custom.task_reference_url", target: "_blank", emptyText: "None" }
            ]
          }
        ],
        "overview.bottom": [
          {
            type: "alert",
            severity: "error",
            title: "Urgent Task Overdue",
            text: "This urgent task was due on {formatDate(task.dueDate)}.",
            showIf: "custom.task_priority == 'Urgent' && task.status == 'Open' && daysUntil(task.dueDate) < 0"
          }
        ]
      }
    },
    "event.overview": {
      slots: {
        "header.actions": [
          {
            type: "action",
            label: "Setup & Room Check",
            icon: "Assignment",
            variant: "outlined",
            action: "openModal",
            permissions: ["ContentApi.Content.Edit"],
            modal: {
              title: "Setup & room check: {event.title}",
              maxWidth: "md",
              blocks: [
                {
                  type: "form",
                  submitLabel: "Save",
                  fields: [
                    { input: "heading", text: "Before the event" },
                    { bind: "custom.setup_needs", input: "multiSelect", grid: { xs: 12 } },
                    { bind: "custom.expected_attendance", input: "number", min: 0, grid: { xs: 12, sm: 6 } },
                    { bind: "custom.setup_lead", input: "personLookup", grid: { xs: 12, sm: 6 } },
                    { bind: "custom.facility_terms_agreed", input: "consentCheckbox", grid: { xs: 12 } },
                    { input: "heading", text: "After the event" },
                    { bind: "custom.room_condition", input: "rating", max: 5, grid: { xs: 12 } },
                    { bind: "custom.room_condition_notes", input: "textarea", grid: { xs: 12 } }
                  ]
                }
              ]
            }
          }
        ],
        "details.extra": [
          {
            type: "keyValueGrid",
            columns: 2,
            items: [
              { type: "tagList", label: "Setup Needs", bind: "custom.setup_needs", emptyText: "None" },
              { type: "number", label: "Expected Attendance", bind: "custom.expected_attendance", emptyText: "Unknown" },
              { type: "entityLink", label: "Setup Lead", bind: "custom.setup_lead", entityType: "person", emptyText: "Not assigned" },
              { type: "boolean", label: "Facility Terms", bind: "custom.facility_terms_agreed", trueLabel: "Agreed", falseLabel: "Not agreed" },
              { type: "rating", label: "Room Condition", bind: "custom.room_condition", max: 5, emptyText: "Not checked" }
            ]
          }
        ],
        "overview.bottom": [
          {
            type: "alert",
            severity: "info",
            text: "The requester hasn't agreed to the facility terms yet.",
            showIf: "custom.facility_terms_agreed != true && daysUntil(event.start) >= 0"
          },
          {
            type: "alert",
            severity: "warning",
            title: "Room Left in Poor Condition",
            text: "Rated {custom.room_condition} of 5. {custom.room_condition_notes}",
            showIf: "isNotEmpty(custom.room_condition) && custom.room_condition <= 2"
          }
        ]
      }
    },
    "registrations.overview": {
      slots: {
        "summary.top": [
          {
            type: "stat",
            label: "Expected Attendance",
            bind: "custom.expected_attendance",
            display: "number",
            icon: "People",
            helperText: "From the event's setup details",
            showIf: "isNotEmpty(custom.expected_attendance)"
          }
        ]
      }
    }
  },
  tables: {
    "tasks.list": {
      mode: "patch",
      columns: [
        {
          id: "priority",
          label: "Priority",
          bind: "custom.task_priority",
          display: "badge",
          colorMap: { "Urgent": "error", "High": "warning", "Normal": "info" },
          after: "title",
          sortable: true
        },
        { id: "category", label: "Category", bind: "custom.task_category", display: "badge", defaultColor: "default", after: "priority", defaultVisible: false },
        { id: "acknowledged", label: "Acknowledged", bind: "custom.task_acknowledged", display: "boolean", trueLabel: "Yes", falseLabel: "", after: "assignedTo", align: "center" }
      ]
    }
  }
};

export const STARTER_PACKS: readonly CustomizationManifest[] = [
  backgroundChecks,
  accountingGlCodes,
  smallGroupDetails,
  pastoralCare,
  kidsMedical,
  guestFollowUp,
  volunteerOnboarding,
  membershipLeadership,
  givingStatements,
  batchDeposits,
  servicePlanProduction,
  taskEventTracking
];

/** A deep copy of one starter pack, ready to edit and publish. */
export function getStarterPack(id: string): CustomizationManifest | undefined {
  const pack = STARTER_PACKS.find(p => p.id === id);
  return pack ? JSON.parse(JSON.stringify(pack)) : undefined;
}
