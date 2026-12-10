import { useState } from 'react';
import { Clock, Mail, MapPin, Phone, Send, CheckCircle2 } from 'lucide-react';
import Button from '../components/common/Button';
import Container from '../components/common/Container';
import Input from '../components/common/Input';
import Textarea from '../components/common/Textarea';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/contact.css';

const INITIAL_FORM = { fullName: '', email: '', subject: '', message: '' };
const CONTACT_DETAILS = [
  { icon: MapPin, label: 'Office', value: 'Kigali, Rwanda', note: 'Serving routes nationwide' },
  { icon: Phone, label: 'Phone', value: '+250 788 000 000', note: 'Customer support line' },
  { icon: Mail, label: 'Email', value: 'support@smartmove.rw', note: 'We reply as soon as possible' },
  { icon: Clock, label: 'Working hours', value: 'Mon - Sat, 07:00 - 18:00', note: 'Central Africa Time (CAT)' },
];

function validate(form) {
  const errors = {};
  if (!form.fullName.trim()) errors.fullName = 'Enter your full name.';
  if (!form.email.trim()) errors.email = 'Enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
  if (!form.subject.trim()) errors.subject = 'Enter a subject.';
  if (!form.message.trim()) errors.message = 'Enter your message.';
  else if (form.message.trim().length < 10) errors.message = 'Your message should be at least 10 characters.';
  return errors;
}

export default function Contact() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (submitted) setSubmitted(false);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate(form);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); setSubmitted(false); return; }
    setErrors({});
    setSubmitted(true);
    setForm(INITIAL_FORM);
  }

  return (
    <div className="sm-contact">
      <section className="sm-contact-hero">
        <div className="sm-contact-hero__bg" aria-hidden="true">
          <img src={BUS_IMAGES.city.src} alt={BUS_IMAGES.city.alt} loading="eager" fetchpriority="high" decoding="async" />
          <div className="sm-contact-hero__overlay" />
        </div>
        <Container>
          <div className="sm-contact-hero__inner">
            <span className="sm-contact-kicker">Contact SmartMove</span>
            <h1 className="sm-contact-title">We’re here to help you travel better</h1>
            <p className="sm-contact-lead">Questions about routes, bookings, operators or partnerships? Send us a message and our team will assist you.</p>
          </div>
        </Container>
      </section>

      <section className="sm-contact-body">
        <Container>
          <div className="sm-contact-grid">
            <div>
              <div className="sm-contact-card">
                <h2 className="text-xl font-extrabold text-[#172337]" style={{ fontFamily: '"Plus Jakarta Sans", Inter, sans-serif' }}>Get in touch</h2>
                <p className="mt-2 text-sm leading-6 text-[#667085]">Reach SmartMove through the channels below. We support passengers, operators and partners.</p>
                <div className="sm-contact-info">
                  {CONTACT_DETAILS.map((detail) => {
                    const Icon = detail.icon;
                    return (
                      <div key={detail.label} className="sm-contact-info__item">
                        <span className="sm-contact-info__icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <div>
                          <p className="sm-contact-info__label">{detail.label}</p>
                          <p className="sm-contact-info__value">{detail.value}</p>
                          <p className="sm-contact-info__note">{detail.note}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="sm-contact-photo">
                <img src={BUS_IMAGES.terminal.src} alt={BUS_IMAGES.terminal.alt} loading="lazy" decoding="async" />
              </div>
            </div>

            <div className="sm-contact-form">
              <h2>Send a message</h2>
              <p className="mt-1 text-sm">All fields are required. We’ll use your details only to respond to your request.</p>

              {submitted && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p><strong>Message received.</strong> Thank you for contacting SmartMove. We’ll get back to you soon.</p>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Full name" placeholder="e.g. Aline Uwase" required value={form.fullName} onChange={(event) => updateField('fullName', event.target.value)} error={errors.fullName} autoComplete="name" />
                  <Input label="Email address" type="email" placeholder="you@example.com" required value={form.email} onChange={(event) => updateField('email', event.target.value)} error={errors.email} autoComplete="email" />
                </div>
                <Input label="Subject" placeholder="How can we help?" required value={form.subject} onChange={(event) => updateField('subject', event.target.value)} error={errors.subject} />
                <Textarea label="Message" placeholder="Tell us more about your question or feedback..." required rows={6} value={form.message} onChange={(event) => updateField('message', event.target.value)} error={errors.message} />
                <div className="flex flex-col items-start gap-3 border-t border-primary-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-primary-400">Your information is handled with care.</p>
                  <Button type="submit" variant="primary"><Send className="h-4 w-4" aria-hidden="true" /> Send message</Button>
                </div>
              </form>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
