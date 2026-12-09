import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import Button from '../common/Button';
import DateInput from '../common/DateInput';
import Select from '../common/Select';
import { CITY_NAMES, PASSENGER_OPTIONS } from '../../utils/constants';
import { getTodayISO } from '../../utils/format';

const DEFAULT_VALUES = {
  from: '',
  to: '',
  date: getTodayISO(),
  passengers: '1',
};

function validate(values) {
  const errors = {};

  if (!values.from) errors.from = 'Select a departure city.';
  if (!values.to) errors.to = 'Select a destination.';
  if (values.from && values.to && values.from === values.to) {
    errors.to = 'Departure and destination must be different.';
  }
  if (!values.date) {
    errors.date = 'Choose a travel date.';
  } else if (values.date < getTodayISO()) {
    errors.date = 'Travel date cannot be in the past.';
  }

  return errors;
}

export default function SearchForm({
  initialValues,
  onSubmit,
  title,
  description,
  submitLabel = 'Search Trips',
  className = '',
}) {
  const initialFrom = initialValues?.from ?? DEFAULT_VALUES.from;
  const initialTo = initialValues?.to ?? DEFAULT_VALUES.to;
  const initialDate = initialValues?.date ?? DEFAULT_VALUES.date;
  const initialPassengers = String(initialValues?.passengers ?? DEFAULT_VALUES.passengers);

  const [values, setValues] = useState({
    from: initialFrom,
    to: initialTo,
    date: initialDate,
    passengers: initialPassengers,
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setValues({
      from: initialFrom,
      to: initialTo,
      date: initialDate,
      passengers: initialPassengers,
    });
    setErrors({});
  }, [initialFrom, initialTo, initialDate, initialPassengers]);

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate(values);

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSubmit?.({ ...values, passengers: Number(values.passengers) });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={`rounded-2xl bg-white p-4 shadow-lift ring-1 ring-primary-100 sm:p-5 ${className}`}
    >
      {(title || description) && (
        <div className="mb-4">
          {title && <h2 className="font-display text-lg font-bold text-primary-900">{title}</h2>}
          {description && <p className="mt-1 text-sm text-primary-500">{description}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-3">
          <Select
            label="From"
            placeholder="Departure city"
            options={CITY_NAMES}
            value={values.from}
            onChange={(event) => updateField('from', event.target.value)}
            error={errors.from}
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            label="To"
            placeholder="Destination"
            options={CITY_NAMES}
            value={values.to}
            onChange={(event) => updateField('to', event.target.value)}
            error={errors.to}
          />
        </div>

        <div className="lg:col-span-2">
          <DateInput
            label="Travel date"
            min={getTodayISO()}
            value={values.date}
            onChange={(event) => updateField('date', event.target.value)}
            error={errors.date}
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            label="Passengers"
            options={PASSENGER_OPTIONS.map((count) => ({
              value: String(count),
              label: `${count} ${count === 1 ? 'passenger' : 'passengers'}`,
            }))}
            value={values.passengers}
            onChange={(event) => updateField('passengers', event.target.value)}
          />
        </div>

        <div className="lg:col-span-2">
          <Button type="submit" variant="accent" className="w-full">
            <Search className="h-4 w-4" aria-hidden="true" />
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
