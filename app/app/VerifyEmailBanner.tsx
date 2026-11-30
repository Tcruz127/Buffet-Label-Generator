"use client";

import { useState, useTransition } from "react";
import { resendVerificationEmail } from "./resendVerification";

/**
 * Dashboard notice for unverified accounts. Signup already sends a
 * verification email, so this says so (and to which address) rather than
 * asking the user to verify as if nothing had been sent.
 */
export default function VerifyEmailBanner({ email }: { email: string }) {
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const [isSending, startSending] = useTransition();

  const resend = () =>
    startSending(async () => {
      const result = await resendVerificationEmail();
      if (result.ok) {
        setStatus("sent");
      } else {
        setStatus("error");
        setError(result.error);
      }
    });

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-lg leading-none" aria-hidden="true">
          {status === "sent" ? "✅" : "📧"}
        </span>
        <p className="text-sm text-amber-900" role="status">
          {status === "sent" ? (
            <>
              <span className="font-semibold">New link sent</span> to <span className="font-semibold">{email}</span>. It can take a
              minute to arrive.
            </>
          ) : (
            <>
              <span className="font-semibold">Check your inbox.</span> We sent a verification link to{" "}
              <span className="font-semibold">{email}</span>. Didn&apos;t get it? Check your spam folder or resend it.
            </>
          )}
          {status === "error" && <span className="mt-1 block font-semibold text-red-700">{error}</span>}
        </p>
      </div>
      <button
        type="button"
        onClick={resend}
        disabled={isSending}
        className="shrink-0 self-start rounded-full border border-amber-300 bg-white px-4 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-50 disabled:opacity-60 sm:self-auto"
      >
        {isSending ? "Sending…" : status === "sent" ? "Send another" : "Resend email"}
      </button>
    </div>
  );
}
