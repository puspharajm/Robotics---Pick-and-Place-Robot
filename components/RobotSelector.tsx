/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


interface RobotSelectorProps {
  gizmoStats: { pos: string, rot: string } | null;
  isDarkMode: boolean;
  onUpdateGripperCam?: (ctx: CanvasRenderingContext2D) => void;
  opMode: 'standby' | 'manual' | 'auto';
  onExpandCamera?: () => void;
}

import { useEffect, useRef } from 'react';
import { Camera, Maximize } from 'lucide-react';

/**
 * RobotSelector
 * Overlay displaying current robot info.
 */
export function RobotSelector({ gizmoStats, isDarkMode, onUpdateGripperCam, opMode, onExpandCamera }: RobotSelectorProps) {
  const panelStyle = isDarkMode ? "bg-slate-900/80 border-white/10 text-slate-100 shadow-slate-900/20" : "bg-white/70 border-white/80 text-slate-800 shadow-slate-100/10";
  const labelStyle = isDarkMode ? "text-slate-400" : "text-slate-400";
  const valueStyle = isDarkMode ? "text-slate-300" : "text-slate-600";

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let animId: number;
    const loop = () => {
        if (canvasRef.current && onUpdateGripperCam) {
            const ctx = canvasRef.current.getContext('2d');
            if (ctx) onUpdateGripperCam(ctx);
        }
        animId = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animId);
  }, [onUpdateGripperCam]);

  return (
    // Changed: left-1/2 -translate-x-1/2 for mobile centering, min-[660px]:left-10 min-[660px]:translate-x-0 for desktop
    <div className="absolute top-10 left-1/2 -translate-x-1/2 min-[660px]:left-10 min-[660px]:translate-x-0 z-20 flex flex-col gap-4 pointer-events-none">
      <div className={`glass-panel p-4 rounded-[2rem] w-[320px] shadow-2xl pointer-events-auto ${panelStyle}`}>
        <h1 className="text-xl font-bold tracking-tight leading-none text-center mb-4">Robotic Arm</h1>
        
        {/* BIG SCREEN CAMERA VIEW */}
        <div className="w-full h-[220px] mt-2 rounded-[1.5rem] overflow-hidden border-2 border-slate-700/50 bg-black/90 flex flex-col relative shadow-inner ring-1 ring-white/10 group saturate-[0.8] contrast-[1.1]">
            
            {opMode !== 'standby' ? (
                <>
                    {/* Noise and Vignette overlay for industrial look */}
                    <div className="absolute inset-0 pointer-events-none mix-blend-overlay opacity-20 z-10" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.85%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E")' }} />
                    <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_40px_rgba(0,0,0,0.8)] z-10" />

                    <canvas ref={canvasRef} width={512} height={512} className="w-full h-full object-cover scale-[1.3] opacity-90 transition-opacity hover:opacity-100" />
                    
                    {/* Modern UI overlays for camera */}
                    <div className="absolute inset-0 pointer-events-none p-3 flex flex-col justify-between z-20">
                        <div className="flex justify-between items-start">
                            <div className="flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-md rounded-lg border border-white/10">
                                <span className={`w-2 h-2 rounded-full animate-pulse ${opMode === 'auto' ? 'bg-indigo-500' : 'bg-emerald-500'}`} />
                                <span className="text-[9px] font-mono font-bold text-white uppercase tracking-wider">{opMode === 'auto' ? 'AUTO PID' : 'MANUAL'}</span>
                            </div>
                            <button 
                                onClick={onExpandCamera}
                                className="px-2 py-1 bg-black/60 pointer-events-auto hover:bg-black/80 backdrop-blur-md rounded-lg border border-white/10 text-white flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <Maximize className="w-3 h-3" />
                            </button>
                        </div>
                        
                        <div className="w-full flex justify-between items-end">
                            <div className="font-mono text-[9px] text-emerald-400 drop-shadow-md">REC<br/>1080p</div>
                            <div className="font-mono text-[9px] text-white/60 tracking-[0.2em]">CX-90</div>
                        </div>
                    </div>

                    {/* Crosshair */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-30">
                        <div className="w-8 h-8 border border-white/50 rounded-full" />
                        <div className="w-1 h-1 bg-emerald-400 rounded-full absolute" />
                    </div>
                </>
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
                    <Camera className="w-8 h-8 mb-2 opacity-50" />
                    <span className="text-xs font-mono font-bold tracking-widest uppercase">Off-Line</span>
                </div>
            )}
        </div>
      </div>
      
      {gizmoStats && (
        <div className={`glass-card px-5 py-3 rounded-2xl flex flex-col gap-2 shadow-sm ${isDarkMode ? 'bg-slate-800/60 border-white/5' : 'bg-white/40 border-white/50'}`}>
          <div className="font-mono text-[9px] space-y-0.5">
            <p className="flex justify-between gap-4"><span className={labelStyle}>POSITION:</span> <span className={`${valueStyle} font-semibold`}>{gizmoStats.pos}</span></p>
            <p className="flex justify-between gap-4"><span className={labelStyle}>ROTATION:</span> <span className={`${valueStyle} font-semibold`}>{gizmoStats.rot}</span></p>
          </div>
        </div>
      )}
    </div>
  );
}
