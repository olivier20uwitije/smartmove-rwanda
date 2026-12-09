import { getTomorrowISO } from './format';

export const SAMPLE_DATA_NOTICE =
  'Sample schedule data is shown because trip and route endpoints are not yet available on the backend.';

const TRIP_PRESETS = [
  {
    departureTime: '06:00',
    seatsAvailable: 22,
    busType: 'Executive coach',
    rating: 4.8,
    amenities: ['Air conditioning', 'Reclining seats', 'USB charging'],
  },
  {
    departureTime: '10:30',
    seatsAvailable: 14,
    busType: 'Standard coach',
    rating: 4.6,
    amenities: ['Air conditioning', 'Luggage space'],
  },
  {
    departureTime: '15:00',
    seatsAvailable: 8,
    busType: 'Express shuttle',
    rating: 4.5,
    amenities: ['Reclining seats', 'USB charging'],
  },
];

function createDepartures({ operators, fareMin, fareMax }) {
  return TRIP_PRESETS.map((preset, index) => ({
    ...preset,
    operator: operators[index % operators.length],
    fare: index === 0 ? fareMin : index === 1 ? Math.round((fareMin + fareMax) / 2) : fareMax,
  }));
}

function createRoute(route) {
  const departures = route.departures ?? createDepartures(route);

  return {
    ...route,
    departures,
  };
}

function addBothDirections(routes, route) {
  routes.push(createRoute(route));
  routes.push(
    createRoute({
      ...route,
      id: `${route.to.toLowerCase()}-${route.from.toLowerCase()}`,
      from: route.to,
      to: route.from,
      description: `${route.from} to ${route.to} service in the opposite direction.`,
    }),
  );
}

const routes = [];

addBothDirections(routes, {
  id: 'kigali-huye',
  from: 'Kigali',
  to: 'Huye',
  distanceKm: 132,
  durationMinutes: 150,
  fareMin: 4500,
  fareMax: 6000,
  frequency: 'Every 30 minutes',
  operators: ['RITCO Express', 'Volcano Express'],
  description:
    'A comfortable southern corridor connecting Kigali to the university city of Huye through Muhanga and Nyanza.',
});

addBothDirections(routes, {
  id: 'kigali-musanze',
  from: 'Kigali',
  to: 'Musanze',
  distanceKm: 95,
  durationMinutes: 120,
  fareMin: 3500,
  fareMax: 5000,
  frequency: 'Every 20 minutes',
  operators: ['RITCO Express', 'Virunga Express'],
  description:
    'A busy northern route serving Musanze and the Volcanoes National Park, with frequent departures all day.',
});

addBothDirections(routes, {
  id: 'kigali-rubavu',
  from: 'Kigali',
  to: 'Rubavu',
  distanceKm: 155,
  durationMinutes: 180,
  fareMin: 6000,
  fareMax: 8500,
  frequency: 'Every 45 minutes',
  operators: ['Volcano Express', 'Yahoo Car Express'],
  description:
    'Travel west to the shores of Lake Kivu through Musanze and the dramatic hills of the Western Province.',
});

addBothDirections(routes, {
  id: 'kigali-rusizi',
  from: 'Kigali',
  to: 'Rusizi',
  distanceKm: 295,
  durationMinutes: 330,
  fareMin: 9000,
  fareMax: 12000,
  frequency: 'Every 2 hours',
  operators: ['RITCO Express', 'Omega Express'],
  description:
    'The long western journey to Rusizi via Nyanza, Karongi and the beautiful Lake Kivu shoreline.',
});

addBothDirections(routes, {
  id: 'kigali-nyagatare',
  from: 'Kigali',
  to: 'Nyagatare',
  distanceKm: 160,
  durationMinutes: 165,
  fareMin: 5000,
  fareMax: 7000,
  frequency: 'Every hour',
  operators: ['Kigali Bus Services', 'RITCO Express'],
  description:
    'A direct eastern corridor linking Kigali with Nyagatare through Rwamagana and the Akagera plains.',
});

addBothDirections(routes, {
  id: 'kigali-rwamagana',
  from: 'Kigali',
  to: 'Rwamagana',
  distanceKm: 60,
  durationMinutes: 60,
  fareMin: 2000,
  fareMax: 3000,
  frequency: 'Every 20 minutes',
  operators: ['Kigali Bus Services'],
  description:
    'A short, frequent commuter service to Rwamagana, ideal for daily travellers and weekend visits.',
});

addBothDirections(routes, {
  id: 'kigali-muhanga',
  from: 'Kigali',
  to: 'Muhanga',
  distanceKm: 55,
  durationMinutes: 60,
  fareMin: 1800,
  fareMax: 2500,
  frequency: 'Every 20 minutes',
  operators: ['RITCO Express', 'Yahoo Car Express'],
  description:
    'A quick southern connection to Muhanga, one of the main crossroads between Kigali and the south.',
});

addBothDirections(routes, {
  id: 'kigali-nyanza',
  from: 'Kigali',
  to: 'Nyanza',
  distanceKm: 90,
  durationMinutes: 105,
  fareMin: 3000,
  fareMax: 4500,
  frequency: 'Every 40 minutes',
  operators: ['RITCO Express'],
  description:
    'Visit the historic royal city of Nyanza on this comfortable route through the Southern Province.',
});

addBothDirections(routes, {
  id: 'kigali-karongi',
  from: 'Kigali',
  to: 'Karongi',
  distanceKm: 165,
  durationMinutes: 240,
  fareMin: 6000,
  fareMax: 8000,
  frequency: 'Every 2 hours',
  operators: ['Volcano Express'],
  description:
    'A scenic western route to Karongi on Lake Kivu, passing through Muhanga and the Congo Nile Trail area.',
});

addBothDirections(routes, {
  id: 'kigali-gicumbi',
  from: 'Kigali',
  to: 'Gicumbi',
  distanceKm: 80,
  durationMinutes: 105,
  fareMin: 3000,
  fareMax: 4000,
  frequency: 'Every 40 minutes',
  operators: ['Virunga Express'],
  description:
    'A northern highland service connecting Kigali with Gicumbi and surrounding farming communities.',
});

routes.push(
  createRoute({
    id: 'musanze-rubavu',
    from: 'Musanze',
    to: 'Rubavu',
    distanceKm: 80,
    durationMinutes: 105,
    fareMin: 3500,
    fareMax: 5000,
    frequency: 'Every hour',
    operators: ['Virunga Express', 'Volcano Express'],
    description:
      'A direct link between the volcano region and Lake Kivu, popular with tourists and traders.',
  }),
  createRoute({
    id: 'rubavu-musanze',
    from: 'Rubavu',
    to: 'Musanze',
    distanceKm: 80,
    durationMinutes: 105,
    fareMin: 3500,
    fareMax: 5000,
    frequency: 'Every hour',
    operators: ['Virunga Express', 'Volcano Express'],
    description:
      'A direct link between Lake Kivu and the volcano region, popular with tourists and traders.',
  }),
  createRoute({
    id: 'huye-nyanza',
    from: 'Huye',
    to: 'Nyanza',
    distanceKm: 40,
    durationMinutes: 45,
    fareMin: 1500,
    fareMax: 2200,
    frequency: 'Every 30 minutes',
    operators: ['RITCO Express'],
    description:
      'A short southern connection between the university city of Huye and the historic town of Nyanza.',
  }),
  createRoute({
    id: 'nyanza-huye',
    from: 'Nyanza',
    to: 'Huye',
    distanceKm: 40,
    durationMinutes: 45,
    fareMin: 1500,
    fareMax: 2200,
    frequency: 'Every 30 minutes',
    operators: ['RITCO Express'],
    description:
      'A short southern connection between the historic town of Nyanza and the university city of Huye.',
  }),
);

export const SAMPLE_ROUTES = routes;

function addMinutesToTime(time, minutes) {
  const [hours, mins] = time.split(':').map(Number);
  const total = hours * 60 + mins + minutes;
  const resultHours = Math.floor(total / 60) % 24;
  const resultMinutes = total % 60;
  return `${String(resultHours).padStart(2, '0')}:${String(resultMinutes).padStart(2, '0')}`;
}

function normalise(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function getSampleRoutes({ from = '', to = '', query = '' } = {}) {
  const search = normalise(query);

  return SAMPLE_ROUTES.filter((route) => {
    const matchesFrom = !from || normalise(route.from) === normalise(from);
    const matchesTo = !to || normalise(route.to) === normalise(to);
    const matchesQuery =
      !search ||
      `${route.from} ${route.to} ${route.operators.join(' ')}`
        .toLowerCase()
        .includes(search);

    return matchesFrom && matchesTo && matchesQuery;
  });
}

export function getSampleTrips({ from = '', to = '', date = '', passengers = 1 } = {}) {
  const travelDate = date || getTomorrowISO();
  const passengerCount = Math.max(1, Number(passengers) || 1);

  return getSampleRoutes({ from, to }).flatMap((route) =>
    route.departures
      .filter((departure) => departure.seatsAvailable >= passengerCount)
      .map((departure, index) => ({
        id: `${route.id}-${index + 1}`,
        routeId: route.id,
        from: route.from,
        to: route.to,
        date: travelDate,
        departureTime: departure.departureTime,
        arrivalTime: addMinutesToTime(departure.departureTime, route.durationMinutes),
        durationMinutes: route.durationMinutes,
        distanceKm: route.distanceKm,
        operator: departure.operator,
        busType: departure.busType,
        rating: departure.rating,
        amenities: departure.amenities,
        seatsAvailable: departure.seatsAvailable,
        fare: departure.fare,
        isSample: true,
      })),
  );
}

export function getPopularRoutes(limit = 6) {
  return SAMPLE_ROUTES.filter((route) => route.from === 'Kigali').slice(0, limit);
}
