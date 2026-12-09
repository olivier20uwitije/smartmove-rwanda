import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function TicketQRCode({ value, size = 180 }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    if (!value) { setSrc(''); return undefined; }
    QRCode.toDataURL(String(value), { width: size, margin: 1, color: { dark: '#172B4D', light: '#FFFFFF' } })
      .then((url) => { if (active) setSrc(url); })
      .catch(() => { if (active) setSrc(''); });
    return () => { active = false; };
  }, [value, size]);

  if (!value) return null;
  if (!src) return <div className="flex h-[180px] w-[180px] items-center justify-center rounded-xl bg-surface-muted text-xs text-primary-500">Generating QR...</div>;
  return <img src={src} alt="Ticket QR code" width={size} height={size} className="rounded-xl border border-primary-100 bg-white p-2" />;
}
