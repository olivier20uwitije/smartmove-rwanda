import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  BusFront,
  CalendarCheck,
  Clock,
  CreditCard,
  Landmark,
  MapPin,
  Play,
  Route as RouteIcon,
  Search,
  ShieldCheck,
  Star,
  Ticket,
  Users,
} from 'lucide-react';
import Container from '../components/common/Container';
import SearchForm from '../components/trips/SearchForm';
import { BUS_IMAGES, getBusImage } from '../utils/busImages';
import { fetchPopularRoutes } from '../services/routeService';
import { formatCurrency, formatDuration, getTodayISO } from '../utils/format';
import '../styles/pages/home.css';

const DESTINATIONS = [
  { name: 'Musanze', province: 'Northern Province', description: 'Gateway to Volcanoes National Park and mountain adventures.', image: BUS_IMAGES.highway },
  { name: 'Rubavu', province: 'Western Province', description: 'Lakeside city on Lake Kivu with scenic routes.', image: BUS_IMAGES.road },
  { name: 'Huye', province: 'Southern Province', description: 'Cultural heart of Rwanda and a key education hub.', image: BUS_IMAGES.intercity },
  { name: 'Rusizi', province: 'Western Province', description: 'Southwest gateway near Nyungwe and the Congo border.', image: BUS_IMAGES.terminal },
  { name: 'Nyagatare', province: 'Eastern Province', description: 'Fast-growing eastern city with strong business links.', image: BUS_IMAGES.city },
  { name: 'Karongi', province: 'Western Province', description: 'Peaceful lakeside stop along beautiful Lake Kivu.', image: BUS_IMAGES.routes },
];

const STEPS = [
  { icon: Search, title: 'Search your route', text: 'Choose origin, destination, date and passengers in one simple form.' },
  { icon: BusFront, title: 'Compare operators', text: 'Review schedules, fares and seat availability across trusted companies.' },
  { icon: CreditCard, title: 'Book securely', text: 'Reserve seats and pay through supported payment options.' },
  { icon: Ticket, title: 'Travel with confidence', text: 'Get your digital ticket and board with a smooth check-in experience.' },
];

const FEATURES = [
  { icon: ShieldCheck, title: 'Trusted operators', text: 'Travel with verified transport companies and clear trip information.' },
  { icon: CalendarCheck, title: 'Real schedules', text: 'Plan around up-to-date departures and practical route details.' },
  { icon: Users, title: 'Built for every traveler', text: 'Simple booking flow for passengers, agents and company teams.' },
  { icon: RouteIcon, title: 'Nationwide coverage', text: 'Connect major cities and communities across Rwanda.' },
];

const VIDEOS = [
  {
    title: 'Rwandan intercity coaches',
    text: 'Comfortable coaches connecting Kigali with cities across Rwanda.',
    src: '/videos/rwandan-bus-intercity.mp4',
    poster: BUS_IMAGES.highway.src,
  },
  {
    title: 'Boarding at the terminal',
    text: 'Daily departures from Kigali’s main bus terminals.',
    src: '/videos/rwandan-bus-terminal.mp4',
    poster: BUS_IMAGES.terminal.src,
  },
  {
    title: 'On the road across Rwanda',
    text: 'Scenic journeys through the hills and lakeside routes.',
    src: '/videos/rwandan-bus-road.mp4',
    poster: BUS_IMAGES.road.src,
  },
];

const PLACES = [
  {
    title: 'Kigali Convention Centre',
    text: 'The iconic domed landmark at the heart of Rwanda’s capital.',
    src: '/images/kigali/kigali-convention-centre.jpg',
    fallback: BUS_IMAGES.city.src,
    icon: Landmark,
  },
  {
    title: 'City of Kigali',
    text: 'A clean, modern capital and the gateway to every SmartMove route.',
    src: '/images/kigali/kigali-city.jpg',
    fallback: BUS_IMAGES.fleet.src,
    icon: Building2,
  },
  {
    title: 'Rwandan bus fleet',
    text: 'Modern, well-kept buses ready for intercity travel.',
    src: '/images/buses/fleet-real.jpg',
    fallback: BUS_IMAGES.hero.src,
    icon: BusFront,
  },
];

function VideoCard({ item }) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="sm-home-media-card">
      <div className="sm-home-media-card__frame">
        {failed ? (
          <img src={item.poster} alt={item.title} loading="lazy" decoding="async" />
        ) : (
          <video
            src={item.src}
            poster={item.poster}
            controls
            muted
            loop
            playsInline
            preload="none"
            onError={() => setFailed(true)}
          >
            <img src={item.poster} alt={item.title} />
          </video>
        )}
        <span className="sm-home-media-card__tag">
          <Play className="h-3 w-3 fill-current" aria-hidden="true" /> Video
        </span>
      </div>
      <figcaption className="sm-home-media-card__body">
        <h3 className="sm-home-media-card__title">{item.title}</h3>
        <p className="sm-home-media-card__text">{item.text}</p>
      </figcaption>
    </figure>
  );
}

function PlaceCard({ item }) {
  const Icon = item.icon;
  const [src, setSrc] = useState(item.src);

  return (
    <figure className="sm-home-media-card">
      <div className="sm-home-media-card__frame">
        <img
          src={src}
          alt={item.title}
          loading="lazy"
          decoding="async"
          onError={() => { if (src !== item.fallback) setSrc(item.fallback); }}
        />
        <span className="sm-home-media-card__tag">
          <Icon className="h-3 w-3" aria-hidden="true" /> Rwanda
        </span>
      </div>
      <figcaption className="sm-home-media-card__body">
        <h3 className="sm-home-media-card__title">{item.title}</h3>
        <p className="sm-home-media-card__text">{item.text}</p>
      </figcaption>
    </figure>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [popularRoutes, setPopularRoutes] = useState([]);

  useEffect(() => {
    let active = true;
    fetchPopularRoutes(4)
      .then((routes) => { if (active) setPopularRoutes(routes || []); })
      .catch(() => { if (active) setPopularRoutes([]); });
    return () => { active = false; };
  }, []);

  function handleSearch(values) {
    const params = new URLSearchParams({
      from: values.from,
      to: values.to,
      date: values.date,
      passengers: String(values.passengers),
    });
    navigate(`/trips?${params.toString()}`);
  }

  return (
    <div className="sm-home">
      <section className="sm-home-hero" aria-label="SmartMove Rwanda hero">
        <div className="sm-home-hero__bg" aria-hidden="true">
          <img src={BUS_IMAGES.hero.src} alt={BUS_IMAGES.hero.alt} loading="eager" fetchpriority="high" decoding="async" />
          <div className="sm-home-hero__overlay" />
        </div>
        <Container>
          <div className="sm-home-hero__inner">
            <div>
              <span className="sm-home-eyebrow">
                <span className="sm-home-eyebrow__dot" aria-hidden="true" />
                Rwanda's smarter bus travel platform
              </span>
              <h1 className="sm-home-title">
                Travel Across Rwanda with <span>Confidence.</span>
              </h1>
              <p className="sm-home-lead">
                Search intercity bus trips, compare trusted operators, check available seats and book your journey from one professional platform.
              </p>
              <div className="sm-home-stats" aria-label="Platform highlights">
                <div className="sm-home-stat"><span className="sm-home-stat__value">11+</span><span className="sm-home-stat__label">Cities covered</span></div>
                <div className="sm-home-stat"><span className="sm-home-stat__value">Trusted</span><span className="sm-home-stat__label">Bus operators</span></div>
                <div className="sm-home-stat"><span className="sm-home-stat__value">Digital</span><span className="sm-home-stat__label">Ticket experience</span></div>
              </div>
            </div>

            <div className="sm-home-hero__visual" aria-hidden="true">
              <div className="sm-home-hero-card">
                <div className="sm-home-hero-card__top">
                  <div className="sm-home-hero-card__brand">
                    <span className="sm-home-hero-card__icon"><BusFront className="h-5 w-5" /></span>
                    <div>
                      <p className="sm-home-hero-card__name">SmartMove Express</p>
                      <p className="sm-home-hero-card__sub">Comfortable intercity coach</p>
                    </div>
                  </div>
                  <span className="sm-home-rating"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />4.8</span>
                </div>
                <div className="sm-home-route">
                  <div>
                    <p className="sm-home-route__time">06:00</p>
                    <p className="sm-home-route__city">Kigali</p>
                  </div>
                  <div className="sm-home-route__line">
                    <span><Clock className="h-3.5 w-3.5" /> 2h 30m</span>
                    <div className="sm-home-route__track">
                      <span className="sm-home-route__dot" />
                      <span />
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p className="sm-home-route__time">08:30</p>
                    <p className="sm-home-route__city">Musanze</p>
                  </div>
                </div>
                <div className="sm-home-hero-card__meta">
                  <div className="sm-home-meta">
                    <Users className="h-4 w-4 text-[#ff6a00]" />
                    <p className="sm-home-meta__value">18 seats</p>
                    <p className="sm-home-meta__label">Available</p>
                  </div>
                  <div className="sm-home-meta">
                    <Ticket className="h-4 w-4 text-[#ff6a00]" />
                    <p className="sm-home-meta__value">RWF 2,500</p>
                    <p className="sm-home-meta__label">From fare</p>
                  </div>
                  <div className="sm-home-meta">
                    <MapPin className="h-4 w-4 text-[#ff6a00]" />
                    <p className="sm-home-meta__value">Direct</p>
                    <p className="sm-home-meta__label">Route</p>
                  </div>
                </div>
                <div className="sm-home-hero-card__trust">
                  <ShieldCheck className="h-4 w-4" />
                  Secure booking and verified travel information
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <div className="sm-home-search-wrap">
        <Container>
          <div className="sm-home-search-card">
            <SearchForm onSubmit={handleSearch} />
            <p className="sm-home-search-note">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Compare routes, fares and available seats before you book.
            </p>
          </div>
        </Container>
      </div>

      <section className="sm-home-section sm-home-section--white">
        <Container>
          <div className="sm-home-section__head">
            <div>
              <span className="sm-home-kicker">Popular destinations</span>
              <h2 className="sm-home-h2">Where are you heading?</h2>
              <p className="sm-home-lead-dark">From the capital to the lakeside and mountain cities, discover routes travelers use every day.</p>
            </div>
            <Link to="/routes" className="inline-flex items-center gap-2 rounded-xl border border-[#e5e7eb] px-4 py-2.5 text-sm font-semibold text-[#172337] hover:border-[#ff6a00] hover:text-[#ff6a00] transition">
              Browse all routes <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="sm-home-dest-grid">
            {DESTINATIONS.map((place) => (
              <Link key={place.name} to={`/trips?to=${encodeURIComponent(place.name)}&date=${getTodayISO()}&passengers=1`} className="sm-home-dest-card">
                <div className="sm-home-dest-card__media">
                  <img src={place.image.src} alt={place.image.alt} loading="lazy" decoding="async" />
                </div>
                <div className="sm-home-dest-card__body">
                  <div className="sm-home-dest-card__top">
                    <div>
                      <h3 className="sm-home-dest-card__name">{place.name}</h3>
                      <p className="sm-home-dest-card__province">{place.province}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#98a7b8]" aria-hidden="true" />
                  </div>
                  <p className="sm-home-dest-card__desc">{place.description}</p>
                  <span className="sm-home-dest-card__cta">Explore trips <ArrowRight className="h-3.5 w-3.5" /></span>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="sm-home-section sm-home-section--muted">
        <Container>
          <div className="sm-home-section__head">
            <div>
              <span className="sm-home-kicker">How it works</span>
              <h2 className="sm-home-h2">Book your seat in four simple steps</h2>
              <p className="sm-home-lead-dark">SmartMove keeps the journey from search to boarding clear, fast and reliable.</p>
            </div>
          </div>
          <div className="sm-home-steps">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="sm-home-step">
                  <div className="sm-home-step__num">{index + 1}</div>
                  <div className="sm-home-step__icon"><Icon className="h-6 w-6" /></div>
                  <h3 className="sm-home-step__title">{step.title}</h3>
                  <p className="sm-home-step__text">{step.text}</p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="sm-home-section sm-home-section--white">
        <Container>
          <div className="sm-home-feature-layout">
            <div className="sm-home-feature-photo">
              <img src={getBusImage('terminal').src} alt={getBusImage('terminal').alt} loading="lazy" decoding="async" />
              <div className="sm-home-feature-photo__badge">
                <strong>Built for modern transport</strong>
                <span>A professional platform for passengers, operators and transport teams across Rwanda.</span>
              </div>
            </div>
            <div>
              <span className="sm-home-kicker">Why SmartMove</span>
              <h2 className="sm-home-h2">A better way to move across Rwanda</h2>
              <p className="sm-home-lead-dark">We combine trusted operators, clear schedules and a clean booking experience in one place.</p>
              <div className="sm-home-features">
                {FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <div key={feature.title} className="sm-home-feature">
                      <div className="sm-home-feature__icon"><Icon className="h-5 w-5" /></div>
                      <h3 className="sm-home-feature__title">{feature.title}</h3>
                      <p className="sm-home-feature__text">{feature.text}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="sm-home-section sm-home-section--muted">
        <Container>
          <div className="sm-home-section__head">
            <div>
              <span className="sm-home-kicker">Popular routes</span>
              <h2 className="sm-home-h2">Frequently traveled connections</h2>
              <p className="sm-home-lead-dark">Quick access to routes passengers search most often.</p>
            </div>
            <Link to="/trips" className="inline-flex items-center gap-2 rounded-xl border border-[#e5e7eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#172337] hover:border-[#ff6a00] hover:text-[#ff6a00] transition">
              View all trips <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="sm-home-routes">
            {(popularRoutes.length ? popularRoutes : [
              { id: 'fallback-1', from: 'Kigali', to: 'Musanze', durationMinutes: 150, fareMin: 2500, imageKey: 'highway' },
              { id: 'fallback-2', from: 'Kigali', to: 'Huye', durationMinutes: 150, fareMin: 3500, imageKey: 'intercity' },
              { id: 'fallback-3', from: 'Kigali', to: 'Rubavu', durationMinutes: 210, fareMin: 4500, imageKey: 'road' },
              { id: 'fallback-4', from: 'Kigali', to: 'Nyagatare', durationMinutes: 180, fareMin: 3000, imageKey: 'city' },
            ]).map((route, index) => {
              const image = getBusImage(route.imageKey || ['highway', 'intercity', 'road', 'city'][index % 4]);
              return (
                <Link key={route.id || `${route.from}-${route.to}`} to={`/trips?from=${encodeURIComponent(route.from)}&to=${encodeURIComponent(route.to)}&date=${getTodayISO()}&passengers=1`} className="sm-home-route-card">
                  <div className="sm-home-route-card__img">
                    <img src={image.src} alt={image.alt} loading="lazy" decoding="async" />
                  </div>
                  <div className="sm-home-route-card__body">
                    <h3 className="sm-home-route-card__title">{route.from} <span style={{ color: '#ff6a00' }}>→</span> {route.to}</h3>
                    <p className="sm-home-route-card__meta">
                      {route.durationMinutes ? `${formatDuration(route.durationMinutes)} journey` : 'Comfortable intercity journey'} · Daily departures · Trusted operators
                    </p>
                    <div className="sm-home-route-card__bottom">
                      <p className="sm-home-route-card__price"><span>From</span>{formatCurrency(route.fareMin || route.basePrice || 2500)}</p>
                      <span className="sm-home-route-card__go"><ArrowRight className="h-4 w-4" /></span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="sm-home-section sm-home-section--white" aria-label="Rwanda buses and Kigali gallery">
        <Container>
          <div className="sm-home-section__head">
            <div>
              <span className="sm-home-kicker">Rwanda on the move</span>
              <h2 className="sm-home-h2">Buses, landmarks and the city of Kigali</h2>
              <p className="sm-home-lead-dark">See the coaches that connect Rwanda and the places you will travel to, from the Kigali Convention Centre to the busy streets of the capital.</p>
            </div>
          </div>

          <div className="sm-home-media-grid">
            {VIDEOS.map((video) => (
              <VideoCard key={video.title} item={video} />
            ))}
          </div>

          <div className="sm-home-media-grid sm-home-media-grid--places">
            {PLACES.map((place) => (
              <PlaceCard key={place.title} item={place} />
            ))}
          </div>
        </Container>
      </section>

      <section className="sm-home-cta">
        <Container>
          <div className="sm-home-cta__box">
            <div className="sm-home-cta__content">
              <span className="sm-home-kicker" style={{ color: '#ffb87a' }}>Ready when you are</span>
              <h2 className="sm-home-cta__title">Your next journey starts here.</h2>
              <p className="sm-home-cta__text">Compare trips across Rwanda, choose the right seat, and book with confidence. SmartMove makes bus travel simple for passengers and transport teams.</p>
              <div className="sm-home-cta__actions">
                <Link to="/trips" className="inline-flex items-center gap-2 rounded-xl bg-[#ff6a00] px-5 py-3 text-sm font-bold text-white hover:bg-[#e85f00] transition">
                  <Search className="h-4 w-4" /> Find a trip
                </Link>
                <Link to="/register" className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/20 px-5 py-3 text-sm font-bold text-white hover:bg-white/15 transition">
                  Create account <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="sm-home-cta__media">
              <img src={getBusImage('fleet').src} alt={getBusImage('fleet').alt} loading="lazy" decoding="async" />
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
