import { type MouseEvent, useMemo } from 'react';
import type { HarmonyScheme, HexColor } from '@/types';
import { getHarmonyAnchorHues, oklchToHex } from '@/color';

export interface HarmonyWheelProps {
  baseHue: number;
  scheme: HarmonyScheme;
  onSelectHue: (hueDeg: number) => void;
}

const WHEEL_SEGMENTS = 36;
const SIZE = 210;
const CENTER = SIZE / 2;
const RING_RADIUS = 82;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function HarmonyWheel({
  baseHue,
  scheme,
  onSelectHue,
}: HarmonyWheelProps) {
  const anchors = useMemo(
    () => getHarmonyAnchorHues(baseHue, scheme),
    [baseHue, scheme],
  );

  const ringDots = useMemo(() => {
    const items: Array<{ deg: number; x: number; y: number; hex: HexColor }> = [];
    for (let i = 0; i < WHEEL_SEGMENTS; i += 1) {
      const deg = (i * 360) / WHEEL_SEGMENTS;
      const pos = polarToCartesian(CENTER, CENTER, RING_RADIUS, deg);
      items.push({
        deg,
        x: pos.x,
        y: pos.y,
        hex: oklchToHex({ l: 0.68, c: 0.14, h: deg }),
      });
    }
    return items;
  }, []);

  const handleSvgClick = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const angleRad = Math.atan2(dy, dx);
    const deg = (((angleRad * 180) / Math.PI) + 90 + 360) % 360;
    onSelectHue(Math.round(deg));
  };

  return (
    <div className="flex flex-col items-center">
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`OKLCH Harmony Wheel (${scheme}, base hue ${Math.round(baseHue)} degrees)`}
        onClick={handleSvgClick}
        className="cursor-pointer select-none touch-manipulation"
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.14}
          strokeWidth={18}
        />

        {/* 36 perceptual OKLCH hue stops */}
        {ringDots.map((dot) => (
          <circle
            key={dot.deg}
            cx={dot.x}
            cy={dot.y}
            r={9}
            fill={dot.hex}
          />
        ))}

        {/* Harmony anchor spokes */}
        {anchors.map((anchorHue, idx) => {
          const p = polarToCartesian(CENTER, CENTER, RING_RADIUS - 18, anchorHue);
          return (
            <line
              key={`spoke-${idx}`}
              x1={CENTER}
              y1={CENTER}
              x2={p.x}
              y2={p.y}
              stroke={idx === 0 ? '#F8FAFC' : '#CBD5E1'}
              strokeWidth={idx === 0 ? 2.5 : 1.5}
              strokeDasharray={idx === 0 ? undefined : '3 3'}
            />
          );
        })}

        {/* Harmony anchor handles */}
        {anchors.map((anchorHue, idx) => {
          const p = polarToCartesian(CENTER, CENTER, RING_RADIUS, anchorHue);
          const anchorHex = oklchToHex({ l: 0.72, c: 0.15, h: anchorHue });
          return (
            <circle
              key={`anchor-${idx}`}
              cx={p.x}
              cy={p.y}
              r={idx === 0 ? 11 : 8}
              fill={anchorHex}
              stroke="#FFFFFF"
              strokeWidth={idx === 0 ? 3 : 2}
            />
          );
        })}

        {/* Center label */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={24}
          fill={oklchToHex({ l: 0.25, c: 0.08, h: baseHue })}
          stroke="#FFFFFF"
          strokeOpacity={0.4}
          strokeWidth={1.5}
        />
        <text
          x={CENTER}
          y={CENTER + 4}
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="11"
          fontWeight="700"
        >
          {Math.round(baseHue)}°
        </text>
      </svg>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Tap anywhere on the OKLCH wheel to shift the service hue
      </p>
    </div>
  );
}
