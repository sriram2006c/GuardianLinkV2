
import React, { useState, useEffect, useMemo } from 'react';
import { PoliceStation, LocationData } from '../types';
import { searchPoliceStations } from '../services/geminiService';

interface DirectoryProps {
  userLocation: LocationData | null;
  isWearableConnected: boolean;
  onBack: () => void;
}

// Haversine formula to calculate distance in KM
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

const Directory: React.FC<DirectoryProps> = ({ userLocation, isWearableConnected, onBack }) => {
  const [stations, setStations] = useState<PoliceStation[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedStation, setSelectedStation] = useState<PoliceStation | null>(null);

  const fetchStations = async (query: string = '') => {
    if (!userLocation) return;
    setLoading(true);
    try {
      const results = await searchPoliceStations(userLocation.latitude, userLocation.longitude, query);

      const formattedResults = results.map((s) => {
        let distance: number | undefined;
        if (s.lat !== undefined && s.lng !== undefined) {
          distance = calculateDistance(userLocation.latitude, userLocation.longitude, s.lat, s.lng);
        }
        return { ...s, distance } as PoliceStation & { distance?: number };
      }).sort((a, b) => (a.distance || 999) - (b.distance || 999));

      setStations(formattedResults);
    } catch (err) {
      console.error("Directory fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userLocation) {
      fetchStations();
    }
  }, [userLocation]);

  // Map Visualization logic with non-linear scaling for better distribution
  const tacticalMapPoints = useMemo(() => {
    if (!userLocation || stations.length === 0) return [];
    
    // Filter stations with valid coordinates
    const validStations = stations.filter(s => s.lat !== undefined && s.lng !== undefined);
    if (validStations.length === 0) return [];

    // Find the current view radius based on distances, minimum 2km
    const maxDistFound = Math.max(...validStations.map(s => s.distance || 0));
    const viewRadius = Math.max(2, maxDistFound);
    
    return validStations.map(s => {
      // Relative coordinates in Kilometers (approximate)
      const dy = (s.lat! - userLocation.latitude) * 111.32; 
      const dx = (s.lng! - userLocation.longitude) * (111.32 * Math.cos(userLocation.latitude * Math.PI / 180));
      
      // Calculate polar coordinates for non-linear scaling
      const distance = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      
      // REFINEMENT: Use a power function (0.6) for distance scaling.
      // This expands the center of the map, making nearby stations (the most important ones)
      // much easier to distinguish, while still keeping far stations visible on the periphery.
      const normalizedDistance = Math.min(distance / viewRadius, 1);
      const scaledDistance = Math.pow(normalizedDistance, 0.6); 
      
      // Map back to screen space (0-100%)
      // Using 42% as radius so dots don't clip the edges of the 100% box
      const x = 50 + (scaledDistance * Math.cos(angle) * 42);
      const y = 50 - (scaledDistance * Math.sin(angle) * 42); // Subtract because SVG/CSS Y is down

      return {
        ...s,
        x,
        y
      };
    });
  }, [userLocation, stations]);

  return (
    <div className="pt-20 pb-24 px-6 max-w-lg mx-auto h-full flex flex-col bg-slate-950">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <button onClick={onBack} className="mr-5 w-10 h-10 flex items-center justify-center bg-slate-900 border border-slate-800 rounded-xl text-slate-400 hover:text-white transition-all shadow-lg">
            <i className="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h2 className="text-2xl font-black text-white uppercase tracking-tighter">Local Stations</h2>
            <div className="flex items-center gap-3">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Global Rescue Network</p>
              {!isWearableConnected && (
                <span className="text-[8px] font-black text-red-500 uppercase tracking-widest animate-pulse flex items-center gap-1">
                  <div className="w-1.5 h-1.5 bg-red-500 rounded-full"></div>
                  Searching for Device
                </span>
              )}
            </div>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
          <button 
            onClick={() => setViewMode('list')}
            className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all ${viewMode === 'list' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
          >
            <i className="fa-solid fa-list-ul"></i>
          </button>
          <button 
            onClick={() => setViewMode('map')}
            className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all ${viewMode === 'map' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
          >
            <i className="fa-solid fa-compass"></i>
          </button>
        </div>
      </div>

      <div className="relative mb-6">
        <i className="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm"></i>
        <input 
          type="text" 
          placeholder="Search stations or area..."
          className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-4 pl-12 pr-4 outline-none focus:border-blue-500 text-sm text-slate-200 transition-all shadow-xl placeholder:text-slate-700"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && fetchStations(searchQuery)}
        />
        {searchQuery && (
          <button 
            onClick={() => {setSearchQuery(''); fetchStations('');}}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400"
          >
            <i className="fa-solid fa-circle-xmark"></i>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pr-1 space-y-4 pb-10 custom-scrollbar relative">
        {!userLocation ? (
          <div className="h-64 flex flex-col items-center justify-center text-center space-y-4 px-8">
            <div className="w-16 h-16 bg-blue-600/10 rounded-full flex items-center justify-center text-blue-500 animate-pulse">
              <i className="fa-solid fa-location-dot text-2xl"></i>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-200 uppercase tracking-tight">Acquiring GPS Lock</p>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Location services required</p>
            </div>
          </div>
        ) : loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-6">
            <div className="relative w-16 h-16">
               <div className="absolute inset-0 border-4 border-blue-600/20 rounded-full"></div>
               <div className="absolute inset-0 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
               <i className="fa-solid fa-radar absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-blue-500 text-xl animate-pulse"></i>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.2em] mb-1">Scanning Local Nodes</p>
              <p className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">Accessing registry...</p>
            </div>
          </div>
        ) : viewMode === 'list' ? (
          stations.length > 0 ? (
            stations.map((station, i) => (
              <div key={i} className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-lg group hover:border-blue-500/50 transition-all">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1 pr-4">
                    <h4 className="font-bold text-slate-100 text-base group-hover:text-blue-400 transition-colors">{station.name}</h4>
                    <p className="text-[11px] text-slate-500 mt-1 uppercase font-bold tracking-tight line-clamp-2">{station.address}</p>
                  </div>
                  {station.distance !== undefined && (
                    <div className="bg-slate-800 px-3 py-1.5 rounded-xl text-[10px] font-black text-blue-400 border border-slate-700 whitespace-nowrap h-fit">
                      {station.distance.toFixed(1)} KM
                    </div>
                  )}
                </div>
                
                <div className="flex gap-3">
                  {station.phone ? (
                    <a 
                      href={`tel:${station.phone}`} 
                      className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-3.5 rounded-2xl text-[10px] font-black uppercase text-center tracking-widest shadow-lg shadow-blue-900/20 transition-all flex items-center justify-center gap-2"
                    >
                      <i className="fa-solid fa-phone"></i> CALL
                    </a>
                  ) : (
                    <div className="flex-1 bg-slate-800 text-slate-600 py-3.5 rounded-2xl text-[10px] font-black uppercase text-center tracking-widest border border-slate-700 cursor-not-allowed flex items-center justify-center gap-2 opacity-60">
                      <i className="fa-solid fa-phone-slash"></i> NO PHONE
                    </div>
                  )}
                  
                  <a 
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(station.name + " " + station.address)}`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-3.5 rounded-2xl text-[10px] font-black uppercase text-center tracking-widest border border-slate-700 transition-all flex items-center justify-center gap-2"
                  >
                    <i className="fa-solid fa-location-arrow"></i> NAVIGATE
                  </a>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-24 px-8">
              <div className="w-20 h-20 bg-slate-900 border border-slate-800 rounded-[2.5rem] flex items-center justify-center mx-auto mb-6 text-slate-700 shadow-inner">
                <i className="fa-solid fa-building-circle-exclamation text-3xl"></i>
              </div>
              <h3 className="text-slate-200 font-black text-sm uppercase tracking-tight mb-2">No results found</h3>
              <p className="text-slate-600 text-[10px] font-bold uppercase tracking-widest leading-relaxed">
                Try a different search or area.
              </p>
            </div>
          )
        ) : (
          /* Tactical Map View */
          <div className="h-full flex flex-col space-y-4">
            <div className="relative aspect-square w-full bg-slate-900 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-2xl">
              {/* Radar Rings */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
                <div className="w-[85%] h-[85%] border border-slate-700 rounded-full"></div>
                <div className="w-[60%] h-[60%] border border-slate-700 rounded-full absolute"></div>
                <div className="w-[35%] h-[35%] border border-slate-700 rounded-full absolute"></div>
                <div className="w-px h-full bg-slate-700/50 absolute"></div>
                <div className="h-px w-full bg-slate-700/50 absolute"></div>
              </div>

              {/* Radar Sweep Effect */}
              <div className="absolute inset-0 bg-gradient-to-tr from-blue-600/0 to-blue-600/5 animate-spin-slow origin-center pointer-events-none"></div>

              {/* User Blip (Center) */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                <div className="w-4 h-4 bg-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.8)] border-2 border-slate-950 flex items-center justify-center">
                  <div className="w-full h-full bg-blue-500 rounded-full animate-ping opacity-40"></div>
                </div>
              </div>

              {/* Station Blips */}
              {tacticalMapPoints.map((p, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedStation(p)}
                  className={`absolute w-8 h-8 -translate-x-1/2 -translate-y-1/2 transition-all hover:scale-125 z-20 flex items-center justify-center`}
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                >
                  <div className={`w-3 h-3 rounded-full border-2 border-slate-950 shadow-lg ${selectedStation?.name === p.name ? 'bg-blue-300 scale-150 ring-4 ring-blue-500/30' : 'bg-blue-600 animate-pulse'}`}></div>
                </button>
              ))}
            </div>

            {/* Selected Station Info Panel */}
            {selectedStation ? (
              <div className="bg-slate-900 border border-blue-500/30 rounded-3xl p-5 shadow-2xl animate-in slide-in-from-bottom-2 duration-300">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1 pr-2">
                    <h4 className="font-bold text-blue-400 text-sm leading-tight">{selectedStation.name}</h4>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight mt-1 truncate">{selectedStation.address}</p>
                  </div>
                  <div className="bg-blue-600/10 px-2 py-1 rounded-lg text-[9px] font-black text-blue-400 border border-blue-500/20 whitespace-nowrap">
                    {selectedStation.distance?.toFixed(1)} KM
                  </div>
                </div>
                <div className="flex gap-2">
                  {selectedStation.phone && (
                    <a href={`tel:${selectedStation.phone}`} className="flex-1 bg-blue-600 text-white py-3 rounded-xl text-[10px] font-black uppercase text-center flex items-center justify-center gap-2">
                      <i className="fa-solid fa-phone"></i> CALL
                    </a>
                  )}
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedStation.name + " " + selectedStation.address)}`} target="_blank" className="flex-1 bg-slate-800 text-slate-300 py-3 rounded-xl text-[10px] font-black uppercase text-center flex items-center justify-center gap-2" rel="noreferrer">
                    <i className="fa-solid fa-location-arrow"></i> GO
                  </a>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-3xl p-8 text-center">
                <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest leading-relaxed">Select a tactical reinforcement point to view contact details</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Directory;
