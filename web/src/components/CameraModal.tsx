import React, { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface CameraModalProps {
  title: string;
  subtitle: string;
  onCapture: (base64Jpeg: string) => void;
  onClose: () => void;
}

export const CameraModal: React.FC<CameraModalProps> = ({ title, subtitle, onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          setReady(true);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Camera permission denied');
      });

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const takeSnapshot = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    const base64 = dataUrl.split(',')[1] || '';
    onCapture(base64);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center justify-between bg-slate-900/90 px-4 py-3 border-b border-slate-800">
        <div>
          <h2 className="text-base font-bold text-white">{title}</h2>
          <p className="text-xs text-slate-300">{subtitle}</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          aria-label="Close camera"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {error ? (
          <div className="max-w-sm rounded-xl bg-red-950/80 border border-red-700 p-6 text-center">
            <p className="text-sm text-red-200 mb-3">{error}</p>
            <p className="text-xs text-slate-300">
              Live camera is required (gallery uploads are disabled to prevent cheating).
            </p>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {!error && (
        <div className="flex justify-center bg-slate-900/90 py-5 border-t border-slate-800">
          <button
            onClick={takeSnapshot}
            disabled={!ready}
            className="flex items-center gap-2 rounded-full bg-emerald-500 px-6 py-3 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Camera className="h-5 w-5" />
            Capture Live Proof
          </button>
        </div>
      )}
    </div>
  );
};
