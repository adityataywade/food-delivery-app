import nodemailer from "nodemailer";

function createTransporter() {
  const user = process.env.EMAIL?.trim();
  const pass = (process.env.PASS || process.env.PASSWORD || "").trim();

  if (!user || !pass) {
    throw new Error("Email service credentials (EMAIL and PASS) are not configured");
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user,
      pass,
    },
  });
}

export const sendOtpMail = async (to, otp) => {
  const transporter = createTransporter();
  await transporter.sendMail({
    from: process.env.EMAIL.trim(),
    to,
    subject: "Reset Your Password",
    html: `<p>Your OTP for password reset is <b>${otp}</b>. It expires in 5 minutes.</p>`,
  });
};

export const mailService = {
  sendOtpMail,
};
