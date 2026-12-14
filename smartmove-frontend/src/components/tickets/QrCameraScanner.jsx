import { useEffect, useRef, useState } from 'react';
import { CameraOff, RefreshCw, ScanLine, TriangleAlert, X } from 'lucide-react';

const BARCODE_DETECTOR_SUPPORTED =
  typeof window !== 'undefined' && 'BarcodeDetector' in window;

function describeCameraError(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was denied. Allow camera access in your browser settings, then try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found on this device. Enter the ticket number manually instead.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The camera is busy or unavailable. Close other apps using the camera and try again.';
    case 'OverconstrainedError':
      return 'This camera cannot be used for scanning. Try another device or enter the ticket number manually.';
    default:
      return 'The camera could not be started. Check your permissions and try again.';
  }
}

export default function QrCameraScanner({ onScan, onCancel }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const timerRef = useRef(null);
  const finishedRef = useRef(false);
  const onScanRef = useRef(onScan);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('starting');
  const [error, setError] = useState('');

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let cancelled = false;
    finishedRef.current = false;

    async function start() {
      setStatus('starting');
      setError('');

      if (!window.isSecureContext) {
        setStatus('error');
        setError(
          'Camera scanning requires a secure HTTPS connection (or localhost). Open SmartMove over HTTPS and try again.',
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('This browser cannot access the camera. Enter the ticket number manually instead.');
        return;
      }

      if (!BARCODE_DETECTOR_SUPPORTED) {
        setStatus('unsupported');
        setError(
          'This browser does not support in-app QR scanning. Enter the ticket number manually or use your device camera app.',
        );
        return;
      }

      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        try {
          detectorRef.current = new window.BarcodeDetector();
        } catch {
          setStatus('unsupported');
          setError(
            'QR detection is unavailable in this browser. Enter the ticket number manually instead.',
          );
          return;
        }
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            /* autoplay can be blocked; the stream still renders */
          }
        }

        setStatus('scanning');

        timerRef.current = window.setInterval(async () => {
          if (finishedRef.current || !detectorRef.current || !videoRef.current) return;
          if (videoRef.current.readyState < 2) return;
          try {
            const codes = await detectorRef.current.detect(videoRef.current);
            const value = codes?.[0]?.rawValue;
            if (value) {
              finishedRef.current = true;
              if (timerRef.current) window.clearInterval(timerRef.current);
              timerRef.current = null;
              onScanRef.current?.(value);
            }
          } catch {
            /* transient frame detection errors are safe to ignore */
          }
        }, 350);
      } catch (cameraError) {
        if (cancelled) return;
        setStatus('error');
        setError(describeCameraError(cameraError));
      }
    }

    start();

    return () => {
      cancelled = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [attempt]);

  const failed = status === 'error' || status === 'unsupported';

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-primary-950">
        {failed ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-6 py-8 text-center text-primary-200">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-secondary-300">
              {status === 'unsupported' ? (
                <CameraOff className="h-7 w-7" aria-hidden="true" />
              ) : (
                <TriangleAlert className="h-7 w-7" aria-hidden="true" />
              )}
            </span>
            <p className="mt-4 max-w-sm text-sm leading-6 text-white">{error}</p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              className="aspect-[4/3] w-full object-cover"
              playsInline
              muted
              autoPlay
              aria-label="Camera preview for QR ticket scanning"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-44 w-44 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(15,24,38,0.45)]">
                <span className="absolute -top-1.5 -left-1.5 h-5 w-5 rounded-tl-lg border-t-4 border-l-4 border-secondary-400" />
                <span className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-tr-lg border-t-4 border-r-4 border-secondary-400" />
                <span className="absolute -bottom-1.5 -left-1.5 h-5 w-5 rounded-bl-lg border-b-4 border-l-4 border-secondary-400" />
                <span className="absolute -right-1.5 -bottom-1.5 h-5 w-5 rounded-br-lg border-r-4 border-b-4 border-secondary-400" />
                <span className="absolute inset-x-6 top-1/2 h-0.5 animate-pulse bg-secondary-400/80" />
              </div>
            </div>
            <p className="absolute bottom-3 left-0 right-0 text-center text-xs font-semibold text-white/90">
              {status === 'starting' ? 'Starting camera...' : 'Align the ticket QR code inside the frame'}
            </p>
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary-500">
          <ScanLine className="h-4 w-4" aria-hidden="true" />
          {failed ? 'Manual entry always works' : 'Scanning uses your device camera'}
        </span>
        <div className="flex items-center gap-2">
          {failed && (
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-primary-200 bg-white px-3 text-sm font-semibold text-primary-800 transition hover:bg-primary-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-primary-900 px-3.5 text-sm font-semibold text-white transition hover:bg-primary-800"
          >
            <X className="h-4 w-4" aria-hidden="true" /> Close
          </button>
        </div>
      </div>
    </div>
  );
}
