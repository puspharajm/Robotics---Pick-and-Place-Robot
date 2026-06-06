import { X, Camera, Aperture } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface VisionOverlayProps {
  onClose: () => void;
  onUpdateGripperCam: (ctx: CanvasRenderingContext2D) => void;
}

export function VisionOverlay({ onClose, onUpdateGripperCam }: VisionOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let animId: number;
    const loop = () => {
        if (canvasRef.current) {
            const ctx = canvasRef.current.getContext('2d');
            if (ctx) onUpdateGripperCam(ctx);
        }
        animId = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animId);
  }, [onUpdateGripperCam]);

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-slate-950/90 backdrop-blur-md animate-in fade-in zoom-in-95 duration-300">
      <div className="flex justify-between items-center p-6 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 text-white">
          <Aperture className="w-6 h-6 text-emerald-400" />
          <h2 className="text-xl font-bold tracking-widest uppercase">High-Definition Vision Overlay</h2>
          <span className="ml-4 px-2 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-widest font-mono font-bold">1080p Live</span>
        </div>
        <button 
          onClick={onClose}
          className="w-12 h-12 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors border border-white/20"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="flex-1 min-h-0 relative flex items-center justify-center p-8 bg-black">
        {/* Post-processing filters for industrial look applied here using CSS */}
        <div className="relative w-full h-full max-w-5xl aspect-video rounded-3xl overflow-hidden border border-white/20 shadow-2xl saturate-[0.8] contrast-[1.2] brightness-110">
           {/* Static/Noise overlay */}
           <div className="absolute inset-0 pointer-events-none mix-blend-overlay opacity-30" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22noiseFilter%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.85%22 numOctaves=%223%22 stitchTiles=%22stitch%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23noiseFilter)%22/%3E%3C/svg%3E")' }} />
           
           {/* Vignette */}
           <div className="absolute inset-0 pointer-events-none rounded-3xl shadow-[inset_0_0_100px_rgba(0,0,0,0.8)]" />

           {/* Scanlines */}
           <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.1)_50%)] bg-[length:100%_4px]" />

           {/* Central crosshair */}
           <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-16 h-16 border border-emerald-500/40 rounded-full flex items-center justify-center">
                  <div className="w-1 h-1 bg-emerald-400 rounded-full" />
              </div>
           </div>

           <canvas ref={canvasRef} className="w-full h-full object-cover" />
           
           <div className="absolute inset-x-0 bottom-0 p-6 flex justify-between items-end pointer-events-none">
              <div className="text-emerald-400 font-mono text-sm drop-shadow-md">
                <span className="animate-pulse mr-2">●</span> REC / 29.97 FPS
              </div>
              <div className="text-white/60 font-mono text-sm tracking-[0.2em] flex flex-col items-end">
                <span>CX-90 INDUSTRIAL</span>
                <span>FOV: 60° Z: 0.01-10m</span>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
}
