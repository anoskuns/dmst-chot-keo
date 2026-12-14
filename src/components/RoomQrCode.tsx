import { useEffect, useState } from 'react';
import { Check, Download } from 'lucide-react';
import QRCode from 'qrcode';

interface RoomQrCodeProps {
  inviteLink: string;
  roomCode: string;
  roomTitle?: string;
  size?: number;
}

export function RoomQrCode({
  inviteLink,
  roomCode,
  roomTitle,
  size = 152,
}: RoomQrCodeProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inviteLink, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [inviteLink]);

  const handleDownloadQr = async () => {
    if (!qrDataUrl) return;
    try {
      const img = new Image();
      img.src = qrDataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Không thể tải ảnh QR'));
      });

      const canvas = document.createElement('canvas');
      const W = 640;
      const H = 760;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White card background with subtle border
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.strokeRect(16, 16, W - 32, H - 32);

      // Title
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = '700 28px "Be Vietnam Pro", system-ui, sans-serif';
      const displayTitle = (roomTitle || 'Chốt Kèo').trim();
      const shortTitle = displayTitle.length > 32 ? `${displayTitle.slice(0, 31)}…` : displayTitle;
      ctx.fillText(shortTitle, W / 2, 76);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 19px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText('Quét mã QR bằng camera điện thoại để vào phòng', W / 2, 112);

      // QR code centered
      const qrSize = 468;
      ctx.drawImage(img, (W - qrSize) / 2, 138, qrSize, qrSize);

      // Room code pill
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      const pillW = 300;
      const pillH = 62;
      const pillX = (W - pillW) / 2;
      const pillY = 624;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '600 15px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText('MÃ PHÒNG', W / 2, pillY + 23);

      ctx.fillStyle = '#0f172a';
      ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(roomCode.toUpperCase(), W / 2, pillY + 52);

      // Footer
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 15px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText('Chốt Kèo · Không cần tải app hay đăng nhập', W / 2, 722);

      const safeCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'ROOM';
      const link = document.createElement('a');
      link.download = `chotkeo-qr-${safeCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2000);
    } catch {
      // Fallback: download raw QR data URL
      const safeCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'ROOM';
      const link = document.createElement('a');
      link.download = `chotkeo-qr-${safeCode}.png`;
      link.href = qrDataUrl;
      link.click();
    }
  };

  return (
    <div className="flex flex-col items-center gap-2 shrink-0">
      <div className="rounded-2xl bg-white border border-slate-200 p-2.5 shadow-2xs">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Mã QR vào phòng ${roomCode}`}
            width={size}
            height={size}
            className="block rounded-lg"
            style={{ width: size, height: size }}
          />
        ) : (
          <div
            aria-label="Đang tạo mã QR"
            className="rounded-lg bg-slate-100 animate-pulse"
            style={{ width: size, height: size }}
          />
        )}
      </div>

      <p className="text-[11px] font-medium text-slate-500">Quét để vào phòng</p>

      <button
        type="button"
        onClick={() => void handleDownloadQr()}
        disabled={!qrDataUrl}
        className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
      >
        {downloaded ? (
          <Check className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
        <span>{downloaded ? 'Đã tải QR' : 'Tải ảnh QR'}</span>
      </button>
    </div>
  );
}
