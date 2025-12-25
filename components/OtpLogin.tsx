import React, { useState, useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { auth } from '../firebaseConfig'; // Ensure this file exists in your src folder
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from "firebase/auth";

// Extend the window object to include the recaptchaVerifier for TypeScript
declare global {
  interface Window {
    recaptchaVerifier: RecaptchaVerifier;
  }
}

export default function OtpLogin({ onSuccess }: { onSuccess?: (token?: string) => void }) {
  const authProvider = useAuth();
  const [phone, setPhone] = useState('');
  const [stage, setStage] = useState<'request' | 'verify' | 'done'>('request');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);

  // 1. Initialize invisible reCAPTCHA on component load
  useEffect(() => {
    if (!window.recaptchaVerifier) {
      window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        'size': 'invisible',
        'callback': () => {
          // reCAPTCHA solved, will allow signInWithPhoneNumber
        }
      });
    }
  }, []);

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    setMessage('Sending SMS...');
    try {
      // Firebase requires country code (e.g., +91 for India)
      const formattedPhone = phone.startsWith('+') ? phone : `+${phone}`;
      
      const appVerifier = window.recaptchaVerifier;
      const confirmation = await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
      
      setConfirmationResult(confirmation);
      setStage('verify');
      setMessage('OTP sent to your phone.');
    } catch (err: any) {
      console.error("Firebase Auth Error:", err);
      setMessage(`Error: ${err.message}`);
      // Reset reCAPTCHA on error
      if (window.recaptchaVerifier) window.recaptchaVerifier.render().then(id => window.recaptchaVerifier.reset(id));
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setMessage('Verifying...');
    try {
      if (!confirmationResult) throw new Error("No confirmation code found. Try sending again.");

      // Verify the code with Firebase
      const result = await confirmationResult.confirm(code);
      const user = result.user;
      
      setStage('done');
      setMessage(`Verified as ${user.phoneNumber}`);

      // 2. Refresh your custom AuthProvider state
      try {
        await authProvider.refresh();
      } catch (err) {
        console.warn("Auth Refresh failed (ignoring):", err);
      }

      if (onSuccess) onSuccess();
    } catch (err: any) {
      console.error("Verification Error:", err);
      setMessage(err.message || 'Invalid code. Please try again.');
    }
  }

  if (stage === 'done') {
    return (
      <div className="p-4 text-center">
        <h3 className="text-xl font-bold text-green-600">Successfully Logged In</h3>
        <p className="mt-2 text-slate-300">{message}</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto p-6 bg-slate-900 rounded-xl border border-slate-800">
      {/* Hidden container required for Firebase reCAPTCHA */}
      <div id="recaptcha-container"></div>

      {stage === 'request' && (
        <form onSubmit={sendOtp} className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Login with Phone</h2>
          <div>
            <label className="block text-sm font-medium text-slate-400">Phone Number (with country code)</label>
            <input 
              className="w-full mt-1 p-2 bg-slate-800 border border-slate-700 rounded-lg text-white"
              value={phone} 
              onChange={e => setPhone(e.target.value)} 
              placeholder="+919876543210" 
              required
            />
          </div>
          <button 
            type="submit"
            className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition"
          >
            Send OTP
          </button>
        </form>
      )}

      {stage === 'verify' && (
        <form onSubmit={verifyOtp} className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Verify Code</h2>
          <div>
            <label className="block text-sm font-medium text-slate-400">Enter 6-digit code</label>
            <input 
              className="w-full mt-1 p-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-center tracking-widest"
              value={code} 
              onChange={e => setCode(e.target.value)} 
              placeholder="123456" 
              maxLength={6}
              required
            />
          </div>
          <button 
            type="submit"
            className="w-full py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg transition"
          >
            Verify & Login
          </button>
          <button 
            type="button" 
            onClick={() => setStage('request')}
            className="w-full text-sm text-blue-400 hover:underline"
          >
            Change Phone Number
          </button>
        </form>
      )}

      {message && <p className="mt-4 text-sm text-center text-blue-400">{message}</p>}
    </div>
  );
}
