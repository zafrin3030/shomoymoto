import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crop, X, ZoomIn } from 'lucide-react';
import { Button } from '../ui/Primitives';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string | null;
  fileName: string;
  isBn: boolean;
  onCancel: () => void;
  onConfirm: (result: { dataUrl: string; fileName: string; mimeType: string }) => void;
}

const PREVIEW_SIZE = 240;
const OUTPUT_SIZE = 512;

/**
 * Simple square image crop modal with zoom and pan (mouse + touch).
 * Outputs a crisp 512x512 JPEG data URL.
 */
export function ImageCropModal({
  open,
  imageSrc,
  fileName,
  isBn,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !imageSrc) {
      setImgSize(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const img = new Image();
    img.onload = () => {
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = imageSrc;
  }, [open, imageSrc]);

  if (!open || !imageSrc) return null;

  const baseScale = imgSize
    ? Math.max(PREVIEW_SIZE / imgSize.w, PREVIEW_SIZE / imgSize.h)
    : 1;
  const drawW = imgSize ? imgSize.w * baseScale * zoom : PREVIEW_SIZE;
  const drawH = imgSize ? imgSize.h * baseScale * zoom : PREVIEW_SIZE;
  const maxOffsetX = Math.max(0, (drawW - PREVIEW_SIZE) / 2);
  const maxOffsetY = Math.max(0, (drawH - PREVIEW_SIZE) / 2);

  const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offset.x));
  const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offset.y));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: clampedX,
      origY: clampedY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    setOffset({
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, state.origX + (e.clientX - state.startX))),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, state.origY + (e.clientY - state.startY))),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      dragRef.current = null;
    }
  };

  const handleApply = () => {
    if (!imgSize) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const ratio = OUTPUT_SIZE / PREVIEW_SIZE;
      const finalW = drawW * ratio;
      const finalH = drawH * ratio;
      const dx = (OUTPUT_SIZE - finalW) / 2 + clampedX * ratio;
      const dy = (OUTPUT_SIZE - finalH) / 2 + clampedY * ratio;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(img, dx, dy, finalW, finalH);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const baseName = fileName.replace(/\.[^.]+$/, '') || 'profile-photo';
      onConfirm({
        dataUrl,
        fileName: `${baseName}.jpg`,
        mimeType: 'image/jpeg',
      });
    };
    img.src = imageSrc;
  };

  const modal = (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050D1A]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'প্রোফাইল ছবি ক্রপ করুন' : 'Crop profile photo'}
    >
      <div className="w-full max-w-sm rounded-[26px] border border-[#DCE6EF] bg-[#FFFFFF] p-5 text-[#102A43] shadow-2xl dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#FFFFFF]">
        <div className="flex items-center justify-between gap-2 border-b border-[#DCE6EF] pb-3 dark:border-[#1B3350]">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
            <h3 className="text-[16px] font-bold">
              {isBn ? 'ছবি ক্রপ করুন' : 'Crop photo'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={isBn ? 'বাতিল করুন' : 'Cancel'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE6EF] text-[#5B7186] hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2.5 text-center text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
          {isBn
            ? 'ছবি টেনে মাঝখানে আনুন এবং প্রয়োজনে বড়-ছোট করুন।'
            : 'Drag the photo to center it and zoom if needed.'}
        </p>

        <div className="mt-4 flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
            className="relative cursor-grab touch-none select-none overflow-hidden rounded-[22px] border-2 border-[#1E88E5] bg-[#F4F7FA] active:cursor-grabbing dark:border-[#29B6F6] dark:bg-[#050D1A]"
          >
            <img
              src={imageSrc}
              alt={isBn ? 'ক্রপ প্রিভিউ' : 'Crop preview'}
              draggable={false}
              style={{
                width: `${drawW}px`,
                height: `${drawH}px`,
                left: `${PREVIEW_SIZE / 2 - drawW / 2 + clampedX}px`,
                top: `${PREVIEW_SIZE / 2 - drawH / 2 + clampedY}px`,
              }}
              className="pointer-events-none absolute max-w-none"
            />
            <div className="pointer-events-none absolute inset-0 rounded-[20px] ring-2 ring-inset ring-white/40" />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 px-1">
          <ZoomIn className="h-4 w-4 shrink-0 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
          <input
            type="range"
            min={1}
            max={2.6}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label={isBn ? 'ছবির জুম' : 'Photo zoom'}
            className="w-full accent-[#1E88E5]"
          />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {isBn ? 'বাতিল' : 'Cancel'}
          </Button>
          <Button variant="lime" size="sm" onClick={handleApply} disabled={!imgSize}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isBn ? 'সংরক্ষণ করুন' : 'Apply'}</span>
          </Button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
