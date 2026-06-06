/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


import { Camera, CircleDashed, Crosshair, FileSpreadsheet, Grid3x3, HelpCircle, Layers, Moon, PanelRight, Pause, Play, RotateCcw, Sliders, Sun, Undo2, AlertTriangle, Mic, Locate, Eye } from 'lucide-react';
import { useState } from 'react';

interface ToolbarProps {
  isPaused: boolean; 
  togglePause: () => void; 
  onReset: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onSnapshot: () => void;
  onHelp: () => void;
  onCalibrate: () => void;
  onExportCSV: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showReach: boolean;
  onToggleReach: () => void;
  showCollision: boolean;
  onToggleCollision: () => void;
  showProximity: boolean;
  onToggleProximity: () => void;
  speechEnabled: boolean;
  onToggleSpeech: () => void;
  followMode: boolean;
  onToggleFollow: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  showSidebar: boolean;
  toggleSidebar: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  isHighContrast: boolean;
  toggleHighContrast: () => void;
}

/**
 * Toolbar
 * Floating control bar for simulation actions.
 */
export function Toolbar({ 
  isPaused, 
  togglePause, 
  onReset,
  onUndo,
  canUndo,
  onSnapshot,
  onHelp,
  onCalibrate,
  onExportCSV,
  showGrid,
  onToggleGrid,
  showReach,
  onToggleReach,
  showCollision,
  onToggleCollision,
  showProximity,
  onToggleProximity,
  speechEnabled,
  onToggleSpeech,
  followMode,
  onToggleFollow,
  speed,
  onSpeedChange,
  showSidebar,
  toggleSidebar,
  isDarkMode,
  toggleDarkMode,
  isHighContrast,
  toggleHighContrast
}: ToolbarProps) {
  const [isHovered, setIsHovered] = useState(false);
  const panelStyle = isDarkMode ? "bg-slate-900/80 border-white/10 text-slate-100" : "bg-white/70 border-white/80 text-slate-800";
  const iconFill = isDarkMode ? "fill-slate-100" : "fill-slate-800";

  return (
    <>
      {/* Keyboard Shortcuts Legend */}
      <div className={`absolute bottom-32 left-1/2 -translate-x-1/2 min-[660px]:left-10 min-[660px]:translate-x-0 z-20 transition-all duration-300 pointer-events-none flex gap-2 ${isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}>
        <div className={`px-4 py-2 rounded-xl text-xs font-bold tracking-wider uppercase shadow-lg flex gap-4 ${isDarkMode ? 'bg-slate-800/90 text-slate-300' : 'bg-white/90 text-slate-500'}`}>
           <span className="flex items-center gap-1.5"><kbd className={`px-1.5 rounded border font-mono ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>P</kbd> Pause</span>
           <span className="flex items-center gap-1.5"><kbd className={`px-1.5 rounded border font-mono ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>R</kbd> Reset</span>
           <span className="flex items-center gap-1.5"><kbd className={`px-1.5 rounded border font-mono ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>S</kbd> Snapshot</span>
        </div>
      </div>

      <div 
        className="absolute bottom-10 left-1/2 -translate-x-1/2 min-[660px]:left-10 min-[660px]:translate-x-0 flex items-center gap-2 min-[660px]:gap-4 z-30"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        
        {/* Play/Pause Button */}
        <button 
          onClick={togglePause} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title={isPaused ? "Resume" : "Pause"}
        >
          {isPaused ? <Play className={`w-5 h-5 min-[660px]:w-6 min-[660px]:h-6 ${iconFill}`} /> : <Pause className={`w-5 h-5 min-[660px]:w-6 min-[660px]:h-6 ${iconFill}`} />}
        </button>
        
        {/* Speed Slider */}
        <div className={`h-12 min-[660px]:h-14 px-4 rounded-2xl glass-panel flex items-center gap-3 shadow-xl ${panelStyle}`}>
          <span className="text-xs font-bold w-6">{speed.toFixed(1)}x</span>
          <input 
            type="range" 
            min="0.5" 
            max="2.0" 
            step="0.1" 
            value={speed}
            onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
            className="w-16 min-[660px]:w-24 accent-indigo-500"
            title="Simulation Speed"
          />
        </div>

        {/* Reset Button */}
        <button 
          onClick={onReset} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title="Reset Simulation"
        >
          <RotateCcw className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Undo Button */}
        <button 
          onClick={onUndo} 
          disabled={!canUndo}
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${canUndo ? panelStyle : (isDarkMode ? 'bg-slate-800/50 text-slate-600 border-white/5 opacity-50' : 'bg-white/50 text-slate-400 border-white/40 opacity-50')}`}
          title="Undo Last Pick"
        >
          <Undo2 className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Camera Button */}
        <button 
          onClick={onSnapshot} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title="Take Snapshot"
        >
          <Camera className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Export CSV Button */}
        <button 
          onClick={onExportCSV} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title="Export CSV"
        >
          <FileSpreadsheet className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Toggle Grid Button */}
        <button 
          onClick={onToggleGrid} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${showGrid ? (isDarkMode ? 'text-indigo-400 bg-slate-800' : 'text-indigo-600 bg-white') : panelStyle}`}
          title="Toggle Floor Grid"
        >
          <Grid3x3 className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Reach Boundary Button */}
        <button 
          onClick={onToggleReach} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${showReach ? (isDarkMode ? 'text-indigo-400 bg-slate-800' : 'text-indigo-600 bg-white') : panelStyle}`}
          title="Reach Boundary"
        >
          <CircleDashed className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Collision Overlay Button */}
        <button 
          onClick={onToggleCollision} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${showCollision ? (isDarkMode ? 'text-red-400 bg-slate-800' : 'text-red-500 bg-white') : panelStyle}`}
          title="Collision Overlay"
        >
          <Layers className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Proximity Alert Button */}
        <button 
          onClick={onToggleProximity} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${showProximity ? (isDarkMode ? 'text-orange-400 bg-slate-800' : 'text-orange-500 bg-white') : panelStyle}`}
          title="Proximity Alert"
        >
          <AlertTriangle className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Speech Recognition Toggle */}
        <button 
          onClick={onToggleSpeech} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${speechEnabled ? (isDarkMode ? 'text-green-400 bg-slate-800' : 'text-green-500 bg-white') : panelStyle}`}
          title="Voice Commands (Reset, Pause, Snapshot)"
        >
          <Mic className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Follow Mode Toggle */}
        <button 
          onClick={onToggleFollow} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${followMode ? (isDarkMode ? 'text-purple-400 bg-slate-800' : 'text-purple-500 bg-white') : panelStyle}`}
          title="Follow End Effector"
        >
          <Locate className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Calibrate Tool Button */}
        <button 
          onClick={onCalibrate} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title="Calibrate Tool Offset"
        >
          <Crosshair className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Help Button */}
        <button 
          onClick={onHelp} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title="Instructions"
        >
          <HelpCircle className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Dark Mode Toggle */}
        <button 
          onClick={toggleDarkMode} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${panelStyle}`}
          title={isDarkMode ? "Light Mode" : "Dark Mode"}
        >
          {isDarkMode ? <Sun className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" /> : <Moon className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />}
        </button>

        {/* High Contrast Toggle */}
        <button 
          onClick={toggleHighContrast} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${isHighContrast ? 'bg-indigo-600 text-white border-indigo-500' : panelStyle}`}
          title="Vision High-Contrast Mode"
        >
          <Eye className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>

        {/* Sidebar Toggle */}
        <button 
          onClick={toggleSidebar} 
          className={`w-12 h-12 min-[660px]:w-14 min-[660px]:h-14 rounded-2xl glass-panel flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-xl ${showSidebar ? (isDarkMode ? 'text-indigo-400 bg-slate-800' : 'text-indigo-600 bg-white') : panelStyle}`}
          title="Toggle Analysis Panel"
        >
          <PanelRight className="w-5 h-5 min-[660px]:w-6 min-[660px]:h-6" />
        </button>
      </div>
    </>  );
}
