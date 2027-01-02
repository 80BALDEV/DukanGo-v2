import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface ShopQrBadgeProps {
  shopIdOrCode: string;
  ownerUid: string;
  size?: number;
  caption?: string;
}

/**
 * Offline client-side QR code badge for Shopkeeper verification.
 * Uses the same local `qrcode` generator as the Rider Digital ID Card.
 */
export const ShopQrBadge: React.FC<ShopQrBadgeProps> = ({
  shopIdOrCode,
  ownerUid,
  size = 104,
  caption = 'Scan for shop verification',
}) => {
  const payload = JSON.stringify({
    type: 'DUKANGO_SHOP',
    id: shopIdOrCode,
    uid: ownerUid,
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: Math.max(240, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0A0A0A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  return (
    <div className="flex flex-col items-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Shop verification QR for ${shopIdOrCode}`}
            width={size}
            height={size}
            style={{ width: size, height: size }}
            className="block rounded-md bg-white"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="rounded-md dg-shimmer"
          />
        )}
      </div>
      {caption && (
        <span className="mt-1 text-[10px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
          {caption}
        </span>
      )}
    </div>
  );
};
