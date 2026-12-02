import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "Instabels <noreply@instabels.com>";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

/** Solid colour behind the gradient, for email programs that can't draw gradients. */
const BUTTON_COLOR = "#7c3aed";

/** Escapes user-supplied text (names, organization names) before it goes into email HTML. */
function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * An email button that shows up in every email program, Outlook included.
 *
 * Desktop Outlook renders email with Microsoft Word, which ignores CSS
 * gradients, padding on links and rounded corners, so a gradient link turns
 * into invisible white text. Here the colour and padding sit on a table cell
 * (`bgcolor` + `padding` on a <td>), which every Outlook version draws. Outlook
 * shows square corners; everything else gets the rounded gradient pill.
 * A plain copy-and-paste link underneath covers anything that strips buttons.
 */
function emailButton(href: string, label: string) {
  return `
        <table role="presentation" border="0" cellspacing="0" cellpadding="0" style="border-collapse:separate;">
          <tr>
            <td align="center" valign="middle" bgcolor="${BUTTON_COLOR}"
                style="padding:14px 28px;border-radius:999px;background-color:${BUTTON_COLOR};background-image:linear-gradient(135deg,#22d3ee,#a855f7);mso-line-height-rule:exactly;line-height:20px;">
              <a href="${href}" target="_blank"
                 style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:20px;text-decoration:none;display:inline-block;">
                <span style="color:#ffffff;">${label}</span>
              </a>
            </td>
          </tr>
        </table>

        <p style="font-size:12px;color:#94a3b8;margin:16px 0 0;line-height:1.6;">
          Button not working? Copy and paste this link into your browser:<br />
          <a href="${href}" target="_blank" style="color:${BUTTON_COLOR};word-break:break-all;">${href}</a>
        </p>`;
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const link = `${APP_URL}/reset-password/${token}`;

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: "Reset your Instabels password",
    html: `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#ffffff;">
        <div style="margin-bottom:24px;">
          <span style="font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-0.5px;">Instabels</span>
        </div>

        <h1 style="font-size:24px;font-weight:800;color:#0f172a;margin:0 0 12px;">Reset your password</h1>
        <p style="font-size:15px;color:#475569;margin:0 0 28px;line-height:1.6;">
          We received a request to reset your password. Click the button below to choose a new one.
          This link expires in <strong>1 hour</strong>.
        </p>

        ${emailButton(link, "Reset Password")}

        <p style="font-size:13px;color:#94a3b8;margin:28px 0 0;line-height:1.6;">
          If you didn't request this, you can safely ignore this email — your password won't change.
        </p>

        <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;" />
        <p style="font-size:12px;color:#cbd5e1;margin:0;">
          Instabels · Professional buffet labeling for hospitality teams
        </p>
      </div>
    `,
  });
}

export async function sendOrgInviteEmail(
  email: string,
  token: string,
  orgName: string,
  invitedByName: string
) {
  const link = `${APP_URL}/api/org/invite/accept/${token}`;
  const org = escapeHtml(orgName);
  const inviter = escapeHtml(invitedByName);

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: `You've been invited to join ${orgName} on Instabels`,
    html: `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#ffffff;">
        <div style="margin-bottom:24px;">
          <span style="font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-0.5px;">Instabels</span>
        </div>

        <h1 style="font-size:24px;font-weight:800;color:#0f172a;margin:0 0 12px;">You're invited to join ${org}</h1>
        <p style="font-size:15px;color:#475569;margin:0 0 28px;line-height:1.6;">
          <strong>${inviter}</strong> has invited you to join <strong>${org}</strong> on Instabels —
          a professional buffet label tool for hospitality teams. Click the button below to accept your invitation.
          This link expires in <strong>7 days</strong>.
        </p>

        ${emailButton(link, "Accept Invitation")}

        <p style="font-size:13px;color:#94a3b8;margin:28px 0 0;line-height:1.6;">
          If you weren't expecting this invitation, you can safely ignore this email.
        </p>

        <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;" />
        <p style="font-size:12px;color:#cbd5e1;margin:0;">
          Instabels · Professional buffet labeling for hospitality teams
        </p>
      </div>
    `,
  });
}

export async function sendVerificationEmail(email: string, token: string) {
  const link = `${APP_URL}/verify-email/${token}`;

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: "Verify your Instabels email",
    html: `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#ffffff;">
        <div style="margin-bottom:24px;">
          <span style="font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-0.5px;">Instabels</span>
        </div>

        <h1 style="font-size:24px;font-weight:800;color:#0f172a;margin:0 0 12px;">Verify your email</h1>
        <p style="font-size:15px;color:#475569;margin:0 0 28px;line-height:1.6;">
          Thanks for signing up! Click the button below to verify your email address and activate your account.
          This link expires in <strong>24 hours</strong>.
        </p>

        ${emailButton(link, "Verify Email")}

        <p style="font-size:13px;color:#94a3b8;margin:28px 0 0;line-height:1.6;">
          If you didn't create an Instabels account, you can safely ignore this email.
        </p>

        <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;" />
        <p style="font-size:12px;color:#cbd5e1;margin:0;">
          Instabels · Professional buffet labeling for hospitality teams
        </p>
      </div>
    `,
  });
}

export async function sendFeedbackNotificationEmail(
  fromEmail: string,
  rating: number | null,
  body: string
) {
  const stars = rating ? "⭐".repeat(rating) + ` (${rating}/5)` : "No rating";

  await resend.emails.send({
    from: FROM,
    to: "tbcbusiness127@gmail.com",
    subject: `New Instabels Feedback${rating ? ` — ${rating}/5 stars` : ""}`,
    html: `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#ffffff;">
        <div style="margin-bottom:24px;">
          <span style="font-size:22px;font-weight:900;color:#0f172a;letter-spacing:-0.5px;">Instabels</span>
        </div>

        <h1 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 8px;">New feedback received</h1>
        <p style="font-size:13px;color:#94a3b8;margin:0 0 24px;">From: ${escapeHtml(fromEmail)}</p>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin-bottom:16px;">
          <p style="font-size:12px;font-weight:600;color:#64748b;margin:0 0 6px;text-transform:uppercase;letter-spacing:0.05em;">Rating</p>
          <p style="font-size:16px;color:#0f172a;margin:0;">${stars}</p>
        </div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;">
          <p style="font-size:12px;font-weight:600;color:#64748b;margin:0 0 6px;text-transform:uppercase;letter-spacing:0.05em;">Message</p>
          <p style="font-size:15px;color:#0f172a;margin:0;line-height:1.6;">${escapeHtml(body)}</p>
        </div>

        <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;" />
        <p style="font-size:12px;color:#cbd5e1;margin:0;">
          Instabels · Professional buffet labeling for hospitality teams
        </p>
      </div>
    `,
  });
}
