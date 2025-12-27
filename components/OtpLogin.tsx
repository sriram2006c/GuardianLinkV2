import React, { useState } from 'react';

interface OtpLoginProps {
	onSuccess?: () => void;
}

const OtpLogin: React.FC<OtpLoginProps> = ({ onSuccess }) => {
	const [prefix, setPrefix] = useState('+91');
	const [phone, setPhone] = useState('');
	const [isSending, setIsSending] = useState(false);
	const [sent, setSent] = useState(false);
	const [code, setCode] = useState('');
	const [isVerifying, setIsVerifying] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const apiBase = import.meta.env.DEV ? 'http://localhost:4000' : '';

	const sendOtp = async () => {
		setError(null);
		if (!phone) return setError('Enter phone number');
		const full = `${prefix}${phone}`;
		setIsSending(true);
		try {
			const res = await fetch(`${apiBase}/api/send-otp`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ phone: full })
			});
			const d = await res.json();
			if (!d.ok) throw new Error(d.error || 'Failed to send OTP');
			setSent(true);
		} catch (err: unknown) {
			const msg = err instanceof Error ? err.message : String(err);
			setError(msg);
		} finally {
			setIsSending(false);
		}
	};

	const verifyOtp = async () => {
		setError(null);
		if (code.length !== 6) return setError('Enter 6-digit code');
		setIsVerifying(true);
		try {
			const res = await fetch(`${apiBase}/api/verify-otp`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ phone: `${prefix}${phone}`, code })
			});
			const d = await res.json();
			if (!d.ok) throw new Error(d.error || 'Verification failed');
			if (onSuccess) onSuccess();
		} catch (err: unknown) {
			const msg = err instanceof Error ? err.message : String(err);
			setError(msg);
		} finally {
			setIsVerifying(false);
		}
	};

	return (
		<div className="w-full max-w-md mx-auto bg-slate-950 p-6 rounded-2xl border border-slate-800">
			<h3 className="text-lg font-black text-white mb-4">Sign in with SMS</h3>
			{error && <div className="text-red-400 text-sm mb-3">{error}</div>}

			{!sent ? (
				<div className="space-y-3">
					<div className="flex gap-2">
						<select value={prefix} onChange={(e) => setPrefix(e.target.value)} className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm">
							<option value="+91">+91</option>
							<option value="+1">+1</option>
							<option value="+44">+44</option>
						</select>
						<input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Enter phone number" className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none" />
					</div>
					<button onClick={sendOtp} disabled={isSending} className="w-full bg-blue-600 text-white py-3 rounded-xl font-black uppercase text-sm">
						{isSending ? 'Sending…' : 'Send OTP'}
					</button>
				</div>
			) : (
				<div className="space-y-3">
					<p className="text-sm text-slate-400">We sent a 6-digit code to {prefix}{phone}</p>
					<input value={code} onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0,6))} placeholder="Enter 6-digit code" className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-3 text-sm text-center tracking-widest" />
					<button onClick={verifyOtp} disabled={isVerifying} className="w-full bg-blue-600 text-white py-3 rounded-xl font-black uppercase text-sm">
						{isVerifying ? 'Verifying…' : 'Verify & Sign In'}
					</button>
					<button onClick={() => setSent(false)} className="w-full bg-slate-800 text-slate-300 py-2 rounded-xl border border-slate-700">Use different number</button>
				</div>
			)}
		</div>
	);
};

export default OtpLogin;