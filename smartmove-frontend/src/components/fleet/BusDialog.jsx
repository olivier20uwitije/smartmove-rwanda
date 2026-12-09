import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import Button from '../common/Button';
import ErrorMessage from '../common/ErrorMessage';
import Input from '../common/Input';
import Modal from '../common/Modal';
import StatusBadge from '../dashboard/StatusBadge';
import * as busService from '../../services/bus.service';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = [...PHOTO_TYPES, 'application/pdf'];
const OPERATIONAL_OPTIONS = ['ACTIVE', 'INACTIVE', 'MAINTENANCE'];
const VERIFICATION_OPTIONS = ['VERIFIED', 'REJECTED', 'PENDING'];
const BUS_TYPES = ['Coach', 'Minibus', 'Large bus', 'Hiace', 'Coaster', 'Sprinter'];

const EMPTY_FORM = {
  plateNumber: '',
  manufacturer: '',
  model: '',
  busType: '',
  manufacturingYear: '',
  capacity: '',
  description: '',
  operationalStatus: 'ACTIVE',
  photo: null,
  document: null,
  removePhoto: false,
  removeDocument: false,
};

function formFromBus(bus) {
  return {
    ...EMPTY_FORM,
    plateNumber: bus?.plateNumber || '',
    manufacturer: bus?.manufacturer || '',
    model: bus?.model || '',
    busType: bus?.busType || '',
    manufacturingYear: bus?.manufacturingYear ? String(bus.manufacturingYear) : '',
    capacity: bus?.capacity ? String(bus.capacity) : '',
    description: bus?.description || '',
    operationalStatus: bus?.operationalStatus || 'ACTIVE',
  };
}

function validate(form) {
  const errors = {};
  const plate = form.plateNumber.trim().toUpperCase();

  if (!plate) {
    errors.plateNumber = 'Plate number is required.';
  } else if (!/^[A-Z0-9][A-Z0-9 -]{2,29}$/.test(plate)) {
    errors.plateNumber = 'Enter a valid plate number.';
  }

  const capacity = Number(form.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
    errors.capacity = 'Capacity must be a whole number between 1 and 100.';
  }

  if (form.manufacturingYear) {
    const year = Number(form.manufacturingYear);
    const maxYear = new Date().getFullYear() + 1;
    if (!Number.isInteger(year) || year < 1980 || year > maxYear) {
      errors.manufacturingYear = `Enter a year between 1980 and ${maxYear}.`;
    }
  }

  if (form.photo && !PHOTO_TYPES.includes(form.photo.type)) {
    errors.photo = 'Use a JPEG, PNG or WebP image.';
  } else if (form.photo && form.photo.size > MAX_FILE_BYTES) {
    errors.photo = 'The photo must be 5 MB or smaller.';
  }

  if (form.document && !DOCUMENT_TYPES.includes(form.document.type)) {
    errors.document = 'Use a PDF, JPEG, PNG or WebP file.';
  } else if (form.document && form.document.size > MAX_FILE_BYTES) {
    errors.document = 'The document must be 5 MB or smaller.';
  }

  return errors;
}

function DetailRow({ label, value }) {
  return (
    <div className="rounded-xl bg-surface-muted px-3 py-2.5">
      <dt className="text-[11px] font-bold uppercase tracking-wide text-primary-400">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-primary-900">{value || '—'}</dd>
    </div>
  );
}

function FileLink({ href, icon: Icon, children }) {
  if (!href) return <span className="text-sm text-primary-400">Not uploaded</span>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-secondary-700 hover:underline"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {children}
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}

export default function BusDialog({ open, mode, bus, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [requestError, setRequestError] = useState('');
  const [saving, setSaving] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState('VERIFIED');
  const [verificationNotes, setVerificationNotes] = useState('');

  const isReview = mode === 'review';
  const isCreate = mode === 'create';
  const photoPreview = useMemo(
    () => (form.photo ? URL.createObjectURL(form.photo) : busService.assetUrl(bus?.photoUrl)),
    [form.photo, bus?.photoUrl],
  );

  useEffect(
    () => () => {
      if (form.photo && photoPreview?.startsWith('blob:')) {
        URL.revokeObjectURL(photoPreview);
      }
    },
    [form.photo, photoPreview],
  );

  useEffect(() => {
    if (!open) {
      setForm(EMPTY_FORM);
      setErrors({});
      setRequestError('');
      return;
    }

    setForm(formFromBus(bus));
    setErrors({});
    setRequestError('');
    setSaving(false);
    setVerificationStatus(
      bus?.verificationStatus === 'PENDING' || !bus?.verificationStatus
        ? 'VERIFIED'
        : bus.verificationStatus,
    );
    setVerificationNotes(bus?.verificationNotes || '');
  }, [open, bus, mode]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit() {
    setRequestError('');

    if (isReview) {
      setSaving(true);
      try {
        const updated = await busService.verifyBus(
          bus.id,
          verificationStatus,
          verificationNotes.trim(),
        );
        onSaved(
          updated,
          verificationStatus === 'VERIFIED'
            ? 'Bus verified successfully.'
            : verificationStatus === 'REJECTED'
              ? 'Bus registration rejected.'
              : 'Bus verification moved back to pending.',
        );
        onClose();
      } catch (error) {
        setRequestError(error.message);
      } finally {
        setSaving(false);
      }
      return;
    }

    const nextErrors = validate(form);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        plateNumber: form.plateNumber.trim().toUpperCase(),
      };
      const updated = isCreate
        ? await busService.createBus(payload)
        : await busService.updateBus(bus.id, payload);
      onSaved(
        updated,
        isCreate
          ? 'Bus registered successfully and submitted for admin verification.'
          : 'Bus details updated successfully.',
      );
      onClose();
    } catch (error) {
      setRequestError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const title = isCreate
    ? 'Register a new bus'
    : isReview
      ? `Review ${bus?.plateNumber || 'bus'}`
      : `Edit ${bus?.plateNumber || 'bus'}`;

  const description = isCreate
    ? 'Add the bus details and documents. New buses remain hidden from passengers until an administrator verifies them.'
    : isReview
      ? 'Check the submitted details and set the registration verification outcome.'
      : 'Update vehicle details, documents and operational readiness.';

  const submitLabel = isReview
    ? verificationStatus === 'VERIFIED'
      ? 'Approve bus'
      : verificationStatus === 'REJECTED'
        ? 'Reject registration'
        : 'Save as pending'
    : isCreate
      ? 'Register bus'
      : 'Save changes';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant={isReview && verificationStatus === 'REJECTED' ? 'accent' : 'primary'}
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? 'Saving...' : submitLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {requestError && <ErrorMessage title="Could not save bus" message={requestError} />}

        {isReview ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={bus?.verificationStatus || 'PENDING'} />
              <StatusBadge status={bus?.operationalStatus || 'ACTIVE'} />
              {!bus?.companyVerified && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-100">
                  Company not approved
                </span>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3">
              <DetailRow label="Plate number" value={bus?.plateNumber} />
              <DetailRow label="Operator" value={bus?.company} />
              <DetailRow
                label="Vehicle"
                value={[bus?.manufacturer, bus?.model].filter(Boolean).join(' ') || bus?.busType}
              />
              <DetailRow label="Type" value={bus?.busType} />
              <DetailRow label="Manufacturing year" value={bus?.manufacturingYear} />
              <DetailRow label="Capacity" value={bus?.capacity ? `${bus.capacity} seats` : null} />
            </dl>

            {bus?.description && (
              <div className="rounded-xl border border-primary-100 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  Description
                </p>
                <p className="mt-1 text-sm leading-6 text-primary-700">{bus.description}</p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-primary-100 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  <ImageIcon className="h-3.5 w-3.5" /> Bus photo
                </p>
                <div className="mt-2">
                  <FileLink
                    href={busService.assetUrl(bus?.photoUrl)}
                    icon={ImageIcon}
                  >
                    View photo
                  </FileLink>
                </div>
              </div>
              <div className="rounded-xl border border-primary-100 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-primary-400">
                  <FileText className="h-3.5 w-3.5" /> Registration document
                </p>
                <div className="mt-2">
                  <FileLink
                    href={busService.assetUrl(bus?.documentUrl)}
                    icon={FileText}
                  >
                    View document
                  </FileLink>
                </div>
              </div>
            </div>

            {bus?.verificationNotes && (
              <div className="rounded-xl bg-surface-muted px-4 py-3 text-sm text-primary-600">
                <span className="font-semibold text-primary-900">Previous notes: </span>
                {bus.verificationNotes}
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-primary-100 p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-primary-900">
                <ShieldCheck className="h-4 w-4 text-secondary-600" /> Verification decision
              </p>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                  Outcome
                </span>
                <select
                  value={verificationStatus}
                  onChange={(event) => setVerificationStatus(event.target.value)}
                  className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                >
                  {VERIFICATION_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                  Review notes
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={verificationNotes}
                  onChange={(event) => setVerificationNotes(event.target.value)}
                  placeholder="Explain the decision or list what needs correcting..."
                  className="w-full rounded-xl border border-primary-200 bg-white px-3.5 py-2.5 text-sm text-primary-900 outline-none placeholder:text-primary-400 focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Plate number"
                required
                value={form.plateNumber}
                onChange={(event) => updateField('plateNumber', event.target.value)}
                placeholder="e.g. RAA 100A"
                error={errors.plateNumber}
                autoFocus
              />
              <Input
                label="Manufacturer"
                value={form.manufacturer}
                onChange={(event) => updateField('manufacturer', event.target.value)}
                placeholder="e.g. Toyota"
                maxLength={120}
              />
              <Input
                label="Model"
                value={form.model}
                onChange={(event) => updateField('model', event.target.value)}
                placeholder="e.g. Coaster"
                maxLength={100}
              />
              <div>
                <Input
                  label="Bus type"
                  value={form.busType}
                  onChange={(event) => updateField('busType', event.target.value)}
                  placeholder="e.g. Minibus"
                  list="smartmove-bus-types"
                  maxLength={80}
                />
                <datalist id="smartmove-bus-types">
                  {BUS_TYPES.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
              </div>
              <Input
                label="Manufacturing year"
                type="number"
                min="1980"
                max={new Date().getFullYear() + 1}
                value={form.manufacturingYear}
                onChange={(event) => updateField('manufacturingYear', event.target.value)}
                placeholder="e.g. 2021"
                error={errors.manufacturingYear}
              />
              <Input
                label="Capacity"
                type="number"
                min="1"
                max="100"
                required
                value={form.capacity}
                onChange={(event) => updateField('capacity', event.target.value)}
                placeholder="Number of seats"
                error={errors.capacity}
              />
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                  Operational status
                </span>
                <select
                  value={form.operationalStatus}
                  onChange={(event) => updateField('operationalStatus', event.target.value)}
                  className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                >
                  {OPERATIONAL_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                  Description
                </span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(event) => updateField('description', event.target.value)}
                  placeholder="Optional notes about the vehicle, features or ownership..."
                  className="w-full rounded-xl border border-primary-200 bg-white px-3.5 py-2.5 text-sm text-primary-900 outline-none placeholder:text-primary-400 focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                />
              </label>
            </div>

            {!isCreate && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-muted px-4 py-3">
                <span className="text-xs font-semibold text-primary-500">Verification</span>
                <StatusBadge status={bus?.verificationStatus || 'PENDING'} />
                {bus?.verificationNotes && (
                  <span className="text-xs text-primary-500">{bus.verificationNotes}</span>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-primary-100 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-primary-900">
                  <ImageIcon className="h-4 w-4 text-primary-500" /> Bus photo
                </p>
                {photoPreview && (
                  <img
                    src={photoPreview}
                    alt="Bus preview"
                    className="mt-3 h-28 w-full rounded-lg object-cover"
                  />
                )}
                <input
                  type="file"
                  accept={PHOTO_TYPES.join(',')}
                  onChange={(event) => updateField('photo', event.target.files?.[0] || null)}
                  className="mt-3 block w-full text-xs text-primary-500 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-primary-700"
                />
                <p className="mt-1.5 text-[11px] text-primary-400">JPEG, PNG or WebP · max 5 MB</p>
                {errors.photo && <p className="mt-1 text-xs font-medium text-red-600">{errors.photo}</p>}
                {!isCreate && bus?.photoUrl && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-primary-500">
                    <input
                      type="checkbox"
                      checked={form.removePhoto}
                      onChange={(event) => updateField('removePhoto', event.target.checked)}
                    />
                    Remove current photo
                  </label>
                )}
              </div>

              <div className="rounded-xl border border-primary-100 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-primary-900">
                  <FileText className="h-4 w-4 text-primary-500" /> Registration document
                </p>
                {!isCreate && bus?.documentUrl && (
                  <div className="mt-2">
                    <FileLink
                      href={busService.assetUrl(bus.documentUrl)}
                      icon={FileText}
                    >
                      Current document
                    </FileLink>
                  </div>
                )}
                <input
                  type="file"
                  accept={DOCUMENT_TYPES.join(',')}
                  onChange={(event) => updateField('document', event.target.files?.[0] || null)}
                  className="mt-3 block w-full text-xs text-primary-500 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-primary-700"
                />
                <p className="mt-1.5 text-[11px] text-primary-400">PDF, JPEG, PNG or WebP · max 5 MB</p>
                {errors.document && (
                  <p className="mt-1 text-xs font-medium text-red-600">{errors.document}</p>
                )}
                {!isCreate && bus?.documentUrl && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-primary-500">
                    <input
                      type="checkbox"
                      checked={form.removeDocument}
                      onChange={(event) => updateField('removeDocument', event.target.checked)}
                    />
                    Remove current document
                  </label>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
