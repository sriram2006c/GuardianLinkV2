import React, { useState } from 'react';

import { useAuth } from './AuthProvider';

export default function OtpLogin({ onSuccess }: { onSuccess?: (token?: string) => void }) {
  const auth = useAuth();
  const [phone, setPhone] = useState('');
  const [stage, setStage] = useState<'request' | 'verify' | 'done'>('request');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');

  const apiBase = import.meta.env.DEV ? 'http://localhost:4000' : '';

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setMessage('Sending...');
    try {
      const res = await fetch(`${apiBase}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok) {
        setStage('verify');
        setMessage('OTP sent (check console in dev).');
      } else {
        setMessage(data.error || 'Failed to send OTP');
      }
    } catch (err) {
      setMessage(String(err));
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setMessage('Verifying...');
    try {
      const res = await fetch(`${apiBase}/api/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.ok) {
        setStage('done');
        setMessage('Verified');
        // refresh auth state from server and call onSuccess
        try {
          await auth.refresh();
        } catch (err) {
          // ignore
        }
        if (onSuccess) onSuccess();
      } else {
        setMessage(data.error || 'Verification failed');
      }
    } catch (err) {
      setMessage(String(err));
    }
  }

  if (stage === 'done') {
    return (
      <div>
        <h3>Logged in</h3>
        <p>{message}</p>
      </div>
    );
  }

  return (
    <div>
      {stage === 'request' && (
        <form onSubmit={sendOtp}>
          <label>Phone number</label>
          <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+15551234567" />
          <button type="submit">Send OTP</button>
        </form>
      )}

      {stage === 'verify' && (
        <form onSubmit={verifyOtp}>
          <label>Enter code</label>
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="123456" />
          <button type="submit">Verify</button>
        </form>
      )}

      {message && <p>{message}</p>}
    </div>
  );
}
