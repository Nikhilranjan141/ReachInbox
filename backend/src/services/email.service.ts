
import "dotenv/config";
import nodemailer from "nodemailer";

const smtpHost = process.env.ETHEREAL_HOST;
const smtpPort = Number(process.env.ETHEREAL_PORT || 587);
const smtpUser = process.env.ETHEREAL_USER;
const smtpPass = process.env.ETHEREAL_PASS;

if (!smtpHost || !smtpUser || !smtpPass) {
  throw new Error("Ethereal credentials are missing in .env");
}

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
});

export const sendEmail = async (
  recipient: string,
  subject: string,
  body: string
) => {
  const info = await transporter.sendMail({
    from: `"ReachInbox" <${smtpUser}>`,
    to: recipient,
    subject,
    text: body,
    html: `<div><p>${body}</p></div>`,
  });

  console.log("Email sent successfully!");
  console.log("Message ID:", info.messageId);

  const previewUrl = nodemailer.getTestMessageUrl(info);

  if (previewUrl) {
    console.log("Preview URL:", previewUrl);
  }

  return info;
};
