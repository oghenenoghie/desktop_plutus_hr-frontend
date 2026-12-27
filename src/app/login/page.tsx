"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useAuth } from "@/lib/auth/auth-context";
import { homeForRole } from "@/lib/auth/auth-gate";
import { ApiError } from "@/lib/api/client";

// Matches app/api/v1/auth.py's structured 401 for a TOTP-enrolled account
// that submitted no code — distinct from a plain-string error, which is a
// real failure (wrong credentials, wrong code).
function isTotpRequired(detail: unknown): boolean {
  return (
    typeof detail === "object" &&
    detail !== null &&
    "code" in detail &&
    (detail as { code?: unknown }).code === "totp_required"
  );
}

export default function LoginPage() {
  const { login, status, user } = useAuth();
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [orgId, setOrgId] = useState("");
  const [showOrgField, setShowOrgField] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const totpInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(homeForRole(user.role));
    }
  }, [status, user, router]);

  useEffect(() => {
    if (mfaRequired) totpInputRef.current?.focus();
  }, [mfaRequired]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const me = await login({ identifier, password, totpCode, orgId });
      router.replace(homeForRole(me.role));
    } catch (err) {
      if (err instanceof ApiError && isTotpRequired(err.detail)) {
        setMfaRequired(true);
      } else {
        setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Unable to sign in.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-[380px] rounded-lg border border-border bg-surface p-8">
        <div className="mb-1 text-title font-extrabold tracking-tight text-ink">Plutus Technologies</div>
        <h1 className="mt-3 text-heading font-extrabold text-ink">Sign in to your workspace</h1>
        <p className="mt-1 text-caption text-ink-soft">
          The compliance-native payroll platform for Nigeria and Africa.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <Label htmlFor="identifier">Email or Employee ID</Label>
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              required
              disabled={mfaRequired}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@company.com or ABCD2345"
            />
          </div>

          <div>
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={mfaRequired}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {mfaRequired ? (
            <div>
              <Label htmlFor="totp">Authenticator code</Label>
              <p className="mb-1.5 text-caption text-ink-soft">
                Enter the 6-digit code from your authenticator app to finish signing in.
              </p>
              <Input
                id="totp"
                ref={totpInputRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit code"
              />
              <button
                type="button"
                onClick={() => {
                  setMfaRequired(false);
                  setTotpCode("");
                  setError(null);
                }}
                className="mt-1.5 text-caption font-bold text-primary hover:underline"
              >
                Use a different account
              </button>
            </div>
          ) : null}

          {!mfaRequired &&
            (showOrgField ? (
              <div>
                <Label htmlFor="org">Organisation ID</Label>
                <Input
                  id="org"
                  value={orgId}
                  onChange={(e) => setOrgId(e.target.value)}
                  placeholder="org-uuid"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowOrgField(true)}
                className="text-caption font-bold text-primary hover:underline"
              >
                Belong to multiple organisations?
              </button>
            ))}

          {error ? (
            <div className="rounded-panel bg-bad-tint px-3 py-2.5 text-caption font-bold text-bad-ink">
              {error}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? "Signing in…" : mfaRequired ? "Verify code" : "Sign in"}
          </Button>
        </form>

        <p className="mt-5 text-center text-caption text-ink-soft">
          New company?{" "}
          <Link href="/signup" className="font-bold text-primary hover:underline">
            Set up your workspace
          </Link>
        </p>
        <p className="mt-2 text-center text-caption text-ink-soft">
          Trouble signing in?{" "}
          <Link href="/contact" className="font-bold text-primary hover:underline">
            Contact us
          </Link>
        </p>
      </div>
    </div>
  );
}
