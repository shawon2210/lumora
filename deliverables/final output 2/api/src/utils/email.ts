import { config } from '@/config/env';

// Simple email service interface - can be extended with Resend, SendGrid, etc.
interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

function isEmailDisabled(): boolean {
  const key = config.email.resendApiKey;
  return !key || key === 'disabled';
}

// Mock email service for now - in production, use Resend API
export async function sendEmail(options: EmailOptions): Promise<boolean> {
  const { resendApiKey, from } = config.email;

  if (isEmailDisabled()) {
    // Development mode: log email instead of sending
    console.log(`[EMAIL] To: ${options.to}`);
    console.log(`[EMAIL] Subject: ${options.subject}`);
    console.log(`[EMAIL] HTML: ${options.html}`);
    return true;
  }

  // Production: Integrate with Resend API
  try {
    const response = await fetch('https://api.resend.com/v1/email', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      }),
    });

    if (!response.ok) {
      console.error('Failed to send email:', await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Email sending error:', error);
    return false;
  }
}

export function sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
  const resetUrl = `${config.frontendUrl}/reset-password?token=${token}`;
  if (isEmailDisabled()) {
    // Development: surface the link directly so the flow is demoable without SMTP.
    console.log(`[EMAIL] Password reset link for ${email}: ${resetUrl}`);
  }
  return sendEmail({
    to: email,
    subject: 'Reset Your Password',
    html: `
      <h1>Password Reset Request</h1>
      <p>Click the link below to reset your password:</p>
      <a href="${resetUrl}">Reset Password</a>
      <p>This link expires in 24 hours.</p>
    `,
  });
}

export function sendVerificationEmail(email: string, token: string): Promise<boolean> {
  const verifyUrl = `${config.frontendUrl}/verify-email?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Verify Your Email',
    html: `
      <h1>Welcome to Lumora!</h1>
      <p>Please verify your email address:</p>
      <a href="${verifyUrl}">Verify Email</a>
    `,
  });
}

export interface EditorialEmailOptions {
  to: string;
  authorName?: string | null;
  postTitle: string;
  postUrl?: string;
  reason?: string;
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (char) => replacements[char] ?? char);
}

function editorialEmailBody(options: EditorialEmailOptions, message: string): string {
  const authorName = escapeHtml(options.authorName || 'there');
  const postTitle = escapeHtml(options.postTitle);
  const postUrl = options.postUrl
    ? `${escapeHtml(options.postUrl)}`
    : `${escapeHtml(config.frontendUrl)}/blog`;
  const reason = options.reason
    ? `<p><strong>Reviewer note:</strong> ${escapeHtml(options.reason)}</p>`
    : '';

  return `
    <h1>Hi ${authorName},</h1>
    <p>${message}</p>
    <p><strong>${postTitle}</strong></p>
    ${reason}
    <p><a href="${postUrl}">Open your post</a></p>
  `;
}

export function notifyPostApproved(options: EditorialEmailOptions): Promise<boolean> {
  return sendEmail({
    to: options.to,
    subject: `Your post "${options.postTitle}" was approved`,
    html: editorialEmailBody(options, 'Your post has been approved and is now published.'),
  });
}

export function notifyPostChangesRequested(options: EditorialEmailOptions): Promise<boolean> {
  return sendEmail({
    to: options.to,
    subject: `Changes requested for "${options.postTitle}"`,
    html: editorialEmailBody(
      options,
      'An editor has requested changes to your post before it can be published.',
    ),
  });
}

export function notifyPostRejected(options: EditorialEmailOptions): Promise<boolean> {
  return sendEmail({
    to: options.to,
    subject: `Your post "${options.postTitle}" was not approved`,
    html: editorialEmailBody(
      options,
      'An editor has reviewed your post and decided not to publish it. It has been archived.',
    ),
  });
}