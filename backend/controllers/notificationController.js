
const pool = require('../config/db');
const { sendEmail } = require('../services/emailService');

// Send an email and save its status in the database
exports.sendNotification = async (req, res) => {
  const {
    user_id,
    notification_type,
    recipient_email,
    subject,
    message
  } = req.body;

  try {
    // First, save the notification as pending
    const result = await pool.query(
      `INSERT INTO notification_logs
       (user_id, notification_type, subject, message, recipient_email, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING id`,
      [
        user_id || null,
        notification_type || 'general',
        subject,
        message,
        recipient_email
      ]
    );

    const notificationId = result.rows[0].id;

    try {
      // Send the actual email
      await sendEmail({
        to: recipient_email,
        subject,
        message
      });

      // Update the log if sending succeeds
      await pool.query(
        `UPDATE notification_logs
         SET status = 'sent', sent_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [notificationId]
      );

      return res.status(200).json({
        message: 'Email notification sent successfully',
        notification_id: notificationId,
        status: 'sent'
      });

    } catch (emailError) {
      console.error('Email sending failed:', emailError.message);

      // Save the failed status
      await pool.query(
        `UPDATE notification_logs
         SET status = 'failed'
         WHERE id = $1`,
        [notificationId]
      );

      return res.status(502).json({
        message: 'Notification was saved, but the email could not be sent',
        notification_id: notificationId,
        status: 'failed'
      });
    }

  } catch (error) {
    console.error('Notification error:', error.message);

    return res.status(500).json({
      message: 'Failed to process email notification'
    });
  }
};

// View notification history
exports.getNotifications = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM notification_logs
       ORDER BY created_at DESC`
    );

    res.status(200).json(result.rows);

  } catch (error) {
    console.error('Notification history error:', error.message);

    res.status(500).json({
      message: 'Failed to retrieve notification history'
    });
  }
};
