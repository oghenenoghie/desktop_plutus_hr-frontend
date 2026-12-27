"use client";

import { useMemo, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { membershipsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import { ROLE_LABELS } from "@/lib/nav";
import type { MembershipCreateOut, MembershipRoleUpdateOut, Permission, Role } from "@/lib/types";

const ALL_PERMISSIONS: Permission[] = [
  "employees.view",
  "employees.manage",
  "payroll.run",
  "payroll.approve",
  "accounting.manage",
  "recruitment.manage",
  "performance.manage",
  "reports.view",
  "settings.manage",
  "inventory.view",
  "inventory.manage",
  "inventory.adjust",
  "inventory.valuation",
  "inventory.purchase",
  "inventory.approve",
  "inventory.receive",
  "inventory.issue",
  "inventory.transfer",
  "inventory.request",
  "analytics.view",
  "analytics.workforce.view",
  "analytics.payroll.view",
  "analytics.attendance.view",
  "analytics.leave.view",
  "analytics.recruitment.view",
  "analytics.performance.view",
  "analytics.compliance.view",
  "analytics.financial.view",
  "analytics.reports.export",
  "accounting.view",
  "accounting.financial_statements.view",
  "accounting.payables.manage",
  "accounting.receivables.manage",
  "accounting.banking.manage",
  "accounting.assets.manage",
  "accounting.budgets.manage",
  "accounting.close_period",
  "accounting.settings.manage",
  "tax.settings.manage",
  "tax.remittances.manage",
  "expenses.view",
  "expenses.manage",
  "audit.view",
];

// The team-invite flow grants Super Admin/Payroll Manager/HR Manager/
// Accountant/Auditor/Manager to a new login. Employee is deliberately
// excluded — that invite stays tied to a specific employee record via
// employees/[id]/edit — and so is Department Manager, which is granted
// from the department it heads (alongside its manager_id assignment)
// since it only makes sense attached to an existing employee record.
const ROLES: Role[] = ["admin", "payroll_manager", "accountant", "hr_manager", "manager", "auditor"];

// Changing an existing member's role can go anywhere the New User invite
// can, plus back down to Employee — the plain-worker floor most demotions
// land on. Department Manager stays out here too, same reasoning as above.
const ROLE_CHANGE_OPTIONS: Role[] = [...ROLES, "employee"];

export default function PermissionsPage() {
  const memberships = useApiResource(() => membershipsApi.list());
  const [membershipId, setMembershipId] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<MembershipCreateOut | null>(null);
  const [roleChanged, setRoleChanged] = useState<MembershipRoleUpdateOut | null>(null);
  const memberList = useMemo(() => memberships.data ?? [], [memberships.data]);
  const roleCount = new Set(memberList.map((membership) => membership.role)).size;
  const filteredMembers = useMemo(() => {
    const term = memberSearch.trim().toLocaleLowerCase();
    return memberList.filter((membership) =>
      !term || membership.email.toLocaleLowerCase().includes(term) || ROLE_LABELS[membership.role].toLocaleLowerCase().includes(term),
    );
  }, [memberList, memberSearch]);
  const selected = memberList.find((m) => m.id === membershipId) ?? null;

  return (
    <div>
      <PageHeader
        title="Permissions"
        subtitle="Fine-grained permission overrides layered on top of each membership's role"
        action={<Button onClick={() => setCreating(true)}>New User</Button>}
      />

      <section aria-label="Access management overview" className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card className="p-4">
          <p className="text-micro font-bold uppercase tracking-[0.03em] text-ink-soft">Workspace members</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">{memberList.length}</p>
          <p className="mt-1 text-caption text-ink-soft">Accounts available for access review</p>
        </Card>
        <Card className="p-4">
          <p className="text-micro font-bold uppercase tracking-[0.03em] text-ink-soft">Roles in use</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">{roleCount}</p>
          <p className="mt-1 text-caption text-ink-soft">Distinct assigned role types</p>
        </Card>
      </section>

      <Card className="mb-6">
        {memberships.loading ? <LoadingState /> : null}
        {memberships.error ? <ErrorState message={memberships.error} /> : null}
        {memberships.data && memberList.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <Label htmlFor="member-search">Find a member</Label>
                <Input
                  id="member-search"
                  value={memberSearch}
                  onChange={(event) => {
                    setMemberSearch(event.target.value);
                    setMembershipId("");
                  }}
                  placeholder="Search by email or role"
                  aria-label="Search workspace members by email or role"
                />
              </div>
              <span className="whitespace-nowrap text-caption font-bold text-ink-soft" aria-live="polite">
                {filteredMembers.length} of {memberList.length} members
              </span>
            </div>
            <Select id="membership" aria-label="Member" value={membershipId} onChange={(event) => setMembershipId(event.target.value)}>
              <option value="">Select a member</option>
              {filteredMembers.map((membership) => (
                <option key={membership.id} value={membership.id}>
                  {membership.email} · {ROLE_LABELS[membership.role]}
                </option>
              ))}
            </Select>
            {filteredMembers.length === 0 ? (
              <EmptyState label="No members match your search. Try another email or role." />
            ) : null}
          </div>
        ) : null}
        {memberships.data && memberList.length === 0 ? (
          <EmptyState label="No workspace members are available for access management." />
        ) : null}
      </Card>

      {selected ? (
        <ChangeRole
          key={selected.id}
          membershipId={selected.id}
          currentRole={selected.role}
          onChanged={(result) => {
            setRoleChanged(result);
            memberships.reload();
          }}
        />
      ) : null}

      {selected ? <MembershipPermissions membershipId={selected.id} role={selected.role} /> : null}

      {creating ? (
        <NewUserModal
          onClose={() => setCreating(false)}
          onCreated={(membership) => {
            setCreating(false);
            setCreated(membership);
            memberships.reload();
          }}
        />
      ) : null}

      {created ? <NewUserCredentialsDialog membership={created} onClose={() => setCreated(null)} /> : null}

      {roleChanged ? <RoleChangedDialog result={roleChanged} onClose={() => setRoleChanged(null)} /> : null}
    </div>
  );
}

function ChangeRole({
  membershipId,
  currentRole,
  onChanged,
}: {
  membershipId: string;
  currentRole: Role;
  onChanged: (result: MembershipRoleUpdateOut) => void;
}) {
  const { showToast } = useToast();
  const [role, setRole] = useState<Role>(currentRole);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (role === currentRole) return;
    setSubmitting(true);
    try {
      const result = await membershipsApi.updateRole(membershipId, role);
      showToast(`Role changed to ${ROLE_LABELS[role]}`, "good");
      onChanged(result);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setRole(currentRole);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader
        title="Role"
        subtitle="Changing this replaces the member's coarse role outright — it's the only way to promote or demote someone after their login already exists. Takes effect on their next sign-in."
      />
      <form onSubmit={onSubmit} className="flex items-end gap-3">
        <div className="w-64">
          <Label htmlFor="member-role">Role</Label>
          <Select id="member-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ROLE_CHANGE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" disabled={submitting || role === currentRole}>
          {submitting ? "Updating…" : "Update Role"}
        </Button>
      </form>
    </Card>
  );
}

function RoleChangedDialog({ result, onClose }: { result: MembershipRoleUpdateOut; onClose: () => void }) {
  return (
    <Modal title="Role Updated" onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-body text-ink-soft">
          <span className="font-bold text-ink">{result.email}</span> is now{" "}
          <span className="font-bold text-ink">{ROLE_LABELS[result.role]}</span>.
        </p>
        <p className="text-caption text-ink-soft">
          The new role takes effect the next time {result.email} signs in.
        </p>
        <div className="mt-auto flex justify-end pt-4">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}

function NewUserModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (membership: MembershipCreateOut) => void;
}) {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("employee");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const membership = await membershipsApi.create({ email, password, role });
      showToast("User created", "good");
      onCreated(membership);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New User" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="new-user-email">Email</Label>
          <Input
            id="new-user-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
            required
          />
        </div>
        <div>
          <Label htmlFor="new-user-password">Initial Password</Label>
          <Input
            id="new-user-password"
            type="text"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />
        </div>
        <div>
          <Label htmlFor="new-user-role">Role</Label>
          <Select id="new-user-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        </div>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create User"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function NewUserCredentialsDialog({
  membership,
  onClose,
}: {
  membership: MembershipCreateOut;
  onClose: () => void;
}) {
  return (
    <Modal title="User Created" onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-body text-ink-soft">
          Share these sign-in details with <span className="font-bold text-ink">{membership.email}</span> now —
          they won&apos;t be shown again.
        </p>
        <dl className="grid grid-cols-[120px_1fr] gap-y-2.5 text-body">
          <dt className="text-ink-soft">Email</dt>
          <dd className="font-mono font-bold">{membership.email}</dd>
          <dt className="text-ink-soft">Role</dt>
          <dd className="font-bold">{ROLE_LABELS[membership.role]}</dd>
        </dl>
        <p className="text-caption text-ink-soft">
          They can turn on multi-factor authentication anytime from Security &amp; Access.
        </p>
        <div className="mt-auto flex justify-end pt-4">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}

function MembershipPermissions({ membershipId, role }: { membershipId: string; role: Role }) {
  const { showToast } = useToast();
  const effective = useApiResource(() => membershipsApi.effectivePermissions(membershipId), [membershipId]);
  const [pendingPermission, setPendingPermission] = useState<Permission | null>(null);

  const granted = new Set(effective.data?.permissions ?? []);

  async function toggle(permission: Permission, isGranted: boolean) {
    setPendingPermission(permission);
    try {
      await membershipsApi.setOverride(membershipId, { permission, granted: !isGranted });
      effective.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    } finally {
      setPendingPermission(null);
    }
  }

  async function resetToDefault(permission: Permission) {
    setPendingPermission(permission);
    try {
      await membershipsApi.clearOverride(membershipId, permission);
      effective.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    } finally {
      setPendingPermission(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Effective Permissions"
        subtitle={`Base role: ${ROLE_LABELS[role]} — toggling here adds a per-membership override, it doesn't change the role`}
      />
      {effective.loading ? <LoadingState /> : null}
      {effective.error ? <ErrorState message={effective.error} /> : null}
      {effective.data ? (
        <div className="flex flex-col gap-2">
          {ALL_PERMISSIONS.map((permission) => {
            const isGranted = granted.has(permission);
            return (
              <div
                key={permission}
                className="flex items-center justify-between rounded-panel border border-border px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-caption text-ink">{permission}</span>
                  <Badge tone={isGranted ? "good" : "neutral"}>{isGranted ? "Granted" : "Not granted"}</Badge>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="md"
                    variant="secondary"
                    disabled={pendingPermission === permission}
                    onClick={() => resetToDefault(permission)}
                  >
                    Reset to Default
                  </Button>
                  <Button
                    size="md"
                    variant="secondary"
                    disabled={pendingPermission === permission}
                    onClick={() => toggle(permission, isGranted)}
                  >
                    {isGranted ? "Revoke" : "Grant"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      {effective.data && effective.data.permissions.length === 0 ? (
        <EmptyState label="No permissions granted to this membership." />
      ) : null}
    </Card>
  );
}
