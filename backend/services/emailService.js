
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  socketTimeout: 30000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD
  }
});

// Send an email notification
async function sendEmail({ to, subject, message }) {
  if (process.env.EMAIL_DELIVERY_ENABLED !== 'true' || !process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
    throw new Error('Email configuration is missing');
  }

  const mailOptions = {
    from: `"EcoSync Notifications" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text: message
  };

  const result = await transporter.sendMail(mailOptions);

  return result;
}

module.exports = { sendEmail };
