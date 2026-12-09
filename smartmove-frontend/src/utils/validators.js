export function validateAccountForm(form) {
  const errors = {};

  if (!form.fullName.trim()) {
    errors.fullName = 'Enter your full name.';
  } else if (form.fullName.trim().length < 2) {
    errors.fullName = 'Enter at least 2 characters.';
  }

  if (!form.email.trim()) {
    errors.email = 'Enter your email address.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }

  if (!form.phone.trim()) {
    errors.phone = 'Enter your phone number.';
  } else if (!/^\+?[0-9\s-]{9,15}$/.test(form.phone.trim())) {
    errors.phone = 'Enter a valid phone number.';
  }

  if (!form.password) {
    errors.password = 'Create a password.';
  } else if (form.password.length < 8) {
    errors.password = 'Use at least 8 characters.';
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.';
  } else if (form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (!form.terms) {
    errors.terms = 'Accept the terms to continue.';
  }

  return errors;
}

export default { validateAccountForm };
