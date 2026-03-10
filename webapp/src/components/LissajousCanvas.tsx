import { useRef, useEffect, useCallback } from "react";

export interface LissajousParams {
  freqA: number;
  freqB: number;
  phase: number;
  amplitude: number;
  lineWidth: number;
  strokeColor: string;
  glowColor: string;
  glowIntensity: number;
  glowEnabled: boolean;
  trailFade: number;
  rotation: number;
  scale: number;
  points: number;
  bgColor: string;
  gradientEnabled: boolean;
  gradientEndColor: string;
  animate: boolean;
  animSpeed: number;
  animMode: "phase" | "draw" | "colorCycle" | "breathe" | "morph";
  rainbowEnabled: boolean;
  rainbowSpeed: number;
}

interface LissajousCanvasProps {
  params: LissajousParams;
  width: number;
  height: number;
  onCanvasRef?: (canvas: HTMLCanvasElement | null) => void;
}

/** Greatest common divisor */
function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    [a, b] = [b, a % b];
  }
  return a;
}

/** Least common multiple */
function lcm(a: number, b: number): number {
  return (Math.abs(a) * Math.abs(b)) / gcd(a, b);
}

/** Convert hex color to {r,g,b} */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 255, b: 255 };
}

/** HSL to RGB (h in [0,360], s,l in [0,1]) */
function hslToRgb(
  h: number,
  s: number,
  l: number
): { r: number; g: number; b: number } {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

/** Lerp between two RGB colors */
function lerpColor(
  c1: { r: number; g: number; b: number },
  c2: { r: number; g: number; b: number },
  t: number
) {
  return {
    r: Math.round(c1.r + (c2.r - c1.r) * t),
    g: Math.round(c1.g + (c2.g - c1.g) * t),
    b: Math.round(c1.b + (c2.b - c1.b) * t),
  };
}

export default function LissajousCanvas({
  params,
  width,
  height,
  onCanvasRef,
}: LissajousCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, time: number) => {
      const {
        freqA,
        freqB,
        phase,
        amplitude,
        lineWidth,
        strokeColor,
        glowColor,
        glowIntensity,
        glowEnabled,
        rotation,
        scale,
        points,
        bgColor,
        gradientEnabled,
        gradientEndColor,
        animate,
        animSpeed,
        animMode,
        rainbowEnabled,
        rainbowSpeed,
      } = params;

      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      // Clear with background
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(cx, cy);

      // Animation-driven rotation for breathe mode
      const animRotation =
        animate && animMode === "breathe"
          ? rotation + Math.sin(time * animSpeed * 0.3) * 5
          : rotation;
      ctx.rotate((animRotation * Math.PI) / 180);

      // Breathe scale
      const animScale =
        animate && animMode === "breathe"
          ? scale * (1 + 0.05 * Math.sin(time * animSpeed * 0.7))
          : scale;
      ctx.scale(animScale, animScale);

      // Compute the correct parametric range for a closed curve.
      // A Lissajous curve x = sin(a*t + delta), y = sin(b*t) closes
      // when t covers 2*pi * lcm(a,b) / a (equivalently lcm(a,b)/b).
      // For integer frequencies, the range is 2*pi * lcm(a,b) / max(a,b)
      // but the simplest correct formula: the curve repeats after t = 2*pi * lcm(a,b) / gcd(a,b)...
      // Actually, the period is simply 2*pi when a and b are integers
      // (the parametric form x=sin(a*t+d), y=sin(b*t) has period 2*pi/gcd(a,b)).
      // To trace the FULL closed curve we need t in [0, 2*pi/gcd(a,b)].
      const g = gcd(freqA, freqB);
      const tRange = (2 * Math.PI) / g;

      // Phase offset from animation
      let phaseOffset = 0;
      if (animate && animMode === "phase") {
        phaseOffset = time * animSpeed;
      }
      // Morph: slowly vary phase
      if (animate && animMode === "morph") {
        phaseOffset = Math.sin(time * animSpeed * 0.2) * Math.PI;
      }

      const totalPhase = (phase * Math.PI) / 180 + phaseOffset;
      const amp = (amplitude / 100) * Math.min(cx, cy) * 0.85;

      // How many points to actually draw (for "draw" animation mode)
      let drawCount = points;
      if (animate && animMode === "draw") {
        // Cycle: progressively draw then erase
        const cycle = (time * animSpeed * 0.3) % 2; // 0..2
        if (cycle < 1) {
          drawCount = Math.floor(cycle * points);
        } else {
          // Draw full then partial erase from start
          const eraseProgress = cycle - 1;
          drawCount = points; // we'll handle the trail offset below
        }
      }

      // Precompute all points
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= points; i++) {
        const t = (i / points) * tRange;
        const x = amp * Math.sin(freqA * t + totalPhase);
        const y = amp * Math.sin(freqB * t);
        pts.push({ x, y });
      }

      // Draw mode: progressive trail
      if (animate && animMode === "draw") {
        const progress = ((time * animSpeed * 0.3) % 1.2); // 0..1.2, slight pause at full
        const visibleCount = Math.min(
          points,
          Math.floor(Math.min(progress / 1.0, 1) * points)
        );
        const trailLength = Math.max(50, Math.floor(points * 0.15));

        // Draw trail with fading segments
        for (let i = 1; i <= visibleCount; i++) {
          const segStart = Math.max(0, visibleCount - trailLength);
          let alpha = 1;
          if (i < segStart) {
            // These segments are fully drawn (no fade)
            alpha = 1;
          }

          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);

          // Fade trail near the drawing head
          if (i >= visibleCount - trailLength && trailLength > 0) {
            const distFromHead = visibleCount - i;
            const trailAlpha = 1 - distFromHead / trailLength;
            // Bright head, fading tail
            alpha = 0.2 + 0.8 * trailAlpha;
          }

          const segFraction = i / points;
          const color = getSegmentColor(
            segFraction,
            time,
            strokeColor,
            gradientEndColor,
            gradientEnabled,
            rainbowEnabled,
            rainbowSpeed
          );

          if (glowEnabled) {
            ctx.shadowColor = rainbowEnabled
              ? `rgb(${color.r},${color.g},${color.b})`
              : glowColor;
            ctx.shadowBlur = glowIntensity * alpha;
          }

          ctx.globalAlpha = alpha;
          ctx.strokeStyle = `rgb(${color.r},${color.g},${color.b})`;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        // Bright dot at the drawing head
        if (visibleCount > 0 && visibleCount < points) {
          const head = pts[visibleCount];
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(head.x, head.y, lineWidth * 2.5, 0, Math.PI * 2);
          const headColor = getSegmentColor(
            visibleCount / points,
            time,
            strokeColor,
            gradientEndColor,
            gradientEnabled,
            rainbowEnabled,
            rainbowSpeed
          );
          ctx.fillStyle = `rgb(${headColor.r},${headColor.g},${headColor.b})`;
          if (glowEnabled) {
            ctx.shadowColor = `rgb(${headColor.r},${headColor.g},${headColor.b})`;
            ctx.shadowBlur = glowIntensity * 2;
          }
          ctx.fill();
        }
      } else {
        // Non-draw modes: render full curve with per-segment coloring
        const segmentSize = Math.max(1, Math.floor(points / 200));

        for (let i = 0; i < points; i += segmentSize) {
          const end = Math.min(i + segmentSize, points);
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          for (let j = i + 1; j <= end; j++) {
            ctx.lineTo(pts[j].x, pts[j].y);
          }

          const segFraction = i / points;

          // Color cycling animation
          const color = getSegmentColor(
            segFraction,
            animate && animMode === "colorCycle" ? time : 0,
            strokeColor,
            gradientEndColor,
            gradientEnabled,
            rainbowEnabled,
            rainbowSpeed
          );

          ctx.strokeStyle = `rgb(${color.r},${color.g},${color.b})`;
          ctx.lineWidth = lineWidth;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // Glow
          if (glowEnabled) {
            const glowAnimIntensity =
              animate && animMode === "breathe"
                ? glowIntensity *
                  (0.6 + 0.4 * Math.sin(time * animSpeed * 1.2))
                : glowIntensity;
            ctx.shadowColor = rainbowEnabled
              ? `rgb(${color.r},${color.g},${color.b})`
              : glowColor;
            ctx.shadowBlur = glowAnimIntensity;
          }

          ctx.stroke();
        }

        // Second glow pass for extra bloom
        if (glowEnabled && glowIntensity > 15) {
          ctx.globalAlpha = 0.15;
          ctx.shadowBlur = glowIntensity * 2.5;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i <= points; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.strokeStyle = glowColor;
          ctx.lineWidth = lineWidth * 0.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    },
    [params]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onCanvasRef?.(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (params.animate) {
      let lastTime = 0;
      const loop = (timestamp: number) => {
        const dt = lastTime ? (timestamp - lastTime) / 1000 : 0;
        lastTime = timestamp;
        timeRef.current += dt;
        draw(ctx, timeRef.current);
        animRef.current = requestAnimationFrame(loop);
      };
      animRef.current = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(animRef.current);
    } else {
      draw(ctx, 0);
    }
  }, [params, draw, width, height, onCanvasRef]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="rounded-lg"
      style={{ width: "100%", height: "100%", objectFit: "contain" }}
    />
  );
}

function getSegmentColor(
  fraction: number,
  time: number,
  strokeColor: string,
  gradientEndColor: string,
  gradientEnabled: boolean,
  rainbowEnabled: boolean,
  rainbowSpeed: number
): { r: number; g: number; b: number } {
  if (rainbowEnabled) {
    const hue = (fraction * 360 + time * rainbowSpeed * 60) % 360;
    return hslToRgb(hue, 1, 0.55);
  }

  if (gradientEnabled) {
    const c1 = hexToRgb(strokeColor);
    const c2 = hexToRgb(gradientEndColor);
    // Smooth oscillation along the curve
    const t = 0.5 + 0.5 * Math.sin(fraction * Math.PI * 2 + time * 0.5);
    return lerpColor(c1, c2, t);
  }

  return hexToRgb(strokeColor);
}
