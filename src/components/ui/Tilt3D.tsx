import React, { useCallback, useRef, useState } from 'react';

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  glare?: boolean;
  lift?: boolean;
}

/**
 * Interactive 3D perspective tilt card with soft specular light reflection.
 * Automatically disables tilt transform when `prefers-reduced-motion: reduce`
 * or on coarse/touch pointers.
 */
export function TiltCard({
  children,
  className = '',
  maxTilt = 6,
  glare = true,
  lift = true,
  style,
  onPointerMove,
  onPointerLeave,
  ...props
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState('');
  const [glarePos, setGlarePos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(e);
      if (prefersReduced || e.pointerType === 'touch') return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotY = (px - 0.5) * (maxTilt * 2);
      const rotX = (0.5 - py) * (maxTilt * 2);
      setTransform(
        `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)${
          lift ? ' translateZ(10px) translateY(-4px)' : ''
        }`,
      );
      if (glare) {
        setGlarePos({ x: Math.round(px * 100), y: Math.round(py * 100), active: true });
      }
    },
    [maxTilt, glare, lift, onPointerMove, prefersReduced],
  );

  const handleLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(e);
      setTransform('');
      setGlarePos((prev) => ({ ...prev, active: false }));
    },
    [onPointerLeave],
  );

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        ...style,
        transform: transform || undefined,
        willChange: transform ? 'transform' : undefined,
        transition: transform
          ? 'transform 80ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      {glare && glarePos.active && !prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
          style={{
            background: `radial-gradient(320px circle at ${glarePos.x}% ${glarePos.y}%, rgba(255,255,255,0.28), transparent 62%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
