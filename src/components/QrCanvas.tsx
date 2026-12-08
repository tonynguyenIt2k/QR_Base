import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { ErrorCorrectionLevel } from '../types';

interface QrCanvasProps {
  value: string;
  size: number;
  errorCorrectionLevel: ErrorCorrectionLevel;
  isBlankFlash?: boolean;
  showFrameGuides?: boolean;
}

export function QrCanvas({
  value,
  size,
  errorCorrectionLevel,
  isBlankFlash = false,
  showFrameGuides = true,
}: QrCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const payload = value.trim() || ' ';
    let cancelled = false;

    QRCode.toCanvas(
      canvas,
      payload,
      {
        width: size,
        margin: 2,
        errorCorrectionLevel,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (cancelled) return;
        if (err) {
          setError('Không thể tạo mã QR cho chuỗi này.');
        } else {
          setError(null);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [value, size, errorCorrectionLevel]);

  return (
    <div
      className="relative inline-flex items-center justify-center bg-white p-3 sm:p-4 rounded-xl border border-slate-200 select-none max-w-full aspect-square"
      style={{ width: size + 32, maxWidth: '100%' }}
    >
      {showFrameGuides && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-slate-300 rounded-tl-sm"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-slate-300 rounded-tr-sm"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-slate-300 rounded-bl-sm"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-slate-300 rounded-br-sm"
          />
        </>
      )}

      {error ? (
        <div className="text-xs text-red-600 text-center px-4">{error}</div>
      ) : (
        <canvas
          ref={canvasRef}
          className="block w-full h-full max-w-full aspect-square transition-opacity duration-75"
          style={{
            maxWidth: size,
            maxHeight: size,
            opacity: isBlankFlash ? 0 : 1,
          }}
          aria-label={`Mã QR cho ${value}`}
        />
      )}
    </div>
  );
}
