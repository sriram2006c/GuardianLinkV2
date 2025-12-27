
import React from 'react';

interface HeaderProps {
  onSettingsClick: () => void;
  onHomeClick: () => void;
  isSOSActive: boolean;
}

const Header: React.FC<HeaderProps> = ({ onSettingsClick, onHomeClick, isSOSActive }) => {
  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-6 z-40">
      <div
        onClick={onHomeClick}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onHomeClick(); }}
        role="button"
        tabIndex={0}
        className="flex items-center gap-2 cursor-pointer"
      >
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isSOSActive ? 'bg-red-600' : 'bg-blue-600'}`}>
          <i className="fa-solid fa-shield-halved text-white"></i>
        </div>
        <h1 className="font-bold text-lg tracking-tight">GuardianLink</h1>
      </div>
      
      {!isSOSActive && (
        <button 
          onClick={onSettingsClick}
          className="p-2 hover:bg-slate-800 rounded-full transition-colors"
        >
          <i className="fa-solid fa-gear text-slate-400 text-xl"></i>
        </button>
      )}
    </header>
  );
};

export default Header;
