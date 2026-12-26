import { MailService } from '@modules/mail/mail.service';
import { MailerService } from '@nestjs-modules/mailer';
import { SendMailOptions } from 'nodemailer';

describe('MailService', () => {
  const mailer = { sendMail: jest.fn() };
  const mailService = new MailService(mailer as unknown as MailerService);

  beforeEach(() => {
    mailer.sendMail.mockReset();
  });

  it('sends the code by email', async () => {
    await mailService.sendResetCode('john@x.com', '123456');

    const [[email]] = mailer.sendMail.mock.calls as [[SendMailOptions]];
    const html = email.html as string;

    expect(email).toMatchObject({ to: 'john@x.com', subject: 'Код для відновлення пароля' });
    expect(email.text).toContain('123456');
    expect(html.match(/>\d<\/div>/g)).toEqual([...'123456'].map((digit) => `>${digit}</div>`));
    expect(html).toContain('Він дійсний 10 хвилин.');
    expect(html).toContain('src="cid:hotbox-logo"');
    expect(email.attachments).toEqual([expect.objectContaining({ cid: 'hotbox-logo', encoding: 'base64' })]);
  });

  it('rethrows a delivery error', async () => {
    const error = new Error('SMTP error');
    mailer.sendMail.mockRejectedValue(error);

    await expect(mailService.sendResetCode('john@x.com', '123456')).rejects.toBe(error);
  });
});
