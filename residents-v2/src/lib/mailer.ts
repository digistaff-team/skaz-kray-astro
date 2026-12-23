import nodemailer, { Transporter } from 'nodemailer';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    // Имя хоста для TLS-сертификата, если SMTP_HOST — IP.
    ...(process.env.SMTP_SERVERNAME ? { tls: { servername: process.env.SMTP_SERVERNAME } } : {}),
  });
  return transporter;
}

export async function sendMail(to: string, subject: string, html: string): Promise<void> {
  await getTransporter().sendMail({
    from: `"${process.env.SMTP_FROM_NAME || 'Сказочный Край'}" <${process.env.SMTP_FROM}>`,
    to,
    subject,
    html,
  });
}

/**
 * Письмо с текстовой альтернативой (обязательно для рассылок: почтовики
 * повышают спам-скор рассылкам без text/plain, а List-Unsubscribe снижает его).
 */
export async function sendMailHtml(opts: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}): Promise<void> {
  await getTransporter().sendMail({
    from: `"${process.env.SMTP_FROM_NAME || 'Сказочный Край'}" <${process.env.SMTP_FROM}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    ...(opts.text ? { text: opts.text } : {}),
    ...(opts.headers ? { headers: opts.headers } : {}),
  });
}
