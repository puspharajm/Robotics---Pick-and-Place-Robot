/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GoogleGenAI } from "@google/genai";
import { AlertCircle, Crosshair, HelpCircle, Loader2, X } from 'lucide-react';
import loadMujoco from 'mujoco_wasm';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { v4 as uuidv4 } from 'uuid';
import { MujocoSim } from './MujocoSim';
import { RobotSelector } from './components/RobotSelector';
import { Toolbar } from './components/Toolbar';
import { UnifiedSidebar } from './components/UnifiedSidebar';
import { VisionOverlay } from './components/VisionOverlay';
import { DetectedItem, DetectType, LogEntry, MujocoModule, SystemEvent } from './types';

/**
 * Default prompt parts for different detection types.
 */
export const defaultPromptParts = {
  '2D bounding boxes': [
    'Detect',
    'items',
    ', with no more than 25 items. DO NOT detect items that only match the description partially. Output a json list where each entry contains the 2D bounding box in "box_2d" and a text label in "label".',
  ],
  'Points': [
    'Identify ',
    'items',
    ' in the scene and mark them with points. DO NOT mark items that only match the description partially. Follow the JSON format: [{"point": [y, x], "label": "label"}, ...]. The points are in [y, x] format normalized to 0-1000.',
  ],
};

interface LogOverlayProps {
  log: LogEntry;
  activeTaskId?: number | null;
}

/**
 * LogOverlay
 * Draws Gemini detection results (boxes/points) over an image.
 * Uses a normalized 1000x1000 coordinate system.
 */
export function LogOverlay({ log, activeTaskId }: LogOverlayProps) {
  if (!log.result || !Array.isArray(log.result)) return null;
  
  const results = log.result as DetectedItem[];
  const shapes = results.map((item, idx) => {
    const isActive = activeTaskId !== undefined && activeTaskId === item.markerId;

    if (item.box_2d) {
      const [ymin, xmin, ymax, xmax] = item.box_2d;
      return (
        <rect 
          key={idx} x={xmin} y={ymin} width={xmax - xmin} height={ymax - ymin} 
          fill={isActive ? "rgba(16, 185, 129, 0.4)" : "rgba(79, 70, 229, 0.15)"} 
          stroke={isActive ? "#10b981" : "#4f46e5"} 
          strokeWidth={isActive ? "4" : "2"}
          className={isActive ? "animate-pulse" : ""}
          vectorEffect="non-scaling-stroke"
        />
      );
    } else if (item.point) {
      const [y, x] = item.point;
      // Using vector-effect="non-scaling-stroke" ensures the circle border is visible even in small miniatures.
      // cx/cy are normalized 0-1000.
      return <circle key={idx} cx={x} cy={y} r={isActive ? "15" : "10"} fill={isActive ? "#10b981" : "#4f46e5"} stroke="white" strokeWidth={isActive ? "4" : "2"} className={isActive ? "animate-pulse" : ""} vectorEffect="non-scaling-stroke" />;
    }
    return null;
  });

  return (
    <svg 
      viewBox="0 0 1000 1000" 
      preserveAspectRatio="none" 
      className="absolute inset-0 pointer-events-none w-full h-full z-10"
    >
      {shapes}
    </svg>
  );
}

/**
 * Main Application Component
 */
export type TaskStatus = 'queued' | 'in-progress' | 'completed';
export interface TaskItem {
    id: number;
    status: TaskStatus;
}
export function App() {
  const containerRef = useRef<HTMLDivElement>(null); 
  const simRef = useRef<MujocoSim | null>(null);      
  const isMounted = useRef(true);                     
  const mujocoModuleRef = useRef<MujocoModule | null>(null);          

  const [isLoading, setIsLoading] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState("Initializing Spatial Engine...");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mujocoReady, setMujocoReady] = useState(false); 
  
  const [isPaused, setIsPaused] = useState(false);
  // Initialize sidebar based on screen width (hidden on mobile by default)
  const [showSidebar, setShowSidebar] = useState(() => window.innerWidth >= 660); 
  const [isDarkMode, setIsDarkMode] = useState(() => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [isHighContrast, setIsHighContrast] = useState(false);

  const toggleDarkMode = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    if (next) {
        setIsHighContrast(false);
        simRef.current?.renderSys.setHighContrast(false);
    }
    simRef.current?.renderSys.setDarkMode(next);
  };

  const toggleHighContrast = () => {
    const next = !isHighContrast;
    setIsHighContrast(next);
    simRef.current?.renderSys.setHighContrast(next);
    if (next) {
        setIsDarkMode(false);
        simRef.current?.renderSys.setDarkMode(false);
    }
  };
  
  const [erLoading, setErLoading] = useState(false);
  const [logs, setLogs] = useState<Array<LogEntry>>(() => {
    const saved = localStorage.getItem('spatial_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.map((e: any) => ({ ...e, timestamp: new Date(e.timestamp) }));
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [flash, setFlash] = useState(false); 
  const detectedTargets = useRef<Array<{pos: THREE.Vector3, markerId: number}>>([]); 
  const [detectedCount, setDetectedCount] = useState(0); 
  
  const [isPickingUp, setIsPickingUp] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [fpsHistory, setFpsHistory] = useState<{ time: string, fps: number }[]>([]);
  const [batteryHistory, setBatteryHistory] = useState<{ time: string, battery: number }[]>([]);
  const [systemEvents, setSystemEvents] = useState<SystemEvent[]>(() => {
    const saved = localStorage.getItem('spatial_sys_events');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.map((e: any) => ({ ...e, timestamp: new Date(e.timestamp) }));
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [canUndo, setCanUndo] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showCalibrate, setShowCalibrate] = useState(false);
  const [tcpOffsetData, setTcpOffsetData] = useState({ x: 0, y: 0, z: -0.02 });
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState(100);
  const [showReach, setShowReach] = useState(false);
  const [showCollision, setShowCollision] = useState(false);
  const [showProximity, setShowProximity] = useState(false);
  const [showHighResVision, setShowHighResVision] = useState(false);
  const [showVisionOverlay, setShowVisionOverlay] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [followMode, setFollowMode] = useState(false);
  const [opMode, setOpMode] = useState<'standby' | 'manual' | 'auto'>('standby');
  const [targetColor, setTargetColor] = useState('red');
  const [motorTemp, setMotorTemp] = useState(25);
  const [itemsPicked, setItemsPicked] = useState(0);
  const [totalDistance, setTotalDistance] = useState(0);
  const [lowBatteryWarning, setLowBatteryWarning] = useState(false);
  const [inNoGoZoneWarning, setInNoGoZoneWarning] = useState(false);
  const batteryAlertTriggeredRef = useRef(false);
  const lastWarningRef = useRef(false);
  const tempRef = useRef(25);
  const [powerSave, setPowerSave] = useState(false);
  const [powerSaveTriggered, setPowerSaveTriggered] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchTargets, setBatchTargets] = useState<{x: number, y: number}[]>([]);
  const [taskQueue, setTaskQueue] = useState<TaskItem[]>([]);
  const recognitionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sirenOscRef = useRef<OscillatorNode | null>(null);
  const sirenGainRef = useRef<GainNode | null>(null);
  const sirenIntervalRef = useRef<number | null>(null);

  const playBeep = (freq: number, type: OscillatorType, duration: number, vol = 0.05) => {
      if (!audioEnabled) return;
      if (!audioCtxRef.current) {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) audioCtxRef.current = new AudioContextClass();
      }
      if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
          const osc = audioCtxRef.current.createOscillator();
          const gain = audioCtxRef.current.createGain();
          osc.type = type;
          osc.frequency.value = freq;
          osc.connect(gain);
          gain.connect(audioCtxRef.current.destination);
          osc.start();
          gain.gain.setValueAtTime(vol, audioCtxRef.current.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.00001, audioCtxRef.current.currentTime + duration);
          osc.stop(audioCtxRef.current.currentTime + duration);
      }
  };

  useEffect(() => {
    localStorage.setItem('spatial_logs', JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    localStorage.setItem('spatial_sys_events', JSON.stringify(systemEvents));
  }, [systemEvents]);

  const [gizmoStats, setGizmoStats] = useState<{pos: string, rot: string} | null>(null);

  // Deriving activeLog directly from the latest logs state ensures UI reactivity
  const activeLog = expandedLogId ? logs.find(l => l.id === expandedLogId) : null;

  useEffect(() => {
    isMounted.current = true;
    loadMujoco({
      locateFile: (path: string) => path.endsWith('.wasm') ? "https://unpkg.com/mujoco-js@0.0.7/dist/mujoco_wasm.wasm" : path,
      printErr: (text: string) => { 
        if (text.includes("Aborted") && isMounted.current) {
            setLoadError(prev => prev ? prev : "Simulation crashed. Reload page."); 
        }
      }
    }).then((inst: unknown) => { 
      if (isMounted.current) { 
        mujocoModuleRef.current = inst as MujocoModule; 
        setMujocoReady(true); 
      } 
    }).catch((err: Error) => { 
      if (isMounted.current) { 
        setLoadError(err.message || "Failed to init spatial simulation"); 
        setIsLoading(false); 
      } 
    });
    return () => { isMounted.current = false; simRef.current?.dispose(); };
  }, []);

  useEffect(() => {
      if (!mujocoReady || !containerRef.current || !mujocoModuleRef.current) return;
      setIsLoading(true); 
      setLoadError(null); 
      setIsPaused(false);
      
      simRef.current?.dispose();
      
      try {
          simRef.current = new MujocoSim(containerRef.current, mujocoModuleRef.current);
          simRef.current.renderSys.setDarkMode(isDarkMode);
          
          simRef.current.onSystemEvent = (msg) => {
              if (isMounted.current) setSystemEvents(prev => [...prev.slice(-49), {timestamp: new Date(), message: msg}]);
          };
          
          simRef.current.init("franka_panda_stack", "scene.xml", (msg) => {
             if (isMounted.current) setLoadingStatus(msg);
          })
             .then(() => {
                 if (isMounted.current) {
                     simRef.current?.setIkEnabled(false);
                     if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Simulation initialized");
                     setIsLoading(false);
                 }
             })
             .catch(err => { 
                 if (isMounted.current) { 
                     setLoadError(err.message); 
                     setIsLoading(false); 
                 } 
             });
             
      } catch (err: unknown) { 
          if (isMounted.current) { setLoadError((err as Error).message); setIsLoading(false); } 
      }
  }, [mujocoReady]);

  // Effect to move camera when sidebar toggles
  useEffect(() => {
    if (isLoading || !simRef.current || erLoading) return;
    
    // Standard view when sidebar is closed
    const standardPos = new THREE.Vector3(2.2, -1.2, 2.2);
    const standardTarget = new THREE.Vector3(0, 0, 0);
    
    // Offset view to shift robot left when sidebar is open
    const offsetPos = new THREE.Vector3(2.35, -0.7, 2.2);
    const offsetTarget = new THREE.Vector3(0.15, 0.4, 0.05);
    
    // Only offset camera on desktop/tablet (width >= 660px). On mobile, keep centered.
    if (showSidebar && window.innerWidth >= 660) {
      simRef.current.renderSys.moveCameraTo(offsetPos, offsetTarget, 1000);
    } else {
      simRef.current.renderSys.moveCameraTo(standardPos, standardTarget, 1000);
    }
  }, [showSidebar, isLoading, erLoading]);

  useEffect(() => {
	const interval = setInterval(() => {
		if (!simRef.current) return;
		
		// Update warning
		const currentWarning = simRef.current.renderSys.inNoGoZone;
		if (currentWarning !== lastWarningRef.current) {
			lastWarningRef.current = currentWarning;
			setInNoGoZoneWarning(currentWarning);
		}
		
		// Update Motor Temperature
		let newTemp = tempRef.current;
        // Compute speed from qvel if possible, or just use playbackSpeed if picking up
        const isMoving = isPickingUp || taskQueue.length > 0 || batchTargets.length > 0 || followMode;
        
        if (isMoving) {
            newTemp += 0.5 * playbackSpeed;
        } else {
            newTemp -= 0.2;
        }
        
        if (newTemp > 95) newTemp = 95;
        if (newTemp < 25) newTemp = 25;
        
        if (Math.abs(newTemp - tempRef.current) > 1) {
            tempRef.current = newTemp;
            setMotorTemp(Math.round(newTemp));
        } else {
            tempRef.current = newTemp;
        }
	}, 100);
	return () => clearInterval(interval);
  }, [isPickingUp, playbackSpeed, taskQueue.length, batchTargets.length, followMode]);

  useEffect(() => {
      if (isLoading) return;
      let animId: number;
      let lastTime = performance.now();
      let frames = 0;
      const uiLoop = () => {
          frames++;
          const now = performance.now();
          if (now - lastTime >= 1000) {
              setFpsHistory(prev => {
                  const val = [...prev, { time: new Date().toLocaleTimeString(), fps: frames }];
                  return val.length > 50 ? val.slice(val.length - 50) : val;
              });
              let currentBattery = 100;
              setBatteryLevel(prev => {
                  const drainingRate = simRef.current?.sequenceAnimator.active ? 0.3 : 0.05;
                  currentBattery = Math.max(0, prev - drainingRate);
                  return currentBattery;
              });
              
              if (currentBattery < 10) {
                  setLowBatteryWarning(true);
                  if (!batteryAlertTriggeredRef.current) {
                      batteryAlertTriggeredRef.current = true;
                      playBeep(440, 'sine', 0.5);
                  }
              } else {
                  setLowBatteryWarning(false);
                  batteryAlertTriggeredRef.current = false;
              }

              if (currentBattery < 20) {
                  setPowerSaveTriggered(true);
              } else {
                  setPowerSaveTriggered(false);
              }
              
              setBatteryHistory(prev => {
                  const val = [...prev, { time: new Date().toLocaleTimeString(), battery: currentBattery }];
                  return val.length > 50 ? val.slice(val.length - 50) : val;
              });
              if (simRef.current && simRef.current.mjData) {
                  const qpos = Array.from(simRef.current.mjData.qpos);
                  localStorage.setItem('spatial_sim_qpos', JSON.stringify(qpos));
              }
              frames = 0;
              lastTime = now;
          }
          if (simRef.current) {
              const s = simRef.current.getGizmoStats();
              setGizmoStats(s ? { 
                  pos: `X: ${s.pos.x.toFixed(2)}, Y: ${s.pos.y.toFixed(2)}, Z: ${s.pos.z.toFixed(2)}`, 
                  rot: `X: ${s.rot.x.toFixed(2)}, Y: ${s.rot.y.toFixed(2)}, Z: ${s.rot.z.toFixed(2)}` 
              } : null);
              setCanUndo(simRef.current.undoHistory.length > 0);
              
              const dist = simRef.current.renderSys.totalTcpDistance;
              if (dist > 0) {
                  setTotalDistance(dist);
              }
          }
          animId = requestAnimationFrame(uiLoop);
      };
      uiLoop();
      return () => cancelAnimationFrame(animId);
  }, [isLoading]);

  useEffect(() => {
    if (simRef.current) {
        simRef.current.renderSys.setHighResVision(showHighResVision);
    }
  }, [showHighResVision]);

  useEffect(() => {
    if (simRef.current) {
        simRef.current.renderSys.followModeEnabled = followMode;
    }
  }, [followMode]);

  useEffect(() => {
    // Setup continuous siren oscillator
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass && audioEnabled && !sirenOscRef.current) {
        const actx = audioCtxRef.current || new AudioContextClass();
        audioCtxRef.current = actx;
        
        const osc = actx.createOscillator();
        const gain = actx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, actx.currentTime);
        gain.gain.setValueAtTime(0, actx.currentTime); // initially muted
        
        osc.connect(gain);
        gain.connect(actx.destination);
        osc.start();
        
        sirenOscRef.current = osc;
        sirenGainRef.current = gain;
        
        sirenIntervalRef.current = window.setInterval(() => {
            if (simRef.current?.renderSys.inNoGoZone && sirenGainRef.current && audioCtxRef.current) {
                const now = audioCtxRef.current.currentTime;
                // Modulation for siren effect
                sirenOscRef.current?.frequency.setValueAtTime(300 + Math.sin(now * 10) * 100, now);
                sirenGainRef.current.gain.setTargetAtTime(0.1, now, 0.1);
            } else if (sirenGainRef.current && audioCtxRef.current) {
                sirenGainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.1);
            }
        }, 50);
    }
    
    return () => {
        if (!audioEnabled && sirenOscRef.current) {
            try { sirenOscRef.current.stop(); } catch(e){}
            sirenOscRef.current.disconnect();
            sirenGainRef.current?.disconnect();
            sirenOscRef.current = null;
            sirenGainRef.current = null;
            if (sirenIntervalRef.current) window.clearInterval(sirenIntervalRef.current);
        }
    };
  }, [audioEnabled]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        // Prevent triggering when typing in inputs
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        
        if (e.key === '?') {
            setShowInstructions(true);
            return;
        }

        switch (e.key.toLowerCase()) {
            case 'r':
                handleReset();
                break;
            case 'p':
                setIsPaused(simRef.current?.togglePause() ?? false);
                break;
            case 's':
                handleSnapshot();
                break;
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
        if (simRef.current && !isLoading && !erLoading) {
            const markerPos = simRef.current.renderSys.checkMarkerClick(e.clientX, e.clientY);
            if (markerPos) {
                simRef.current.moveIkTargetTo(markerPos, 2000);
                simRef.current.setIkEnabled(true);
            }
        }
    };
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [isLoading, erLoading]);

  const handleErSend = async (prompt: string, type: DetectType, temperature: number, enableThinking: boolean, modelId: string) => {
      if (!simRef.current || erLoading) return;
      setErLoading(true);
      
      // We no longer clear detectedTargets here to support Queue Sequence mode!
      // The queue simply accumulates across multiple analyses.
      // simRef.current.renderSys.clearErMarkers();
      // detectedTargets.current = []; 
      // setDetectedCount(0);
      
      setIsPickingUp(false);
      setPlaybackSpeed(1);

      const savedState = simRef.current.renderSys.getCameraState();
      const topPos = new THREE.Vector3(0, -0.01, 2.0); 
      const target = new THREE.Vector3(0, 0, 0);
      await simRef.current.renderSys.moveCameraTo(topPos, target, 1500);
      await new Promise(r => setTimeout(r, 100)); 

      setFlash(true);
      setTimeout(() => setFlash(false), 100);
      
      // Dynamic Resizing: Limit max dimension to 640px while preserving aspect ratio.
      const canvas = simRef.current.renderSys.renderer.domElement;
      const width = canvas.width;
      const height = canvas.height;
      const scaleFactor = Math.min(640 / width, 640 / height);
      const snapshotWidth = Math.floor(width * scaleFactor);
      const snapshotHeight = Math.floor(height * scaleFactor);
      
      // Serialization: Convert to PNG.
      const imageBase64 = simRef.current.renderSys.getCanvasSnapshot(snapshotWidth, snapshotHeight, 'image/png');
      // Payload Preparation: Strip data URI prefix.
      const base64Data = imageBase64.replace('data:image/png;base64,', '');

      const parts = defaultPromptParts[type];
      const subject = prompt.trim() || parts[1];
      const textPrompt = `${parts[0]} ${subject}${parts[2]}`;
      
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const config: any = {
          temperature,
          responseMimeType: "application/json",
      };

      if (!enableThinking) {
          config.thinkingConfig = { thinkingBudget: 0 };
      }

      const requestLogData = {
          model: modelId,
          contents: {
              parts: [
                  { inlineData: { data: "<IMAGE>", mimeType: "image/png" } },
                  { text: textPrompt }
              ]
          },
          config: config
      };

      const logId = uuidv4();
      const newLog: LogEntry = {
          id: logId,
          timestamp: new Date(),
          imageSrc: imageBase64,
          prompt,
          fullPrompt: textPrompt,
          type,
          result: null, 
          requestData: requestLogData
      };
      setLogs(prev => [newLog, ...prev]);

      await simRef.current.renderSys.moveCameraTo(savedState.position, savedState.target, 1500);

      try {
          const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
          const response = await ai.models.generateContent({
              model: modelId,
              contents: {
                  parts: [
                      { inlineData: { mimeType: 'image/png', data: base64Data } },
                      { text: textPrompt }
                  ]
              },
              // tslint:disable-next-line:no-any
              config: config
          });

          const text = response.text;
          if (!text) throw new Error("No response text returned.");

          let jsonText = text.replace(/```json|```/g, '').trim();
          const firstBracket = jsonText.indexOf('[');
          const lastBracket = jsonText.lastIndexOf(']');
          if (firstBracket !== -1 && lastBracket !== -1) {
              jsonText = jsonText.substring(firstBracket, lastBracket + 1);
          }

          let result;
          try { result = JSON.parse(jsonText); } catch (e) { result = []; }

          // Remove absolute duplicates
          if (Array.isArray(result)) {
              const seen = new Set();
              result = result.filter((item: unknown) => {
                  const serialized = JSON.stringify(item);
                  if (seen.has(serialized)) return false;
                  seen.add(serialized);
                  return true;
              });
          }

          setLogs(prev => prev.map(l => l.id === logId ? { ...l, result } : l));

          if (Array.isArray(result)) {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              result.forEach((item: any) => {
                  let center2d: {x: number, y: number} | null = null;
                  if (item.box_2d) {
                      const [ymin, xmin, ymax, xmax] = item.box_2d; 
                      center2d = { x: (xmin + xmax) / 2, y: (ymin + ymax) / 2 };
                  } else if (item.point) {
                      const [y, x] = item.point;
                      center2d = { x, y };
                  }

                  if (center2d) {
                      const projection = simRef.current?.renderSys.project2DTo3D(center2d.x, center2d.y, topPos, target);
                      if (projection) {
                          const markerId = Date.now() + Math.random();
                          simRef.current?.renderSys.addErMarker(projection.point, item.label, markerId);
                          detectedTargets.current.push({ pos: projection.point, markerId });
                      }
                  }
              });
              setDetectedCount(detectedTargets.current.length);
          }
      } catch (error: unknown) {
          console.error("Gemini API Error", error);
          const errorMsg = (error as Error).message || "Unknown error";
          setLogs(prev => prev.map(l => l.id === logId && l.result === null ? { ...l, result: { error: errorMsg } } : l));
      } finally {
          setErLoading(false);
      }
  };

  useEffect(() => {
    if (powerSave && simRef.current) {
        setPlaybackSpeed(0.5);
        simRef.current.setSpeedMultiplier(0.5);
        if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Power Save enabled: Speed reduced to 50%");
    } else if (!powerSave && simRef.current) {
        setPlaybackSpeed(1);
        simRef.current.setSpeedMultiplier(1.0);
        if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Power Save disabled: Normal speed restored");
    }
  }, [powerSave]);

  const handlePickup = () => {
    if (simRef.current) {
        if (opMode === 'standby') {
            if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Action blocked: System is in Standby mode.");
            return;
        }
        // If already picking up, this button acts as a speed toggle
        if (isPickingUp) {
            if (powerSave) {
                if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Action blocked: Power Save restricts speed adjustments.");
                return;
            }
            let nextSpeed = 1;
            if (playbackSpeed === 1) nextSpeed = 2;
            else if (playbackSpeed === 2) nextSpeed = 5;
            else if (playbackSpeed === 5) nextSpeed = 10;
            else if (playbackSpeed === 10) nextSpeed = 20;
            else if (playbackSpeed === 20) nextSpeed = 2; // Cycle back to 2x for continuous fast forward feeling
            
            setPlaybackSpeed(nextSpeed);
            simRef.current.setSpeedMultiplier(nextSpeed);
            return;
        }

        // Otherwise start the pickup sequence
        if (batchMode && batchTargets.length > 0) {
            setIsPickingUp(true);
            setPlaybackSpeed(1);
            playBeep(440, 'sine', 0.2);
            if (simRef.current.onSystemEvent) simRef.current.onSystemEvent(`Batch schedule started for ${batchTargets.length} targets`);
            
            // Set targets on sequence animator
            const optimized = [...batchTargets]; 
            // Greedy sorting could go here
            simRef.current.sequenceAnimator.start(
                simRef.current.ikSys.target,
                simRef.current.mjData,
                simRef.current.ikSys,
                { positions: optimized.map(t => new THREE.Vector3(t.x, t.y, 0.05)), markerIds: optimized.map((_, i) => i) },
                (id, pos) => {},
                () => {
                    setIsPickingUp(false);
                    setPlaybackSpeed(1);
                    if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Batch schedule complete.");
                },
                (msg) => { if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent(msg); }
            );

            setBatchTargets([]); // clear after running
            return;
        }

        if (detectedTargets.current.length > 0) {
            setIsPickingUp(true);
            setPlaybackSpeed(1);
            playBeep(440, 'sine', 0.2); // Start beep
            if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Pick sequence started");
            
            // OPTIMIZATION: Sort by shortest path via greedy algorithm
            let currentPos = simRef.current.ikSys.target.position.clone();
            const unvisited = [...detectedTargets.current];
            const optimizedTargets = [];
            while(unvisited.length > 0) {
                let bestIdx = 0;
                let minDist = Infinity;
                for(let i=0; i<unvisited.length; i++) {
                    const dist = currentPos.distanceTo(unvisited[i].pos);
                    if (dist < minDist) {
                        minDist = dist;
                        bestIdx = i;
                    }
                }
                const best = unvisited.splice(bestIdx, 1)[0];
                optimizedTargets.push(best);
                currentPos = best.pos.clone();
            }
            detectedTargets.current = optimizedTargets;

            const positions = detectedTargets.current.map(t => t.pos);
            const markerIds = detectedTargets.current.map(t => t.markerId);
            
            setTaskQueue(markerIds.map(id => ({id, status: 'queued'})));

            simRef.current.pickupItems(positions, markerIds, () => {
                // On Finished
                setIsPickingUp(false);
                setPlaybackSpeed(1);
                setDetectedCount(0); // Deactivates the button
                detectedTargets.current = [];
                setTaskQueue([]);
                simRef.current?.setSpeedMultiplier(1);
                playBeep(880, 'square', 0.3); // Finish beep
            }, (completedId) => {
                setTaskQueue(prev => prev.map(t => t.id === completedId ? {...t, status: 'completed'} : t));
                setItemsPicked(prev => prev + 1);
            }, (startedId) => {
                setTaskQueue(prev => prev.map(t => t.id === startedId ? {...t, status: 'in-progress'} : t));
            });
        }
    }
  };

  const handleUndo = () => {
      if (simRef.current?.undoLastPick()) {
          playBeep(330, 'sawtooth', 0.2); // Undo beep
          setCanUndo(simRef.current.undoHistory.length > 0);
          setDetectedCount(0);
          detectedTargets.current = [];
          setIsPickingUp(false);
          setPlaybackSpeed(1);
      }
  };

  const handleReset = () => {
    playBeep(220, 'triangle', 0.3); // Reset beep
    simRef.current?.reset();
    setLogs([]);
    setSystemEvents([]);
    setDetectedCount(0);
    setIsPickingUp(false);
    setPlaybackSpeed(1);
    detectedTargets.current = [];
  };

  const handleMouseDownGesture = (e: React.MouseEvent) => {
      if (e.button === 2) { // Right click
          const startX = e.clientX;
          const startY = e.clientY;
          let maxDist = 0;

          const handleMouseMove = (mv: MouseEvent) => {
              const dx = mv.clientX - startX;
              const dy = mv.clientY - startY;
              const dist = Math.sqrt(dx*dx + dy*dy);
              if (dist > maxDist) maxDist = dist;
          };

          const handleMouseUp = (mu: MouseEvent) => {
              window.removeEventListener('mousemove', handleMouseMove);
              window.removeEventListener('mouseup', handleMouseUp);
              
              const dx = mu.clientX - startX;
              const dy = mu.clientY - startY;
              const finalDist = Math.sqrt(dx*dx + dy*dy);
              
              if (maxDist > 100 && finalDist < 50) {
                  handleReset();
              }
          };

          window.addEventListener('mousemove', handleMouseMove);
          window.addEventListener('mouseup', handleMouseUp);
      }
  };

  const handleSnapshot = () => {
    if (!simRef.current) return;
    playBeep(1200, 'sine', 0.1); // Camera shutter-like beep
    const dataUrl = simRef.current.renderSys.takeSnapshot();
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `snapshot-${new Date().toISOString()}.png`;
    link.click();
    if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Snapshot saved");
  };

  const handleExportCSV = () => {
      if (!simRef.current || !simRef.current.mjData) return;
      const data = simRef.current.mjData;
      let csv = "ID,X,Y,Z\n";
      const numBodies = data.nbody;
      for (let i = 0; i < numBodies; i++) {
          const x = data.xpos[i * 3].toFixed(5);
          const y = data.xpos[i * 3 + 1].toFixed(5);
          const z = data.xpos[i * 3 + 2].toFixed(5);
          csv += `${i},${x},${y},${z}\n`;
      }
      const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
      const dl = document.createElement('a');
      dl.setAttribute("href", dataStr);
      dl.setAttribute("download", `scene-layout-${Date.now()}.csv`);
      dl.click();
      if (simRef.current.onSystemEvent) simRef.current.onSystemEvent("Exported scene layout to CSV");
  };

  const handleExportMetrics = () => {
      const data = {
          fpsHistory,
          batteryHistory,
          systemEvents
      };
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
      const dl = document.createElement('a');
      dl.setAttribute("href", dataStr);
      dl.setAttribute("download", `performance-metrics-${Date.now()}.json`);
      dl.click();
      if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Exported performance metrics to JSON");
  };

  useEffect(() => {
      if (speechEnabled) {
          const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
          if (SpeechRecognition) {
              const recognition = new SpeechRecognition();
              recognition.continuous = true;
              recognition.interimResults = false;
              
              recognition.onresult = (event: any) => {
                  const last = event.results.length - 1;
                  const command = event.results[last][0].transcript.trim().toLowerCase();
                  if (command.includes('reset')) handleReset();
                  else if (command.includes('pause') || command.includes('resume')) setIsPaused(simRef.current?.togglePause() ?? false);
                  else if (command.includes('snapshot')) handleSnapshot();
              };
              
              try {
                  recognition.start();
                  recognitionRef.current = recognition;
                  if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Voice commands enabled");
              } catch(e) {}
          } else {
              setSpeechEnabled(false);
              if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Voice commands not supported by browser");
          }
      } else {
          if (recognitionRef.current) {
              try { recognitionRef.current.stop(); } catch(e) {}
              recognitionRef.current = null;
              if (simRef.current?.onSystemEvent) simRef.current.onSystemEvent("Voice commands disabled");
          }
      }
      
      return () => {
          if (recognitionRef.current) {
              try { recognitionRef.current.stop(); } catch(e) {}
          }
      };
  }, [speechEnabled]);

  const handleSceneClick = (e: React.MouseEvent) => {
      // Only do this in batch mode
      if (!batchMode || !simRef.current) return;
      
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      
      // Calculate intersection on 3D floor
      const ndc = new THREE.Vector2(x, y);
      const hit = simRef.current.renderSys.getIntersection(ndc);
      
      if (hit) {
          // Just add picking point
          setBatchTargets(prev => [...prev, {x: hit.point.x, y: hit.point.y}]);
          simRef.current.renderSys.addMarker(hit.point, 0x00aaff, true); // Visual marker
      }
  };

  return (
    <div 
        onMouseDown={handleMouseDownGesture} 
        onContextMenu={e => e.preventDefault()} 
        className={`w-full h-full relative overflow-hidden font-sans ${powerSave ? '' : 'transition-colors duration-500'} ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'}`}
    >
      {/* Power Save classes to canvas or UI if active */}
      <div className={`absolute inset-0 ${powerSave ? 'transition-none pointer-events-auto' : ''}`} />

      {/* 3D Container */}
      <div ref={containerRef} onClick={handleSceneClick} className="w-full h-full absolute inset-0 bg-slate-200" />
      
      {/* Robot Info Overlay */}
      {!loadError && <RobotSelector 
          gizmoStats={gizmoStats} 
          isDarkMode={isDarkMode} 
          opMode={opMode} 
          onUpdateGripperCam={(ctx) => simRef.current?.renderSys.updateGripperCanvas(ctx)} 
          onExpandCamera={() => setShowVisionOverlay(true)}
      />}

      {showVisionOverlay && (
          <VisionOverlay 
              onClose={() => setShowVisionOverlay(false)} 
              onUpdateGripperCam={(ctx) => simRef.current?.renderSys.updateGripperCanvas(ctx)} 
          />
      )}
      
      {/* Loading Screen */}
      {isLoading && (
          <div className={`absolute inset-0 flex flex-col items-center justify-center z-50 backdrop-blur-md px-6 ${isDarkMode ? 'bg-slate-950/40' : 'bg-slate-50/20'}`}>
              <div className="flex flex-col min-[660px]:flex-row gap-8 max-w-4xl w-full items-stretch">
                  <div className={`glass-panel p-12 rounded-[3rem] flex-1 flex flex-col justify-center shadow-2xl transition-colors ${isDarkMode ? 'bg-slate-900/70 border-white/10' : 'bg-white/70 border-white/80'}`}>
                    <h3 className={`text-sm font-bold uppercase tracking-widest mb-4 ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>System Overview</h3>
                    <p className={`text-sm leading-relaxed mb-6 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      This demo showcases spatial reasoning for robotics. Using <strong>Gemini Robotics Embodied Reasoning 1.6</strong>, the system analyzes a 2D image to identify objects and calculate manipulation coordinates.
                    </p>
                    <ul className={`text-[13px] space-y-3 list-disc list-inside ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        <li>Real-time MuJoCo physics simulation</li>
                        <li>Analytical Inverse Kinematics for Robotic Arm</li>
                        <li>Call Gemini Robotics Embodied Reasoning 1.6 for detection</li>
                    </ul>
                  </div>

                  <div className={`glass-panel p-10 rounded-[3rem] flex flex-col items-center justify-center shrink-0 min-[660px]:w-[260px] shadow-2xl transition-colors ${isDarkMode ? 'bg-slate-900/70 border-white/10' : 'bg-white/70 border-white/80'}`}>
                      <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-100/20 animate-pulse-soft mb-6">
                        <Loader2 className="w-8 h-8 text-white animate-spin" />
                      </div>
                      <h2 className={`text-base font-bold text-center px-2 ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{loadingStatus}</h2>
                  </div>
              </div>
          </div>
      )}
      
      {/* Flash Effect */}
      {flash && <div className="absolute inset-0 bg-white z-[60] pointer-events-none opacity-50" />}
      
      {/* Error State */}
      {loadError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/40 backdrop-blur-xl z-50">
              <div className="glass-panel p-10 rounded-[2.5rem] border-red-100 max-w-md text-center">
                  <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <h3 className="text-2xl text-slate-800 font-bold mb-2">Simulation Halted</h3>
                  <p className="text-slate-500 mb-8 leading-relaxed">{loadError}</p>
                  <button 
                    onClick={() => window.location.reload()} 
                    className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-black transition-all shadow-xl active:scale-95"
                  >
                    Restart System
                  </button>
              </div>
          </div>
      )}
      
      {/* No-Go Zone Warning Overlay */}
      {inNoGoZoneWarning && (
          <div className="absolute inset-0 pointer-events-none z-[40] bg-red-600/20 border-[8px] border-red-500 animate-pulse transition-opacity duration-300">
             <div className="absolute top-10 left-1/2 -translate-x-1/2 bg-red-600 text-white font-bold tracking-widest uppercase px-6 py-2 rounded-full shadow-2xl flex items-center gap-2">
                 <AlertTriangle className="w-5 h-5" />
                 <span>Restricted Zone Violation</span>
             </div>
          </div>
      )}

      {/* Low Battery Warning Overlay */}
      {lowBatteryWarning && (
          <div className="absolute inset-0 pointer-events-none z-[41] bg-amber-500/10 border-[6px] border-amber-500 animate-pulse transition-opacity duration-300">
             <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-amber-600 text-white font-bold tracking-widest uppercase px-6 py-2 rounded-full shadow-2xl flex items-center gap-2">
                 <AlertTriangle className="w-5 h-5" />
                 <span>Critical Battery Level</span>
             </div>
          </div>
      )}

      {/* Main UI Controls */}
      {!isLoading && !loadError && (
        <>
          <Toolbar 
            isPaused={isPaused} 
            togglePause={() => setIsPaused(simRef.current?.togglePause() ?? false)} 
            onReset={handleReset}
            onUndo={handleUndo}
            canUndo={canUndo} 
            onSnapshot={handleSnapshot}
            onHelp={() => setShowInstructions(true)}
            onCalibrate={() => setShowCalibrate(true)}
            onExportCSV={handleExportCSV}
            showGrid={showGrid}
            onToggleGrid={() => {
                const visible = !showGrid;
                setShowGrid(visible);
                simRef.current?.renderSys.setGridVisible(visible);
            }}
            showReach={showReach}
            onToggleReach={() => {
                const visible = !showReach;
                setShowReach(visible);
                simRef.current?.renderSys.setReachVisible(visible);
            }}
            showCollision={showCollision}
            onToggleCollision={() => {
                const visible = !showCollision;
                setShowCollision(visible);
                simRef.current?.renderSys.setCollisionOverlayVisible(visible);
            }}
            showProximity={showProximity}
            onToggleProximity={() => {
                const visible = !showProximity;
                setShowProximity(visible);
                simRef.current?.renderSys.setProximityAlertVisible(visible);
            }}
            speechEnabled={speechEnabled}
            onToggleSpeech={() => setSpeechEnabled(!speechEnabled)}
            followMode={followMode}
            onToggleFollow={() => setFollowMode(!followMode)}
            speed={playbackSpeed}
            onSpeedChange={(speed) => {
                setPlaybackSpeed(speed);
                simRef.current?.setSpeedMultiplier(speed);
            }}
            showSidebar={showSidebar}
            toggleSidebar={() => setShowSidebar(!showSidebar)}
            isDarkMode={isDarkMode}
            toggleDarkMode={toggleDarkMode}
            isHighContrast={isHighContrast}
            toggleHighContrast={toggleHighContrast}
          />
          
          <UnifiedSidebar 
            isOpen={showSidebar}
            onClose={() => setShowSidebar(false)}
            onSend={handleErSend}
            onPickup={handlePickup}
            onReset={handleReset}
            isLoading={erLoading}
            hasDetectedItems={detectedCount > 0}
            logs={logs}
            onOpenLog={(log) => setExpandedLogId(log.id)}
            isDarkMode={isDarkMode}
            isPickingUp={isPickingUp}
            playbackSpeed={playbackSpeed}
            fpsHistory={fpsHistory}
            systemEvents={systemEvents}
            audioEnabled={audioEnabled}
            onToggleAudio={() => setAudioEnabled(!audioEnabled)}
            batteryLevel={batteryLevel}
            batteryHistory={batteryHistory}
            taskQueue={taskQueue}
            motorTemp={motorTemp}
            totalDistance={totalDistance}
            itemsPicked={itemsPicked}
            activityData={[...detectedTargets.current.map(t => ({x: t.pos.x, y: t.pos.y})), ...batchTargets]}
            onExportMetrics={handleExportMetrics}
            onUpdateGripperCam={(ctx) => simRef.current?.renderSys.updateGripperCanvas(ctx)}
            opMode={opMode}
            setOpMode={setOpMode}
            targetColor={targetColor}
            setTargetColor={setTargetColor}
            powerSave={powerSave}
            setPowerSave={setPowerSave}
            powerSaveTriggered={powerSaveTriggered}
            batchMode={batchMode}
            setBatchMode={setBatchMode}
            batchTargets={batchTargets}
            onRemoveBatchTarget={(index) => setBatchTargets(prev => prev.filter((_, i) => i !== index))}
            highResVision={showHighResVision}
            setHighResVision={setShowHighResVision}
          />

          {/* Expanded View Modal - Overlay everything */}
          {activeLog && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center min-[660px]:p-10 bg-slate-950/20 backdrop-blur-xl animate-in fade-in" onClick={() => setExpandedLogId(null)}>
              <div className={`glass-panel overflow-hidden flex flex-col shadow-2xl transition-colors fixed top-4 bottom-4 left-4 right-4 rounded-[2.5rem] min-[660px]:relative min-[660px]:inset-auto min-[660px]:w-full min-[660px]:max-w-4xl min-[660px]:max-h-[85vh] ${isDarkMode ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white border-white/80 text-slate-800'}`} onClick={e => e.stopPropagation()}>
                 <div className={`p-6 border-b flex justify-between items-center shrink-0 ${isDarkMode ? 'border-white/5 bg-white/5' : 'border-slate-100 bg-white/40'}`}>
                    <div>
                      <h3 className="text-xl font-bold">API Call</h3>
                      <p className={`text-xs font-medium ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{activeLog.timestamp.toLocaleString()}</p>
                    </div>
                    <button onClick={() => setExpandedLogId(null)} className={`w-10 h-10 flex items-center justify-center rounded-full shadow-sm border transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 text-slate-400 hover:text-slate-200' : 'bg-white border-slate-100 text-slate-400 hover:text-slate-600'}`}>
                      <X className="w-5 h-5" />
                    </button>
                 </div>
                 <div className="flex-1 flex max-[659px]:flex-col max-[659px]:overflow-y-auto custom-scrollbar min-[660px]:flex-row min-[660px]:overflow-hidden">
                    <div className={`flex items-center justify-center border-b min-[660px]:border-b-0 min-[660px]:border-r min-[660px]:flex-1 min-[660px]:p-6 min-[660px]:overflow-hidden max-[659px]:shrink-0 max-[659px]:p-6 ${isDarkMode ? 'bg-slate-950/50 border-white/5' : 'bg-slate-50/30 border-slate-100'}`}>
                       <div className={`relative rounded-2xl overflow-hidden shadow-lg border-2 flex items-center justify-center min-[660px]:w-auto min-[660px]:h-auto min-[660px]:max-w-full min-[660px]:max-h-full max-[659px]:w-full max-[659px]:h-auto ${isDarkMode ? 'border-white/10 bg-black/20' : 'border-white bg-black/5'}`}>
                          <img src={activeLog.imageSrc} className={`block w-full h-auto min-[660px]:max-w-full min-[660px]:max-h-full`} alt="Detailed log" />
                          <LogOverlay log={activeLog} activeTaskId={taskQueue?.find(t => t.status === 'in-progress')?.id} />
                       </div>
                    </div>
                    <div className={`min-[660px]:w-[320px] p-6 flex flex-col gap-5 min-[660px]:overflow-y-auto min-[660px]:custom-scrollbar ${isDarkMode ? 'bg-white/5' : 'bg-white/20'}`}>
                       <div className="space-y-1">
                          <h4 className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">User Prompt</h4>
                          <p className="text-sm font-bold leading-tight">{activeLog.prompt}</p>
                       </div>
                       <div className="space-y-1">
                          <h4 className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Full Prompt</h4>
                          <p className={`text-[10px] font-mono p-3 rounded-xl leading-relaxed border whitespace-pre-wrap ${isDarkMode ? 'bg-slate-950 border-white/5 text-slate-400' : 'bg-slate-50 border-slate-200/50 text-slate-500'}`}>{activeLog.fullPrompt}</p>
                       </div>
                       <div className="space-y-3 flex flex-col min-[660px]:flex-1 min-[660px]:min-h-0">
                          <h4 className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">API Call Results</h4>
                          <div className={`p-3 rounded-xl font-mono text-[10px] border overflow-y-auto shadow-inner min-[660px]:flex-1 max-[659px]:h-96 ${isDarkMode ? 'bg-slate-950 border-white/5 text-indigo-400' : 'bg-slate-50/50 border-slate-100 text-indigo-600'}`}>
                            {activeLog.result === null ? (
                                <div className="h-full flex flex-col items-center justify-center gap-3 text-indigo-400 animate-pulse">
                                    <Loader2 className="w-6 h-6 animate-spin" />
                                    <span className="font-sans font-bold text-[8px] uppercase tracking-widest">Processing...</span>
                                </div>
                            ) : (
                                <pre className="whitespace-pre-wrap break-all leading-relaxed">{JSON.stringify(activeLog.result, null, 2)}</pre>
                            )}
                          </div>
                       </div>
                       <div className="min-[660px]:hidden h-8 shrink-0" />
                    </div>
                 </div>
              </div>
            </div>
          )}
          {/* Instructions Modal */}
          {showInstructions && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 min-[660px]:p-10 bg-slate-950/20 backdrop-blur-xl animate-in fade-in" onClick={() => setShowInstructions(false)}>
              <div 
                className={`glass-panel overflow-hidden flex flex-col shadow-2xl transition-colors relative w-full max-w-2xl rounded-[2.5rem] ${isDarkMode ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white border-white/80 text-slate-800'}`} 
                onClick={e => e.stopPropagation()}
              >
                  <div className={`p-6 border-b flex justify-between items-center shrink-0 ${isDarkMode ? 'border-white/5 bg-white/5' : 'border-slate-100 bg-white/40'}`}>
                    <h3 className="text-xl font-bold flex items-center gap-2">
                       <HelpCircle className="w-5 h-5 text-indigo-500" />
                       System Instructions
                    </h3>
                    <button onClick={() => setShowInstructions(false)} className={`w-10 h-10 flex items-center justify-center rounded-full shadow-sm border transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 text-slate-400 hover:text-slate-200' : 'bg-white border-slate-100 text-slate-400 hover:text-slate-600'}`}>
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <div className={`p-8 space-y-6 overflow-y-auto max-h-[70vh] custom-scrollbar ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                     <section>
                        <h4 className={`text-sm font-bold uppercase tracking-widest mb-3 ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>1. Pick and Place Workflow</h4>
                        <ol className="list-decimal list-outside ml-4 space-y-2 text-sm leading-relaxed">
                            <li>Open the <strong>Analysis Panel</strong> using the rightmost toolbar button.</li>
                            <li>Type a description of objects you want to interact with (e.g., "red cubes").</li>
                            <li>Click <strong>Analyze Scene</strong>. Gemini ER will process the scene and highlight matches.</li>
                            <li>Click <strong>Start Pickup</strong> to watch the robotics sequence in action!</li>
                        </ol>
                     </section>
                     
                     <section>
                        <h4 className={`text-sm font-bold uppercase tracking-widest mb-3 ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>2. Interactive 3D Scene</h4>
                        <ul className="list-disc list-outside ml-4 space-y-2 text-sm leading-relaxed">
                            <li><strong>Rotate:</strong> Left Click + Drag</li>
                            <li><strong>Pan:</strong> Middle Click + Drag (or shift + Left Click + Drag)</li>
                            <li><strong>Zoom:</strong> Scroll Wheel</li>
                        </ul>
                        <div className={`mt-4 p-4 rounded-xl border flex items-center justify-between ${isDarkMode ? 'bg-indigo-950/30 border-indigo-500/30' : 'bg-indigo-50 border-indigo-200'}`}>
                            <div className="flex flex-col">
                                <span className={`font-bold text-sm ${isDarkMode ? 'text-indigo-300' : 'text-indigo-700'}`}>Gesture Reset</span>
                                <span className={`text-xs ${isDarkMode ? 'text-indigo-400/80' : 'text-indigo-600/80'}`}>Right Click + Drag downward</span>
                            </div>
                            <div className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-xs font-bold shadow-sm ${isDarkMode ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-white border-slate-300 text-slate-600'}`}>
                                <RotateCcw className="w-3 h-3" />
                                Reset Motion
                            </div>
                        </div>
                     </section>

                     <section>
                        <h4 className={`text-sm font-bold uppercase tracking-widest mb-3 ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>3. Toolbar Actions</h4>
                        <ul className="list-disc list-outside ml-4 space-y-2 text-sm leading-relaxed">
                            <li><strong>Pause/Resume:</strong> Toggle the physics simulation running in the background.</li>
                            <li><strong>Reset Simulation:</strong> Reset physical objects to their original spawn points.</li>
                            <li><strong>Undo:</strong> Step backward, reverting the robot's state and dropping picked items back to their previous locations.</li>
                            <li><strong>Snapshot:</strong> Take a high-resolution screenshot of the robotic assembly line.</li>
                        </ul>
                     </section>

                     <section>
                        <h4 className={`text-sm font-bold uppercase tracking-widest mb-3 ${isDarkMode ? 'text-indigo-400' : 'text-indigo-600'}`}>4. Keyboard Shortcuts</h4>
                        <ul className="list-none space-y-2 text-sm leading-relaxed">
                            <li><kbd className={`px-2 py-1 rounded border font-mono text-xs ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>P</kbd> - Pause/Resume Simulation</li>
                            <li><kbd className={`px-2 py-1 rounded border font-mono text-xs ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>R</kbd> - Reset Simulation</li>
                            <li><kbd className={`px-2 py-1 rounded border font-mono text-xs ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>S</kbd> - Take Snapshot</li>
                            <li><kbd className={`px-2 py-1 rounded border font-mono text-xs ${isDarkMode ? 'border-slate-600 bg-slate-700' : 'border-slate-300 bg-slate-100'}`}>?</kbd> - Show these instructions</li>
                        </ul>
                     </section>
                  </div>
              </div>
            </div>
          )}

          {/* Tool Calibration Modal */}
          {showCalibrate && (
            <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/20 backdrop-blur-sm animate-in fade-in" onClick={() => setShowCalibrate(false)}>
              <div 
                className={`glass-panel overflow-hidden flex flex-col shadow-2xl transition-colors relative w-full max-w-sm rounded-3xl ${isDarkMode ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white border-white/80 text-slate-800'}`} 
                onClick={e => e.stopPropagation()}
              >
                  <div className={`p-4 border-b flex justify-between items-center shrink-0 ${isDarkMode ? 'border-white/5 bg-white/5' : 'border-slate-100 bg-white/40'}`}>
                    <h3 className="text-lg font-bold flex items-center gap-2">
                       <Crosshair className="w-5 h-5 text-indigo-500" />
                       Calibrate Tool Offset
                    </h3>
                    <button onClick={() => setShowCalibrate(false)} className={`w-8 h-8 flex items-center justify-center rounded-full shadow-sm border transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 text-slate-400 hover:text-slate-200' : 'bg-white border-slate-100 text-slate-400 hover:text-slate-600'}`}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  
                  <div className={`p-6 space-y-4 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      <p className="text-sm">Fine-tune the End-Effector TCP offset for grasping.</p>
                      <div className="space-y-4">
                          {[
                              { key: 'x', label: 'X Axis', val: tcpOffsetData.x, min: -0.1, max: 0.1, step: 0.005 },
                              { key: 'y', label: 'Y Axis', val: tcpOffsetData.y, min: -0.1, max: 0.1, step: 0.005 },
                              { key: 'z', label: 'Z Axis', val: tcpOffsetData.z, min: -0.1, max: 0.1, step: 0.005 }
                          ].map(axis => (
                              <div key={axis.key} className="flex flex-col gap-1.5">
                                  <div className="flex justify-between items-center text-xs font-bold uppercase tracking-wider">
                                      <span>{axis.label}</span>
                                      <span className="font-mono text-indigo-500">{axis.val.toFixed(3)}m</span>
                                  </div>
                                  <input 
                                      type="range" 
                                      min={axis.min} 
                                      max={axis.max} 
                                      step={axis.step} 
                                      value={axis.val}
                                      onChange={(e) => {
                                          const next = { ...tcpOffsetData, [axis.key]: parseFloat(e.target.value) };
                                          setTcpOffsetData(next);
                                          if (simRef.current) simRef.current.sequenceAnimator.tcpOffset.set(next.x, next.y, next.z);
                                      }}
                                      className="w-full accent-indigo-500"
                                  />
                              </div>
                          ))}
                      </div>
                      <div className={`p-3 mt-4 rounded-xl text-xs font-mono border ${isDarkMode ? 'bg-indigo-950/30 border-indigo-500/30 text-indigo-300' : 'bg-indigo-50 border-indigo-200 text-indigo-700'}`}>
                          Offset applied dynamically to next pick sequence.
                      </div>
                  </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}