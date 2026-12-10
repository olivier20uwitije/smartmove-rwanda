import { ArrowRight, Building2, CheckCircle2, Eye, HeartHandshake, Route, ShieldCheck, Target, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import Container from '../components/common/Container';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/about.css';

const VALUES = [
  { icon: ShieldCheck, title: 'Reliability', description: 'Clear schedules, trusted operators and dependable travel information.' },
  { icon: HeartHandshake, title: 'Customer care', description: 'A booking experience designed around passenger needs and clarity.' },
  { icon: Route, title: 'Connection', description: 'Linking Rwanda’s cities and communities through better transport access.' },
];

export default function About() {
  return (
    <div className="sm-about">
      <section className="sm-about-hero">
        <div className="sm-about-hero__bg" aria-hidden="true">
          <img src={BUS_IMAGES.fleet.src} alt={BUS_IMAGES.fleet.alt} loading="eager" fetchpriority="high" decoding="async" />
          <div className="sm-about-hero__overlay" />
        </div>
        <Container>
          <div className="sm-about-hero__inner">
            <span className="sm-about-kicker">About SmartMove</span>
            <h1 className="sm-about-title">Making bus travel across Rwanda simpler, safer and more connected.</h1>
            <p className="sm-about-lead">SmartMove Rwanda brings passengers, transport companies and routes into one modern platform for easier booking and better travel decisions.</p>
          </div>
        </Container>
      </section>

      <section className="sm-about-section">
        <Container>
          <div className="sm-about-grid">
            <div>
              <span className="inline-flex items-center gap-2 text-[#ff6a00] text-xs font-extrabold tracking-[0.16em] uppercase mb-3">Who we are</span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#172337] tracking-tight" style={{ fontFamily: '"Plus Jakarta Sans", Inter, sans-serif' }}>Built for Rwanda’s transport future</h2>
              <div className="mt-5 space-y-4 text-[#667085] leading-7">
                <p>SmartMove is a digital platform that helps people find intercity bus trips, compare operators and book with confidence. We make route information clear and accessible from search to boarding.</p>
                <p>For transport companies, SmartMove provides tools to manage routes, schedules, buses, bookings and teams through role-based dashboards.</p>
                <p>Our goal is simple: reduce friction in bus travel while supporting professional transport operations across Rwanda.</p>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {["Clear trip search and booking", "Trusted operator information", "Digital ticket experience", "Tools for transport teams"].map((item) => (
                  <div key={item} className="flex items-start gap-2 text-sm text-[#334155]"><CheckCircle2 className="h-4 w-4 text-[#ff6a00] mt-0.5" />{item}</div>
                ))}
              </div>
            </div>
            <div className="sm-about-photo">
              <img src={BUS_IMAGES.terminal.src} alt={BUS_IMAGES.terminal.alt} loading="lazy" decoding="async" />
            </div>
          </div>
        </Container>
      </section>

      <section className="sm-about-section sm-about-section--muted">
        <Container>
          <div className="grid gap-4 md:grid-cols-2 mb-8">
            <div className="sm-about-card">
              <span className="sm-about-value__icon"><Target className="h-5 w-5" /></span>
              <h3 className="text-xl font-extrabold text-[#172337]">Our mission</h3>
              <p className="mt-3 text-[#667085] leading-7">To make bus travel in Rwanda easy to discover, compare and book through a reliable digital experience.</p>
            </div>
            <div className="sm-about-card">
              <span className="sm-about-value__icon"><Eye className="h-5 w-5" /></span>
              <h3 className="text-xl font-extrabold text-[#172337]">Our vision</h3>
              <p className="mt-3 text-[#667085] leading-7">A connected Rwanda where every traveler can plan bus journeys with confidence and every operator can serve customers professionally.</p>
            </div>
          </div>
          <div className="sm-about-values">
            {VALUES.map((value) => {
              const Icon = value.icon;
              return (
                <div key={value.title} className="sm-about-value">
                  <div className="sm-about-value__icon"><Icon className="h-5 w-5" /></div>
                  <h3>{value.title}</h3>
                  <p>{value.description}</p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="sm-about-section">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="sm-about-card">
              <div className="flex items-center gap-3 mb-4"><span className="sm-about-value__icon" style={{marginBottom:0}}><Users className="h-5 w-5" /></span><div><h3 className="text-lg font-extrabold text-[#172337]">For passengers</h3><p className="text-xs text-[#667085]">Plan and travel with confidence</p></div></div>
              <ul className="space-y-3">{['Search routes and schedules in one place.','Compare fares and available seats.','Book and manage trips digitally.','Get clear trip information before travel.'].map((item)=><li key={item} className="flex gap-2 text-sm text-[#475569]"><CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5" />{item}</li>)}</ul>
            </div>
            <div className="sm-about-card">
              <div className="flex items-center gap-3 mb-4"><span className="sm-about-value__icon" style={{marginBottom:0}}><Building2 className="h-5 w-5" /></span><div><h3 className="text-lg font-extrabold text-[#172337]">For transport companies</h3><p className="text-xs text-[#667085]">Operate with better visibility</p></div></div>
              <ul className="space-y-3">{['Present routes and schedules professionally.','Manage buses, staff and bookings.','Track operations through role-based dashboards.','Serve passengers with a modern digital channel.'].map((item)=><li key={item} className="flex gap-2 text-sm text-[#475569]"><CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5" />{item}</li>)}</ul>
            </div>
          </div>
        </Container>
      </section>

      <section className="sm-about-cta">
        <Container>
          <div className="sm-about-cta__box">
            <div className="sm-about-cta__content">
              <span className="sm-about-kicker">Start your journey</span>
              <h2>Ready to travel smarter?</h2>
              <p>Search routes, compare trips and book your next bus journey with SmartMove Rwanda.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/trips" className="inline-flex items-center gap-2 rounded-xl bg-[#ff6a00] px-5 py-3 text-sm font-bold text-white hover:bg-[#e85f00] transition">Find a trip <ArrowRight className="h-4 w-4" /></Link>
                <Link to="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/15 transition">Contact us</Link>
              </div>
            </div>
            <div className="sm-about-cta__media"><img src={BUS_IMAGES.city.src} alt={BUS_IMAGES.city.alt} loading="lazy" decoding="async" /></div>
          </div>
        </Container>
      </section>
    </div>
  );
}
