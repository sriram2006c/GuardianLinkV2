// Lightweight mock implementation to avoid heavy native dependencies during install.
// This returns deterministic, safe data for the UI to render and can be replaced
// with a proper integration later (e.g., server-side call to Gemini API).

import type { PoliceStation } from '../types';

export interface SOSResponse {
  advice: string;
  grounding: PoliceStation[];
}

export const searchPoliceStations = async (lat: number, lng: number, query: string = ""): Promise<PoliceStation[]> => {
  // Return a small set of mocked nearby stations based on coordinates
  const baseName = query || 'Central Police Station';
  return [
    {
      name: `${baseName} A`,
      phone: '+1122334455',
      address: '123 Main St',
      lat: lat + 0.01,
      lng: lng + 0.01,
    },
    {
      name: `${baseName} B`,
      phone: '+1098765432',
      address: '456 Elm Rd',
      lat: lat - 0.02,
      lng: lng - 0.015,
    }
  ];
};

export const getEmergencyIntelligence = async (lat: number, lng: number, userName: string): Promise<SOSResponse> => {
  // Provide safe, generic tactical advice and a mocked nearest station
  const advice = `${userName ? userName + ', ' : ''}Stay visible, call emergency services, and move to a safe public area. Provide your live location to responders.`;
  const grounding: PoliceStation[] = [
    {
      name: 'Central Police Station Mock',
      phone: '+1122334455',
      address: '123 Main St',
      lat: lat + 0.01,
      lng: lng + 0.01,
    }
  ];
  return { advice, grounding };
};