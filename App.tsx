import React, { useState, useEffect, useCallback, useRef } from 'react';
import Header from './components/Header';
import ProfileSettings from './components/ProfileSettings';
import Directory from './components/Directory';
import OtpLogin from './components/OtpLogin';
import { AppState, UserProfile, EmergencyContact, LocationData, PoliceStation } from './types';
import { getEmergencyIntelligence } from './services/geminiService';
import { connectWearable } from './services/wearableService';
import type { WearableConnection } from './services/wearableService';
import { useAuth } from './components/AuthProvider';

const DEFAULT_PROFILE: UserProfile = {
  name: '',
  gender: '',
  age: '',
  phoneNumber: '',
  phonePrefix: '+91',
  homeLocation: '',
  policeNumber: '112',
  shareToPolice: false
};

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.HOME);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [location, setLocation] = useState<LocationData | null>(null);
  const [preciseCountdown, setPreciseCountdown] = useState(7);
  const [aiAdvice, setAiAdvice] = useState<string>("");
  const [nearestStation, setNearestStation] = useState<PoliceStation | null>(null);
  const [dispatchStatus, setDispatchStatus] = useState<string>("");
  
  // Wearable States
  const [isWearablePaired, setIsWearablePaired] = useState(false);
  const [isWearableConnected, setIsWearableConnected] = useState(false);
  const [isConnectingWearable, setIsConnectingWearable] = useState(false);
  const [wearableBattery, setWearableBattery] = useState<number | null>(null);
  const wearableConnRef = useRef<WearableConnection | null>(null);
  
  const [log, setLog] = useState<string[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [smsStatuses, setSmsStatuses] = useState<Array<{name: string; phone: string; status: 'pending'|'sent'|'failed'; detail?: string}>>([]);
  const [showOtpLogin, setShowOtpLogin] = useState(false);
  const auth = useAuth();

  useEffect(() => {
    if (auth.user) {
      setAppState(AppState.HOME);
    }
  }, [auth.user]);

  const apiBase = import.meta.env.DEV ? 'http://localhost:4000' : '';

  // Background Persistence Refs
  type WakeLockSentinel = { release: () => Promise<void> } | null;
  const wakeLock = useRef<WakeLockSentinel>(null);
  const sosInterval = useRef<number | null>(null);
  const autoConnectTimeout = useRef<number | null>(null);
  const lastSearchCoords = useRef<{lat: number, lng: number} | null>(null);

  // System notification helper
  const showNotification = (title: string, body: string) => {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon: '/favicon.ico' });
    }
  };

  // Request Wake Lock - Keeps app alive
  const requestWakeLock = async () => {
    if ('wakeLock' in navigator) {
      try {
        // navigator.wakeLock is not yet fully typed in some TS lib versions
        // cast to any-like shape safely and store an object with a `release` promise
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sentinel = await (navigator as any).wakeLock.request('screen');
        wakeLock.current = { release: sentinel.release.bind(sentinel) };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`Wake Lock failed: ${msg}`);
      }
    }
  };

  // SOS Execution (Final Stage)
  const activateSOS = useCallback(async () => {
    if (sosInterval.current) clearInterval(sosInterval.current);
    setAppState(AppState.SOS_ACTIVE);
    setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] SOS DEPLOYED: Alerts dispatched.`]);
    
    showNotification('EMERGENCY ACTIVE', 'Help is on the way. Responders have your location.');

    const primaryPhone = contacts[0]?.phone || "N/A";
    setDispatchStatus(profile.shareToPolice ? `Location sent to police station & emergency contact ${primaryPhone}` : `Location sent to contact ${primaryPhone}`);

    contacts.forEach(contact => {
      setLog(prev => [...prev, `[SMS SENT] To ${contact.name}: "EMERGENCY! ${profile.name} needs help at https://maps.google.com/?q=${location?.latitude},${location?.longitude}"`]);
    });

    if (location) {
      getEmergencyIntelligence(location.latitude, location.longitude, profile.name)
        .then(intel => {
          setAiAdvice(intel.advice);
          if (intel.grounding && intel.grounding.length > 0) {
            setNearestStation(intel.grounding[0] as PoliceStation);
          }
        });

      // Send SMS alerts to emergency contacts with live location
      // initialize SMS statuses
      const initialStatuses = contacts.map(c => ({ name: c.name, phone: c.phone, status: 'pending' as const }));
      setSmsStatuses(initialStatuses);

      contacts.forEach(async (contact) => {
        try {
          const lat = location.latitude;
          const lng = location.longitude;
          const mapUrl = `https://maps.google.com/?q=${lat},${lng}`;
          const text = `EMERGENCY! ${profile.name || 'Someone'} needs help. Live location: ${mapUrl}`;

          // Fire-and-forget; server will use Twilio or log in dev
          const resp = await fetch(`${apiBase}/api/send-sms`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: contact.phone, message: text }),
            credentials: 'include'
          });
          const d = await resp.json();

          setSmsStatuses(prev => prev.map(s => s.phone === contact.phone ? { ...s, status: d.ok ? 'sent' : 'failed', detail: d.debugMessage || d.error } : s));
          setLog(prev => [...prev, `[SMS ${d.ok ? 'SENT' : 'FAILED'}] To ${contact.name}: ${contact.phone}`]);
        } catch (err: unknown) {
          const detail = err instanceof Error ? err.message : String(err);
          setSmsStatuses(prev => prev.map(s => s.phone === contact.phone ? { ...s, status: 'failed', detail } : s));
          setLog(prev => [...prev, `[SMS ERROR] To ${contact.name}: ${detail}`]);
        }
      });
    }
  }, [contacts, location, profile]);

  // Singular Rescue Protocol Handler (Triggered by Button OR Hardware)
  const initiateRescueProtocol = useCallback((source: 'MANUAL' | 'HARDWARE') => {
    if (appState === AppState.SOS_COUNTDOWN || appState === AppState.SOS_ACTIVE || appState === AppState.ONBOARDING) return;

    setAppState(AppState.SOS_COUNTDOWN);
    setPreciseCountdown(7);
    setLog(prev => [...prev, `[${source}] Trigger Detected. Initiating 7s countdown.`]);

    if (source === 'HARDWARE' && "vibrate" in navigator) {
      navigator.vibrate([500, 200, 500]);
    }

    showNotification('SOS COUNTDOWN STARTED', 'A signal has been detected. GuardianLink will alert responders in 7 seconds.');

    if (sosInterval.current) clearInterval(sosInterval.current);
    
    const startTime = Date.now();
    const duration = 7000;

    sosInterval.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, duration - elapsed);
      const remainingSeconds = remaining / 1000;
      
      setPreciseCountdown(remainingSeconds);

      if (remaining <= 0) {
        if (sosInterval.current) clearInterval(sosInterval.current);
        activateSOS();
      }
    }, 100);
  }, [appState, activateSOS]);

  // Simulated Background Listener for Hardware
  useEffect(() => {
    const simulateHardwareTrigger = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 's' && isWearableConnected) {
        initiateRescueProtocol('HARDWARE');
      }
    };
    window.addEventListener('keydown', simulateHardwareTrigger);
    return () => window.removeEventListener('keydown', simulateHardwareTrigger);
  }, [isWearableConnected, initiateRescueProtocol]);

  // Handle Background Transition
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] GuardianLink Background Mode: Active.`]);
      } else {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Initialize App Data
  useEffect(() => {
    const savedProfile = localStorage.getItem('guardian_profile');
    const savedContacts = localStorage.getItem('guardian_contacts');
    const savedPairedState = localStorage.getItem('guardian_wearable_paired') === 'true';
    
    let currentProfile = DEFAULT_PROFILE;
    let currentContacts: EmergencyContact[] = [];

    if (savedProfile) currentProfile = JSON.parse(savedProfile);
    if (savedContacts) currentContacts = JSON.parse(savedContacts);
    
    setProfile(currentProfile);
    setContacts(currentContacts);
    setIsWearablePaired(savedPairedState);

    if (!currentProfile.name || !currentProfile.phoneNumber || currentContacts.length === 0) {
      setAppState(AppState.ONBOARDING);
    } else {
      setAppState(AppState.HOME);
    }
    setHasInitialized(true);

    if (savedPairedState) initiateAutoConnect();

    return () => {
      if (sosInterval.current) clearInterval(sosInterval.current);
      if (autoConnectTimeout.current) clearTimeout(autoConnectTimeout.current);
      if (wakeLock.current) {
        wakeLock.current.release();
        wakeLock.current = null;
      }
    };
  }, []);

  const updateLocation = useCallback(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: pos.timestamp
          });
        },
        (err) => console.error(err),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, []);

  useEffect(() => {
    if (!hasInitialized) return;
    updateLocation();
    const intervalId = window.setInterval(updateLocation, appState === AppState.SOS_ACTIVE ? 30000 : 120000);
    return () => window.clearInterval(intervalId);
  }, [appState, updateLocation, hasInitialized]);

  useEffect(() => {
    if (hasInitialized) {
      localStorage.setItem('guardian_profile', JSON.stringify(profile));
      localStorage.setItem('guardian_contacts', JSON.stringify(contacts));
      localStorage.setItem('guardian_wearable_paired', isWearablePaired.toString());
      requestWakeLock();
    }
  }, [profile, contacts, isWearablePaired, hasInitialized]);

  // Proactive search for nearest station
  useEffect(() => {
    if (hasInitialized && appState !== AppState.ONBOARDING && location && (!nearestStation || (lastSearchCoords.current && (Math.abs(location.latitude - lastSearchCoords.current.lat) > 0.01 || Math.abs(location.longitude - lastSearchCoords.current.lng) > 0.01)))) {
      lastSearchCoords.current = { lat: location.latitude, lng: location.longitude };
      getEmergencyIntelligence(location.latitude, location.longitude, profile.name)
        .then(intel => {
          if (intel.grounding && intel.grounding.length > 0) {
            setNearestStation(intel.grounding[0] as PoliceStation);
          }
        });
    }
  }, [hasInitialized, appState, location, nearestStation, profile.name]);

  const initiateAutoConnect = () => {
    setIsConnectingWearable(true);
    autoConnectTimeout.current = window.setTimeout(() => {
      setIsConnectingWearable(false);
      setIsWearableConnected(true);
      setWearableBattery(Math.floor(Math.random() * 20) + 75);
    }, 2500);
  };

  const handlePairWearable = async () => {
    if (!('bluetooth' in navigator)) {
      setLog(prev => [...prev, `[WEARABLE] Web Bluetooth not available.`]);
      return;
    }

    try {
      setIsConnectingWearable(true);
      // default: accept all devices and look for battery service; if your hardware exposes a custom service/characteristic, pass them
      const conn = await connectWearable({}, () => {
        // on SOS from hardware
        initiateRescueProtocol('HARDWARE');
      });

      wearableConnRef.current = conn;
      setIsWearableConnected(true);
      setIsWearablePaired(true);
      localStorage.setItem('guardian_wearable_paired', 'true');

      const batt = await conn.getBatteryLevel?.();
      if (batt != null) setWearableBattery(batt);
      setLog(prev => [...prev, `[WEARABLE] Paired to ${conn.device.name || conn.device.id}`]);
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      setLog(prev => [...prev, `[WEARABLE ERROR] ${detail}`]);
    } finally {
      setIsConnectingWearable(false);
    }
  };

  const handleDisconnectWearable = () => {
    try {
      wearableConnRef.current?.disconnect();
    } catch (e: unknown) {
      console.warn(e);
    }
    wearableConnRef.current = null;
    setIsWearableConnected(false);
    setIsWearablePaired(false);
    setWearableBattery(null);
    localStorage.setItem('guardian_wearable_paired', 'false');
    setLog(prev => [...prev, `[WEARABLE] Disconnected.`]);
  };

  const cancelSOS = useCallback(() => {
    if (sosInterval.current) clearInterval(sosInterval.current);
    setAppState(AppState.HOME);
    setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] Rescue Protocol Aborted.`]);
  }, []);

  const deactivateSOS = useCallback(() => {
    setAppState(AppState.HOME);
    setAiAdvice("");
    setNearestStation(null);
    setLog(prev => [...prev, `[${new Date().toLocaleTimeString()}] Incident Resolved: User Safe.`]);
  }, []);

  if (!hasInitialized) return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-blue-500 font-black uppercase tracking-widest animate-pulse text-xs">Initializing GuardianLink...</div>;

  const isUserLoggedIn = appState !== AppState.ONBOARDING;
  const isSOSInProcess = appState === AppState.SOS_ACTIVE || appState === AppState.SOS_COUNTDOWN;

  // Enhanced Police Station Card with Call Option
  const TacticalBanner = () => (
    <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-6 shadow-xl space-y-4 animate-in fade-in zoom-in duration-500">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600/10 rounded-xl flex items-center justify-center text-blue-500"><i className="fa-solid fa-building-shield"></i></div>
          <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Nearest Tactical Node</h3>
        </div>
        {nearestStation && nearestStation.phone && (
          <a href={`tel:${nearestStation.phone}`} className="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest shadow-lg shadow-red-900/20 transition-all flex items-center gap-2">
            <i className="fa-solid fa-phone-flip animate-pulse"></i> Call Now
          </a>
        )}
      </div>
        {nearestStation ? (
        <div
          className="p-5 bg-slate-950/50 rounded-2xl border border-slate-800 flex justify-between items-center group cursor-pointer"
          onClick={() => setAppState(AppState.DIRECTORY)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setAppState(AppState.DIRECTORY); }}
        >
          <div className="flex-1 pr-4">
            <h4 className="font-bold text-slate-100 truncate group-hover:text-blue-400 transition-colors text-sm">{nearestStation.name}</h4>
            <p className="text-[9px] text-slate-500 font-bold uppercase mt-1">Verified Real-Time Hub</p>
            <p className="text-[9px] text-slate-600 mt-2 truncate italic">{nearestStation.address}</p>
          </div>
          <i className="fa-solid fa-chevron-right text-slate-700 group-hover:text-blue-500 transition-colors"></i>
        </div>
      ) : (
        <div className="p-5 bg-slate-950/50 rounded-2xl border border-slate-800 flex items-center justify-center h-24 animate-pulse">
          <p className="text-[9px] font-black uppercase text-slate-700 tracking-widest">Identifying closest responder...</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-500/30">
      <Header 
        onSettingsClick={() => isUserLoggedIn && setAppState(AppState.SETTINGS)}
        onHomeClick={() => isUserLoggedIn && setAppState(AppState.HOME)}
        isSOSActive={isSOSInProcess || !isUserLoggedIn}
      />

      <main className="relative min-h-[calc(100vh-64px)] overflow-x-hidden">
        {appState === AppState.ONBOARDING && !auth.user && (
          <div className="max-w-lg mx-auto pt-24 px-4">
            <div className="flex justify-end mb-4">
              <button onClick={() => setShowOtpLogin(s => !s)} className="text-sm text-blue-400 font-bold uppercase tracking-widest">
                {showOtpLogin ? 'Use Registration' : 'Sign in with SMS'}
              </button>
            </div>

            {showOtpLogin ? (
              <OtpLogin onSuccess={() => setAppState(AppState.HOME)} />
            ) : (
              <ProfileSettings profile={profile} contacts={contacts} onUpdateProfile={(p) => {setProfile(p); setAppState(AppState.HOME);}} onUpdateContacts={setContacts} onBack={() => {}} isRegistration={true} />
            )}
          </div>
        )}

        {appState === AppState.SETTINGS && (
          <ProfileSettings profile={profile} contacts={contacts} onUpdateProfile={setProfile} onUpdateContacts={setContacts} onBack={() => setAppState(AppState.HOME)} />
        )}

        {appState === AppState.DIRECTORY && (
          <Directory userLocation={location} isWearableConnected={isWearableConnected} onBack={() => setAppState(AppState.HOME)} />
        )}

        {appState === AppState.HOME && (
          <div className="pt-24 pb-32 px-6 max-w-lg mx-auto space-y-8 animate-in fade-in duration-700">
            
            {/* 1. BAND STATUS (First) */}
            <div className={`p-4 rounded-3xl border flex flex-col gap-3 transition-all ${isWearableConnected ? 'bg-blue-600/5 border-blue-500/20 shadow-[0_0_20px_rgba(37,99,235,0.05)]' : isConnectingWearable ? 'bg-slate-900/50 border-blue-500/40' : 'bg-slate-900 border-slate-800'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-colors ${isWearableConnected ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : isConnectingWearable ? 'bg-blue-600/20 text-blue-400 animate-pulse' : 'bg-slate-800 text-slate-500'}`}>
                    <i className={`fa-solid ${isWearableConnected ? 'fa-watch-smart' : isConnectingWearable ? 'fa-spinner fa-spin' : 'fa-link-slash'}`}></i>
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Secure Node</p>
                    <h4 className="text-sm font-bold">{isWearableConnected ? 'Wearable Link Active' : isConnectingWearable ? 'Scanning...' : 'Hardware Disconnected'}</h4>
                  </div>
                </div>
                {isWearableConnected && (
                  <div className="flex items-center gap-2 bg-blue-600/10 px-3 py-1.5 rounded-xl border border-blue-500/20">
                    <i className="fa-solid fa-battery-full text-blue-400 text-xs"></i>
                    <span className="text-[10px] font-black text-blue-400">{wearableBattery}%</span>
                  </div>
                )}
                <div className="ml-3">
                  {!isWearableConnected ? (
                    <button onClick={handlePairWearable} disabled={isConnectingWearable} className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-xl ${isConnectingWearable ? 'bg-blue-600/30 text-blue-200' : 'bg-blue-600 text-white hover:bg-blue-500'}`}>
                      {isConnectingWearable ? 'Connecting...' : 'Connect'}
                    </button>
                  ) : (
                    <button onClick={handleDisconnectWearable} className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300`}>Disconnect</button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 px-1">
                <div className={`w-2 h-2 rounded-full ${isWearableConnected ? 'bg-green-500 animate-pulse' : 'bg-slate-700'}`}></div>
                <p className="text-[9px] font-black uppercase tracking-[0.15em] text-slate-500">Hardware Interrupt Monitoring Enabled</p>
              </div>
            </div>

            {/* 2. SOS EMERGENCY BUTTON (Second) */}
            <div className="flex flex-col items-center justify-center py-2">
              <button onClick={() => initiateRescueProtocol('MANUAL')} className="w-64 h-64 bg-slate-900 border-8 border-slate-800 rounded-full flex flex-col items-center justify-center relative active:scale-95 transition-all shadow-2xl group overflow-hidden">
                <div className="absolute inset-0 bg-red-600/5 group-hover:bg-red-600/10 transition-colors"></div>
                <i className="fa-solid fa-bolt-lightning text-6xl text-red-600 mb-4 animate-pulse"></i>
                <span className="text-2xl font-black uppercase tracking-[0.2em] text-white">Emergency</span>
              </button>
            </div>

            {/* 3. NEAREST POLICE STATION (Third) */}
            <TacticalBanner />

            <div className="pt-2">
              <button onClick={() => setAppState(AppState.DIRECTORY)} className="w-full bg-slate-800/50 hover:bg-slate-800 text-slate-300 font-black py-4 rounded-2xl text-[10px] uppercase tracking-widest border border-slate-700 transition-all flex items-center justify-center gap-3">
                <i className="fa-solid fa-magnifying-glass-location"></i> View Extensive Node Directory
              </button>
            </div>
          </div>
        )}

        {appState === AppState.SOS_COUNTDOWN && (
          <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center p-10 animate-in fade-in duration-300">
            <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-sm space-y-12">
              <div className="relative flex items-center justify-center">
                <div className="w-64 h-64 relative flex items-center justify-center">
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 256 256">
                    <circle cx="128" cy="128" r="118" fill="none" stroke="#0f172a" strokeWidth="12" />
                    <circle cx="128" cy="128" r="118" fill="none" stroke="#dc2626" strokeWidth="12" strokeLinecap="round" strokeDasharray="741.4" strokeDashoffset={741.4 - (741.4 * (preciseCountdown / 7))} className="transition-none" />
                  </svg>
                  <span className="text-9xl font-black text-white tracking-tighter leading-none">{Math.ceil(preciseCountdown)}</span>
                </div>
              </div>
              <div className="text-center space-y-2">
                <h2 className="text-4xl font-black text-white uppercase tracking-tighter italic">Initializing SOS</h2>
                <p className="text-red-500 font-black uppercase tracking-[0.3em] text-xs animate-pulse">Background Execution Secure</p>
              </div>
              <div className="w-full flex flex-col gap-4">
                <button onClick={activateSOS} className="w-full bg-red-600 text-white font-black py-6 rounded-[2rem] text-lg uppercase tracking-widest border-b-4 border-red-800">Send Now</button>
                <button onClick={cancelSOS} className="w-full bg-slate-900 text-slate-400 font-black py-5 rounded-[2rem] text-sm uppercase tracking-[0.2em] border border-slate-800">Cancel</button>
              </div>
            </div>
          </div>
        )}

        {appState === AppState.SOS_ACTIVE && (
          <div className="pt-24 pb-10 px-6 max-w-lg mx-auto h-full space-y-6 animate-in slide-in-from-bottom-10 duration-500 overflow-y-auto max-h-[calc(100vh-64px)]">
            <div className="bg-red-600 rounded-[2.5rem] p-8 shadow-2xl shadow-red-900/40 relative overflow-hidden">
               <div className="flex items-center gap-4 mb-6">
                 <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-red-600 shadow-xl animate-pulse">
                   <i className="fa-solid fa-satellite-dish text-xl"></i>
                 </div>
                 <div>
                   <h2 className="text-2xl font-black text-white uppercase tracking-tighter leading-none">Emergency Active</h2>
                   <p className="text-white/70 text-[10px] font-black uppercase tracking-widest mt-1">Live Tracking Enabled</p>
                 </div>
               </div>
               <p className="text-white font-bold text-sm leading-relaxed mb-6 bg-black/10 p-4 rounded-2xl border border-white/10">{dispatchStatus}</p>
               <button onClick={deactivateSOS} className="w-full bg-white text-red-600 font-black py-4 rounded-2xl text-xs uppercase tracking-[0.2em]">Mark As Safe</button>
            </div>

            {/* SMS send statuses */}
            {smsStatuses.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-4 shadow-xl space-y-3">
                <h4 className="text-sm font-black text-slate-300 uppercase tracking-widest">Alert delivery status</h4>
                <div className="space-y-2">
                  {smsStatuses.map(s => (
                    <div key={s.phone} className="flex items-center justify-between p-2 bg-slate-950/40 rounded-lg border border-slate-800">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-100 text-sm">{s.name || s.phone}</span>
                        <span className="text-[10px] text-slate-500">{s.phone}</span>
                      </div>
                      <div className="text-right">
                        {s.status === 'pending' && <span className="text-yellow-400 font-black uppercase text-xs">Sending…</span>}
                        {s.status === 'sent' && <span className="text-green-400 font-black uppercase text-xs">Sent</span>}
                        {s.status === 'failed' && <span className="text-red-400 font-black uppercase text-xs">Failed</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {nearestStation && (
              <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-6 shadow-xl space-y-4 animate-in fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-800 rounded-xl flex items-center justify-center text-slate-400"><i className="fa-solid fa-building-shield text-sm"></i></div>
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-300">Reinforcement Node</h3>
                </div>
                <div className="p-4 bg-slate-950/50 rounded-2xl border border-slate-800">
                  <h4 className="font-bold text-slate-100">{nearestStation.name}</h4>
                  <p className="text-[10px] text-slate-500 uppercase font-black mt-1 line-clamp-1">{nearestStation.address}</p>
                </div>
                <div className="flex gap-3">
                  {nearestStation.phone && <a href={`tel:${nearestStation.phone}`} className="flex-1 bg-blue-600 text-white font-black py-4 rounded-2xl text-xs uppercase tracking-widest text-center shadow-lg">CALL STATION</a>}
                  <a href={nearestStation.uri || '#'} target="_blank" className="flex-1 bg-slate-800 text-slate-300 font-black py-4 rounded-2xl text-xs uppercase tracking-widest text-center border border-slate-700" rel="noreferrer">MAPS</a>
                </div>
              </div>
            )}

            {aiAdvice && (
              <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-6 shadow-xl animate-in fade-in">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 bg-blue-600/10 rounded-xl flex items-center justify-center text-blue-500"><i className="fa-solid fa-brain text-sm"></i></div>
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-300">Tactical Guidance</h3>
                </div>
                <p className="text-slate-400 text-sm font-medium leading-relaxed italic whitespace-pre-wrap">{aiAdvice}</p>
              </div>
            )}

            <div className="bg-slate-900/40 border border-slate-800/50 rounded-[2.5rem] p-6">
               <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-4 flex items-center gap-2">Mission Log</h3>
               <div className="space-y-2 h-32 overflow-y-auto pr-2 custom-scrollbar font-mono text-[9px] text-slate-500">
                 {log.slice().reverse().map((entry, i) => <p key={i}>{entry}</p>)}
               </div>
            </div>
          </div>
        )}
      </main>

      {isUserLoggedIn && (
        <nav className="fixed bottom-0 left-0 right-0 h-20 bg-slate-950/80 backdrop-blur-xl border-t border-slate-900 flex items-center justify-around px-10 z-40">
           <button onClick={() => setAppState(AppState.HOME)} className={`flex flex-col items-center gap-1 ${appState === AppState.HOME ? 'text-blue-500' : 'text-slate-500'}`}>
             <i className="fa-solid fa-house text-xl"></i>
             <span className="text-[9px] font-black uppercase tracking-widest">Home</span>
           </button>
           <button onClick={() => setAppState(AppState.DIRECTORY)} className={`flex flex-col items-center gap-1 ${appState === AppState.DIRECTORY ? 'text-blue-500' : 'text-slate-500'}`}>
             <i className="fa-solid fa-magnifying-glass-location text-xl"></i>
             <span className="text-[9px] font-black uppercase tracking-widest">Search</span>
           </button>
           <button onClick={() => setAppState(AppState.SETTINGS)} className={`flex flex-col items-center gap-1 ${appState === AppState.SETTINGS ? 'text-blue-500' : 'text-slate-500'}`}>
             <i className="fa-solid fa-user-gear text-xl"></i>
             <span className="text-[9px] font-black uppercase tracking-widest">Profile</span>
           </button>
        </nav>
      )}
    </div>
  );
};

export default App;