import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** SVG QR code for the join link. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: 'svg', margin: 1, color: { dark: '#0F1626', light: '#FFFFFF' } })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(''));
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={`QR code for ${value}`}
      className="overflow-hidden rounded-[18px] bg-paper p-2 shadow-doc"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
