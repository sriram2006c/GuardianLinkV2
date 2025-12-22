
export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: 'Parent' | 'Friend' | 'Spouse' | 'Guardian' | 'Other' | string;
}

export interface PoliceStation {
  name: string;
  phone: string;
  address: string;
  distance?: number;
  uri?: string;
  lat?: number;
  lng?: number;
}

export interface UserProfile {
  name: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  age: string;
  phoneNumber: string;
  phonePrefix: string;
  homeLocation: string;
  policeNumber: string;
  shareToPolice: boolean;
}

export enum AppState {
  ONBOARDING = 'ONBOARDING',
  HOME = 'HOME',
  SOS_COUNTDOWN = 'SOS_COUNTDOWN',
  SOS_ACTIVE = 'SOS_ACTIVE',
  SETTINGS = 'SETTINGS',
  DIRECTORY = 'DIRECTORY'
}

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}
