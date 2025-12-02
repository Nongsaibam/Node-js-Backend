const express = require('express');
const router = express.Router();
const pool = require('../db');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
dotenv.config();

const twilio = require('twilio')(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const OTP_EXPIRY_MIN = parseInt(process.env.OTP_EXPIRY_MIN || '5', 10);

// helper to generate 6-digit OTP
function genOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// POST /api/send-otp  { username, phone }
router.post('/send-otp', async (req, res) => {
  try {
    const { username, phone } = req.body;
    if (!phone || !username) return res.status(400).json({ message: 'username and phone required' });

    // create user if not exists
    const [u] = await pool.query('SELECT * FROM users WHERE phone = ?', [phone]);
    if (u.length === 0) {
      await pool.query('INSERT INTO users (username, phone) VALUES (?, ?)', [username, phone]);
    } else {
      // you can update username if needed
      await pool.query('UPDATE users SET username = ? WHERE phone = ?', [username, phone]);
    }

    const otp = genOtp();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    // store OTP
    await pool.query('INSERT INTO otps (phone, otp, expires_at, verified) VALUES (?, ?, ?, 0)', [
      phone,
      otp,
      expiresAt,
    ]);

    // send SMS via Twilio
    await twilio.messages.create({
      from: process.env.TWILIO_FROM,
      to: phone,
      body: `Your OTP is ${otp}. It expires in ${OTP_EXPIRY_MIN} minutes.`,
    });

    res.json({ message: 'OTP sent' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error sending OTP', error: String(err) });
  }
});

// POST /api/verify-otp  { phone, otp }
router.post('/verify-otp', async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp) return res.status(400).json({ message: 'phone and otp required' });

    const [rows] = await pool.query(
      'SELECT * FROM otps WHERE phone = ? AND otp = ? ORDER BY created_at DESC LIMIT 1',
      [phone, otp]
    );
    if (rows.length === 0) return res.status(400).json({ message: 'Invalid OTP' });

    const row = rows[0];
    const now = new Date();
    if (row.verified) return res.status(400).json({ message: 'OTP already used' });
    if (now > new Date(row.expires_at)) return res.status(400).json({ message: 'OTP expired' });

    // mark OTP verified
    await pool.query('UPDATE otps SET verified = 1 WHERE id = ?', [row.id]);

    // create JWT token (simple session)
    const [users] = await pool.query('SELECT * FROM users WHERE phone = ?', [phone]);
    const user = users[0];
    const token = jwt.sign({ id: user.id, phone: user.phone, username: user.username }, process.env.JWT_SECRET, {
      expiresIn: '1d',
    });

    res.json({ message: 'Verified', token, user: { id: user.id, username: user.username, phone: user.phone } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error verifying OTP', error: String(err) });
  }
});

// For demonstration protected endpoint to fetch current user
router.get('/me', async (req, res) => {
  try {
    const auth = req.headers.authorization;
    if (!auth) return res.status(401).json({ message: 'Missing token' });
    const token = auth.split(' ')[1];
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const [users] = await pool.query('SELECT id, username, phone FROM users WHERE id = ?', [payload.id]);
    if (users.length === 0) return res.status(404).json({ message: 'User not found' });
    res.json({ user: users[0] });
  } catch (err) {
    console.error(err);
    res.status(401).json({ message: 'Invalid or expired token', error: String(err) });
  }
});

module.exports = router;
