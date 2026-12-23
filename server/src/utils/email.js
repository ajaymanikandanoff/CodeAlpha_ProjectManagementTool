import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export async function sendPasswordResetOtp(to, otp) {
  const { host, port, secure, user, pass, from } = env.smtp;
  if (!host || !user || !pass) return false;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from,
      to,
      subject: 'Strata — Password Reset OTP',
      text: `Your Strata password reset OTP is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="margin:0 0 12px;">Strata Password Reset</h2>
        <p style="color:#4b5563;">Use the 6-digit verification code below to reset your password. It expires in 10 minutes.</p>
        <div style="margin:20px 0;padding:14px 20px;background:#f3f4f6;border-radius:8px;font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;">${otp}</div>
        <p style="color:#6b7280;font-size:12px;">If you did not request a password reset, please ignore this email.</p>
      </div>`,
    });
    return true;
  } catch (err) {
    if (env.nodeEnv !== 'test') console.error('Strata OTP email send failed:', err);
    return false;
  }
}
