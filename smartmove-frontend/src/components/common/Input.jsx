import { forwardRef, useId } from 'react';

const Input = forwardRef(function Input(
  {
    label,
    id,
    error,
    hint,
    icon: Icon,
    trailing,
    required = false,
    className = '',
    containerClassName = '',
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-semibold text-primary-900"
        >
          {label}
          {required && <span className="ml-0.5 text-accent-500">*</span>}
        </label>
      )}

      <div className="relative">
        {Icon && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-primary-400">
            <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`h-11 w-full rounded-xl border bg-white text-sm text-primary-900 shadow-sm outline-none transition placeholder:text-primary-400 focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15 ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${trailing ? 'pr-11' : 'pr-3.5'} ${
            error
              ? 'border-red-300 focus:border-red-500 focus:ring-red-500/15'
              : 'border-primary-200'
          } ${className}`}
          {...props}
        />
        {trailing && (
          <span className="absolute inset-y-0 right-0 flex items-center pr-1.5">{trailing}</span>
        )}
      </div>

      {error ? (
        <p id={`${inputId}-error`} className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-primary-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
