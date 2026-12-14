import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface QrCodeModalProps {
  title: string;
  subtitle: string;
  url: string;
  onClose: () => void;
}

export function QrCodeModal({ title, subtitle, url, onClose }: QrCodeModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: 260,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((generated) => {
        if (active) setDataUrl(generated);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="Scannable QR code for PeerVerse"
              className="w-52 h-52 rounded-lg bg-white p-2 border border-slate-200"
            />
          ) : (
            <div className="w-52 h-52 rounded-lg bg-slate-100 flex items-center justify-center text-sm text-slate-500">
              Generating QR...
            </div>
          )}
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-600 text-center">
            <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Scan with any phone camera — works over Wi-Fi or mobile data.</span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={url}
            className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 text-slate-700 truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center p-2.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0"
            title="Open link in new tab"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}
