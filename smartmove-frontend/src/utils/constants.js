export const APP_NAME = 'SmartMove Rwanda';

export const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Find Trips', to: '/trips' },
  { label: 'Routes', to: '/routes' },
  { label: 'About Us', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export const CITIES = [
  { name: 'Kigali', province: 'Kigali City', title: 'The capital' },
  { name: 'Huye', province: 'Southern Province', title: 'The university city' },
  { name: 'Musanze', province: 'Northern Province', title: 'Gateway to the volcanoes' },
  { name: 'Rubavu', province: 'Western Province', title: 'The lakeside escape' },
  { name: 'Rusizi', province: 'Western Province', title: 'The border town' },
  { name: 'Nyagatare', province: 'Eastern Province', title: 'The eastern hub' },
  { name: 'Rwamagana', province: 'Eastern Province', title: 'The lake city' },
  { name: 'Muhanga', province: 'Southern Province', title: 'The southern crossroads' },
  { name: 'Gicumbi', province: 'Northern Province', title: 'The highland town' },
  { name: 'Karongi', province: 'Western Province', title: 'The lake retreat' },
  { name: 'Nyanza', province: 'Southern Province', title: 'The royal city' },
];

export const CITY_NAMES = CITIES.map((city) => city.name);

export const POPULAR_DESTINATIONS = [
  {
    name: 'Kigali',
    province: 'Kigali City',
    description: 'Convention centre, markets and the gateway to every province.',
    iconColor: 'text-secondary-600',
    surface: 'bg-secondary-50',
  },
  {
    name: 'Huye',
    province: 'Southern Province',
    description: 'Home of the National University and the Ethnographic Museum.',
    iconColor: 'text-emerald-600',
    surface: 'bg-emerald-50',
  },
  {
    name: 'Musanze',
    province: 'Northern Province',
    description: 'Volcanoes National Park, caves and cool highland air.',
    iconColor: 'text-accent-600',
    surface: 'bg-accent-50',
  },
  {
    name: 'Rubavu',
    province: 'Western Province',
    description: 'Lake Kivu beaches, waterfront dining and sunsets.',
    iconColor: 'text-primary-600',
    surface: 'bg-primary-50',
  },
  {
    name: 'Rusizi',
    province: 'Western Province',
    description: 'Southern Lake Kivu, markets and the DRC border.',
    iconColor: 'text-rose-600',
    surface: 'bg-rose-50',
  },
  {
    name: 'Nyagatare',
    province: 'Eastern Province',
    description: 'The fast-growing eastern hub on the Akagera plains.',
    iconColor: 'text-violet-600',
    surface: 'bg-violet-50',
  },
];

export const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Search your journey',
    description: 'Choose your departure city, destination, travel date and number of passengers.',
    icon: 'Search',
  },
  {
    step: '02',
    title: 'Choose your trip',
    description: 'Compare bus companies, departure times, available seats and fares in one place.',
    icon: 'BusFront',
  },
  {
    step: '03',
    title: 'Book your seat',
    description: 'Reserve the trip that fits your schedule with a simple, guided booking flow.',
    icon: 'Armchair',
  },
  {
    step: '04',
    title: 'Receive your ticket',
    description: 'Get a digital ticket you can present to the conductor when boarding.',
    icon: 'TicketCheck',
  },
];

export const FEATURES = [
  {
    title: 'Easy booking',
    description: 'A clear, guided booking experience built for first-time and frequent travellers.',
    icon: 'MousePointerClick',
  },
  {
    title: 'Reliable trip information',
    description: 'Up-to-date schedules, operators, seat availability and fares in one place.',
    icon: 'CalendarCheck',
  },
  {
    title: 'Secure payments',
    description: 'Pay confidently through trusted mobile money and card channels in later phases.',
    icon: 'ShieldCheck',
  },
  {
    title: 'Digital tickets',
    description: 'Carry your ticket on your phone. No paper, no queues, no lost tickets.',
    icon: 'Smartphone',
  },
];

export const OPERATORS = [
  'RITCO Express',
  'Volcano Express',
  'Kigali Bus Services',
  'Yahoo Car Express',
  'Omega Express',
  'Virunga Express',
];

export const PASSENGER_OPTIONS = [1, 2, 3, 4, 5, 6];
