import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bodyParser from 'body-parser';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

dotenv.config();

const app = express();
// Allow cross-origin cookies from the frontend in dev (Vite)
app.use(cors({ origin: true, credentials: true }));
app.use(bodyParser.json());
app.use(cookieParser());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-please-change';

// In-memory store for OTPs. For production use a persistent store like Redis.
const otps = new Map();

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

app.post('/api/send-otp', async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ ok: false, error: 'Missing phone' });

  const code = generateCode();
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
  otps.set(phone, { code, expiresAt });

  // Try sending via Twilio if configured
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    try {
      const Twilio = await import('twilio');
      const client = Twilio.default(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      await client.messages.create({
        body: `Your verification code is ${code}`,
        from: process.env.TWILIO_FROM,
        to: phone
      });
      return res.json({ ok: true, sent: true });
    } catch (err) {
      console.error('Twilio error', err);
      // fallthrough to log code
    }
  }

  // If Twilio isn't configured, log code to console (dev friendly)
  console.log(`OTP for ${phone}: ${code}`);
  res.json({ ok: true, sent: false, debugCode: code });
});

// Send a free-form SMS to a phone number (used for alerts)
app.post('/api/send-sms', async (req, res) => {
  const { phone, message } = req.body;
  if (!phone || !message) return res.status(400).json({ ok: false, error: 'Missing phone or message' });

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    try {
      const Twilio = await import('twilio');
      const client = Twilio.default(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      await client.messages.create({
        body: message,
        from: process.env.TWILIO_FROM,
        to: phone
      });
      return res.json({ ok: true, sent: true });
    } catch (err) {
      console.error('Twilio send-sms error', err);
      return res.status(500).json({ ok: false, error: 'Twilio error' });
    }
  }

  console.log(`SMS to ${phone}: ${message}`);
  return res.json({ ok: true, sent: false, debugMessage: message });
});

app.post('/api/verify-otp', (req, res) => {
  const { phone, code } = req.body;
  if (!phone || !code) return res.status(400).json({ ok: false, error: 'Missing phone or code' });

  const entry = otps.get(phone);
  if (!entry) return res.status(400).json({ ok: false, error: 'No code sent' });
  if (Date.now() > entry.expiresAt) {
    otps.delete(phone);
    return res.status(400).json({ ok: false, error: 'Code expired' });
  }

  if (entry.code !== String(code)) return res.status(400).json({ ok: false, error: 'Invalid code' });

  otps.delete(phone);

  // Create JWT and set as HttpOnly cookie
  const token = jwt.sign({ phone }, JWT_SECRET, { expiresIn: '7d' });

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  };

  res.cookie('auth_token', token, cookieOptions);
  return res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const token = req.cookies?.auth_token;
  if (!token) return res.json({ ok: false, user: null });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return res.json({ ok: true, user: payload });
  } catch (err) {
    return res.json({ ok: false, user: null });
  }
});

app.post('/api/logout', (req, res) => {
  res.clearCookie('auth_token', { httpOnly: true, sameSite: 'lax' });
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`OTP server listening on http://localhost:${PORT}`);
});
