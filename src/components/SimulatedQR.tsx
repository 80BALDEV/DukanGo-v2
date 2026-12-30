import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface SimulatedQRProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Generates a real, scannable UPI QR code data URL entirely client-side
 * (no external network calls). Locked to the exact `am=` rupee amount in the UPI URI.
 */
export const SimulatedQR: React.FC<SimulatedQRProps> = ({ value, size = 180, label }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    QRCode.toDataURL(value, {
      width: Math.max(240, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A0A0A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="keep-light inline-flex flex-col items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
      {failed ? (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center rounded-xl bg-neutral-100 p-3 text-center text-xs font-semibold text-neutral-500"
        >
          Unable to generate QR. Check UPI ID.
        </div>
      ) : dataUrl ? (
        <img
          src={dataUrl}
          alt={label || 'UPI Payment QR Code'}
          width={size}
          height={size}
          className="rounded-lg bg-white"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="animate-pulse rounded-xl bg-neutral-100"
        />
      )}
      {label && (
        <span className="max-w-full break-all text-center font-mono text-[11px] font-semibold text-neutral-700">
          {label}
        </span>
      )}
    </div>
  );
};
