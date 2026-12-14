import { useState } from 'react';
import { Download } from 'lucide-react';
import Button from '../components/common/Button';
import InstallAppModal from './InstallAppModal';
import { usePwaInstall } from './usePwaInstall';

export default function PwaInstallButton({
  variant = 'ghost',
  size = 'sm',
  className = '',
  iconOnly = false,
  label = 'Install app',
  onInstalled,
}) {
  const { installed } = usePwaInstall();
  const [open, setOpen] = useState(false);

  if (installed) return null;

  function handleClose() {
    setOpen(false);
    if (onInstalled) onInstalled();
  }

  if (iconOnly) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={className}
          aria-label="Install the SmartMove app"
          title="Install app"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </button>
        <InstallAppModal open={open} onClose={handleClose} />
      </>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={() => setOpen(true)}
        aria-label="Install the SmartMove app"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
      </Button>
      <InstallAppModal open={open} onClose={handleClose} />
    </>
  );
}
