import api from './api';

function normalise(value) {
  return String(value ?? '').trim().toLowerCase();
}

function aggregateTrips(trips) {
  const routes = new Map();

  for (const trip of trips) {
    const origin = trip.origin ?? trip.from;
    const destination = trip.destination ?? trip.to;
    if (!origin || !destination) continue;

    const key = `${origin}||${destination}`;
    const basePrice = Number(trip.basePrice ?? trip.fare) || 0;
    const vipPrice = Number(trip.vipPrice) || basePrice;

    if (!routes.has(key)) {
      routes.set(key, {
        id: key,
        from: origin,
        to: destination,
        distanceKm: Number(trip.distanceKm) || 0,
        durationMinutes: Number(trip.durationMinutes) || 0,
        fareMin: basePrice,
        fareMax: vipPrice,
        frequency: '',
        operators: [],
        trips: 0,
        description: `Bus connections from ${origin} to ${destination}.`,
        isSample: false,
      });
    }

    const route = routes.get(key);
    route.trips += 1;
    if (basePrice > 0) route.fareMin = route.fareMin > 0 ? Math.min(route.fareMin, basePrice) : basePrice;
    if (vipPrice > 0) route.fareMax = Math.max(route.fareMax, vipPrice);
    const operator = trip.company ?? trip.operator;
    if (operator && !route.operators.includes(operator)) route.operators.push(operator);
    route.frequency = route.trips === 1 ? '1 upcoming trip' : `${route.trips} upcoming trips`;
  }

  return [...routes.values()];
}

export async function fetchRoutes({ from = '', to = '', query = '' } = {}) {
  const response = await api.get('/availability/public/trips', { params: { passengers: 1, days: 60 } });
  const data = response?.data?.data;
  const trips = Array.isArray(data?.trips) ? data.trips : [];

  let routes = aggregateTrips(trips);

  if (from) routes = routes.filter((route) => normalise(route.from).includes(normalise(from)));
  if (to) routes = routes.filter((route) => normalise(route.to).includes(normalise(to)));
  if (query) {
    const q = normalise(query);
    routes = routes.filter(
      (route) =>
        normalise(route.from).includes(q) ||
        normalise(route.to).includes(q) ||
        normalise(route.description).includes(q) ||
        route.operators.some((operator) => normalise(operator).includes(q)),
    );
  }

  return { routes, isSample: false, notice: '' };
}

export async function fetchPopularRoutes(limit = 6) {
  const { routes } = await fetchRoutes();
  return [...routes]
    .sort((a, b) => b.trips - a.trips || a.durationMinutes - b.durationMinutes)
    .slice(0, limit);
}
