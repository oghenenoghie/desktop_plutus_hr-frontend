// Mirrors app/schemas/* and app/models/* in the plutus-hr-system (FastAPI) backend.
// Money fields are minor units (kobo); dates are ISO date strings; datetimes are ISO strings.

export type Role =
  | "admin"
  | "payroll_manager"
  | "accountant"
  | "hr_manager"
  | "manager"
  | "department_manager"
  | "auditor"
  | "employee";

export type PayFrequency = "monthly" | "weekly" | "biweekly";
export type EmploymentType =
  | "permanent"
  | "fixed_term"
  | "part_time"
  | "intern"
  | "consultant";
export type LifecycleState = "active" | "suspended" | "terminated";
export type LifecycleStage =
  | "onboarding"
  | "active"
  | "suspended"
  | "terminated";
// draft -> validated -> locked (posted: payslips written, payroll in the
// ledger, payslips emailed), or reversed afterwards. Paid is disbursed_at,
// not a status.
export type PayRunStatus = "draft" | "validated" | "locked" | "reversed";
export type LeaveType =
  | "annual"
  | "sick"
  | "maternity"
  | "paternity"
  | "unpaid";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export type ExpenseStatus = "pending" | "approved" | "rejected" | "reimbursed";
export type LoanStatus = "pending" | "active" | "paid_off" | "cancelled" | "rejected";
export type OvertimeStatus = "pending" | "approved" | "rejected" | "paid";
export type BenefitFrequency = "one_time" | "monthly" | "annual";
export type LiabilityScheme =
  | "paye"
  | "pension"
  | "nhf"
  | "nsitf"
  | "itf"
  | "wht"
  // An obligation from a country's own rule set on the country rule engine
  // (every country but Nigeria): named by line_code, not by a Nigerian scheme.
  | "country";
export type LiabilityStatus = "pending" | "filed" | "remitted";

// --- auth ---

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface MeResponse {
  account_id: string;
  org_id: string;
  role: Role;
  org_name: string;
  mfa_enabled: boolean;
  // The organisation's country and the currency every amount is in, and
  // whether payroll and statutory tax can run there yet.
  country_code: string;
  country_name: string;
  currency: string;
  payroll_available: boolean;
  // Who is signed in: the account's email and the name on the employee
  // record linked to it. Absent from an API older than these fields, and
  // display_name is null for an account with no employee record.
  email?: string | null;
  display_name?: string | null;
}

// --- employees ---

export interface Employee {
  id: string;
  org_id: string;
  account_id: string | null;
  employee_number: string;
  login_code: string | null;
  full_name: string;
  state_of_residence: string;
  state_of_origin: string | null;
  employment_type: EmploymentType;
  lifecycle_state: LifecycleState;
  lifecycle_stage: LifecycleStage;
  date_of_joining: string;
  contract_end_date: string | null;
  job_title: string | null;
  // Freshly minted signed URLs, not raw stored values — expire after a
  // few minutes, so always re-fetch the employee rather than caching
  // these across a long-lived session.
  photo_url: string | null;
  photo_thumbnail_url: string | null;
  manager_id: string | null;
  department_id: string | null;
  branch_id: string | null;
  job_grade_id: string | null;
  shift_id: string | null;
  tin: string | null;
  // Personal, contact and pension-scheme details: null unless the viewer
  // keeps employee records (admin, payroll, accountant, HR) or is this
  // employee. Optional for older servers, which never sent them.
  pfa_name?: string | null;
  rsa_pin?: string | null;
  nhf_number?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  nationality?: string | null;
  marital_status?: string | null;
  email?: string | null;
  phone?: string | null;
  residential_address?: string | null;
  next_of_kin_name?: string | null;
  next_of_kin_phone?: string | null;
  // null when salary_masked is true and the viewer is a manager (not the
  // employee themselves, and not admin/payroll_manager) — never null for
  // any other viewer.
  basic_minor: number | null;
  housing_minor: number | null;
  transport_minor: number | null;
  other_earnings_minor: number | null;
  annual_rent_paid_minor: number | null;
  // Above the statutory minimum only; null means the rule set's rate.
  pension_employee_rate_ppm?: number | null;
  pension_employer_rate_ppm?: number | null;
  // Tax inputs some countries' rules need (not Nigeria's): family shares
  // counted in halves, and expatriate status. null when not recorded, and
  // when masked like the pay figures above. Optional for older servers.
  tax_half_shares?: number | null;
  is_expatriate?: boolean | null;
  pay_frequency: PayFrequency;
  annual_leave_entitlement_days: number;
  salary_masked: boolean;
  created_at: string;
}

export interface EmployeeCreateBody {
  employee_number: string;
  full_name: string;
  state_of_residence: string;
  state_of_origin?: string;
  employment_type: EmploymentType;
  date_of_joining: string;
  contract_end_date?: string;
  basic_minor: number;
  housing_minor: number;
  transport_minor: number;
  other_earnings_minor?: number;
  annual_rent_paid_minor?: number;
  pension_employee_rate_ppm?: number | null;
  pension_employer_rate_ppm?: number | null;
  tax_half_shares?: number | null;
  is_expatriate?: boolean | null;
  pay_frequency?: PayFrequency;
  annual_leave_entitlement_days?: number;
  date_of_birth?: string;
  gender?: string;
  nationality?: string;
  marital_status?: string;
  email?: string;
  phone?: string;
  residential_address?: string;
  next_of_kin_name?: string;
  next_of_kin_phone?: string;
  tin?: string;
  pfa_name?: string;
  rsa_pin?: string;
  nhf_number?: string;
  job_title?: string;
  manager_id?: string;
  department_id?: string;
  branch_id?: string;
  job_grade_id?: string;
  shift_id?: string;
}

export interface CreateEmployeeLoginBody {
  email: string;
  password: string;
}

export interface CreateEmployeeLoginOut {
  account_id: string;
  email: string;
  login_code: string | null;
  role: Role;
}

// PATCH /employees/{id} — mirrors app.schemas.employees.EmployeeUpdate. Every
// field optional and independently settable: anything recorded when the
// employee was created can be completed or corrected later. Required fields
// (number, name, pay, ...) can be changed but not set to null; an optional
// one is cleared with null.
export interface EmployeeUpdateBody {
  employee_number?: string;
  full_name?: string;
  employment_type?: EmploymentType;
  date_of_joining?: string;
  date_of_birth?: string | null;
  gender?: string | null;
  nationality?: string | null;
  marital_status?: string | null;
  email?: string | null;
  phone?: string | null;
  residential_address?: string | null;
  next_of_kin_name?: string | null;
  next_of_kin_phone?: string | null;
  state_of_residence?: string;
  state_of_origin?: string | null;
  job_title?: string | null;
  contract_end_date?: string | null;
  manager_id?: string | null;
  department_id?: string | null;
  branch_id?: string | null;
  job_grade_id?: string | null;
  shift_id?: string | null;
  tin?: string | null;
  pfa_name?: string | null;
  rsa_pin?: string | null;
  nhf_number?: string | null;
  basic_minor?: number;
  housing_minor?: number;
  transport_minor?: number;
  other_earnings_minor?: number;
  annual_rent_paid_minor?: number;
  pension_employee_rate_ppm?: number | null;
  pension_employer_rate_ppm?: number | null;
  tax_half_shares?: number | null;
  is_expatriate?: boolean | null;
  pay_frequency?: PayFrequency;
  annual_leave_entitlement_days?: number;
  salary_masked?: boolean;
}

// POST /employees/bulk-import — csv_content is the raw CSV text, header row
// included, with column names matching EmployeeCreateBody's own field names.
export interface EmployeeBulkImportRequest {
  csv_content: string;
}

export interface EmployeeBulkImportRowError {
  row: number;
  employee_number: string | null;
  error: string;
}

export interface EmployeeBulkImportResult {
  created: Employee[];
  row_errors: EmployeeBulkImportRowError[];
}

export interface BankAccount {
  id: string;
  employee_id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  verified: boolean;
  created_at: string;
}

export interface BankAccountInput {
  bank_name: string;
  account_number: string;
  account_name: string;
}

// --- departments ---

export interface Department {
  id: string;
  org_id: string;
  name: string;
  manager_id: string | null;
  created_at: string;
}

export interface DepartmentCreateBody {
  name: string;
  manager_id?: string | null;
}

export interface DepartmentUpdateBody {
  name?: string;
  manager_id?: string | null;
}

// --- branches ---

export interface Branch {
  id: string;
  org_id: string;
  name: string;
  state: string | null;
  address: string | null;
  manager_id: string | null;
  created_at: string;
}

export interface BranchCreateBody {
  name: string;
  state?: string | null;
  address?: string | null;
  manager_id?: string | null;
}

export interface BranchUpdateBody {
  name?: string;
  state?: string | null;
  address?: string | null;
  manager_id?: string | null;
}

// --- public holidays ---
// Org-scoped calendar excluded (alongside weekends) from working-days
// proration. Only long-standing fixed-date Nigerian holidays are ever
// seed-able server-side; movable Islamic/Easter-based ones must be added
// here by an admin for the years they need — never invented client-side.

export interface PublicHoliday {
  id: string;
  org_id: string;
  holiday_date: string;
  name: string;
  created_at: string;
}

export interface PublicHolidayCreateBody {
  holiday_date: string;
  name: string;
}

// --- job grades ---

export interface JobGrade {
  id: string;
  org_id: string;
  name: string;
  level: number | null;
  min_salary_minor: number | null;
  max_salary_minor: number | null;
  created_at: string;
}

export interface JobGradeCreateBody {
  name: string;
  level?: number | null;
  min_salary_minor?: number | null;
  max_salary_minor?: number | null;
}

export interface JobGradeUpdateBody {
  name?: string;
  level?: number | null;
  min_salary_minor?: number | null;
  max_salary_minor?: number | null;
}

// --- shifts ---
// start_time/end_time are "HH:MM:SS" wall-clock strings, no date component.

export interface Shift {
  id: string;
  org_id: string;
  name: string;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface ShiftCreateBody {
  name: string;
  start_time: string;
  end_time: string;
}

export interface ShiftUpdateBody {
  name?: string;
  start_time?: string;
  end_time?: string;
}

// --- recruitment ---

export type JobPostingStatus = "open" | "closed";
export type CandidateStatus =
  | "applied"
  | "interviewing"
  | "offered"
  | "hired"
  | "rejected";

export interface JobPosting {
  id: string;
  org_id: string;
  department_id: string | null;
  title: string;
  description: string | null;
  status: JobPostingStatus;
  opened_date: string;
  closed_date: string | null;
  created_at: string;
}

export interface JobPostingCreateBody {
  title: string;
  department_id?: string | null;
  description?: string | null;
  opened_date: string;
}

export interface JobPostingUpdateBody {
  title?: string;
  department_id?: string | null;
  description?: string | null;
  status?: JobPostingStatus;
  closed_date?: string | null;
}

export interface Candidate {
  id: string;
  org_id: string;
  job_posting_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  status: CandidateStatus;
  applied_date: string;
  created_at: string;
}

export interface CandidateCreateBody {
  full_name: string;
  email?: string | null;
  phone?: string | null;
  applied_date: string;
}

export interface CandidateUpdateBody {
  full_name?: string;
  email?: string | null;
  phone?: string | null;
  status?: CandidateStatus;
}

// --- performance reviews ---

export type PerformanceReviewStatus = "draft" | "submitted" | "acknowledged";

export interface PerformanceReview {
  id: string;
  org_id: string;
  employee_id: string;
  reviewer_id: string | null;
  period_start: string;
  period_end: string;
  status: PerformanceReviewStatus;
  rating: number | null;
  goals: string | null;
  manager_comments: string | null;
  employee_comments: string | null;
  submitted_date: string | null;
  acknowledged_date: string | null;
  created_at: string;
}

export interface PerformanceReviewCreateBody {
  employee_id: string;
  reviewer_id?: string | null;
  period_start: string;
  period_end: string;
  goals?: string | null;
}

export interface PerformanceReviewSubmitBody {
  rating?: number | null;
  manager_comments?: string | null;
}

export interface PerformanceReviewAcknowledgeBody {
  employee_comments?: string | null;
}

// --- learning & development ---

export type TrainingEnrollmentStatus =
  | "enrolled"
  | "in_progress"
  | "completed"
  | "failed";

export interface TrainingCourse {
  id: string;
  org_id: string;
  title: string;
  description: string | null;
  provider: string | null;
  duration_hours: number | null;
  created_at: string;
}

export interface TrainingCourseCreateBody {
  title: string;
  description?: string | null;
  provider?: string | null;
  duration_hours?: number | null;
}

export interface TrainingCourseUpdateBody {
  title?: string;
  description?: string | null;
  provider?: string | null;
  duration_hours?: number | null;
}

export interface TrainingEnrollment {
  id: string;
  org_id: string;
  course_id: string;
  employee_id: string;
  status: TrainingEnrollmentStatus;
  enrolled_date: string;
  completed_date: string | null;
  score: number | null;
  created_at: string;
}

export interface TrainingEnrollmentCreateBody {
  employee_id: string;
  enrolled_date: string;
}

export interface TrainingEnrollmentUpdateBody {
  status?: TrainingEnrollmentStatus;
  completed_date?: string | null;
  score?: number | null;
}

// --- employee relations ---

export type DisciplinaryCaseCategory =
  | "misconduct"
  | "attendance"
  | "policy_violation"
  | "harassment"
  | "other";
export type DisciplinaryCaseStatus =
  | "open"
  | "under_review"
  | "resolved"
  | "dismissed";
export type DisciplinaryCaseAction =
  | "none"
  | "verbal_warning"
  | "written_warning"
  | "suspension"
  | "termination";

export interface DisciplinaryCase {
  id: string;
  org_id: string;
  employee_id: string;
  reported_by_id: string | null;
  category: DisciplinaryCaseCategory;
  description: string;
  status: DisciplinaryCaseStatus;
  incident_date: string;
  action_taken: DisciplinaryCaseAction | null;
  resolution_notes: string | null;
  resolution_date: string | null;
  created_at: string;
}

export interface DisciplinaryCaseCreateBody {
  employee_id: string;
  reported_by_id?: string | null;
  category: DisciplinaryCaseCategory;
  description: string;
  incident_date: string;
}

export interface DisciplinaryCaseUpdateBody {
  category?: DisciplinaryCaseCategory;
  description?: string;
  status?: DisciplinaryCaseStatus;
}

export interface DisciplinaryCaseResolveBody {
  action_taken: DisciplinaryCaseAction;
  resolution_notes?: string | null;
}

// --- notifications ---

export interface Notification {
  id: string;
  org_id: string;
  account_id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export type NotificationAudience = "everyone" | "hr_admin";

export interface NotificationBroadcastBody {
  title: string;
  body?: string | null;
  link?: string | null;
  audience?: NotificationAudience;
}

export interface NotificationUnreadCount {
  unread_count: number;
}

// --- union dues ---

export type UnionMembershipStatus = "active" | "suspended" | "terminated";

export interface UnionMembership {
  id: string;
  org_id: string;
  employee_id: string;
  union_name: string;
  membership_number: string | null;
  monthly_dues_minor: number;
  status: UnionMembershipStatus;
  joined_date: string;
  terminated_date: string | null;
  created_at: string;
}

export interface UnionMembershipCreateBody {
  union_name: string;
  monthly_dues_minor: number;
  joined_date: string;
  membership_number?: string | null;
}

export interface UnionMembershipUpdateBody {
  union_name?: string;
  membership_number?: string | null;
  monthly_dues_minor?: number;
  status?: UnionMembershipStatus;
}

export interface UnionMembershipTerminateBody {
  terminated_date: string;
}

// --- api keys ---

export interface ApiKey {
  id: string;
  org_id: string;
  name: string;
  key_prefix: string;
  revoked_at: string | null;
  created_at: string;
}

export interface ApiKeyCreated extends ApiKey {
  key: string;
}

export interface ApiKeyCreateBody {
  name: string;
}

// --- policies ---

export interface Policy {
  id: string;
  org_id: string;
  title: string;
  category: string | null;
  body: string;
  effective_date: string | null;
  created_at: string;
}

export interface PolicyCreateBody {
  title: string;
  body: string;
  category?: string | null;
  effective_date?: string | null;
}

export interface PolicyUpdateBody {
  title?: string;
  body?: string;
  category?: string | null;
  effective_date?: string | null;
}

// --- payroll ---

export type PayRunType = "regular" | "bonus" | "thirteenth_month" | "arrears" | "off_cycle";

export interface PayRunCreateBody {
  period_start: string;
  period_end: string;
  frequency: PayFrequency;
  employee_ids?: string[];
  run_type?: PayRunType;
  // Per-employee one-off taxable amount for this run only (bonus,
  // 13th-month, arrears) — any employee not listed gets 0.
  extra_earnings_by_employee?: Record<string, number>;
}

export interface PayRun {
  id: string;
  org_id: string;
  period_start: string;
  period_end: string;
  frequency: PayFrequency;
  status: PayRunStatus;
  run_type: PayRunType;
  rule_version_id: string | null;
  employee_count: number;
  gross_minor: number;
  net_minor: number;
  employee_ids: string[];
  created_at: string;
  validated_at: string | null;
  // When the run was posted to the books.
  locked_at: string | null;
  locked_by: string | null;
  disbursed_at: string | null;
  disbursed_by: string | null;
  reversed_at: string | null;
}

export interface PayRunVarianceFlag {
  id: string;
  pay_run_id: string;
  employee_id: string;
  flag_type: "gross_swing" | "employee_missing";
  detail: Record<string, unknown>;
  acknowledged: boolean;
  acknowledged_at: string | null;
  created_at: string;
}

export interface Payslip {
  id: string;
  pay_run_id: string;
  employee_id: string;
  period_start: string;
  period_end: string;
  gross_minor: number;
  pensionable_pay_minor: number;
  pension_employee_minor: number;
  pension_employer_minor: number;
  nhf_minor: number;
  paye_minor: number;
  net_minor: number;
  cumulative_chargeable_income_minor: number;
  rule_version_id: string;
  derivation: Record<string, unknown>;
  // A payslip from the country rule engine (every country but Nigeria)
  // carries its statutory lines here; a Nigerian payslip has none, its
  // figures being the pension, NHF and PAYE fields above.
  statutory_lines?: PayslipStatutoryLine[];
  created_at: string;
}

// How a Nigerian payslip's PAYE was reached (derivation.paye_working):
// cumulative-annual PAYE on the year's chargeable income so far, band by
// band, less what earlier periods withheld. Absent on older payslips.
export interface PayeBandSlice {
  from_minor: number;
  to_minor: number | null;
  rate_ppm: number;
  taxed_minor: number;
  tax_minor: number;
}

export interface PayeWorking {
  method: "cumulative_annual";
  chargeable_income_to_date_minor: number;
  bands: PayeBandSlice[];
  tax_due_to_date_minor: number;
  withheld_before_minor: number;
  this_period_minor: number;
  first_band_ceiling_minor: number | null;
  first_band_rate_ppm: number | null;
}

// GET /pay-runs/{id}/readiness: who can't be paid yet (blocker: validation
// refuses the run) and whose payslip or payment won't reach them (warning).
export type PayRunReadinessCode =
  | "missing_tin"
  | "missing_email"
  | "missing_bank_account"
  | "unverified_bank_account";

export interface PayRunReadinessIssue {
  employee_id: string;
  employee_number: string;
  full_name: string;
  code: PayRunReadinessCode;
  severity: "blocker" | "warning";
  message: string;
}

// GET /pay-runs/{id}/statutory-charges: each scheme split into what comes
// out of employees' pay and what the employer pays on top.
export interface StatutoryCharge {
  scheme: string;
  name: string;
  state: string | null;
  employee_minor: number;
  employer_minor: number;
  total_minor: number;
  base_minor: number | null;
  authority: string | null;
  due_date: string | null;
}

export interface PayRunStatutoryCharges {
  basis: "preview" | "posted";
  charges: StatutoryCharge[];
  employee_deductions_minor: number;
  employer_costs_minor: number;
  note: string | null;
}

export type StatutoryLineKind = "employee_contribution" | "employer_contribution" | "income_tax";

export interface PayslipStatutoryLine {
  code: string;
  name: string;
  kind: StatutoryLineKind;
  authority: string;
  base_minor: number;
  rate_ppm: number | null;
  amount_minor: number;
  due_date: string;
  rule_set_id: string;
  source: string;
}

export interface Disbursement {
  csv_content: string;
  total_minor: number;
  skipped_employee_numbers: string[];
}

export type DisbursementStatus = "settled" | "failed";

export interface DisbursementStatusLine {
  payslip_id: string;
  employee_id: string;
  employee_number: string;
  employee_name: string;
  net_minor: number;
  status: DisbursementStatus | null;
  attempt_count: number;
  latest_reference: string | null;
  latest_note: string | null;
  last_recorded_at: string | null;
}

export interface PayRunDisbursementReconciliation {
  pay_run_id: string;
  employee_count: number;
  expected_total_minor: number;
  settled_total_minor: number;
  failed_total_minor: number;
  pending_total_minor: number;
  outstanding_total_minor: number;
  settled_count: number;
  failed_count: number;
  pending_count: number;
  reconciliation_status: "settled" | "exceptions" | "pending";
  exceptions: DisbursementStatusLine[];
}

export type PayslipDeliveryStatus = "sent" | "failed";

export interface PayslipDelivery {
  id: string;
  payslip_id: string;
  status: PayslipDeliveryStatus;
  recipient_email: string;
  provider_message_id: string | null;
  error: string | null;
  created_at: string;
}

// --- dashboard ---

export interface OrgSummary {
  active_employee_count: number;
  last_completed_pay_run: PayRun | null;
  outstanding_liability_minor: number;
  pending_leave_request_count: number;
  pending_expense_count: number;
  expiring_contract_count: number;
  cash_balance_minor: number;
  accounts_payable_minor: number;
  accounts_receivable_minor: number;
}

// --- leave ---

export interface LeaveRequest {
  id: string;
  employee_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  status: LeaveStatus;
  reason: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface LeaveBalance {
  entitlement_days: number;
  taken_days: number;
  remaining_days: number;
}

// --- expenses ---

export interface ExpenseCreateBody {
  // One of the organisation's expense categories (GET /expenses/categories).
  accounting_category_id?: string | null;
  // Free text: only for an organisation with no expense categories (the
  // server refuses text that names none once it has some).
  category?: string;
  description: string;
  amount_minor: number;
  expense_date: string;
  receipt_url?: string | null;
  payment_method?: "reimbursement" | "direct_payment";
}

export interface Expense {
  id: string;
  employee_id: string;
  // The category's name when the claim was filed.
  category: string;
  // null for a claim filed without a category (absent from an older server).
  accounting_category_id?: string | null;
  description: string;
  amount_minor: number;
  expense_date: string;
  status: ExpenseStatus;
  created_at: string;
  decided_at: string | null;
  reimbursed_at: string | null;
}

// An active expenditure category a claim can be filed under.
export interface ExpenseCategoryOption {
  id: string;
  code: string;
  name: string;
}

// A cap on a single claim's amount. Linked to a category, or (from before
// categories, or in an organisation with none) keyed on its text alone.
export interface ExpensePolicyLimit {
  id: string;
  category: string;
  accounting_category_id?: string | null;
  max_amount_minor: number;
  created_at: string;
}

export interface DirectExpenditureCreateBody {
  expense_account_id: string;
  accounting_category_id?: string | null;
  department_id?: string | null;
  payment_method: "cash" | "bank";
  bank_account_id?: string | null;
  category: string;
  description: string;
  payee?: string | null;
  reference?: string | null;
  amount_minor: number;
  expenditure_date: string;
}

// Income received without an invoice (interest, a refund, a scrap sale),
// posted at once: Dr the cash or bank account with total_minor, Cr the
// income category's revenue account with amount_minor and output VAT with
// vat_minor (as entered; no rate is applied).
export interface DirectReceiptCreateBody {
  income_category_id: string;
  payment_method: "cash" | "bank";
  bank_account_id?: string | null;
  description: string;
  payer?: string | null;
  reference?: string | null;
  amount_minor: number;
  vat_minor?: number;
  receipt_date: string;
}

export interface DirectReceipt {
  id: string;
  income_category_id: string;
  // The category's name when the receipt was recorded.
  category: string;
  revenue_account_id: string;
  revenue_account_code: string;
  bank_account_id: string | null;
  payment_account_code: string;
  payment_method: "cash" | "bank";
  description: string;
  payer: string | null;
  reference: string | null;
  amount_minor: number;
  vat_minor: number;
  total_minor: number;
  receipt_date: string;
  journal_entry_id: string;
  status: "posted" | "cancelled";
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  reversal_journal_entry_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface DirectExpenditure {
  id: string;
  status: "pending_approval" | "approved" | "rejected";
  department_id?: string | null;
  accounting_category_id?: string | null;
  expense_account_id: string;
  bank_account_id: string | null;
  expense_account_code: string;
  payment_account_code: string;
  payment_method: "cash" | "bank";
  category: string;
  description: string;
  payee: string | null;
  reference: string | null;
  amount_minor: number;
  expenditure_date: string;
  created_by: string | null;
  created_at: string;
}

// --- loans ---

export interface LoanCreateBody {
  principal_minor: number;
  num_installments: number;
  start_date: string;
  interest_rate_bps?: number;
}

export interface Loan {
  id: string;
  employee_id: string;
  principal_minor: number;
  interest_rate_bps?: number;
  total_repayable_minor?: number;
  num_installments: number;
  installment_minor: number;
  start_date: string;
  status: LoanStatus;
  outstanding_minor: number;
  created_at: string;
}

// --- overtime ---

export interface Overtime {
  id: string;
  employee_id: string;
  work_date: string;
  hours: string;
  rate_multiplier: string;
  amount_minor: number;
  status: OvertimeStatus;
  pay_run_id: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface OvertimeCreateBody {
  work_date: string;
  hours: number;
  rate_multiplier: number;
  amount_minor: number;
}

// --- benefits ---

export type BenefitApplicationStatus = "pending" | "approved" | "rejected";

export interface BenefitPlan {
  id: string;
  name: string;
  frequency: BenefitFrequency;
  description: string | null;
  default_employee_cost_minor: number | null;
  employer_cost_minor: number | null;
  created_at: string;
}

export interface BenefitApplicationCreateBody {
  plan_id: string;
  requested_effective_date: string;
  note?: string | null;
}

export interface BenefitApplication {
  id: string;
  employee_id: string;
  plan_id: string;
  requested_effective_date: string;
  note: string | null;
  status: BenefitApplicationStatus;
  decision_note: string | null;
  benefit_id: string | null;
  reviewed_by_account_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BenefitCreateBody {
  name: string;
  frequency: BenefitFrequency;
  effective_date: string;
  description?: string | null;
  value_minor?: number | null;
  end_date?: string | null;
}

export interface Benefit {
  id: string;
  employee_id: string;
  name: string;
  description: string | null;
  value_minor: number | null;
  frequency: BenefitFrequency;
  effective_date: string;
  end_date: string | null;
  created_at: string;
}

// --- contractors ---

export interface Contractor {
  id: string;
  org_id: string;
  name: string;
  tin: string | null;
  bank_name: string | null;
  account_number: string | null;
  account_name: string | null;
  email: string | null;
  phone: string | null;
  engagement_start_date: string | null;
  engagement_end_date: string | null;
  created_at: string;
}

export interface ContractorCreateBody {
  name: string;
  tin?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  account_name?: string | null;
  email?: string | null;
  phone?: string | null;
  engagement_start_date?: string | null;
  engagement_end_date?: string | null;
}

// --- contractor invoices ---
// draft -> submitted -> paid; paying one records the actual withholding-tax
// payment for its amount (a WhtPayment) and links back to it here.

export type ContractorInvoiceStatus = "draft" | "submitted" | "paid";

export interface ContractorInvoice {
  id: string;
  org_id: string;
  contractor_id: string;
  wht_payment_id: string | null;
  invoice_number: string;
  description: string | null;
  amount_minor: number;
  invoice_date: string;
  due_date: string | null;
  status: ContractorInvoiceStatus;
  created_at: string;
}

export interface ContractorInvoiceCreateBody {
  invoice_number: string;
  amount_minor: number;
  invoice_date: string;
  description?: string | null;
  due_date?: string | null;
}

export interface ContractorInvoicePayRequest {
  category: WhtCategory;
  payment_date: string;
  company_bank_account_id: string;
}

export type WhtCategory = "goods" | "services";

export interface WhtPaymentCreateBody {
  category: WhtCategory;
  gross_amount_minor: number;
  payment_date: string;
}

export interface WhtPayment {
  id: string;
  contractor_id: string;
  category: string;
  gross_amount_minor: number;
  wht_amount_minor: number;
  net_amount_minor: number;
  payment_date: string;
  due_date: string;
  certificate_number: string;
  rule_version_id: string;
  created_at: string;
}

// --- statutory liabilities ---

export interface StatutoryLiability {
  id: string;
  pay_run_id: string | null;
  scheme: LiabilityScheme;
  state: string | null;
  // scheme "country" only: the rule set's line codes it totals ("PENSION+PENSION-ER")
  // and the payable account its remittance clears.
  line_code?: string | null;
  liability_account?: string | null;
  authority: string;
  base_minor: number;
  amount_minor: number;
  period_start: string;
  period_end: string;
  due_date: string;
  status: LiabilityStatus;
  filed_at: string | null;
  remitted_at: string | null;
  remittance_reference: string | null;
  created_at: string;
}

// --- final settlement ---

export interface FinalSettlementCreateBody {
  termination_date: string;
  gratuity_minor: number;
  leave_days_paid_out: number;
  leave_payout_minor: number;
}

export interface FinalSettlement {
  id: string;
  employee_id: string;
  payslip_id: string;
  termination_date: string;
  leave_days_paid_out: number;
  leave_payout_minor: number;
  gratuity_minor: number;
  outstanding_loan_recovered_minor: number;
  net_settlement_minor: number;
  created_at: string;
}

// --- simulation ---

export interface SimulationRequestBody {
  period_end: string;
  basic_minor?: number;
  housing_minor?: number;
  transport_minor?: number;
  other_earnings_minor?: number;
  annual_rent_paid_minor?: number;
  frequency?: PayFrequency;
  include_active_loan_deduction?: boolean;
}

export interface SimulationOut {
  gross_minor: number;
  pensionable_pay_minor: number;
  pension_employee_minor: number;
  pension_employer_minor: number;
  nhf_minor: number;
  cumulative_rent_relief_minor: number;
  cumulative_chargeable_income_minor: number;
  paye_minor: number;
  loan_deduction_minor: number;
  benefit_deduction_minor: number;
  union_dues_deduction_minor: number;
  net_pay_minor: number;
}

export interface PayRunSimulationRequestBody {
  period_end: string;
  overrides?: Record<string, SimulationRequestBody>;
}

export interface PayRunSimulationOut {
  by_employee_id: Record<string, SimulationOut>;
  total_gross_minor: number;
  total_employer_cost_minor: number;
  total_net_minor: number;
}

// --- chart of accounts / general ledger ---

export type AccountType =
  | "asset"
  | "liability"
  | "equity"
  | "revenue"
  | "expense";

// Where an account is reported, each with its own number range
// (backend app/domain/accounting/numbering.py).
export type AccountCategory =
  | "current_asset"
  | "non_current_asset"
  | "current_liability"
  | "non_current_liability"
  | "equity"
  | "revenue"
  | "other_income"
  | "cost_of_sales"
  | "operating_expense";

export interface AccountingCategory {
  id: string;
  org_id: string;
  category_type: "income" | "expenditure";
  code: string;
  name: string;
  description: string | null;
  chart_account_id: string;
  chart_account_code: string;
  chart_account_number: string;
  chart_account_name: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountingCategoryCreateBody {
  category_type: "income" | "expenditure";
  code: string;
  name: string;
  description?: string | null;
  chart_account_id: string;
}

export interface AccountingCategoryUpdateBody {
  name?: string;
  description?: string | null;
  chart_account_id?: string;
  is_active?: boolean;
}

export interface ChartAccount {
  id: string;
  org_id: string;
  parent_id: string | null;
  level: number;
  is_posting: boolean;
  // The key ledger lines post to; accountants see account_number instead.
  code: string;
  account_number: string;
  category: AccountCategory;
  category_label: string;
  statement: "balance_sheet" | "profit_and_loss";
  name: string;
  type: AccountType;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ChartAccountCreateBody {
  name: string;
  type: AccountType;
  category?: AccountCategory;
  // The next free number in the category's range when left out.
  account_number?: string;
  code?: string;
  parent_id?: string;
  is_posting?: boolean;
}

export interface NextAccountNumber {
  category: AccountCategory;
  account_number: string;
  range_from: number;
  range_to: number;
}

export interface ChartAccountUpdateBody {
  name?: string;
  is_active?: boolean;
  // Renumbering: a changed number or category is checked against the
  // organisation's range; the code ledger lines post to never changes.
  account_number?: string;
  category?: AccountCategory;
}

// One category's account-number range in the accounting settings (audit
// A3). Moving a range renumbers nothing: accounts_outside counts accounts
// numbered before it moved, which keep their numbers and keep working.
export interface AccountNumberRange {
  category: AccountCategory;
  category_label: string;
  type: AccountType;
  range_from: number;
  range_to: number;
  default_from: number;
  default_to: number;
  is_default: boolean;
  accounts_outside: number;
}

export interface AccountNumberRangesUpdateBody {
  ranges: { category: AccountCategory; range_from: number; range_to: number }[];
}

// The audit's proposed default chart (§15.3). A preview pending a qualified
// accountant's review: it is never applied to the organisation's chart.
export type ChartTemplateAccountKind = "system" | "header" | "optional";

export interface ChartTemplateAccount {
  account_number: string;
  name: string;
  type: AccountType;
  category: AccountCategory;
  category_label: string;
  is_posting: boolean;
  code: string;
  kind: ChartTemplateAccountKind;
  note: string | null;
  // The organisation already has an account with this code.
  in_chart: boolean;
  // The code of a different account already holding this number.
  number_in_use_by: string | null;
  // The number is inside the organisation's range for its category.
  in_range: boolean;
}

export interface ChartTemplate {
  review_status: string;
  review_note: string;
  accounts: ChartTemplateAccount[];
}

export interface LedgerEntry {
  id: string;
  org_id: string;
  journal_entry_id: string;
  pay_run_id: string | null;
  employee_id: string | null;
  department_id: string | null;
  account: string;
  account_name: string | null;
  debit_minor: number;
  credit_minor: number;
  description: string | null;
  created_at: string;
}

export interface TrialBalanceLine {
  account: string;
  account_name: string | null;
  account_type: AccountType | null;
  total_debit_minor: number;
  total_credit_minor: number;
  balance_minor: number;
}

// One account type's lines; account_type is null for accounts posted to that
// aren't in the chart of accounts.
export interface TrialBalanceGroup {
  account_type: AccountType | null;
  lines: TrialBalanceLine[];
  total_debit_minor: number;
  total_credit_minor: number;
}

// GET /general-ledger/trial-balance/report: the trial balance as at as_of
// (everything posted when null), grouped by account type, with the check
// that debits equal credits.
export interface TrialBalanceReport {
  as_of: string | null;
  groups: TrialBalanceGroup[];
  total_debit_minor: number;
  total_credit_minor: number;
  difference_minor: number;
  balanced: boolean;
}

export interface AccountLedgerEntry {
  id: string;
  journal_entry_id: string;
  entry_date: string;
  source_type: string;
  source_event: string;
  reference: string | null;
  description: string | null;
  debit_minor: number;
  credit_minor: number;
  running_balance_minor: number;
  created_at: string;
  // Set when this line's journal reverses another journal.
  reversal_of_id?: string | null;
  // Set when this line's journal has been reversed.
  reversed_by_id?: string | null;
}

export interface AccountLedgerResponse {
  account: string;
  account_name: string;
  account_number: string;
  account_type: AccountType;
  from_date: string | null;
  to_date: string | null;
  opening_balance_minor: number;
  closing_balance_minor: number;
  entries: AccountLedgerEntry[];
  truncated: boolean;
}

export interface JournalEntryLineCreateBody {
  account_code: string;
  debit_minor?: number;
  credit_minor?: number;
  description?: string | null;
}

export interface JournalEntryCreateBody {
  description: string;
  lines: JournalEntryLineCreateBody[];
}

export interface ManualJournalDraft {
  id: string;
  entry_date: string;
  description: string;
  lines: JournalEntryLineCreateBody[];
  status: "pending" | "rejected" | "posted";
  posted_journal_entry_id: string | null;
  created_at: string;
  decided_at: string | null;
}

// One journal header with its lines (GET /general-ledger/journals/{id}
// and the inventory document journals).
export interface JournalEntry {
  id: string;
  entry_date: string;
  source_type: string;
  source_id: string | null;
  source_event: string;
  reference: string | null;
  description: string;
  currency: string;
  reversal_of_id: string | null;
  reversal_reason: string | null;
  // The journal that reversed this one, if any.
  reversed_by_id?: string | null;
  created_by: string | null;
  created_at: string;
  lines: LedgerEntry[];
}

export interface JournalReversalBody {
  reason: string;
  // Today (Nigeria time) when omitted.
  reversal_date?: string;
}

// --- accounting settings ---

export interface AccountingSettings {
  post_statutory_remittances: boolean;
  // D13: nothing may be posted on or before this day.
  lock_date: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface AccountingSettingsUpdateBody {
  post_statutory_remittances?: boolean;
  lock_date?: string | null;
}

// --- accounting periods ---

// One month of a fiscal year. Nothing can be posted into a closed period;
// reopening one needs a reason, which is kept.
export interface AccountingPeriod {
  id: string;
  org_id: string;
  fiscal_year: number;
  period_number: number;
  name: string;
  start_date: string;
  end_date: string;
  status: "open" | "closed";
  closed_at: string | null;
  closed_by: string | null;
  reopened_at: string | null;
  reopened_by: string | null;
  reopen_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountingPeriodGenerateBody {
  fiscal_year: number;
  // 1 = January: the fiscal year's twelve periods start in this month.
  start_month: number;
}

export interface AccountingPeriodReopenBody {
  reason: string;
}


export interface PostingAccountMapping {
  role: string;
  chart_account_id: string;
  account_code: string;
  account_number: string;
  account_name: string;
  account_type: AccountType;
  updated_at: string;
}

export interface PostingAccountMappingUpdateBody {
  chart_account_id: string;
}

// --- tax codes (audit Phase 10) ---
// A tax code never holds a rate: a VAT code names a treatment and a
// withholding-tax code a category of the compliance rules, and the API
// resolves the rate for a country and date from where the rules keep it.
export type TaxCodeKind = "vat" | "wht";
export type TaxCodeVatTreatment = "standard" | "zero_rated" | "exempt" | "out_of_scope";
// sourced: a rate from the rules, with its source. by_treatment: zero-rated,
// exempt or out of scope, nothing to look up. unavailable: nothing in the
// rules sources a rate for that country and date.
export type TaxCodeRateStatus = "sourced" | "by_treatment" | "unavailable";
export type TaxCodeRateSource = "transaction_tax_engine" | "standard_vat_rates" | "compliance_rule_version";

// The GL account a posting role leads to (from the posting account
// mappings); the account fields are null when the role leads nowhere.
export interface TaxCodeAccount {
  role: string;
  mapped: boolean;
  chart_account_id: string | null;
  account_code: string | null;
  account_number: string | null;
  account_name: string | null;
}

export interface TaxCodeRateComponent {
  code: string;
  name: string;
  rate_ppm: number;
  compound_on_previous: boolean;
}

export interface TaxCodeRate {
  country_code: string;
  on: string;
  status: TaxCodeRateStatus;
  rate_ppm: number | null;
  components: TaxCodeRateComponent[];
  source: TaxCodeRateSource | null;
  rule_set_id: string | null;
  reference: string;
}

export interface TaxCode {
  id: string;
  org_id: string;
  code: string;
  name: string;
  kind: TaxCodeKind;
  treatment: TaxCodeVatTreatment | null;
  rule_category: string | null;
  description: string | null;
  purchase_account: TaxCodeAccount;
  sales_account: TaxCodeAccount;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deactivated_at: string | null;
  // For the organisation's country, today.
  current_rate: TaxCodeRate;
}

export interface TaxCodeCreateBody {
  code: string;
  name: string;
  kind: TaxCodeKind;
  treatment?: TaxCodeVatTreatment;
  rule_category?: string;
  description?: string;
}

export interface TaxCodeOptions {
  country_code: string;
  vat_treatments: TaxCodeVatTreatment[];
  wht_categories: string[];
}

// A fiscal year's year-end close state. closed: its closing journal
// (closing_journal_id) stands. A year can be closed only once every one of
// its periods is (closed_period_count === period_count).
export interface FiscalYearStatus {
  fiscal_year: number;
  start_date: string;
  end_date: string;
  period_count: number;
  closed_period_count: number;
  closed: boolean;
  closing_journal_id: string | null;
}

export interface FiscalYearClose extends FiscalYearStatus {
  // What the close moved to retained earnings; negative for a loss.
  profit_minor: number;
}

export interface FiscalYearReopenBody {
  reason: string;
}

// --- vendors / bills ---

export interface Vendor {
  id: string;
  org_id: string;
  contractor_id: string | null;
  name: string;
  contact_email: string | null;
  contact_phone: string | null;
  tin: string | null;
  address: string | null;
  created_at: string;
}

export interface VendorCreateBody {
  name: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  tin?: string | null;
  address?: string | null;
  contractor_id?: string | null;
}

export interface VendorUpdateBody {
  name?: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  tin?: string | null;
  address?: string | null;
}

export type BillStatus = "draft" | "approved" | "partially_paid" | "paid" | "void";

export type WhtCategoryCode = "goods" | "services";

export interface Bill {
  id: string;
  org_id: string;
  vendor_id: string;
  accounting_category_id: string | null;
  department_id?: string | null;
  bill_number: string;
  bill_date: string;
  due_date: string;
  expense_account_code: string;
  amount_minor: number;
  vat_tax_code_id?: string | null;
  wht_tax_code_id?: string | null;
  // How VAT applies, as on an invoice (absent from an older server, and
  // null on a bill whose VAT was typed in as an amount).
  vat_treatment?: VatTreatment | null;
  vat_rate_name?: string | null;
  vat_rate_ppm?: number;
  vat_minor: number;
  total_minor?: number; // amount plus VAT
  wht_category: WhtCategoryCode | null;
  wht_amount_minor: number;
  net_payable_minor: number;
  description: string | null;
  // D2: the goods receipt this bill invoices, if any.
  goods_receipt_id: string | null;
  status: BillStatus;
  paid_minor: number;
  outstanding_minor: number;
  paid_at: string | null;
  created_at: string;
}

export interface BillAttachment {
  id: string;
  org_id: string;
  bill_id: string;
  title: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
  storage_url: string | null;
}

export interface BillPayment {
  id: string;
  bill_id: string;
  amount_minor: number;
  payment_date: string;
  cash_account_code: string;
  journal_entry_id: string;
  reversal_of_id: string | null;
  reason: string | null;
  created_at: string;
}

export interface BillCreateBody {
  vendor_id: string;
  accounting_category_id?: string | null;
  department_id?: string | null;
  bill_number: string;
  bill_date: string;
  due_date: string;
  expense_account_code: string;
  amount_minor: number;
  vat_tax_code_id?: string | null;
  wht_tax_code_id?: string | null;
  vat_treatment?: VatTreatment | null;
  vat_rate_name?: string | null;
  vat_rate_ppm?: number | null;
  vat_minor?: number;
  wht_category?: WhtCategoryCode | null;
  description?: string | null;
  goods_receipt_id?: string | null;
}

// --- customers / invoices ---

export interface Customer {
  id: string;
  org_id: string;
  name: string;
  contact_email: string | null;
  contact_phone: string | null;
  tin: string | null;
  address: string | null;
  created_at: string;
}

export interface CustomerCreateBody {
  name: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  tin?: string | null;
  address?: string | null;
}

export interface CustomerUpdateBody {
  name?: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  tin?: string | null;
  address?: string | null;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "void";

export interface Invoice {
  id: string;
  org_id: string;
  customer_id: string;
  accounting_category_id: string | null;
  department_id?: string | null;
  invoice_number: string;
  issue_date: string;
  due_date: string;
  revenue_account_code: string;
  // The net amount, before VAT. What the customer owes is total_minor.
  amount_minor: number;
  vat_tax_code_id?: string | null;
  // How VAT applies, the rate's name as printed ("VAT 7.5%", "Zero-rated",
  // or a name the user gave), the rate and the VAT itself, all fixed when
  // the invoice was raised. No treatment: no VAT was charged.
  vat_treatment: VatTreatment | null;
  vat_rate_name: string | null;
  vat_rate_ppm: number;
  vat_minor: number;
  total_minor: number;
  amount_paid_minor?: number;
  balance_due_minor?: number;
  description: string | null;
  status: InvoiceStatus;
  paid_at: string | null;
  created_at: string;
}

export type VatTreatment = "standard" | "exempt" | "zero_rated" | "other";

// GET /invoices/vat-options: what the invoice form's VAT dropdown offers.
export interface VatOption {
  treatment: VatTreatment;
  label: string;
  rate_ppm: number | null; // null for "other": the user enters the rate
}

export interface VatOptions {
  country_code: string;
  options: VatOption[];
}

// GET /financial-statements/vat-report: a month's output VAT (customer
// invoices sent, less credit notes) against input VAT (vendor bills
// approved), and the net owed or carried forward.
export interface VatReportGroup {
  label: string;
  treatment: VatTreatment | null;
  rate_ppm: number;
  document_count: number;
  net_minor: number;
  vat_minor: number;
}

export interface VatReportDocument {
  // direct_receipt: income received without an invoice that charged VAT.
  kind: "invoice" | "credit_note" | "bill" | "direct_receipt";
  id: string;
  number: string;
  date: string;
  party_name: string;
  rate_label: string;
  net_minor: number; // negative on a credit note
  vat_minor: number;
}

export interface VatReport {
  year: number;
  month: number;
  period_start: string;
  period_end: string;
  currency: string;
  country_code: string;
  output_groups: VatReportGroup[];
  sales_net_minor: number;
  vat_charged_minor: number;
  credit_note_count: number;
  credit_note_net_minor: number;
  credit_note_vat_minor: number;
  output_vat_minor: number;
  input_groups: VatReportGroup[];
  purchases_net_minor: number;
  input_vat_minor: number;
  net_vat_minor: number;
  position: "payable" | "refundable" | "nil";
  draft_invoice_count: number;
  draft_bill_count: number;
  documents: VatReportDocument[];
  generated_at: string;
}

export interface InvoiceCreateBody {
  customer_id: string;
  accounting_category_id?: string | null;
  department_id?: string | null;
  // Left blank, the next number in the sequence (INV-0001, ...).
  invoice_number?: string | null;
  issue_date: string;
  due_date: string;
  revenue_account_code: string;
  // Net of VAT.
  amount_minor: number;
  vat_tax_code_id?: string | null;
  description?: string | null;
  vat_treatment?: VatTreatment | null;
  vat_rate_name?: string | null;
  vat_rate_ppm?: number | null;
}

// --- financial statements ---

export interface StatementLine {
  account: string;
  account_name: string;
  balance_minor: number;
  // Null for a line the statement works out (the profit and loss reserve).
  account_number?: string | null;
}

export interface StatementSection {
  category: string;
  label: string;
  lines: StatementLine[];
  total_minor: number;
}

// The vertical balance sheet: fixed assets, current assets, less current
// liabilities, net current assets, less non-current liabilities, net
// assets; then capital and reserves (with the profit and loss reserve),
// which equal net assets.
export interface BalanceSheet {
  as_of: string | null;
  non_current_assets: StatementSection;
  current_assets: StatementSection;
  current_liabilities: StatementSection;
  net_current_assets_minor: number;
  total_assets_less_current_liabilities_minor: number;
  non_current_liabilities: StatementSection;
  net_assets_minor: number;
  capital_and_reserves: StatementSection;
  profit_and_loss_reserve_minor: number;
  unclassified_accounts: string[];
  balanced: boolean;
  assets: StatementLine[];
  total_assets_minor: number;
  liabilities: StatementLine[];
  total_liabilities_minor: number;
  equity: StatementLine[];
  total_equity_minor: number;
}

export interface IncomeStatement {
  from_date: string | null;
  to_date: string | null;
  // Set when the statement covers one department's ledger lines only.
  department_id: string | null;
  department_name: string | null;
  sales: StatementSection;
  cost_of_sales: StatementSection;
  gross_profit_minor: number;
  other_income: StatementSection;
  overheads: StatementSection;
  revenue: StatementLine[];
  total_revenue_minor: number;
  expenses: StatementLine[];
  total_expenses_minor: number;
  net_income_minor: number;
  // Active assets held in the period with depreciation still to charge but
  // none posted in it: depreciation reaches this statement only once it's run.
  assets_awaiting_depreciation: number;
}

// --- fixed assets ---

export type FixedAssetStatus = "active" | "disposed";

// Categories a fixed asset can carry when it's also a device or piece of
// property issued to an employee — folded in from HR's retired Company
// Assets tracking, which used to be a separate, unlinked record.
export type FixedAssetCategory = "laptop" | "phone" | "vehicle" | "furniture" | "other";
export type AssetAssignmentStatus = "available" | "assigned" | "maintenance";

export interface FixedAsset {
  id: string;
  org_id: string;
  department_id: string | null;
  name: string;
  asset_tag: string;
  acquisition_date: string;
  cost_minor: number;
  salvage_value_minor: number;
  useful_life_months: number;
  accumulated_depreciation_minor: number;
  book_value_minor: number;
  status: FixedAssetStatus;
  disposed_at: string | null;
  disposal_proceeds_minor: number | null;
  category: FixedAssetCategory | null;
  assignment_status: AssetAssignmentStatus | null;
  assigned_employee_id: string | null;
  // Owned outright, or leased: a right-of-use asset amortised over the lease.
  acquisition_type: AcquisitionType;
  depreciation_method: DepreciationMethod;
  // A yearly rate, in parts per million (250000 = 25%).
  depreciation_rate_ppm: number | null;
  // The lease's payment period, for a leased asset.
  lease_term_months: number | null;
  asset_category_id: string | null;
  created_at: string;
}

export type AcquisitionType = "acquired" | "leased";
export type DepreciationMethod = "straight_line" | "reducing_balance" | "write_off";

// A class of asset the organisation defines, with the depreciation it
// usually takes.
export interface AssetCategory {
  id: string;
  name: string;
  depreciation_method: DepreciationMethod;
  depreciation_rate_ppm: number | null;
  useful_life_months: number | null;
  created_at: string;
}

export interface AssetCategoryCreateBody {
  name: string;
  depreciation_method: DepreciationMethod;
  depreciation_rate_ppm?: number | null;
  useful_life_months?: number | null;
}

export interface YearEndDepreciationLine {
  fixed_asset_id: string;
  asset_tag: string;
  name: string;
  acquisition_type: AcquisitionType;
  depreciation_method: DepreciationMethod;
  charge_minor: number;
  accumulated_depreciation_minor: number;
  book_value_minor: number;
}

export interface YearEndDepreciationResult {
  year: number;
  charged: YearEndDepreciationLine[];
  total_minor: number;
  already_run: string[];
}

export interface FixedAssetCreateBody {
  name: string;
  asset_tag: string;
  acquisition_date: string;
  cost_minor: number;
  salvage_value_minor?: number;
  useful_life_months: number;
  category?: FixedAssetCategory | null;
  assigned_employee_id?: string | null;
  // An asset the organisation owned before it started using Plutus. It comes
  // onto the books as an opening balance (no cash moves) carrying the
  // depreciation it had already built up, the book value against what paid
  // for it: opening_funding_account, an equity account (Share Capital, the
  // owners' money) or a liability (a loan) — Opening Balance Equity when
  // it's left out. Without opening_balance, the cost is paid from cash.
  opening_balance?: boolean;
  opening_accumulated_depreciation_minor?: number;
  opening_funding_account?: string | null;
  acquisition_type?: AcquisitionType;
  depreciation_method?: DepreciationMethod;
  depreciation_rate_ppm?: number | null;
  lease_term_months?: number | null;
  asset_category_id?: string | null;
}

// One change to an asset's accumulated depreciation, from
// GET /fixed-assets/{id}/depreciation-history: what it had built up before
// Plutus (opening), a period posted from Plutus (depreciation), or a
// revaluation resetting it to zero (amount_minor is then negative).
export interface FixedAssetDepreciationEvent {
  kind: "opening" | "depreciation" | "revaluation";
  date: string;
  amount_minor: number;
  accumulated_minor: number;
  journal_entry_id: string | null;
  description: string;
}

export interface FixedAssetDepreciationHistory {
  fixed_asset_id: string;
  accumulated_depreciation_minor: number;
  events: FixedAssetDepreciationEvent[];
  // What the asset carries that no event explains, e.g. an asset migrated in
  // without journals. Zero normally.
  unexplained_minor: number;
}

export interface FixedAssetDisposeBody {
  proceeds_minor?: number;
}

export interface FixedAssetAssignment {
  id: string;
  org_id: string;
  fixed_asset_id: string;
  employee_id: string;
  assigned_date: string;
  returned_date: string | null;
  condition_notes: string | null;
  created_at: string;
}

export interface FixedAssetAssignmentCreateBody {
  employee_id: string;
  assigned_date: string;
}

export interface FixedAssetAssignmentReturnBody {
  returned_date: string;
  condition_notes?: string | null;
}

// What an employee sees of their own currently-held assets via
// /fixed-assets/me — deliberately excludes cost/depreciation, which stays
// finance-only.
export interface MyFixedAsset {
  assignment_id: string;
  fixed_asset_id: string;
  name: string;
  asset_tag: string;
  category: FixedAssetCategory | null;
  assigned_date: string;
}

// --- budgets ---

export interface BudgetLineCreateBody {
  account_code: string;
  amount_minor: number;
}

export interface BudgetCreateBody {
  name: string;
  department_id?: string | null;
  period_start: string;
  period_end: string;
  lines: BudgetLineCreateBody[];
}

export interface BudgetLine {
  account_code: string;
  account_name: string;
  amount_minor: number;
}

export interface Budget {
  id: string;
  org_id: string;
  department_id: string | null;
  name: string;
  period_start: string;
  period_end: string;
  lines: BudgetLine[];
  total_budgeted_minor: number;
  created_at: string;
}

export interface BudgetLineActual {
  account_code: string;
  account_name: string;
  account_type: AccountType;
  budgeted_minor: number;
  actual_minor: number;
  variance_minor: number;
}

export interface BudgetVsActual {
  budget_id: string;
  name: string;
  period_start: string;
  period_end: string;
  lines: BudgetLineActual[];
  total_budgeted_minor: number;
  total_actual_minor: number;
  total_variance_minor: number;
}

// --- bank reconciliation ---

export interface CompanyBankAccountCreateBody {
  bank_name: string;
  account_number: string;
  account_name: string;
  chart_account_code: string;
}

export interface CompanyBankAccount {
  id: string;
  org_id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  chart_account_code: string;
  created_at: string;
}

export interface BankStatementLineCreateBody {
  statement_date: string;
  description: string;
  amount_minor: number;
}

export interface BankStatementLine {
  id: string;
  org_id: string;
  bank_account_id: string;
  statement_date: string;
  description: string;
  amount_minor: number;
  matched_ledger_entry_id: string | null;
  is_payroll: boolean;
  created_at: string;
}

export interface PayrollStatementAllocation {
  id: string;
  org_id: string;
  statement_line_id: string;
  payslip_id: string;
  allocated_minor: number;
  created_by: string | null;
  created_at: string;
}

export interface PayrollReconciliationLine {
  statement_line_id: string;
  statement_date: string;
  description: string;
  statement_amount_minor: number;
  allocated_minor: number;
  unallocated_minor: number;
  allocations: PayrollStatementAllocation[];
}

export interface PayrollMatchSuggestion {
  payslip_id: string;
  pay_run_id: string;
  employee_name: string;
  employee_number: string;
  period_start: string;
  period_end: string;
  net_minor: number;
  outstanding_minor: number;
  statement_remaining_minor: number;
  exact_amount_match: boolean;
  confidence_score: number;
  evidence: string[];
}

export interface PayrollReconciliationSummary {
  bank_account_id: string;
  statement_line_count: number;
  payroll_statement_line_count: number;
  allocated_minor: number;
  unallocated_minor: number;
  lines: PayrollReconciliationLine[];
}

export interface BankStatementImportResult {
  imported: number;
  duplicates: number;
  lines: BankStatementLine[];
}

export interface BankStatementLineMatchBody {
  ledger_entry_id: string;
}

export interface BankStatementLineAllocationItem {
  ledger_entry_id: string;
  allocated_minor: number;
}

export interface BankStatementLineAllocateBody {
  allocations: BankStatementLineAllocationItem[];
}

export interface BankReconciliationAdjustment {
  id: string;
  org_id: string;
  session_id: string;
  bank_account_id: string;
  journal_entry_id: string;
  statement_date: string;
  amount_minor: number;
  offset_account_code: string;
  reason: string;
  created_by: string | null;
  created_at: string;
  reversed: boolean;
}

export interface BankReconciliationAdjustmentCreateBody {
  statement_date: string;
  amount_minor: number;
  offset_account_code: string;
  reason: string;
}

export interface BankReconciliationAdjustmentReverseBody {
  reversal_date: string;
  reason: string;
}

export interface BankReconciliationSession {
  id: string;
  org_id: string;
  bank_account_id: string;
  statement_start_date: string;
  statement_end_date: string;
  opening_balance_minor: number;
  closing_balance_minor: number;
  status: "open" | "completed";
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
}

export interface BankReconciliationSessionCreateBody {
  statement_start_date: string;
  statement_end_date: string;
  opening_balance_minor: number;
  closing_balance_minor: number;
}

export interface ReconciliationSummary {
  bank_account_id: string;
  bank_balance_minor: number;
  ledger_balance_minor: number;
  difference_minor: number;
  unmatched_statement_lines: BankStatementLine[];
  unmatched_ledger_entries: LedgerEntry[];
}

// --- approval workflows ---

export type ApprovalRequestType =
  | "leave_request"
  | "expense"
  | "bill"
  | "purchase_order"
  | "stock_adjustment"
  | "stock_issue"
  | "stock_transfer"
  | "stocktake"
  | "manual_journal"
  | "direct_expenditure";
export type ApprovalStepEligibilityType =
  | "role"
  | "direct_manager"
  | "department_head"
  | "specific_person";
export type ApprovalInstanceStatus = "pending" | "approved" | "rejected";
export type ApprovalDecisionType = "approve" | "reject";

export interface ApprovalWorkflowStepInput {
  eligibility_type: ApprovalStepEligibilityType;
  eligible_role?: Role | null;
  eligible_account_id?: string | null;
}

export interface ApprovalWorkflowStep extends ApprovalWorkflowStepInput {
  id: string;
  request_type: ApprovalRequestType;
  step_order: number;
  created_at: string;
}

export interface ApprovalInstanceDecision {
  id: string;
  step_order: number;
  decision: ApprovalDecisionType;
  decided_by_account_id: string | null;
  decided_by_role: string | null;
  comment: string | null;
  created_at: string;
}

export interface ApprovalInstance {
  id: string;
  request_type: ApprovalRequestType;
  request_id: string;
  current_step: number;
  status: ApprovalInstanceStatus;
  created_at: string;
  decided_at: string | null;
  decisions: ApprovalInstanceDecision[];
}

// --- audit log ---

export interface AuditLogEntry {
  id: string;
  account_id: string | null;
  role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  event_metadata: Record<string, unknown>;
  created_at: string;
}

// --- employee history events ---

export type EmployeeHistoryEventType = "status_change" | "compensation_change";

export interface EmployeeHistoryEvent {
  id: string;
  employee_id: string;
  event_type: EmployeeHistoryEventType;
  effective_date: string;
  detail: Record<string, unknown>;
  recorded_by: string | null;
  created_at: string;
}

// --- employee checklists ---

export type ChecklistType = "onboarding" | "offboarding";
export type ChecklistItemStatus = "pending" | "done";

export interface ChecklistItem {
  id: string;
  org_id: string;
  employee_id: string;
  checklist_type: ChecklistType;
  title: string;
  status: ChecklistItemStatus;
  due_date: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
}

export interface ChecklistItemCreateBody {
  checklist_type: ChecklistType;
  title: string;
  due_date?: string | null;
}

// --- probation periods ---

export type ProbationStatus = "in_progress" | "confirmed" | "failed";

export interface ProbationPeriod {
  id: string;
  org_id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  status: ProbationStatus;
  decided_date: string | null;
  decided_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface ProbationPeriodCreateBody {
  start_date: string;
  end_date: string;
}

export interface ProbationExtendBody {
  new_end_date: string;
  notes?: string | null;
}

export interface ProbationDecisionBody {
  outcome: ProbationStatus;
  notes?: string | null;
}

// --- employee documents ---

export type DocumentCategory =
  | "identification"
  | "contract"
  | "certificate"
  | "offer_letter"
  | "other";

export interface EmployeeDocument {
  id: string;
  org_id: string;
  employee_id: string;
  category: DocumentCategory;
  title: string;
  // Where to open the file: for an uploaded file, a signed link that expires
  // after a few minutes (reload the list for a new one); otherwise the link
  // the document was recorded with.
  storage_url: string | null;
  // Set for a file uploaded to Plutus; null for a recorded link.
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  expiry_date: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface EmployeeDocumentCreateBody {
  category: DocumentCategory;
  title: string;
  storage_url: string;
  expiry_date?: string | null;
}

// A file chosen on the computer or phone, uploaded to the employee's record.
export interface EmployeeDocumentUploadBody {
  file: File;
  category: DocumentCategory;
  title: string;
  expiry_date?: string | null;
}

export interface EmployeeDocumentUpdateBody {
  category?: DocumentCategory;
  title?: string;
  expiry_date?: string | null;
}

// --- shift roster ---

export interface ShiftRosterEntry {
  id: string;
  org_id: string;
  employee_id: string;
  shift_id: string;
  work_date: string;
  created_at: string;
}

export interface ShiftRosterEntryCreateBody {
  employee_id: string;
  shift_id: string;
  start_date: string;
  end_date: string;
}

// --- attendance ---

export interface AttendanceRecord {
  id: string;
  org_id: string;
  employee_id: string;
  work_date: string;
  clock_in_at: string | null;
  clock_out_at: string | null;
  created_at: string;
}

// --- aging / vendor statement reports ---

export type AgingBucket = "current" | "1_30" | "31_60" | "61_90" | "over_90";

export interface AgingLine {
  entity_id: string;
  counterparty_name: string;
  reference_number: string;
  due_date: string;
  amount_minor: number;
  bucket: AgingBucket;
}

export interface VendorStatementLine {
  bill_id: string;
  bill_number: string;
  bill_date: string;
  amount_minor: number;
  status: BillStatus;
  running_balance_minor: number;
}

export interface CustomerStatementTransaction {
  transaction_type: string;
  transaction_date: string;
  reference: string;
  description: string;
  debit_minor: number;
  credit_minor: number;
  balance_minor: number;
}

export interface CustomerStatementLine {
  invoice_id: string;
  invoice_number: string;
  issue_date: string;
  amount_minor: number;
  amount_received_minor: number;
  balance_due_minor: number;
  status: InvoiceStatus;
  running_balance_minor: number;
  transactions: CustomerStatementTransaction[];
}

// --- credit notes ---

export interface CreditNoteCreateBody {
  credit_note_number: string;
  issue_date: string;
  amount_minor: number;
  reason: string;
}

export interface CreditNote {
  id: string;
  org_id: string;
  invoice_id: string;
  credit_note_number: string;
  issue_date: string;
  amount_minor: number;
  reason: string;
  created_at: string;
}

// --- ledger bank reconciliation (by chart-of-accounts code, org-wide) ---
// Frozen (audit A16): these lines are read-only history.

export interface LedgerStatementLine {
  id: string;
  org_id: string;
  account_code: string;
  transaction_date: string;
  description: string;
  amount_minor: number;
  external_reference: string | null;
  matched_ledger_entry_id: string | null;
  matched_at: string | null;
  matched_by: string | null;
  created_at: string;
}

export interface LedgerReconciliationAccountHistory {
  account_code: string;
  line_count: number;
  matched_count: number;
  unmatched_count: number;
  // Signed total of the unmatched lines: deposits positive.
  unmatched_amount_minor: number;
  first_transaction_date: string;
  last_transaction_date: string;
}

export interface LedgerReconciliationHistory {
  frozen: boolean;
  notice: string;
  accounts: LedgerReconciliationAccountHistory[];
}

// --- fixed asset transfers / revaluations ---

export interface FixedAssetTransferBody {
  to_department_id: string | null;
  transfer_date: string;
  note?: string | null;
}

export interface FixedAssetTransfer {
  id: string;
  fixed_asset_id: string;
  from_department_id: string | null;
  to_department_id: string | null;
  transfer_date: string;
  note: string | null;
  created_at: string;
}

export interface FixedAssetRevalueBody {
  new_value_minor: number;
  revaluation_date: string;
  reason: string;
}

export interface FixedAssetRevaluation {
  id: string;
  fixed_asset_id: string;
  revaluation_date: string;
  old_book_value_minor: number;
  new_book_value_minor: number;
  reason: string;
  created_at: string;
}

// --- recurring bills / invoices ---

export type RecurrenceFrequency = "monthly" | "quarterly" | "annually";

export interface RecurringBillCreateBody {
  vendor_id: string;
  bill_number_prefix: string;
  expense_account_code: string;
  amount_minor: number;
  frequency: RecurrenceFrequency;
  next_run_date: string;
  vat_minor?: number;
  wht_category?: WhtCategoryCode | null;
  description?: string | null;
  due_in_days?: number;
}

export interface RecurringBill {
  id: string;
  org_id: string;
  vendor_id: string;
  bill_number_prefix: string;
  expense_account_code: string;
  amount_minor: number;
  vat_minor: number;
  wht_category: WhtCategoryCode | null;
  description: string | null;
  due_in_days: number;
  frequency: RecurrenceFrequency;
  next_run_date: string;
  is_active: boolean;
  created_at: string;
}

export interface RecurringInvoiceCreateBody {
  customer_id: string;
  invoice_number_prefix: string;
  revenue_account_code: string;
  amount_minor: number;
  frequency: RecurrenceFrequency;
  next_run_date: string;
  description?: string | null;
  due_in_days?: number;
}

export interface RecurringInvoice {
  id: string;
  org_id: string;
  customer_id: string;
  invoice_number_prefix: string;
  revenue_account_code: string;
  amount_minor: number;
  description: string | null;
  due_in_days: number;
  frequency: RecurrenceFrequency;
  next_run_date: string;
  is_active: boolean;
  created_at: string;
}

// --- segregation of duties report ---

// One transaction where a single login took two steps that should be split
// between two people (entered and approved a bill, for example).
export interface SegregationOfDutiesFinding {
  rule: string;
  rule_label: string;
  entity_type: string;
  entity_id: string;
  reference: string | null;
  account_id: string;
  // Null when the login is no longer a member of the organisation.
  account_email: string | null;
  first_step: string;
  first_step_at: string;
  second_step: string;
  second_step_at: string;
}

export interface SegregationOfDutiesCheck {
  rule: string;
  label: string;
  // "records", "audit log", or "records and audit log".
  source: string;
  finding_count: number;
}

export interface SegregationOfDutiesReport {
  from_date: string | null;
  to_date: string | null;
  findings: SegregationOfDutiesFinding[];
  checks: SegregationOfDutiesCheck[];
  // What the report can't see, so an empty report isn't over-read.
  not_detectable: string[];
}

// --- payroll reports ---

export interface PayrollRegisterLine {
  employee_id: string;
  employee_number: string;
  full_name: string;
  gross_minor: number;
  pension_employee_minor: number;
  pension_employer_minor: number;
  nhf_minor: number;
  paye_minor: number;
  loan_deduction_minor: number;
  benefit_deduction_minor: number;
  union_dues_deduction_minor: number;
  net_minor: number;
  // An engine country's statutory lines; empty for Nigeria.
  statutory_lines?: StatutoryAmount[];
}

export interface StatutoryAmount {
  code: string;
  name: string;
  kind: StatutoryLineKind;
  amount_minor: number;
}

export interface StatutorySummaryLine {
  code: string;
  name: string;
  kind: StatutoryLineKind;
  authority: string;
  employee_count: number;
  base_minor: number;
  amount_minor: number;
}

export interface PayeByStateLine {
  state_of_residence: string;
  employee_count: number;
  total_paye_minor: number;
}

export interface AnnualTaxReconciliationLine {
  employee_id: string;
  employee_number: string;
  full_name: string;
  tin: string | null;
  tax_year: number;
  total_gross_minor: number;
  total_pension_employee_minor: number;
  total_nhf_minor: number;
  total_paye_minor: number;
  payslip_count: number;
  // An engine country's lines totalled for the year; empty for Nigeria.
  statutory_totals?: StatutoryAmount[];
}

// --- document generation ---

export type DocumentType =
  | "offer_letter"
  | "confirmation_letter"
  | "employment_contract"
  | "salary_certificate"
  | "other";

export interface DocumentTemplateCreateBody {
  document_type: DocumentType;
  name: string;
  body_template: string;
}

export interface DocumentTemplate {
  id: string;
  org_id: string;
  document_type: DocumentType;
  name: string;
  body_template: string;
  created_at: string;
}

export type GeneratedDocumentStatus = "draft" | "sent_for_signature" | "signed";

export interface GenerateDocumentRequestBody {
  template_id: string;
  extra_context?: Record<string, string>;
}

export interface SignDocumentBody {
  signed_by_name: string;
}

export interface GeneratedDocument {
  id: string;
  org_id: string;
  template_id: string;
  employee_id: string;
  document_type: DocumentType;
  rendered_content: string;
  status: GeneratedDocumentStatus;
  sent_at: string | null;
  signed_at: string | null;
  signed_by_name: string | null;
  created_at: string;
}

// --- reminders ---

export interface RemindersSummary {
  deadline_count: number;
  stale_approval_count: number;
  expiring_contract_count: number;
  notifications_created: number;
}

// --- fine-grained permissions ---

export type Permission =
  | "employees.view"
  | "employees.manage"
  | "payroll.run"
  | "payroll.approve"
  | "accounting.manage"
  | "recruitment.manage"
  | "performance.manage"
  | "reports.view"
  | "settings.manage"
  | "inventory.view"
  | "inventory.manage"
  | "inventory.adjust"
  | "inventory.valuation"
  | "inventory.purchase"
  | "inventory.approve"
  | "inventory.receive"
  | "inventory.issue"
  | "inventory.transfer"
  | "inventory.request"
  | "analytics.view"
  | "analytics.workforce.view"
  | "analytics.payroll.view"
  | "analytics.attendance.view"
  | "analytics.leave.view"
  | "analytics.recruitment.view"
  | "analytics.performance.view"
  | "analytics.compliance.view"
  | "analytics.financial.view"
  | "analytics.reports.export"
  | "accounting.view"
  | "accounting.financial_statements.view"
  | "accounting.payables.manage"
  | "accounting.receivables.manage"
  | "accounting.banking.manage"
  | "accounting.assets.manage"
  | "accounting.budgets.manage"
  | "accounting.close_period"
  | "accounting.settings.manage"
  | "tax.settings.manage"
  | "tax.remittances.manage"
  | "expenses.view"
  | "expenses.manage"
  | "audit.view";

export interface MembershipOut {
  id: string;
  account_id: string;
  email: string;
  role: Role;
  created_at: string;
}

export interface MembershipCreateBody {
  email: string;
  password: string;
  role: Role;
}

export type MembershipCreateOut = MembershipOut;

export interface MembershipRoleUpdateOut {
  id: string;
  account_id: string;
  email: string;
  role: Role;
}

export interface EffectivePermissions {
  membership_id: string;
  role: string;
  permissions: Permission[];
}

export interface PermissionOverrideBody {
  permission: Permission;
  granted: boolean;
}

// --- subscription / usage ---

export type PlanCode = "free" | "starter" | "professional" | "enterprise";
export type SubscriptionStatus = "active" | "past_due" | "canceled";

export interface Subscription {
  id: string;
  org_id: string;
  plan_code: PlanCode;
  status: SubscriptionStatus;
  current_period_end: string;
  created_at: string;
}

export interface UsageSummary {
  plan_code: PlanCode;
  plan_name: string;
  employee_count: number;
  employee_limit: number | null;
  over_limit: boolean;
  monthly_price_minor: number;
}

export interface ChangePlanBody {
  plan_code: PlanCode;
}

// --- quizzes ---

export interface QuizCreateBody {
  title: string;
  passing_score?: number;
}

export interface Quiz {
  id: string;
  org_id: string;
  course_id: string;
  title: string;
  passing_score: number;
  created_at: string;
}

export interface QuizQuestionCreateBody {
  question_text: string;
  options: string[];
  correct_option_index: number;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  created_at: string;
}

export interface QuizQuestionForAttempt {
  id: string;
  question_text: string;
  options: string[];
}

export interface QuizAttemptSubmitBody {
  answers: number[];
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  employee_id: string;
  enrollment_id: string;
  answers: number[];
  score: number;
  passed: boolean;
  created_at: string;
}

// --- training course attachments ---

export interface TrainingCourseAttachmentCreateBody {
  title: string;
  storage_url: string;
}

export interface TrainingCourseAttachment {
  id: string;
  org_id: string;
  course_id: string;
  title: string;
  storage_url: string;
  created_at: string;
}

// --- compliance rules ---

export interface PayeBand {
  up_to_minor: number | null;
  rate_ppm: number;
}

export interface PayeRule {
  bands: PayeBand[];
  tax_free_threshold_minor: number;
  rent_relief_rate_ppm: number;
  rent_relief_cap_minor: number;
  authority: string;
  due_day_of_following_month: number;
}

export interface PensionRule {
  employee_rate_ppm: number;
  employer_rate_ppm: number;
  borne_by: "employee" | "employer" | "both";
  authority: string;
  due_working_days_after_payment: number;
}

export interface NhfRule {
  rate_ppm: number;
  borne_by: "employee" | "employer" | "both";
  authority: string;
  due_days_after_payment: number;
}

export interface NsitfRule {
  rate_ppm: number;
  borne_by: "employee" | "employer" | "both";
  authority: string;
  due_day_of_following_month: number;
}

export interface ItfRule {
  rate_ppm: number;
  borne_by: "employee" | "employer" | "both";
  authority: string;
  due_month: number;
  due_day: number;
}

export interface WhtCategoryRule {
  category: string;
  rate_ppm: number;
}

export interface WhtRule {
  categories: WhtCategoryRule[];
  authority: string;
  due_day_of_following_month: number;
}

export interface RuleVersion {
  id: string;
  country: string;
  effective_from: string;
  effective_to: string | null;
  paye: PayeRule;
  pension: PensionRule;
  nhf: NhfRule;
  nsitf: NsitfRule;
  itf: ItfRule;
  wht: WhtRule;
}

// GET /compliance/countries — the jurisdiction catalogue. A listed country
// is not necessarily enabled: only an "active" one has approved rules the
// engine calculates or posts with. "draft" rules are written up with their
// sources and wait for review; "in_review" is being checked.
export type CountryTaxStatus = "active" | "in_review" | "draft" | "configuration_required";

export interface CountryProfile {
  code: string;
  name: string;
  currency: string;
  tax_authority: string;
  status: CountryTaxStatus;
  enabled_modules: string[];
  // Every catalogued country can be chosen (selectable). Payroll and
  // statutory tax run only where its rules are approved and encoded.
  selectable: boolean;
  payroll_available: boolean;
}

// GET /compliance/tax-settings — the figures an organisation enters itself
// for its country's payroll rules, where the sources behind them didn't
// settle a figure. Values are in stored form (a percentage in parts per
// million, an amount in minor units, a day of the following month, or an
// option's value); "entry" is the same value as a person types it.
export type TaxSettingKind = "percent" | "amount" | "day" | "choice";

export interface TaxSettingOption {
  value: string;
  label: string;
  source: string;
  entry: string;
  display: string;
}

export interface TaxSetting {
  key: string;
  label: string;
  help: string;
  kind: TaxSettingKind;
  options: TaxSettingOption[];
  minimum: string | null;
  maximum: string | null;
  required_when_key: string | null;
  required_when_value: string | null;
  required: boolean;
  value: string | null;
  entry: string | null;
  display: string | null;
  effective_from: string | null;
  entered_by: string | null;
  entered_at: string | null;
}

export interface TaxSettingEntry {
  id: string;
  key: string;
  label: string;
  display: string;
  effective_from: string;
  note: string | null;
  entered_by: string | null;
  entered_at: string;
}

export interface TaxSource {
  id: string;
  title: string;
  reference: string;
  official: boolean;
}

export interface CountryRuleLine {
  code: string;
  name: string;
  kind: "employee_contribution" | "employer_contribution" | "payroll_levy" | "tax_credit";
  authority: string;
  base: string;
  rate_ppm: number | null;
  amount_minor: number | null;
  base_ceiling_minor: number | null;
  amount_floor_minor: number | null;
  amount_cap_minor: number | null;
  applies_to: "all" | "local_staff" | "expatriates";
  tax_deductible: boolean;
  due: string;
  source: string;
}

export interface CountryRules {
  rule_set_id: string;
  income_tax: {
    code: string;
    name: string;
    authority: string;
    method: string;
    bands: { up_to_minor: number | null; rate_ppm: number }[];
    due: string;
    source: string;
  };
  lines: CountryRuleLine[];
}

// The rules that take over when the current ones end: the settings they
// add, and any missing on the day they start.
export interface UpcomingTaxRules {
  rule_set_id: string;
  effective_from: string;
  effective_to: string | null;
  settings: TaxSetting[];
  missing: string[];
}

export interface TaxSettings {
  country_code: string;
  country_name: string;
  currency: string;
  // False where the country's rules take no Tax Settings (Nigeria).
  applies: boolean;
  rule_set_id: string | null;
  effective_from: string | null;
  effective_to: string | null;
  approved_by: string | null;
  approved_on: string | null;
  approval_basis: "owner_approved" | "adviser_reviewed" | null;
  summary: string[];
  settings: TaxSetting[];
  missing: string[];
  history: TaxSettingEntry[];
  sources: TaxSource[];
  locked_through: string | null;
  rules: CountryRules | null;
  rules_problem: string | null;
  upcoming?: UpcomingTaxRules | null;
}

export interface TaxSettingsUpdateBody {
  effective_from: string;
  values: Record<string, string>;
  note?: string | null;
}

// GET /organisation/countries — public, for the sign-up form.
export interface SignupCountry {
  code: string;
  name: string;
  currency: string;
  status: CountryTaxStatus;
  selectable: boolean;
  payroll_available: boolean;
}

export interface PayeEstimateRequestBody {
  annual_gross_minor: number;
  annual_rent_minor?: number;
}

export interface PayeEstimateOut {
  rule_version_id: string;
  basic_minor: number;
  housing_minor: number;
  transport_minor: number;
  gross_annual_minor: number;
  pension_employee_annual_minor: number;
  nhf_annual_minor: number;
  rent_relief_annual_minor: number;
  chargeable_income_annual_minor: number;
  paye_annual_minor: number;
  paye_monthly_minor: number;
  net_annual_minor: number;
  net_monthly_minor: number;
}

export interface Organisation {
  id: string;
  name: string;
  rc_number: string | null;
  company_tin: string | null;
  address: string | null;
  default_pay_frequency: PayFrequency;
  default_pfa: string | null;
  states_of_operation: string[];
  // The country whose statutory rules the organisation runs on; its
  // currency follows from it.
  country_code: string;
  country_name: string;
  currency: string;
}

export interface OrganisationUpdateBody {
  name?: string;
  rc_number?: string;
  company_tin?: string;
  address?: string;
  default_pay_frequency?: PayFrequency;
  default_pfa?: string;
  states_of_operation?: string[];
  country_code?: string;
}

export interface OrganisationSignupBody {
  org_name: string;
  org_address?: string;
  admin_email: string;
  admin_password: string;
  country_code?: string;
}

export interface OrganisationSignupOut {
  org_id: string;
  account_id: string;
  email: string;
}

export type TaskStatus = "todo" | "in_progress" | "done" | "cancelled";
export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  assigned_to_account_id: string;
  assigned_to_email: string;
  created_by_account_id: string;
  created_by_email: string;
  related_employee_id: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface TaskCreateBody {
  title: string;
  description?: string;
  assigned_to_account_id?: string;
  priority?: TaskPriority;
  due_date?: string;
  related_employee_id?: string;
}

export interface TaskUpdateBody {
  title?: string;
  description?: string;
  assigned_to_account_id?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due_date?: string;
}

// --- inventory ---
// Quantities travel as decimal strings (the backend's NUMERIC(18,4)), never
// floats. Value and cost fields are null unless the caller holds
// inventory.valuation.

export type InventoryItemType = "stock" | "consumable" | "non_stock" | "service";

export type StockMovementType =
  | "opening_balance"
  | "adjustment_gain"
  | "adjustment_loss"
  | "reversal"
  | "receipt"
  | "issue"
  | "transfer_out"
  | "transfer_in";

export type StockSourceType =
  | "inventory_adjustment"
  | "goods_receipt"
  | "stock_issue"
  | "stock_transfer"
  | "stocktake";

export type InventoryAdjustmentReason =
  | "opening_balance"
  | "found"
  | "damage"
  | "expiry"
  | "loss"
  | "write_off"
  | "correction";

export type InventoryAdjustmentStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "posted"
  | "reversed";

export interface InventorySettings {
  enabled: boolean;
  costing_method: string;
  // Basis points of the ordered quantity (500 = 5%).
  over_receipt_tolerance_bp: number;
  // Gains at or above this value need approval; null = never (D8).
  adjustment_gain_approval_limit_minor: number | null;
  require_issue_approval: boolean;
  require_transfer_approval: boolean;
  // Phase 3: posted documents also post journals, since gl_started_at.
  post_to_gl: boolean;
  gl_started_at: string | null;
}

export type InventorySettingsUpdateBody = Partial<
  Omit<InventorySettings, "costing_method" | "post_to_gl" | "gl_started_at">
>;

export type InventoryDocumentType =
  | "goods_receipt"
  | "stock_issue"
  | "stock_adjustment"
  | "stock_transfer"
  | "stocktake";

// Inventory against the GL; both differences are zero while every stock
// change has posted its journal.
export interface InventoryReconciliation {
  post_to_gl: boolean;
  gl_started_at: string | null;
  lock_date: string | null;
  stock_value_minor: number;
  gl_inventory_minor: number;
  inventory_difference_minor: number;
  unbilled_receipts: number;
  unbilled_receipts_minor: number;
  gl_grni_minor: number;
  grni_difference_minor: number;
}

export interface InventoryCategory {
  id: string;
  name: string;
  parent_id: string | null;
  is_active: boolean;
  // D18: the expense account issues from this category are charged to;
  // null inherits the parent's, then inventory_consumption.
  expense_account_code: string | null;
  created_at: string;
}

export interface InventoryCategoryBody {
  name?: string;
  parent_id?: string | null;
  is_active?: boolean;
  expense_account_code?: string | null;
}

export interface InventoryUnit {
  id: string;
  code: string;
  name: string;
  allows_fraction: boolean;
  is_active: boolean;
}

export interface InventoryUnitCreateBody {
  code: string;
  name: string;
  allows_fraction: boolean;
}

export interface InventoryUnitUpdateBody {
  name?: string;
  allows_fraction?: boolean;
  is_active?: boolean;
}

export interface InventoryItemUnit {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  factor_to_base: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  item_type: InventoryItemType;
  category_id: string | null;
  category_name: string | null;
  base_unit_id: string;
  base_unit_code: string;
  base_unit_allows_fraction: boolean;
  reorder_level: string | null;
  max_level: string | null;
  default_cost_minor: number | null;
  preferred_vendor_id: string | null;
  barcode: string | null;
  is_active: boolean;
  // Phase 4 (D9): lot numbers, and per-lot expiry dates. Frozen once used.
  track_lots: boolean;
  track_expiry: boolean;
  created_at: string;
  units: InventoryItemUnit[];
  quantity_on_hand: string;
  value_minor: number | null;
  average_cost_minor: number | null;
}

export interface InventoryItemBody {
  sku?: string;
  name?: string;
  item_type?: InventoryItemType;
  base_unit_id?: string;
  description?: string | null;
  category_id?: string | null;
  reorder_level?: string | null;
  max_level?: string | null;
  default_cost_minor?: number | null;
  preferred_vendor_id?: string | null;
  barcode?: string | null;
  is_active?: boolean;
  track_lots?: boolean;
  track_expiry?: boolean;
}

export interface InventoryWarehouse {
  id: string;
  code: string;
  name: string;
  branch_id: string | null;
  address: string | null;
  is_active: boolean;
  created_at: string;
}

export interface InventoryWarehouseBody {
  code?: string;
  name?: string;
  branch_id?: string | null;
  address?: string | null;
  is_active?: boolean;
}

export interface InventoryAdjustmentLineInput {
  item_id: string;
  unit_id?: string | null;
  quantity: string;
  unit_cost_minor?: number | null;
  notes?: string | null;
  lot_number?: string | null;
  expiry_date?: string | null;
}

export interface InventoryAdjustmentBody {
  warehouse_id: string;
  reason: InventoryAdjustmentReason;
  adjustment_date: string;
  notes?: string | null;
  lines: InventoryAdjustmentLineInput[];
}

export interface InventoryAdjustmentLine {
  id: string;
  line_no: number;
  item_id: string;
  item_sku: string;
  item_name: string;
  unit_id: string;
  unit_code: string;
  quantity: string;
  quantity_base: string | null;
  unit_cost_minor: number | null;
  notes: string | null;
  lot_number: string | null;
  expiry_date: string | null;
}

export interface InventoryAdjustment {
  id: string;
  adjustment_number: string;
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  reason: InventoryAdjustmentReason;
  adjustment_date: string;
  notes: string | null;
  status: InventoryAdjustmentStatus;
  requires_approval: boolean;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  posted_at: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  line_count: number;
  lines: InventoryAdjustmentLine[] | null;
  value_minor: number | null;
}

export interface InventoryStockRow {
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  quantity: string;
  reorder_level: string | null;
  value_minor: number | null;
}

export interface InventoryMovement {
  id: string;
  entry_date: string;
  created_at: string;
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  warehouse_id: string;
  warehouse_code: string;
  movement_type: StockMovementType;
  quantity: string;
  value_minor: number | null;
  unit_cost_minor: number | null;
  source_type: StockSourceType;
  source_id: string;
  source_number: string | null;
  reversal_of_id: string | null;
  reason: string | null;
  lot_id?: string | null;
  lot_number?: string | null;
}

export interface InventoryMovementPage {
  items: InventoryMovement[];
  total: number;
}

export interface InventorySummary {
  enabled: boolean;
  tracked_items: number;
  out_of_stock: number;
  low_stock: number;
  active_warehouses: number;
  draft_adjustments: number;
  pending_approvals: number;
  open_purchase_orders: number;
  transfers_in_transit: number;
  total_value_minor: number | null;
  recent_movements: InventoryMovement[];
}

// --- inventory operations (Phase 2) ---

export type PurchaseOrderStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "issued"
  | "partially_received"
  | "received"
  | "closed"
  | "cancelled";

export type GoodsReceiptStatus = "draft" | "posted" | "reversed";

export type StockIssueStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "posted"
  | "reversed"
  | "cancelled";

export type StockTransferStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "in_transit"
  | "received"
  | "cancelled";

export interface PurchaseOrderLineInput {
  item_id: string;
  unit_id?: string | null;
  quantity: string;
  unit_price_minor: number;
  discount_minor?: number;
  tax_minor?: number;
  notes?: string | null;
}

export interface PurchaseOrderBody {
  vendor_id: string;
  warehouse_id?: string | null;
  order_date: string;
  expected_date?: string | null;
  vendor_reference?: string | null;
  notes?: string | null;
  lines: PurchaseOrderLineInput[];
}

export interface PurchaseOrderLine {
  id: string;
  line_no: number;
  item_id: string;
  item_sku: string;
  item_name: string;
  item_type: InventoryItemType;
  unit_id: string;
  unit_code: string;
  base_unit_code: string;
  quantity: string;
  quantity_base: string;
  unit_price_minor: number;
  discount_minor: number;
  tax_minor: number;
  net_minor: number;
  total_minor: number;
  received_quantity_base: string;
  outstanding_quantity_base: string;
  notes: string | null;
}

export interface GoodsReceiptBrief {
  id: string;
  grn_number: string;
  receipt_date: string;
  status: GoodsReceiptStatus;
  warehouse_code: string;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  vendor_id: string;
  vendor_name: string;
  warehouse_id: string | null;
  warehouse_code: string | null;
  order_date: string;
  expected_date: string | null;
  vendor_reference: string | null;
  notes: string | null;
  status: PurchaseOrderStatus;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  issued_at: string | null;
  closed_at: string | null;
  close_reason: string | null;
  line_count: number;
  subtotal_minor: number;
  tax_minor: number;
  total_minor: number;
  lines: PurchaseOrderLine[] | null;
  receipts: GoodsReceiptBrief[] | null;
}

export interface GoodsReceiptLineInput {
  po_line_id: string;
  accepted_quantity: string;
  rejected_quantity?: string;
  rejection_reason?: string | null;
  notes?: string | null;
  lot_number?: string | null;
  expiry_date?: string | null;
}

export interface GoodsReceiptBody {
  purchase_order_id: string;
  warehouse_id: string;
  receipt_date: string;
  supplier_reference?: string | null;
  notes?: string | null;
  lines: GoodsReceiptLineInput[];
}

export interface GoodsReceiptLine {
  id: string;
  line_no: number;
  po_line_id: string;
  item_id: string;
  item_sku: string;
  item_name: string;
  unit_code: string;
  base_unit_code: string;
  accepted_quantity: string;
  rejected_quantity: string;
  accepted_quantity_base: string;
  rejection_reason: string | null;
  notes: string | null;
  lot_number: string | null;
  expiry_date: string | null;
}

export interface GoodsReceipt {
  id: string;
  grn_number: string;
  purchase_order_id: string;
  po_number: string;
  vendor_name: string;
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  receipt_date: string;
  supplier_reference: string | null;
  notes: string | null;
  status: GoodsReceiptStatus;
  created_at: string;
  posted_at: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  line_count: number;
  lines: GoodsReceiptLine[] | null;
  value_minor: number | null;
  vendor_id: string;
  // D2: what the receipt accrued to goods received not invoiced
  // (valuation holders only), and the bill that invoices it.
  accrued_minor: number | null;
  bill_id: string | null;
  bill_number: string | null;
  bill_status: BillStatus | null;
}

export interface StockLineInput {
  item_id: string;
  unit_id?: string | null;
  quantity: string;
  notes?: string | null;
}

export interface StockLine {
  id: string;
  line_no: number;
  item_id: string;
  item_sku: string;
  item_name: string;
  unit_id: string;
  unit_code: string;
  base_unit_code: string;
  quantity: string;
  quantity_base: string | null;
  notes: string | null;
}

export interface StockIssueBody {
  warehouse_id: string;
  department_id?: string | null;
  branch_id?: string | null;
  requested_by_employee_id?: string | null;
  issue_date: string;
  purpose: string;
  notes?: string | null;
  lines: StockLineInput[];
}

export interface StockIssue {
  id: string;
  issue_number: string;
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  department_id: string | null;
  department_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  requested_by_employee_id: string | null;
  requested_by_name: string | null;
  issue_date: string;
  purpose: string;
  notes: string | null;
  status: StockIssueStatus;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  posted_at: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  cancelled_at: string | null;
  line_count: number;
  lines: StockLine[] | null;
  value_minor: number | null;
}

export interface IssueDepartment {
  id: string;
  name: string;
}

export interface IssueBranch {
  id: string;
  name: string;
}

export interface StockTransferBody {
  from_warehouse_id: string;
  to_warehouse_id: string;
  transfer_date: string;
  notes?: string | null;
  lines: StockLineInput[];
}

export interface StockTransferLine extends StockLine {
  dispatched_quantity_base: string | null;
  received_quantity_base: string | null;
}

export interface StockTransfer {
  id: string;
  transfer_number: string;
  from_warehouse_id: string;
  from_warehouse_code: string;
  from_warehouse_name: string;
  to_warehouse_id: string;
  to_warehouse_code: string;
  to_warehouse_name: string;
  transfer_date: string;
  notes: string | null;
  status: StockTransferStatus;
  discrepancy_reason: string | null;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  dispatched_at: string | null;
  received_at: string | null;
  cancelled_at: string | null;
  line_count: number;
  lines: StockTransferLine[] | null;
}

export interface TransferReceiveBody {
  receipt_date?: string | null;
  lines: { line_id: string; received_quantity_base: string }[];
  discrepancy_reason?: string | null;
}

// --- inventory stock control (Phase 4) ---

export interface InventoryLotStock {
  lot_id: string;
  lot_number: string;
  expiry_date: string | null;
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  warehouse_id: string;
  warehouse_code: string;
  quantity: string;
  expired: boolean;
  days_to_expiry: number | null;
  value_minor: number | null;
}

export type StocktakeStatus =
  | "draft"
  | "counting"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "posted"
  | "cancelled";

export interface StocktakeBody {
  warehouse_id: string;
  count_date: string;
  category_id?: string | null;
  notes?: string | null;
}

export interface StocktakeCountInput {
  line_id: string;
  counted_quantity: string | null;
  notes?: string | null;
}

export interface StocktakeLineAddBody {
  item_id: string;
  counted_quantity: string;
  lot_number?: string | null;
  expiry_date?: string | null;
  notes?: string | null;
}

export interface StocktakeLine {
  id: string;
  line_no: number;
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  base_unit_allows_fraction: boolean;
  lot_id: string | null;
  lot_number: string | null;
  expiry_date: string | null;
  expected_quantity: string;
  counted_quantity: string | null;
  variance: string | null;
  variance_value_minor: number | null;
  added_during_count: boolean;
  notes: string | null;
}

export interface Stocktake {
  id: string;
  stocktake_number: string;
  warehouse_id: string;
  warehouse_code: string;
  warehouse_name: string;
  category_id: string | null;
  category_name: string | null;
  count_date: string;
  notes: string | null;
  status: StocktakeStatus;
  cutoff_at: string | null;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  posted_at: string | null;
  cancelled_at: string | null;
  line_count: number;
  counted_count: number;
  variance_count: number;
  gain_value_minor: number | null;
  loss_value_minor: number | null;
  needs_approval: boolean | null;
  lines: StocktakeLine[] | null;
}

export interface ReorderSuggestion {
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  reorder_level: string;
  max_level: string | null;
  on_hand: string;
  expired: string;
  on_order: string;
  available: string;
  suggested_quantity: string;
  preferred_vendor_id: string | null;
  preferred_vendor_name: string | null;
  last_unit_cost_minor: number | null;
  estimated_cost_minor: number | null;
}

export interface ValuationRow {
  item_id: string;
  sku: string;
  item_name: string;
  category_name: string | null;
  base_unit_code: string;
  warehouse_id: string | null;
  warehouse_code: string | null;
  quantity: string;
  value_minor: number;
  average_cost_minor: number | null;
}

export interface ValuationReport {
  as_of: string;
  by_warehouse: boolean;
  rows: ValuationRow[];
  total_quantity: string;
  total_value_minor: number;
  posts_to_gl: boolean;
  gl_started_at: string | null;
  gl_balance_minor: number | null;
  difference_minor: number | null;
}

export interface MovementSummaryRow {
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  opening_quantity: string;
  received: string;
  issued: string;
  transferred_in: string;
  transferred_out: string;
  adjusted: string;
  reversed: string;
  closing_quantity: string;
  opening_value_minor: number | null;
  closing_value_minor: number | null;
}

export interface MovementSummary {
  date_from: string;
  date_to: string;
  warehouse_id: string | null;
  rows: MovementSummaryRow[];
}

export interface VarianceRow {
  entry_date: string;
  source_type: string;
  source_id: string;
  source_number: string | null;
  reason: string | null;
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  warehouse_code: string;
  lot_number: string | null;
  movement_type: StockMovementType;
  quantity: string;
  value_minor: number | null;
}

export interface VarianceReport {
  date_from: string;
  date_to: string;
  rows: VarianceRow[];
  gain_value_minor: number | null;
  loss_value_minor: number | null;
}

export interface ExpiryReport {
  as_of: string;
  within_days: number;
  rows: InventoryLotStock[];
  expired_value_minor: number | null;
  expiring_value_minor: number | null;
}

export interface OutstandingOrderRow {
  purchase_order_id: string;
  po_number: string;
  vendor_name: string;
  order_date: string;
  expected_date: string | null;
  status: string;
  item_id: string;
  sku: string;
  item_name: string;
  base_unit_code: string;
  ordered: string;
  received: string;
  outstanding: string;
  outstanding_value_minor: number;
}

export interface OutstandingOrders {
  rows: OutstandingOrderRow[];
  total_value_minor: number;
}

export type InventoryReportFormat = "csv" | "pdf";

export interface InvoiceReceipt {
  id: string;
  payment_date: string;
  amount_minor: number;
  cash_account_code: string;
  reversed: boolean;
  reversal_id: string | null;
  description: string;
}
export interface InvoicePayments {
  invoice_id: string;
  total_minor: number;
  amount_received_minor: number;
  balance_due_minor: number;
  payments: InvoiceReceipt[];
}


export interface PayrollOperationalReportLine {
  statement_line_id: string;
  statement_date: string;
  description: string;
  statement_amount_minor: number;
  allocated_minor: number;
  unallocated_minor: number;
  settlement_status: "fully_settled" | "partially_settled" | "unmatched";
  open_exception_count: number;
}

export interface PayrollOperationalReportSession {
  id: string;
  statement_start_date: string;
  statement_end_date: string;
  status: string;
  opening_balance_minor: number;
  closing_balance_minor: number;
  completed_at: string | null;
}

export interface PayrollOperationalReport {
  bank_account_id: string;
  generated_at: string;
  start_date: string;
  end_date: string;
  statement_line_count: number;
  fully_settled_line_count: number;
  partially_settled_line_count: number;
  unmatched_line_count: number;
  statement_amount_minor: number;
  allocated_minor: number;
  unallocated_minor: number;
  open_exception_count: number;
  open_exception_amount_minor: number;
  resolved_exception_count: number;
  resolved_exception_amount_minor: number;
  open_session_count: number;
  completed_session_count: number;
  lines: PayrollOperationalReportLine[];
  sessions: PayrollOperationalReportSession[];
}

export interface PayrollReconciliationException {
  id: string;
  org_id: string;
  bank_account_id: string;
  statement_line_id: string;
  exception_type: string;
  description: string;
  amount_minor: number;
  status: "open" | "resolved";
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

/** GET /company-bank-accounts/{id}/payroll-exceptions/summary. Exceptions,
 * payroll lines and allocations are filtered by statement date. */
export interface PayrollReconciliationExceptionSummary {
  total_count: number;
  open_count: number;
  resolved_count: number;
  open_exposure_minor: number;
  resolved_amount_minor: number;
  exception_type_counts: Record<string, number>;
  payroll_statement_line_count: number;
  unmatched_statement_line_count: number;
  allocation_count: number;
  allocated_minor: number;
  unallocated_minor: number;
  partial_settlement_count: number;
  overallocated_exception_count: number;
}
