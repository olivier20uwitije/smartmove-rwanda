import { forwardRef, useId } from 'react';

const Textarea = forwardRef(function Textarea(
  { label, id, error, hint, required = false, rows = 5, className = '', ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  const describedBy = error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={textareaId} className="mb-1.5 block text-sm font-semibold text-primary-900">
          {label}
          {required && <span className="ml-0.5 text-accent-500">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full resize-y rounded-xl border bg-white px-3.5 py-3 text-sm text-primary-900 shadow-sm outline-none transition placeholder:text-primary-400 focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15 ${
          error ? 'border-red-300 focus:border-red-500 focus:ring-red-500/15' : 'border-primary-200'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p id={`${textareaId}-error`} className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${textareaId}-hint`} className="mt-1.5 text-xs text-primary-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default Textarea;
