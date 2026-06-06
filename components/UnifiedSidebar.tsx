/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { BoxSelect, ChevronDown, Download, FastForward, Grab, History, Info, Loader2, MousePointer2, RotateCcw, Send, Settings2, Terminal, Thermometer, X, Battery, Camera, Activity, Layers } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { LogOverlay } from '../App';
import { DetectedItem, DetectType, LogEntry, SystemEvent } from '../types';
import { ActivityHeatmap } from './ActivityHeatmap';
import { TaskItem, TaskStatus } from '../App';

interface UnifiedSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (prompt: string, type: DetectType, temperature: number, enableThinking: boolean, modelId: string) => void;
  onPickup: () => void;
  onReset: () => void;
  isLoading: boolean;
  hasDetectedItems: boolean;
  logs: LogEntry[];
  onOpenLog: (log: LogEntry) => void;
  isDarkMode: boolean;
  isPickingUp?: boolean;
  playbackSpeed?: number;
  fpsHistory?: { time: string, fps: number }[];
  systemEvents?: SystemEvent[];
  audioEnabled: boolean;
  onToggleAudio: () => void;
  batteryLevel: number;
  batteryHistory?: { time: string, battery: number }[];
  taskQueue?: TaskItem[];
  onExportMetrics: () => void;
  onUpdateGripperCam?: (ctx: CanvasRenderingContext2D) => void;
  opMode: 'standby' | 'manual' | 'auto';
  setOpMode: (mode: 'standby' | 'manual' | 'auto') => void;
  targetColor: string;
  setTargetColor: (color: string) => void;
  powerSave: boolean;
  setPowerSave: (active: boolean) => void;
  powerSaveTriggered: boolean;
  batchMode: boolean;
  setBatchMode: (active: boolean) => void;
  batchTargets: {x: number, y: number}[];
  onRemoveBatchTarget: (index: number) => void;
  highResVision: boolean;
  setHighResVision: (active: boolean) => void;
  motorTemp: number;
  totalDistance: number;
  itemsPicked: number;
  activityData: {x: number, y: number}[];
}

/**
 * UnifiedSidebar
 * The main control panel for the application.
 */
export function UnifiedSidebar({ 
  isOpen, 
  onClose, 
  onSend, 
  onPickup, 
  onReset,
  isLoading, 
  hasDetectedItems, 
  logs, 
  onOpenLog, 
  isDarkMode,
  isPickingUp = false,
  playbackSpeed = 1,
  fpsHistory = [],
  systemEvents = [],
  audioEnabled,
  onToggleAudio,
  batteryLevel,
  batteryHistory = [],
  taskQueue = [],
  onExportMetrics,
  onUpdateGripperCam,
  opMode,
  setOpMode,
  targetColor,
  setTargetColor,
  powerSave,
  setPowerSave,
  powerSaveTriggered,
  batchMode,
  setBatchMode,
  batchTargets,
  onRemoveBatchTarget,
  highResVision,
  setHighResVision,
  motorTemp,
  totalDistance,
  itemsPicked,
  activityData
}: UnifiedSidebarProps) {
  const [prompt, setPrompt] = useState('red cubes');
  const [type, setType] = useState<DetectType>('2D bounding boxes');
  const [temperature, setTemperature] = useState(0.1);
  const [enableThinking, setEnableThinking] = useState(true);
  const [showSettings, setShowSettings] = useState(true);
  const [modelId, setModelId] = useState('gemini-robotics-er-1.6-preview');
  
  const [visionControlOpen, setVisionControlOpen] = useState(true);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [dashboardExpanded, setDashboardExpanded] = useState(false);

  useEffect(() => {
    if (opMode !== 'standby') {
      setPrompt(`${targetColor} cubes`);
    }
  }, [opMode, targetColor]);

  // Auto Mode execution loop
  useEffect(() => {
    let interval: number;
    if (opMode === 'auto') {
        interval = window.setInterval(() => {
            if (!isLoading && !isPickingUp && taskQueue.length === 0 && !hasDetectedItems) {
                // Trigger detection
                onSend(`${targetColor} cubes`, type, temperature, enableThinking, modelId);
            } else if (!isLoading && !isPickingUp && hasDetectedItems && taskQueue.length === 0) {
                // Trigger pick up
                onPickup();
            }
        }, 1000);
    }
    return () => {
        if (interval) window.clearInterval(interval);
    };
  }, [opMode, isLoading, isPickingUp, taskQueue, hasDetectedItems, targetColor, type, temperature, enableThinking, modelId, onSend, onPickup]);

  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [systemEvents]);

  if (!isOpen) return null;

  const panelBase = isDarkMode ? "bg-slate-900/80 border-white/10 text-slate-100 shadow-slate-950/40" : "bg-white/70 border-white/80 text-slate-800 shadow-slate-200/40";
  const headerBorder = isDarkMode ? "border-white/5 bg-white/5" : "border-slate-100 bg-white/40";
  const inputBg = isDarkMode ? "bg-slate-950 border-white/5 text-slate-100 focus:ring-indigo-400/20 shadow-none" : "bg-white/50 border-slate-200 text-slate-800 focus:ring-indigo-500/5 shadow-inner";
  const selectorBg = isDarkMode ? "bg-slate-800/40 border-white/5" : "bg-slate-100/50 border-slate-200/50";
  const selectorActive = isDarkMode ? "bg-slate-700 text-indigo-400" : "bg-white text-indigo-600 shadow-sm";
  const logCardBg = isDarkMode ? "bg-white/5 border-white/5 hover:bg-white/10" : "bg-white/40 border-slate-100 hover:bg-white hover:shadow-md";

  const exportLogs = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(logs, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "session-logs.json");
    dlAnchorElem.click();
  };

  return (
    // Changed positioning: centered on mobile (left-4 right-4), positioned right on desktop (min-[660px]:right-10 min-[660px]:w-96)
    <div className={`absolute top-4 bottom-4 left-4 right-4 min-[660px]:left-auto min-[660px]:top-10 min-[660px]:right-10 min-[660px]:bottom-10 min-[660px]:w-96 glass-panel rounded-[2.5rem] flex flex-col z-40 overflow-hidden shadow-2xl transition-all border border-white/20 ${panelBase}`}>
      
      {/* Header */}
      <div className={`p-8 border-b flex justify-between items-center ${headerBorder}`}>
        <div className="flex items-center gap-4 w-full">
          <div className="w-full pr-4">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-lg font-bold leading-none">Embodied Reasoning</h2>
              <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                opMode === 'auto' ? (isDarkMode ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30' : 'bg-indigo-100 text-indigo-700 border-indigo-200') :
                opMode === 'manual' ? (isDarkMode ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-emerald-100 text-emerald-700 border-emerald-200') :
                (isDarkMode ? 'bg-slate-500/20 text-slate-400 border-slate-500/30' : 'bg-slate-100 text-slate-600 border-slate-200')
              }`}>
                {opMode === 'auto' ? 'Auto Pilot' : opMode === 'manual' ? 'Manual Mode' : 'Waiting for Input'}
              </div>
            </div>
            <div className="relative">
              <select 
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className={`appearance-none w-full rounded-xl border px-3 py-2 pr-8 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer ${inputBg} ${isDarkMode ? 'border-white/10' : 'border-slate-200/80'}`}
              >
                <option value="gemini-robotics-er-1.6-preview">gemini-robotics-er-1.6-preview</option>
                <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
              </select>
              <ChevronDown className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`} />
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-slate-200/20 rounded-full transition-colors text-slate-400 shrink-0">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-6 pt-1.5 pb-6 space-y-2">
        
        {/* Detection Type Selector */}
        <section className="space-y-1.5">
          <div className={`p-1.5 rounded-2xl flex border ${selectorBg}`}>
              {(['2D bounding boxes', 'Points'] as DetectType[]).map((t) => {
                const isActive = type === t;
                
                return (
                  <button 
                    key={t}
                    onClick={() => setType(t)}
                    title={
                      t === '2D bounding boxes' ? 'Boxes: Identify all objects within rectangular regions' : 
                      'Points: Pinpoint the exact interaction coordinates'
                    }
                    className={`flex-1 py-3 rounded-xl flex flex-col items-center gap-1 transition-all ${
                      isActive 
                        ? selectorActive
                        : 'text-slate-500 hover:text-slate-400'
                    }`}
                  >
                    {t === '2D bounding boxes' && <BoxSelect className="w-4 h-4" />}
                    {t === 'Points' && <MousePointer2 className="w-4 h-4" />}
                    <span className="text-[9px] font-bold uppercase tracking-tight">
                      {t === '2D bounding boxes' ? 'Boxes' : 'Points'}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>

        {/* Vision & Control Panel */}
        <section className="space-y-3 pt-2 pb-4 border-t border-slate-200/20">
          <div 
            className="flex items-center justify-between px-1 cursor-pointer group"
            onClick={() => setVisionControlOpen(!visionControlOpen)}
          >
             <div className="flex items-center gap-2">
               <Camera className="w-4 h-4 text-slate-400" />
               <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest group-hover:text-slate-300 transition-colors">Vision & Control</h3>
             </div>
             <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${visionControlOpen ? '' : '-rotate-90'}`} />
          </div>
          
          {visionControlOpen && (
            <div className="flex flex-col gap-4">
               
               <div className="flex gap-4 items-stretch">
                   {/* Gripper Camera Feed */}
                   <div className="w-24 shrink-0 flex flex-col gap-1 justify-center items-center relative group/cam">
                       <span className={`text-[8px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-500' : 'text-slate-400'} z-10 bg-slate-900/40 backdrop-blur rounded px-1 absolute top-1 left-1`}>Cam View</span>
                       <div className={`w-24 h-24 rounded-xl overflow-hidden shadow-inner border flex items-center justify-center relative ${isDarkMode ? 'bg-slate-950 border-white/10' : 'bg-slate-100 border-slate-300'}`}>
                           <canvas 
                             width={256} 
                             height={256} 
                             className="w-full h-full object-cover scale-x-[-1]"
                             ref={(el) => {
                                 if (el) {
                                     const ctx = el.getContext('2d');
                                     if (ctx && onUpdateGripperCam) {
                                         // Create a loop to update this specific canvas
                                         const renderLoop = () => {
                                             onUpdateGripperCam(ctx);
                                             el.dataset.animId = requestAnimationFrame(renderLoop).toString();
                                         };
                                         if (!el.dataset.animId) {
                                             renderLoop();
                                         }
                                     }
                                 }
                             }}
                           />
                           {opMode !== 'standby' && (
                               <div className="absolute bottom-1 left-1 right-1 flex justify-center z-10 pointer-events-none">
                                   <div className={`text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded backdrop-blur ${isDarkMode ? 'bg-slate-900/60 text-white' : 'bg-white/60 text-slate-900'}`}>
                                       Target: <span className="capitalize" style={{ color: targetColor }}>{targetColor}</span> Cube
                                   </div>
                               </div>
                           )}
                       </div>
                   </div>

                   <div className="flex-1 flex flex-col gap-3 justify-center">
                      <div className="flex bg-slate-200/50 dark:bg-slate-800/50 p-1 rounded-xl">
                     <button 
                       onClick={() => setOpMode('standby')}
                       className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${opMode === 'standby' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-600 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}
                     >Off</button>
                     <button 
                       onClick={() => setOpMode('manual')}
                       className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${opMode === 'manual' ? 'bg-emerald-500 shadow-sm text-white' : 'text-slate-500 dark:text-slate-400'}`}
                     >Manual</button>
                     <button 
                       onClick={() => setOpMode('auto')}
                       className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${opMode === 'auto' ? 'bg-indigo-600 dark:bg-indigo-500 shadow-sm text-white' : 'text-slate-500 dark:text-slate-400'}`}
                     >Auto</button>
                  </div>
                  
                  {opMode !== 'standby' && (
                     <div className="flex justify-between items-center px-1">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Target:</span>
                        <div className="flex gap-1.5">
                           {[
                             { id: 'red', color: 'bg-red-500' },
                             { id: 'green', color: 'bg-green-500' },
                             { id: 'blue', color: 'bg-blue-500' },
                             { id: 'yellow', color: 'bg-yellow-400' }
                           ].map(c => (
                             <button
                               key={c.id}
                               onClick={() => setTargetColor(c.id)}
                               className={`w-6 h-6 rounded-full shadow-sm transition-all border-2 ${targetColor === c.id ? 'scale-110 border-white dark:border-slate-300' : 'border-transparent hover:scale-105'} ${c.color}`}
                               title={`${c.id} cubes`}
                             />
                           ))}
                        </div>
                     </div>
                  )}
               </div>
            </div>
           </div>
          )}
        </section>

        {/* System Options */}
        <section className="space-y-3 pt-2 pb-4 border-t border-slate-200/20">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">System Options</h3>
            <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                    <button
                        onClick={() => setPowerSave(!powerSave)}
                        className={`flex-1 py-1.5 px-2 text-[10px] font-bold rounded-lg border flex items-center justify-center gap-1 transition-all ${
                            powerSave 
                              ? 'bg-amber-500/20 text-amber-500 border-amber-500/50' 
                              : 'bg-transparent text-slate-500 border-slate-200/20 hover:border-slate-400'
                        }`}
                    >
                        <Battery className="w-3 h-3" />
                        Power Save {(powerSaveTriggered && !powerSave) ? '(Rec)' : ''}
                    </button>
                    <button
                        onClick={() => setBatchMode(!batchMode)}
                        className={`flex-1 py-1.5 px-2 text-[10px] font-bold rounded-lg border flex items-center justify-center gap-1 transition-all ${
                            batchMode 
                              ? 'bg-blue-500/20 text-blue-500 border-blue-500/50' 
                              : 'bg-transparent text-slate-500 border-slate-200/20 hover:border-slate-400'
                        }`}
                    >
                        <Layers className="w-3 h-3" />
                        Batch Scheduling
                    </button>
                </div>
                <button
                    onClick={() => setHighResVision(!highResVision)}
                    className={`w-full py-1.5 px-2 text-[10px] font-bold rounded-lg border flex items-center justify-center gap-1 transition-all ${
                        highResVision 
                          ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/50' 
                          : 'bg-transparent text-slate-500 border-slate-200/20 hover:border-slate-400'
                    }`}
                >
                    <Camera className="w-3 h-3" />
                    High-Res Vision {highResVision ? 'Enabled' : 'Disabled'}
                </button>
                
                {batchMode && batchTargets.length > 0 && (
                    <div className={`mt-2 rounded-xl border ${isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className={`px-3 py-2 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Target Queue ({batchTargets.length})</span>
                        </div>
                        <div className="max-h-32 overflow-y-auto p-1 space-y-1">
                            {batchTargets.map((t, idx) => (
                                <div key={idx} className={`flex items-center justify-between px-2 py-1.5 rounded-lg ${isDarkMode ? 'bg-slate-800/50' : 'bg-white shadow-sm'}`}>
                                    <span className={`text-[10px] font-mono ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>Target {idx + 1}</span>
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); onRemoveBatchTarget(idx); }}
                                        className="p-1 rounded opacity-50 hover:opacity-100 hover:bg-red-500/20 text-red-500 transition-all"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>

        {/* Prompt Input & Action Row */}
        <section className={`space-y-2 ${opMode !== 'manual' ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="relative group">
            <textarea 
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className={`w-full rounded-2xl px-4 py-3 pr-10 text-sm focus:outline-none transition-all resize-none h-12 border ${inputBg}`}
                placeholder="Describe targets..."
            />
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`absolute top-1/2 right-2 -translate-y-1/2 p-1.5 rounded-xl transition-colors ${showSettings ? (isDarkMode ? 'text-indigo-400 bg-white/10' : 'text-indigo-600 bg-slate-200') : (isDarkMode ? 'text-slate-500 hover:text-slate-300' : 'text-slate-400 hover:text-slate-600')}`}
              title="Toggle Model Settings"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>

          {/* Configuration Controls */}
          {showSettings && (
            <div className={`flex items-center justify-between gap-4 px-1 py-1 animate-in slide-in-from-top-2 fade-in duration-200 ${isDarkMode ? 'bg-slate-800/20 rounded-xl' : 'bg-slate-50/50 rounded-xl'}`}>
               <div className="flex-1 flex flex-col gap-1.5 p-2">
                  <div className="flex justify-between items-end">
                     <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        <Thermometer className="w-3 h-3" />
                        <span>Temp</span>
                     </div>
                     <span className={`text-[10px] font-mono font-bold ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>{temperature}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="2" 
                    step="0.1" 
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 dark:bg-slate-700"
                  />
               </div>

               <div className="flex items-center gap-2 pt-4 p-2" title="Thinking improves the capabilities of the model to reason through tasks, but may produce less desirable results for simple locating tasks. For simple tasks, disable thinking for improved speed and likely better results.">
                   <input 
                     type="checkbox" 
                     id="thinking-toggle"
                     checked={enableThinking}
                     onChange={(e) => setEnableThinking(e.target.checked)}
                     className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                   />
                   <label htmlFor="thinking-toggle" className={`text-[9px] font-bold uppercase tracking-widest cursor-pointer select-none ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>
                      Thinking
                   </label>
               </div>

               <div className="flex items-center gap-2 pt-4 p-2" title="Enable Web Audio API synthesized sound effects">
                   <input 
                     type="checkbox" 
                     id="audio-toggle"
                     checked={audioEnabled}
                     onChange={onToggleAudio}
                     className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                   />
                   <label htmlFor="audio-toggle" className={`text-[9px] font-bold uppercase tracking-widest cursor-pointer select-none ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>
                      Sound fx
                   </label>
               </div>
            </div>
          )}
          
          <div className="flex gap-3">
            <button 
                onClick={() => onSend(prompt, type, temperature, enableThinking, modelId)}
                disabled={isLoading || !prompt.trim()}
                title="Detect: Trigger Gemini analysis of current workspace"
                className={`flex-1 py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                  isLoading 
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed dark:bg-slate-800 dark:text-slate-600' 
                    : 'bg-slate-900 text-white hover:bg-black shadow-lg active:scale-[0.98] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
                }`}
            >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {isLoading ? 'Detecting' : 'Detect'}
            </button>

            <button 
                onClick={() => {
                  onPickup();
                  // Check if mobile (width < 660px matches standard md breakpoint) and close sidebar
                  if (window.innerWidth < 660) {
                    onClose();
                  }
                }}
                disabled={(!hasDetectedItems && !isPickingUp) || isLoading}
                title={isPickingUp ? `Click to increase simulation speed (Current: ${playbackSpeed}x)` : "Start pickup sequence for detected items"}
                className={`flex-1 py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-xl active:scale-[0.98] ${
                  (!hasDetectedItems && !isPickingUp) || isLoading 
                    ? (isDarkMode ? 'bg-slate-800 text-slate-600 cursor-not-allowed shadow-none' : 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none')
                    : (isPickingUp 
                        ? (isDarkMode ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/10' : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100')
                        : (isDarkMode ? 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-indigo-500/10' : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-100')
                      )
                }`}
            >
                {isPickingUp ? (
                  <>
                    <FastForward className="w-4 h-4" /> 
                    <span>Fast Forward {playbackSpeed > 1 ? `(${playbackSpeed}x)` : ''}</span>
                  </>
                ) : (
                  <>
                    <Grab className="w-4 h-4" /> 
                    <span>Pickup</span>
                  </>
                )}
            </button>
            <button
                onClick={onReset}
                title="Reset simulation"
                className={`py-4 px-4 rounded-2xl flex items-center justify-center transition-all ${
                    isDarkMode ? 'bg-slate-800 text-red-500 hover:bg-slate-700 shadow-lg' : 'bg-white text-red-600 hover:bg-red-50 border border-red-100 shadow-lg'
                }`}
            >
                <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </section>

        {/* Task Timeline Section */}
        {taskQueue && taskQueue.length > 0 && (
          <section className="space-y-3 pt-2 pb-4 border-t border-slate-200/20">
             <div className="flex items-center gap-2 px-1">
               <Activity className="w-4 h-4 text-slate-400" />
               <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Task Timeline</h3>
             </div>
             <div className={`p-4 rounded-xl border flex flex-col gap-0 max-h-40 overflow-y-auto ${isDarkMode ? 'bg-black/20 border-white/5' : 'bg-slate-100/50 border-slate-200'}`}>
               {taskQueue.map((t, idx) => (
                  <div key={t.id} className="flex gap-4 min-h-[24px]">
                     <div className="flex flex-col items-center w-2 shrink-0 self-stretch mt-1.5">
                       <div className={`w-2 h-2 rounded-full z-10 shrink-0 ${
                          t.status === 'completed' ? 'bg-emerald-500' :
                          t.status === 'in-progress' ? (isDarkMode ? 'bg-indigo-400 ring-2 ring-indigo-400/50 shadow-[0_0_8px_rgba(129,140,248,0.8)]' : 'bg-indigo-600 ring-2 ring-indigo-600/30 shadow-[0_0_8px_rgba(79,70,229,0.5)]') :
                          'bg-slate-300 dark:bg-slate-700'
                       }`} />
                       {idx < taskQueue.length - 1 && (
                          <div className={`w-[1px] grow my-1 ${
                             t.status === 'completed' ? 'bg-emerald-500/50' :
                             'bg-slate-200 dark:bg-white/10'
                          }`} />
                       )}
                     </div>
                     <div className={`text-[10px] font-mono pb-2 ${
                          t.status === 'completed' ? 'text-emerald-500 opacity-80' :
                          t.status === 'in-progress' ? (isDarkMode ? 'text-indigo-400 font-bold tracking-tight' : 'text-indigo-600 font-bold tracking-tight') :
                          'text-slate-400'
                     }`}>
                        {t.status === 'in-progress' && '■ '}Target #{t.id} [{t.status}]
                     </div>
                  </div>
               ))}
             </div>
          </section>
        )}

        {/* History / Logs Section */}
        <section className="space-y-2 pt-2 pb-4">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-400" />
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">API Call History</h3>
            </div>
            <button 
              onClick={exportLogs}
              className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[9px] font-bold transition-colors ${
                isDarkMode ? 'bg-slate-800 border-white/10 text-slate-300 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title="Export session logs as JSON"
            >
              <Download className="w-3 h-3" />
              Export JSON
            </button>
          </div>
          
          <div className="space-y-3">
            <button
                onClick={() => setShowHistoryDialog(true)}
                className={`w-full py-2 rounded-xl border text-[10px] font-bold uppercase tracking-widest transition-all ${
                    isDarkMode ? 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
            >
                View API History Log ({logs.length})
            </button>
            {showHistoryDialog && (
              <div className="fixed inset-0 z-[150] flex flex-col bg-slate-950/80 backdrop-blur-sm pt-10 pb-10 px-4 items-center">
                 <div className={`w-full max-w-2xl max-h-full flex flex-col rounded-[2rem] border overflow-hidden shadow-2xl ${isDarkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
                    <div className={`p-4 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                        <h2 className="font-bold text-sm tracking-widest uppercase">API Call History</h2>
                        <button onClick={() => setShowHistoryDialog(false)} className="p-2 hover:bg-slate-500/20 rounded-full cursor-pointer">
                           <X className="w-5 h-5 mx-auto" />
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {logs.length === 0 ? (
                          <div className={`text-center py-10 border-2 border-dashed rounded-[2rem] text-xs italic ${isDarkMode ? 'border-white/5 text-slate-600' : 'border-slate-100 text-slate-400'}`}>
                            No history found
                          </div>
                        ) : (
                          logs.map((log) => {
                            const typeLabel = log.type === '2D bounding boxes' ? 'Bounding Boxes' : log.type.split(' ')[0];
                            const itemResult = log.result as DetectedItem[] | null;
                            const errorResult = log.result as { error: string } | null;
                            const errorMessage = errorResult?.error;
                            
                            return (
                              <div 
                                key={log.id} 
                                onClick={() => {
                                    setShowHistoryDialog(false);
                                    onOpenLog(log);
                                }}
                                className={`group flex gap-4 p-3 border rounded-2xl transition-all cursor-pointer ${logCardBg}`}
                              >
                                <div className={`relative w-20 rounded-xl overflow-hidden shrink-0 border self-start ${isDarkMode ? 'bg-slate-950 border-white/5' : 'bg-slate-100 border-slate-200'}`}>
                                  <img src={log.imageSrc} className="w-full h-auto block" alt="Log" />
                                  <LogOverlay log={log} activeTaskId={taskQueue?.find(t => t.status === 'in-progress')?.id} />
                                </div>
                                <div className="flex-1 min-w-0 py-1">
                                  <div className="flex justify-between items-center mb-1">
                                    <span className="text-[9px] font-bold text-slate-400">{log.timestamp.toLocaleTimeString()}</span>
                                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase tracking-tighter ${isDarkMode ? 'bg-white/5 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                                      {typeLabel}
                                    </span>
                                  </div>
                                  <p className={`text-[11px] font-semibold truncate ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>{log.prompt}</p>
                                  {log.result === null ? (
                                    <div className="flex items-center gap-1.5 text-indigo-400 mt-2 text-[10px] font-bold">
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      <span>Detecting...</span>
                                    </div>
                                  ) : errorMessage ? (
                                    <div className="flex items-center justify-between mt-2 gap-2">
                                       <div className="flex items-center gap-1.5 min-w-0">
                                         <span className="text-[10px] font-bold text-red-500 truncate">Failed</span>
                                         <div className="group/info relative shrink-0" title={errorMessage}>
                                           <Info className="w-3 h-3 text-red-400/80 hover:text-red-500 cursor-help" />
                                         </div>
                                       </div>
                                       <button 
                                         onClick={(e) => {
                                           e.stopPropagation();
                                           setShowHistoryDialog(false);
                                           onSend(log.prompt, log.type as DetectType, temperature, enableThinking, modelId);
                                         }}
                                         className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-bold transition-all ${
                                           isDarkMode 
                                             ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' 
                                             : 'bg-red-50 text-red-600 hover:bg-red-100'
                                         }`}
                                       >
                                         <RotateCcw className="w-3 h-3" />
                                         <span>Try Again</span>
                                       </button>
                                    </div>
                                  ) : (
                                    <div className="text-[9px] text-slate-400 font-mono mt-2 truncate">
                                      {Array.isArray(itemResult) ? itemResult.length : 0} items
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                    </div>
                 </div>
              </div>
            )}
          </div>
        </section>

        {/* Activity Heatmap Section */}
        <section className="space-y-3 pt-2 pb-4 border-t border-slate-200/20">
             <div className="flex items-center gap-2 px-1">
               <Activity className="w-4 h-4 text-slate-400" />
               <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Workspace Activity</h3>
             </div>
             <div className={`rounded-xl border overflow-hidden ${isDarkMode ? 'bg-black/20 border-white/5' : 'bg-slate-100/50 border-slate-200'}`}>
                <ActivityHeatmap data={activityData} isDarkMode={isDarkMode} />
             </div>
        </section>

        {/* System Dashboard Section */}
        <section className="space-y-3 border-t pt-4 border-slate-200/20">
          <div 
            className="flex items-center justify-between px-1 cursor-pointer group"
            onClick={() => setDashboardExpanded(!dashboardExpanded)}
          >
             <div className="flex items-center gap-2">
               <Terminal className="w-4 h-4 text-slate-400" />
               <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest group-hover:text-slate-300 transition-colors">System Dashboard</h3>
             </div>
             <div className="flex items-center gap-2">
               <button 
                 onClick={(e) => { e.stopPropagation(); onExportMetrics(); }}
                 className={`flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest p-1 rounded transition-colors ${isDarkMode ? 'text-indigo-400 hover:bg-slate-800' : 'text-indigo-600 hover:bg-slate-200'}`}
                 title="Export Performance Metrics JSON"
               >
                 <Download className="w-3 h-3" />
                 JSON
               </button>
               <div className="flex items-center gap-1" title="Virtual battery level">
                 <span className={`text-[10px] font-bold font-mono ${batteryLevel <= 10 ? 'text-amber-500 animate-pulse' : batteryLevel > 20 ? 'text-green-500' : 'text-red-500'}`}>
                   {batteryLevel <= 10 ? 'LOW BATT' : `${batteryLevel.toFixed(1)}%`}
                 </span>
                 {batteryLevel <= 10 ? (
                   <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />
                 ) : (
                   <Battery className={`w-4 h-4 ${batteryLevel > 20 ? 'text-green-500' : 'text-red-500'}`} />
                 )}
               </div>
               <ChevronDown className={`w-4 h-4 ml-2 text-slate-400 transition-transform ${dashboardExpanded ? '' : '-rotate-90'}`} />
             </div>
          </div>

          <div className={`p-4 rounded-xl border flex flex-col gap-4 ${isDarkMode ? 'bg-black/20 border-white/5' : 'bg-slate-100/50 border-slate-200'}`}>
            <div className="flex gap-2">
              <div className="h-24 w-1/2 flex flex-col">
                <span className={`text-[9px] uppercase tracking-widest font-bold mb-1 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>FPS</span>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fpsHistory} margin={{ top: 5, right: 0, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'} />
                    <XAxis dataKey="time" hide />
                    <YAxis tick={{fontSize: 9, fill: isDarkMode ? '#94a3b8' : '#64748b' }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '8px', fontSize: '10px', backgroundColor: isDarkMode ? '#1e293b' : '#fff', border: 'none', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
                      itemStyle={{ color: '#4f46e5' }}
                    />
                    <Line type="monotone" dataKey="fps" stroke="#4f46e5" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              
              <div className="h-24 w-1/2 flex flex-col relative">
                <div className="flex justify-between items-center mb-1">
                    <span className={`text-[9px] uppercase tracking-widest font-bold ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>Battery</span>
                    <span className="text-[9px] font-mono text-emerald-500">
                        Rem: {(batteryLevel / 0.3).toFixed(0)}s
                    </span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart margin={{ top: 5, right: 0, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'} />
                    <XAxis dataKey="time" hide allowDuplicatedCategory={false} />
                    <YAxis domain={[0, 100]} tick={{fontSize: 9, fill: isDarkMode ? '#94a3b8' : '#64748b' }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '8px', fontSize: '10px', backgroundColor: isDarkMode ? '#1e293b' : '#fff', border: 'none', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
                      itemStyle={{ color: '#10b981' }}
                    />
                    <Line data={batteryHistory} type="monotone" dataKey="battery" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
                    
                    {(() => {
                        if (batteryHistory.length === 0) return null;
                        const lastPt = batteryHistory[batteryHistory.length - 1];
                        const activeTasks = taskQueue.filter(t => t.status !== 'completed').length;
                        if (activeTasks === 0) return null;
                        // each task takes ~4 sec. 4 sec * 0.3% drain per sec = 1.2% drain per task
                        const predictedDrop = activeTasks * 1.5;
                        const predData = [
                            { time: lastPt.time, predicted: lastPt.battery },
                            { time: 'End of Queue', predicted: Math.max(0, lastPt.battery - predictedDrop) }
                        ];
                        return <Line data={predData} type="monotone" dataKey="predicted" stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 3" dot={false} isAnimationActive={false} />;
                    })()}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            
            {dashboardExpanded && (
                <>
                {/* Motor Temperature Widget */}
                <div className={`flex rounded-lg p-2 gap-3 items-center border ${motorTemp > 75 ? 'bg-red-500/10 border-red-500/20' : motorTemp > 50 ? 'bg-amber-500/10 border-amber-500/20' : 'bg-emerald-500/10 border-emerald-500/20'}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${motorTemp > 75 ? 'bg-red-500/20' : motorTemp > 50 ? 'bg-amber-500/20' : 'bg-emerald-500/20'}`}>
                     <Thermometer className={`w-4 h-4 ${motorTemp > 75 ? 'text-red-500' : motorTemp > 50 ? 'text-amber-500' : 'text-emerald-500'}`} />
                  </div>
                  <div className="flex flex-col flex-1">
                     <span className={`text-[9px] font-bold uppercase tracking-widest ${motorTemp > 75 ? 'text-red-500/70' : motorTemp > 50 ? 'text-amber-500/70' : 'text-emerald-500/70'}`}>Motor Heat</span>
                     <div className="w-full bg-slate-900/50 rounded-full h-1.5 mt-1 overflow-hidden">
                        <div 
                           className={`h-full transition-all duration-300 ${motorTemp > 75 ? 'bg-red-500' : motorTemp > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                           style={{ width: `${motorTemp}%` }}
                        />
                     </div>
                  </div>
                  <span className={`text-[12px] font-mono font-bold ${motorTemp > 75 ? 'text-red-500' : motorTemp > 50 ? 'text-amber-500' : 'text-emerald-500'}`}>{motorTemp}°C</span>
                </div>

                <div className={`p-3 rounded-lg border ${isDarkMode ? 'bg-slate-950/50 border-white/5' : 'bg-white border-slate-200'}`}>
                   <div className="flex justify-between items-center mb-2">
                       <span className={`text-[9px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Robot Health</span>
                       <span className={`text-[10px] font-mono font-bold ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>{Math.round((totalDistance * 0.5 + itemsPicked * 5) % 100)}% Wear</span>
                   </div>
                   <div className="w-full bg-slate-900/10 dark:bg-slate-900/50 rounded-full h-1.5 overflow-hidden mb-2">
                       <div 
                           className="h-full bg-indigo-500 transition-all duration-[2000ms] ease-out relative"
                           style={{ width: `${(totalDistance * 0.5 + itemsPicked * 5) % 100}%` }}
                       >
                           <div className="absolute inset-0 bg-gradient-to-r from-transparent to-white/30" />
                       </div>
                   </div>
                   <div className="flex justify-between text-[8px] uppercase tracking-widest font-mono text-slate-400">
                       <span title="Total Distance Traveled">Dist: {totalDistance.toFixed(1)}m</span>
                       <span title="Total Items Picked">Items: {itemsPicked}</span>
                   </div>
                </div>

                <div className={`h-24 rounded font-mono text-[9px] overflow-y-auto p-2 border ${isDarkMode ? 'bg-slate-950 border-white/5' : 'bg-white border-slate-200 shadow-inner'}`}>
                   {systemEvents.length === 0 ? (
                      <div className="text-slate-500 italic">No events yet...</div>
                   ) : (
                     <div className="space-y-1">
                       {systemEvents.map((ev, i) => (
                          <div key={i} className={isDarkMode ? 'text-indigo-300' : 'text-indigo-700'}>
                            <span className="opacity-50 mr-2">{ev.timestamp.toLocaleTimeString()}</span>
                            {ev.message}
                          </div>
                       ))}
                       <div ref={endOfMessagesRef} />
                     </div>
                   )}
                </div>
                </>
            )}
          </div>
        </section>

      </div>
    </div>
  );
}