import QRCode from 'qrcode';
import type { ErrorCorrectionLevel, ProductItem, QrFormatMode } from '../types';

export function buildQrPayload(
  item: ProductItem,
  formatMode: QrFormatMode,
  delimiter: string,
  currentUnit: number
): string {
  const sep = delimiter || '|';
  switch (formatMode) {
    case 'code_qty':
      return `${item.code}${sep}${item.quantity}`;
    case 'code_seq': {
      const padLen = Math.max(2, String(item.quantity).length);
      const seqStr = String(Math.min(currentUnit, item.quantity)).padStart(padLen, '0');
      return `${item.code}${sep}${seqStr}`;
    }
    case 'code_only':
    default:
      return item.code;
  }
}

export async function generateQrDataUrl(
  value: string,
  size: number,
  errorCorrectionLevel: ErrorCorrectionLevel
): Promise<string> {
  return QRCode.toDataURL(value || ' ', {
    width: size,
    margin: 2,
    errorCorrectionLevel,
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
}

export async function downloadQrPng(
  value: string,
  fileName: string,
  errorCorrectionLevel: ErrorCorrectionLevel
): Promise<void> {
  const dataUrl = await generateQrDataUrl(value, 600, errorCorrectionLevel);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${fileName.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

let sharedAudioCtx: AudioContext | null = null;

export function playStepBeep(isNewProduct = false): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const oscillator = sharedAudioCtx.createOscillator();
    const gainNode = sharedAudioCtx.createGain();

    oscillator.type = 'sine';
    // Distinct higher pitch when transitioning to a new product code
    oscillator.frequency.setValueAtTime(isNewProduct ? 1046.5 : 880, now);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    oscillator.connect(gainNode);
    gainNode.connect(sharedAudioCtx.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.1);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

export function getTotalTicksForItem(
  quantity: number,
  repeatByQuantity: boolean,
  qtyStep: number
): number {
  if (!repeatByQuantity) return 1;
  const safeQty = Math.max(1, quantity);
  const safeStep = Math.max(1, qtyStep);
  return Math.ceil(safeQty / safeStep);
}
