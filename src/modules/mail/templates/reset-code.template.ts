import { RESET_CODE_TTL_MS } from '@modules/auth/auth.constants';
import { EmailContent } from '@modules/mail/types/email-content.interface';

const TITLE_FONT = "'Unbounded', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const BODY_FONT = "'Onest', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
const CODE_TTL_MINUTES = RESET_CODE_TTL_MS / 60_000;

export const LOGO_CONTENT_ID = 'hotbox-logo';

const renderCodeCell = (digit: string, index: number, digits: string[]): string => {
  const leftPadding = index === 0 ? 0 : 4;
  const rightPadding = index === digits.length - 1 ? 0 : 4;

  return `<td width="16%" style="padding:0 ${rightPadding}px 0 ${leftPadding}px;"><div style="box-sizing:border-box;height:56px;line-height:54px;border:1px solid #CDBBA6;border-radius:10px;text-align:center;font-family:${TITLE_FONT};font-size:22px;font-weight:600;color:#2A1C14;">${digit}</div></td>`;
};

const renderHtml = (code: string): string => `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>Відновлення пароля</title>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;600;700&family=Unbounded:wght@600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#FAF5EE;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Ваш код для відновлення пароля. Дійсний ${CODE_TTL_MINUTES} хвилин.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF5EE;color:#2A1C14;font-family:${BODY_FONT};">
<tr><td align="center" style="padding:32px 12px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;">
<tr><td align="center" style="padding:0 0 24px;">
<img src="cid:${LOGO_CONTENT_ID}" width="36" height="36" alt="" style="vertical-align:middle;border:0;">
<span style="margin-left:8px;vertical-align:middle;font-family:${TITLE_FONT};font-size:20px;font-weight:700;">HotBox</span>
</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid #EFE4D6;border-radius:24px;box-shadow:0 18px 48px rgba(60,35,20,.12);padding:36px;">
<h1 style="margin:0 0 6px;font-family:${TITLE_FONT};font-size:30px;line-height:1.2;font-weight:700;">Введіть код</h1>
<p style="margin:0 0 18px;font-size:15px;line-height:22px;color:#5E4A3D;">Ви попросили відновити пароль. Введіть цей код на сторінці відновлення. Він дійсний ${CODE_TTL_MINUTES} хвилин.</p>
<p style="margin:0 0 10px;font-size:14px;font-weight:600;">Ваш код</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;"><tr>${[...code].map(renderCodeCell).join('')}</tr></table>
<p style="margin:18px 0 0;text-align:center;font-size:15px;line-height:22px;color:#5E4A3D;">Не просили скинути пароль? <strong style="color:#B02A13;">Проігноруйте цей лист.</strong></p>
</td></tr>
<tr><td align="center" style="padding:20px 0 0;font-size:12px;line-height:18px;color:#76624F;">HotBox Pizza · лист надіслано автоматично</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

const renderText = (code: string): string =>
  `Код для відновлення пароля: ${code}\nВін дійсний ${CODE_TTL_MINUTES} хвилин.\nНе просили скинути пароль? Проігноруйте цей лист.`;

export const renderResetCodeEmail = (code: string): EmailContent => ({
  subject: 'Код для відновлення пароля',
  text: renderText(code),
  html: renderHtml(code),
});
