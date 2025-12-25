
import React, { useState, useEffect } from 'react';
import { UserProfile, EmergencyContact } from '../types';
import { useAuth } from './AuthProvider';

interface ProfileSettingsProps {
  profile: UserProfile;
  contacts: EmergencyContact[];
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdateContacts: (contacts: EmergencyContact[]) => void;
  onBack: () => void;
  isRegistration?: boolean;
}

const RELATIONSHIP_OPTIONS = ['Parent', 'Friend', 'Spouse', 'Guardian', 'Other'];
const GENDER_OPTIONS = ['Male', 'Female', 'Other'];
const COUNTRY_CODES = [
  { code: '+1', country: 'US' },
  { code: '+44', country: 'UK' },
  { code: '+91', country: 'IN' },
  { code: '+61', country: 'AU' },
  { code: '+81', country: 'JP' },
  { code: '+49', country: 'DE' },
  { code: '+33', country: 'FR' },
  { code: '+86', country: 'CN' },
];

const ProfileSettings: React.FC<ProfileSettingsProps> = ({ 
  profile, 
  contacts, 
  onUpdateProfile, 
  onUpdateContacts, 
  onBack, 
  isRegistration = false 
}) => {
  const [step, setStep] = useState(1);
  const [localProfile, setLocalProfile] = useState<UserProfile>({
    ...profile
  });
  const [localContacts, setLocalContacts] = useState<EmergencyContact[]>(
    contacts.length > 0 ? contacts : [{ id: '1', name: '', phone: '', relationship: 'Parent' }]
  );
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  useEffect(() => {
    setLocalProfile({
      ...profile
    });
    if (contacts.length > 0) {
      setLocalContacts(contacts);
    }
  }, [profile, contacts]);

  const validateAll = () => {
    if (!localProfile.name || !localProfile.age || !localProfile.gender) {
      setError("Please complete all required personal details.");
      return false;
    }
    if (localContacts.length === 0 || !localContacts[0].name || !localContacts[0].phone) {
      setError("At least one primary emergency contact is required.");
      return false;
    }
    setError(null);
    return true;
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!localProfile.name || !localProfile.age || !localProfile.gender) {
        setError("Complete all personal details to proceed.");
        return;
      }
    } else if (step === 2) {
      if (localContacts.length === 0 || !localContacts[0].name || !localContacts[0].phone) {
        setError("Primary emergency contact is required.");
        return;
      }
    }
    setError(null);
    setStep(step + 1);
  };

  const auth = useAuth();

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const sendOtp = async () => {
    if (!localProfile.phoneNumber) {
      setError('Enter mobile number to receive OTP');
      return;
    }
    setError(null);
    try {
      const phone = `${localProfile.phonePrefix || ''}${localProfile.phoneNumber}`;
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const js = await res.json();
      if (!js.ok) throw new Error(js.error || 'Failed to send OTP');
      setStep(4);
    } catch (err: any) {
      setError(err.message || 'Failed to send OTP');
    }
  };

  const verifyOtp = async () => {
    const code = otp.join('');
    if (code.length !== 6) { setError('Enter full 6-digit code'); return; }
    try {
      const phone = `${localProfile.phonePrefix || ''}${localProfile.phoneNumber}`;
      const res = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code })
      });
      const js = await res.json();
      if (!js.ok) throw new Error(js.error || 'Verification failed');
      // success -> finalize and refresh auth
      try {
        await auth.refresh();
      } catch (e) {
        // ignore
      }
      onUpdateProfile(localProfile);
      onUpdateContacts(localContacts);
      onBack();
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    }
  };

  const handleSave = () => {
    if (!validateAll()) return;
    setIsVerifying(true);
    setTimeout(() => {
      onUpdateProfile(localProfile);
      onUpdateContacts(localContacts);
      setIsVerifying(false);
      onBack();
    }, 800);
  };

  const updateContact = (id: string, field: keyof EmergencyContact, value: string) => {
    setLocalContacts(localContacts.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const inputClass = "w-full bg-slate-900 border border-slate-800 rounded-xl p-3.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all placeholder:text-slate-600 text-slate-200 text-sm";
  const labelClass = "block text-[10px] font-black uppercase text-slate-500 mb-1.5 ml-1 tracking-widest";

  const PersonalSection = (
    <div className="space-y-5">
      <div>
        <label className={labelClass}>Full Legal Name</label>
        <input 
          type="text" 
          placeholder="e.g. Jane Doe"
          className={inputClass}
          value={localProfile.name}
          onChange={(e) => setLocalProfile({...localProfile, name: e.target.value})}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Age</label>
          <input 
            type="number" 
            className={inputClass}
            value={localProfile.age}
            onChange={(e) => setLocalProfile({...localProfile, age: e.target.value})}
          />
        </div>
        <div>
          <label className={labelClass}>Gender</label>
          <select 
            className={inputClass}
            value={localProfile.gender}
            onChange={(e) => setLocalProfile({...localProfile, gender: e.target.value as any})}
          >
            <option value="">Select</option>
            {GENDER_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
      </div>
      {/* Phone removed from personal details during initial setup — captured in its own step */}
      <div>
        <label className={labelClass}>Home City/District</label>
        <input 
          type="text" 
          placeholder="e.g. Manhattan, NY"
          className={inputClass}
          value={localProfile.homeLocation}
          onChange={(e) => setLocalProfile({...localProfile, homeLocation: e.target.value})}
        />
      </div>

      {!isRegistration && (
        <div className="pt-4 border-t border-slate-900">
           <div className="flex items-center justify-between p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
              <div>
                 <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-1">Rescue Protocol</p>
                 <h4 className="text-sm font-bold text-slate-200">Share to Police</h4>
                 <p className="text-[10px] text-slate-500 mt-1 font-bold">Broadcast live location to local dispatch units.</p>
              </div>
              <button 
                 onClick={() => setLocalProfile({...localProfile, shareToPolice: !localProfile.shareToPolice})}
                 className={`w-12 h-6 rounded-full transition-all relative ${localProfile.shareToPolice ? 'bg-blue-600' : 'bg-slate-700'}`}
              >
                 <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${localProfile.shareToPolice ? 'left-7' : 'left-1'}`}></div>
              </button>
           </div>
        </div>
      )}
    </div>
  );

  const EmergencySection = (
    <div className="space-y-6">
      {localContacts.map((contact, idx) => (
        <div key={contact.id} className="bg-slate-900/40 p-5 rounded-2xl border border-slate-800 space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black uppercase tracking-widest text-blue-500">Emergency Contact #{idx + 1}</span>
            {localContacts.length > 1 && (
              <button 
                onClick={() => setLocalContacts(localContacts.filter(c => c.id !== contact.id))} 
                className="text-slate-600 hover:text-red-400"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            )}
          </div>
          <div>
            <label className={labelClass}>Name</label>
            <input 
              type="text" 
              className={inputClass}
              value={contact.name}
              onChange={(e) => updateContact(contact.id, 'name', e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Phone</label>
              <input 
                type="tel" 
                className={inputClass}
                value={contact.phone}
                onChange={(e) => updateContact(contact.id, 'phone', e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass}>Relationship</label>
              <select 
                className={inputClass}
                value={contact.relationship}
                onChange={(e) => updateContact(contact.id, 'relationship', e.target.value)}
              >
                {RELATIONSHIP_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          </div>
        </div>
      ))}
      <button 
        onClick={() => setLocalContacts([...localContacts, { id: Date.now().toString(), name: '', phone: '', relationship: 'Other' }])}
        className="w-full py-3 border-2 border-dashed border-slate-800 rounded-2xl text-slate-500 font-bold text-[10px] hover:bg-slate-900 transition-colors uppercase tracking-widest"
      >
        + Add Another Contact
      </button>
    </div>
  );

  const PrivacyDisclaimer = (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
       <h3 className="text-blue-500 font-black uppercase text-[10px] tracking-[0.3em] flex items-center gap-2">
         <i className="fa-solid fa-lock text-xs"></i> Privacy Policy
       </h3>
       <div className="text-[11px] text-slate-400 font-bold leading-relaxed space-y-3">
         <p>1. <span className="text-slate-200">Local Storage:</span> All profile information, including emergency contacts, is stored strictly <span className="text-blue-400">on this device</span>.</p>
         <p>2. <span className="text-slate-200">Encryption:</span> Emergency data is used only when an SOS trigger is confirmed.</p>
         <p>3. <span className="text-slate-200">Location Privacy:</span> Your GPS location is fetched <span className="text-red-400">ONLY</span> during an active SOS event and is shared exclusively with your designated emergency contacts.</p>
         <p>4. <span className="text-slate-200">Permissions:</span> This app requires Geolocation access to broadcast your position to helpers during distress.</p>
       </div>
       <button 
         onClick={() => setShowPrivacy(false)}
         className="w-full bg-slate-800 text-slate-400 text-[10px] font-black py-3 rounded-xl uppercase tracking-widest border border-slate-700"
       >
         Close Privacy Hub
       </button>
    </div>
  );

  return (
    <div className="pt-20 pb-24 px-6 max-w-lg mx-auto h-full flex flex-col bg-slate-950">
      <div className="mb-8">
        {isRegistration ? (
          <>
            <div className="flex justify-between items-center mb-6">
              {[1, 2, 3, 4].map((s) => (
                  <div key={s} className="flex items-center flex-1 last:flex-none">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-[10px] transition-all ${step >= s ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'bg-slate-800 text-slate-500'}`}>
                      {step > s ? <i className="fa-solid fa-check"></i> : s}
                    </div>
                    {s < 4 && <div className={`h-1 flex-1 mx-2 rounded-full transition-colors ${step > s ? 'bg-blue-600' : 'bg-slate-800'}`}></div>}
                  </div>
                ))}
            </div>
            <h2 className="text-3xl font-black text-white tracking-tighter uppercase">
              {step === 1 && "Personal Information"}
              {step === 2 && "Emergency Contacts"}
              {step === 3 && "Mobile Verification"}
              {step === 4 && "Enter Security Code"}
            </h2>
            <p className="text-slate-500 text-xs font-bold uppercase tracking-widest mt-1">
              {step === 1 && "Setup your secure rescue profile"}
              {step === 2 && "Add trusted responders"}
              {step === 3 && "Provide your mobile number to receive OTP"}
              {step === 4 && `Enter security code sent to your phone`}
            </p>
          </>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <button 
                onClick={onBack} 
                className="mr-5 w-10 h-10 flex items-center justify-center bg-slate-900 border border-slate-800 rounded-xl text-slate-400 hover:text-white transition-all shadow-lg"
              >
                <i className="fa-solid fa-arrow-left text-sm"></i>
              </button>
              <div>
                <h2 className="text-2xl font-black text-white tracking-tighter uppercase">Edit Profile</h2>
                <p className="text-slate-500 text-[10px] font-black uppercase tracking-widest mt-0.5">Maintain rescue accuracy</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-[10px] font-black uppercase tracking-widest flex items-center gap-3">
          <i className="fa-solid fa-circle-exclamation"></i>
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-1">
        {showPrivacy ? (
          PrivacyDisclaimer
        ) : isRegistration ? (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {step === 1 && (
              <div className="space-y-8">
                {PersonalSection}
                <button 
                  onClick={() => setShowPrivacy(true)}
                  className="w-full py-4 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center gap-3 text-[10px] font-black text-slate-500 uppercase tracking-widest hover:text-blue-400 transition-colors"
                >
                  <i className="fa-solid fa-lock"></i> View Privacy & Safety Hub
                </button>
              </div>
            )}
            {step === 2 && EmergencySection}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <label className={labelClass}>Mobile Number for Login</label>
                  <div className="flex gap-2">
                    <select 
                      className="w-24 bg-slate-900 border border-slate-800 rounded-xl p-3 focus:border-blue-500 outline-none text-slate-300 text-xs"
                      value={localProfile.phonePrefix || '+91'}
                      onChange={(e) => setLocalProfile({...localProfile, phonePrefix: e.target.value})}
                    >
                      {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.country} {c.code}</option>)}
                    </select>
                    <input 
                      type="tel" 
                      placeholder="Mobile number"
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-3 focus:border-blue-500 outline-none text-slate-200"
                      value={localProfile.phoneNumber}
                      onChange={(e) => setLocalProfile({...localProfile, phoneNumber: e.target.value})}
                    />
                  </div>
                </div>
                <div className="pt-2">
                  <button onClick={sendOtp} className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl shadow-xl uppercase text-xs tracking-widest">Send OTP</button>
                </div>
              </div>
            )}
            {step === 4 && (
              <div className="text-center py-10 space-y-10">
                <div className="w-24 h-24 bg-blue-600/10 border border-blue-500/20 rounded-[2rem] flex items-center justify-center mx-auto mb-6 shadow-inner">
                  <i className="fa-solid fa-shield-halved text-5xl text-blue-600"></i>
                </div>
                <div className="flex justify-center gap-3">
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      id={`otp-${idx}`}
                      type="text"
                      maxLength={1}
                      className="w-12 h-16 bg-slate-900 border-2 border-slate-800 rounded-2xl text-center text-2xl font-black text-blue-500 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 outline-none transition-all shadow-lg"
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                    />
                  ))}
                </div>
                <div className="space-y-4">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest italic">Verification code sent via encrypted gateway</p>
                  <button onClick={verifyOtp} className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em] hover:text-blue-400 transition-colors">Verify & Complete</button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-10 animate-in fade-in duration-500 pb-10">
            <section>
              <h3 className="text-blue-500 font-black uppercase text-[10px] tracking-[0.3em] mb-5 pl-1 flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div> Personal Information
              </h3>
              {PersonalSection}
            </section>
            
            <section>
              <h3 className="text-blue-500 font-black uppercase text-[10px] tracking-[0.3em] mb-5 pl-1 flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-blue-500 rounded-full"></div> Emergency Contacts
              </h3>
              {EmergencySection}
            </section>

            <button 
              onClick={() => setShowPrivacy(true)}
              className="w-full py-4 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center gap-3 text-[10px] font-black text-slate-500 uppercase tracking-widest hover:text-blue-400 transition-colors"
            >
              <i className="fa-solid fa-lock"></i> Privacy & Safety Hub
            </button>
          </div>
        )}
      </div>

      <div className="mt-auto pt-6 border-t border-slate-900">
        {!showPrivacy && (
          isRegistration ? (
            <div className="flex gap-4">
              {step > 1 && (
                <button 
                  disabled={isVerifying}
                  onClick={() => setStep(step - 1)} 
                  className="flex-1 bg-slate-900 text-slate-500 font-black py-5 rounded-2xl border border-slate-800 uppercase text-xs tracking-widest hover:bg-slate-800 transition-all"
                >
                  Back
                </button>
              )}
              <button 
                disabled={isVerifying}
                onClick={() => {
                  if (step <= 2) return handleNextStep();
                  if (step === 3) return sendOtp();
                  if (step === 4) return verifyOtp();
                }} 
                className="flex-[2] bg-blue-600 hover:bg-blue-500 text-white font-black py-5 rounded-2xl shadow-xl shadow-blue-900/40 relative overflow-hidden uppercase text-xs tracking-widest"
              >
                {isVerifying ? (
                  <div className="flex items-center justify-center gap-3">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Finalizing...
                  </div>
                ) : step <= 2 ? "Continue" : step === 3 ? "Send OTP" : "Verify & Complete"}
              </button>
            </div>
          ) : (
            <button 
              disabled={isVerifying}
              onClick={handleSave} 
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-5 rounded-3xl shadow-2xl shadow-blue-900/40 uppercase text-sm tracking-[0.2em] transition-all active:scale-[0.98]"
            >
              {isVerifying ? (
                <div className="flex items-center justify-center gap-3">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Updating Node...
                </div>
              ) : "Save Changes"}
            </button>
          )
        )}
      </div>
    </div>
  );
};

export default ProfileSettings;
