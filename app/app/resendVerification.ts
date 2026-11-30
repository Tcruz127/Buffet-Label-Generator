"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendVerificationEmail } from "@/lib/email";

const db = prisma as any;

export type ResendResult = { ok: true } | { ok: false; error: string };

export async function resendVerificationEmail(): Promise<ResendResult> {
  const session = await auth();
  if (!session?.user?.email) return { ok: false, error: "Please sign in again." };

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, email: true, emailVerified: true },
  });

  if (!user) return { ok: false, error: "Please sign in again." };
  if (user.emailVerified) return { ok: true };

  // Only clear out links that have already expired. Earlier links stay valid
  // until they expire, so whichever email the user clicks still works.
  await db.emailVerifyToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const record = await db.emailVerifyToken.create({
    data: { userId: user.id, expiresAt },
    select: { token: true },
  });

  try {
    await sendVerificationEmail(user.email, record.token);
  } catch (error) {
    console.error("Verification email failed:", error);
    return { ok: false, error: "We couldn't send the email. Please try again in a minute." };
  }
  return { ok: true };
}
