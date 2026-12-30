import { useEffect, useRef } from 'react';

interface GameCanvasProps {
  width?: number;
  height?: number;
}

export function GameCanvas({ width = 960, height = 540 }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let t = 0;

    const render = () => {
      t += 0.02;

      // Table backdrop
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, width, height);

      // Cushion frame
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 20;
      ctx.strokeRect(10, 10, width - 20, height - 20);

      // Subtle baulk line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(width * 0.24, 24);
      ctx.lineTo(width * 0.24, height - 24);
      ctx.stroke();

      // Animated cue ball & red ball preview
      const cueX = width * 0.35 + Math.cos(t) * 28;
      const cueY = height * 0.5 + Math.sin(t * 1.3) * 14;

      ctx.beginPath();
      ctx.arc(cueX, cueY, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(width * 0.65, height * 0.5, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#dc2626';
      ctx.fill();

      // Label
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HTML5 Canvas Ready — 午夜147', width / 2, height - 42);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ aspectRatio: `${width} / ${height}` }}
      className="w-full max-w-4xl rounded-xl border border-emerald-500/30 shadow-2xl shadow-emerald-950/60"
    />
  );
}
