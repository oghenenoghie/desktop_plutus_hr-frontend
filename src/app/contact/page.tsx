"use client";

import Link from "next/link";
import { ArrowLeft, Copy, Mail, Phone } from "lucide-react";

import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth/auth-context";
import { homeForRole } from "@/lib/auth/auth-gate";
import { DEVELOPER_CONTACT } from "@/lib/contact";

const ROWS = [
  {
    icon: Mail,
    label: "Email",
    display: DEVELOPER_CONTACT.email,
    value: DEVELOPER_CONTACT.email as string,
    href: `mailto:${DEVELOPER_CONTACT.email}`,
  },
  ...DEVELOPER_CONTACT.phones.map((phone) => ({
    icon: Phone,
    label: `Phone, ${phone.region}`,
    display: phone.display,
    value: phone.value as string,
    href: `tel:${phone.value}`,
  })),
];

// Outside the signed-in shell on purpose: someone who can't sign in needs
// these details most, and every role (employees included) can open it.
export default function ContactPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`Copied ${value}`, "good");
    } catch {
      showToast("Couldn’t copy. Select the text and copy it instead.", "bad");
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-xl">
        <Link
          href={user ? homeForRole(user.role) : "/login"}
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-btn text-body font-extrabold text-primary hover:underline"
        >
          <ArrowLeft size={16} strokeWidth={2.5} aria-hidden="true" />
          {user ? "Back to Plutus" : "Back to sign in"}
        </Link>
        <div className="rounded-card border border-border bg-surface p-5 sm:p-7">
          <p className="text-micro font-extrabold uppercase tracking-[0.1em] text-primary">Developer contact</p>
          <h1 className="mt-1 text-page font-extrabold leading-tight tracking-tight text-ink">
            Contact {DEVELOPER_CONTACT.name}
          </h1>
          <p className="mt-2 text-body font-semibold leading-6 text-ink-soft">
            We develop and support Plutus. Call or email us about a problem, a question or your account.
          </p>
          <ul className="mt-5 divide-y divide-border border-t border-border">
            {ROWS.map(({ icon: Icon, label, display, value, href }) => (
              <li key={value} className="flex items-center gap-3 py-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-btn bg-primary-tint text-primary">
                  <Icon size={18} strokeWidth={2.25} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-caption font-semibold text-ink-soft">{label}</div>
                  <a href={href} className="break-words text-title font-extrabold text-ink hover:text-primary hover:underline">
                    {display}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => copy(value)}
                  aria-label={`Copy ${display}`}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-btn text-ink-soft hover:bg-bg hover:text-ink"
                >
                  <Copy size={18} strokeWidth={2.25} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
