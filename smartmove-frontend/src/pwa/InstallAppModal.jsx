import { useState } from 'react';
import {
  BadgeCheck,
  Download,
  Home,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  TicketCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import { usePwaInstall } from './usePwaInstall';

const BENEFITS = [
  {
    icon: Zap,
    title: 'Faster access',
    description: 'Open SmartMove straight from your home screen in one tap.',
  },
  {
    icon: Smartphone,
    title: 'App-like experience',
    description: 'A full-screen, distraction-free view built for travel on the go.',
  },
  {
    icon: TicketCheck,
    title: 'Book and manage tickets',
    description: 'Search trips, reserve seats and review bookings on any device.',
  },
  {
    icon: WifiOff,
    title: 'Safe offline shell',
    description: 'Cached pages stay available, while live booking and payment always need internet.',
  },
];

function InstructionRow({ icon: Icon, title, children }) {
  return (
    <li className="flex gap-3 rounded-xl border border-primary-100 bg-white p-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-50 text-secondary-600">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm font-bold text-primary-900">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-primary-500">{children}</p>
      </div>
    </li>
  );
}

export default function InstallAppModal({ open, onClose }) {
  const { installed, canPrompt, isIos, isAndroid, promptInstall } = usePwaInstall();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function handleInstall() {
    setFeedback('');
    if (installed) {
      setFeedback('SmartMove is already installed on this device.');
      return;
    }
    if (!canPrompt) {
      setFeedback('Use the browser instructions below to add SmartMove to your device.');
      return;
    }
    setBusy(true);
    const { outcome } = await promptInstall();
    setBusy(false);
    if (outcome === 'accepted') {
      setFeedback('SmartMove is being installed. Look for it on your home screen or app list.');
    } else if (outcome === 'dismissed') {
      setFeedback('Installation was cancelled. You can try again whenever you are ready.');
    } else {
      setFeedback('Your browser did not start the installation. Follow the steps below instead.');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install the SmartMove app"
      description="Keep Rwanda's bus network one tap away on your phone, tablet or desktop."
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl bg-primary-900 p-4 text-white">
          <img
            src="/pwa-96x96.png"
            alt=""
            width="56"
            height="56"
            className="h-14 w-14 shrink-0 rounded-xl shadow-sm"
          />
          <div className="min-w-0">
            <p className="font-display text-base font-bold">SmartMove Rwanda</p>
            <p className="mt-0.5 text-xs text-primary-200">
              Book buses, manage tickets and travel with confidence.
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-secondary-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Secure, installable web app
            </p>
          </div>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2">
          {BENEFITS.map(({ icon: Icon, title, description }) => (
            <li key={title} className="rounded-xl border border-primary-100 bg-surface-muted p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-secondary-600 shadow-sm">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-sm font-bold text-primary-900">{title}</p>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-primary-500">{description}</p>
            </li>
          ))}
        </ul>

        {installed ? (
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-800">
            <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-sm font-semibold">
              SmartMove is already installed and running in standalone mode.
            </p>
          </div>
        ) : canPrompt ? (
          <Button onClick={handleInstall} disabled={busy} className="w-full">
            <Download className="h-4 w-4" aria-hidden="true" />
            {busy ? 'Starting installation...' : 'Install SmartMove'}
          </Button>
        ) : (
          <div className="rounded-xl border border-primary-100 bg-white p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-primary-400">
              Manual installation
            </p>
            <ul className="mt-2 space-y-2">
              {isIos ? (
                <>
                  <InstructionRow icon={Share} title="Open the Share menu">
                    Tap the Share icon in Safari's toolbar.
                  </InstructionRow>
                  <InstructionRow icon={Home} title="Add to Home Screen">
                    Scroll down, choose "Add to Home Screen", then tap "Add".
                  </InstructionRow>
                </>
              ) : isAndroid ? (
                <>
                  <InstructionRow icon={MoreVertical} title="Open the browser menu">
                    Tap the three-dot menu in Chrome or your browser.
                  </InstructionRow>
                  <InstructionRow icon={Home} title="Install or add to Home screen">
                    Choose "Install app" or "Add to Home screen", then confirm.
                  </InstructionRow>
                </>
              ) : (
                <>
                  <InstructionRow icon={Download} title="Check the address bar">
                    Look for an install icon in the address bar, or open the browser menu.
                  </InstructionRow>
                  <InstructionRow icon={Home} title="Install SmartMove">
                    Choose "Install SmartMove Rwanda" or "Create shortcut".
                  </InstructionRow>
                </>
              )}
            </ul>
            <p className="mt-2 text-[11px] leading-5 text-primary-400">
              Installation works best in Chrome, Edge, Samsung Internet and Safari on supported
              devices.
            </p>
          </div>
        )}

        {feedback && (
          <p className="rounded-xl bg-secondary-50 px-3 py-2 text-xs font-semibold leading-5 text-secondary-700">
            {feedback}
          </p>
        )}
      </div>
    </Modal>
  );
}
