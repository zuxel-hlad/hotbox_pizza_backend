import { LOGO_PNG_BASE64 } from '@modules/mail/templates/logo';
import { LOGO_CONTENT_ID, renderResetCodeEmail } from '@modules/mail/templates/reset-code.template';
import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';

@Injectable()
export class MailService {
  constructor(private readonly mailer: MailerService) {}

  async sendResetCode(to: string, code: string) {
    await this.mailer.sendMail({
      to,
      ...renderResetCodeEmail(code),
      attachments: [{ filename: 'logo.png', content: LOGO_PNG_BASE64, encoding: 'base64', cid: LOGO_CONTENT_ID }],
    });
  }
}
