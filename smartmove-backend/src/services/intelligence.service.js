import { prisma } from '../config/database.js';
import { AppError } from '../utils/response.js';
import { listTripAvailability } from './availability.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MODEL_NAME = 'smartmove-travel-intelligence-v1';

function number(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'RWF',
    currencyDisplay: 'code',
    maximumFractionDigits: 0,
  }).format(number(value));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDay(value) {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date(value));
}

function isoDate(value) {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function tokenEstimate(value) {
  return Math.max(1, Math.ceil(String(value || '').length / 4));
}

async function passengerRoutePreferences(userId) {
  const bookings = await prisma.bookings.findMany({
    where: { passenger_id: BigInt(userId) },
    orderBy: { created_at: 'desc' },
    take: 100,
    select: {
      schedules: {
        select: {
          routes: { select: { origin_city: true, destination_city: true } },
        },
      },
    },
  });

  const counts = new Map();
  for (const booking of bookings) {
    const route = booking.schedules?.routes;
    if (!route) continue;
    const key = `${route.origin_city}|${route.destination_city}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const max = Math.max(1, ...counts.values());
  return { counts, max };
}

function preferenceScore(trip, preferences) {
  const key = `${trip.origin}|${trip.destination}`;
  return clamp((preferences.counts.get(key) || 0) / preferences.max, 0, 1);
}

function buildRecommendation(trip, context) {
  const { passenger, preferences, minPrice, maxPrice } = context;
  const availableRatio = trip.capacity > 0 ? trip.seatsAvailable / trip.capacity : 0;
  const affordable =
    maxPrice === minPrice ? 1 : clamp((maxPrice - trip.basePrice) / (maxPrice - minPrice), 0, 1);
  const affinity = preferenceScore(trip, preferences);
  const demand =
    trip.demandLevel === 'HIGH' ? 1 : trip.demandLevel === 'MEDIUM' ? 0.6 : 0.3;

  const score = passenger
    ? availableRatio * 0.45 + affordable * 0.3 + affinity * 0.15 + demand * 0.1
    : (trip.occupancy / 100) * 0.5 + demand * 0.25 + affordable * 0.1 + clamp(availableRatio, 0, 1) * 0.15;

  const tags = [];
  if (affinity > 0) tags.push('Preferred route');
  if (affordable > 0.75) tags.push('Low fare');
  if (trip.availabilityStatus === 'LIMITED') tags.push('Limited seats');
  if (trip.availabilityStatus === 'SOLD_OUT') tags.push('Sold out');
  if (trip.demandLevel === 'HIGH') tags.push('High demand');

  let reason;
  if (passenger) {
    reason =
      affinity > 0
        ? `Matches your recent travel history and still has ${trip.seatsAvailable} seats available.`
        : `Good balance of fare, departure time and ${trip.seatsAvailable} available seats.`;
    if (affordable > 0.75) {
      reason = `One of the best-value fares on ${trip.origin} to ${trip.destination} with ${trip.seatsAvailable} seats left.`;
    }
  } else {
    reason =
      trip.availabilityStatus === 'SOLD_OUT'
        ? 'Sold out. Strong demand suggests adding capacity or an extra departure.'
        : trip.occupancy >= 80
          ? `High load at ${trip.occupancy}%. Consider yield pricing or an extra departure.`
          : `Currently ${trip.occupancy}% full with ${trip.seatsAvailable} seats left to sell.`;
  }

  return {
    ...trip,
    score: round(score * 100),
    confidence: round(clamp(62 + score * 34, 0, 96)),
    reason,
    tags: [...new Set(tags)],
  };
}

function buildPopularRoutes(trips) {
  const routes = new Map();

  for (const trip of trips) {
    const key = `${trip.origin}|${trip.destination}`;
    const current = routes.get(key) || {
      origin: trip.origin,
      destination: trip.destination,
      trips: 0,
      capacity: 0,
      seatsAvailable: 0,
      occupancyTotal: 0,
      priceTotal: 0,
      company: trip.company,
    };
    current.trips += 1;
    current.capacity += trip.capacity;
    current.seatsAvailable += trip.seatsAvailable;
    current.occupancyTotal += trip.occupancy;
    current.priceTotal += trip.basePrice;
    routes.set(key, current);
  }

  return [...routes.values()]
    .map((route) => ({
      origin: route.origin,
      destination: route.destination,
      route: `${route.origin} to ${route.destination}`,
      company: route.company,
      trips: route.trips,
      seatsAvailable: route.seatsAvailable,
      averageOccupancy: Math.round(route.occupancyTotal / route.trips),
      averagePrice: Math.round(route.priceTotal / route.trips),
      demandLevel:
        route.occupancyTotal / route.trips >= 80
          ? 'HIGH'
          : route.occupancyTotal / route.trips >= 50
            ? 'MEDIUM'
            : 'LOW',
    }))
    .sort((a, b) => b.averageOccupancy - a.averageOccupancy || b.trips - a.trips);
}

function buildDemandForecast(trips) {
  const buckets = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let index = 0; index < 7; index += 1) {
    const date = new Date(today.getTime() + index * DAY_MS);
    buckets.set(isoDate(date), {
      date: isoDate(date),
      label: formatDay(date),
      trips: 0,
      capacity: 0,
      seatsAvailable: 0,
      occupancyTotal: 0,
    });
  }

  for (const trip of trips) {
    const bucket = buckets.get(trip.departureDate);
    if (!bucket) continue;
    bucket.trips += 1;
    bucket.capacity += trip.capacity;
    bucket.seatsAvailable += trip.seatsAvailable;
    bucket.occupancyTotal += trip.occupancy;
  }

  return [...buckets.values()].map((bucket) => ({
    ...bucket,
    averageOccupancy: bucket.trips > 0 ? Math.round(bucket.occupancyTotal / bucket.trips) : 0,
    demandLevel:
      bucket.trips === 0
        ? 'NONE'
        : bucket.occupancyTotal / bucket.trips >= 80
          ? 'HIGH'
          : bucket.occupancyTotal / bucket.trips >= 50
            ? 'MEDIUM'
            : 'LOW',
  }));
}

function buildInsights({ trips, popularRoutes, demandForecast, passenger, preferences }) {
  const insights = [];
  const topRoute = popularRoutes[0];
  const bestValue = [...popularRoutes].sort((a, b) => a.averagePrice - b.averagePrice)[0];
  const underbooked = trips.filter(
    (trip) =>
      trip.occupancy < 25 &&
      new Date(trip.departureTime).getTime() - Date.now() <= 48 * 60 * 60 * 1000,
  );

  if (topRoute) {
    insights.push({
      id: 'top-demand',
      tone: topRoute.averageOccupancy >= 80 ? 'warning' : 'info',
      title: `${topRoute.route} is leading demand`,
      detail: `${topRoute.trips} upcoming departure${topRoute.trips === 1 ? '' : 's'} average ${topRoute.averageOccupancy}% occupancy with ${topRoute.seatsAvailable} seats still open.`,
      metric: `${topRoute.averageOccupancy}%`,
    });
  }

  if (bestValue) {
    insights.push({
      id: 'best-value',
      tone: 'success',
      title: `Best value is ${bestValue.route}`,
      detail: `Average fare of ${formatMoney(bestValue.averagePrice)} across ${bestValue.trips} departure${bestValue.trips === 1 ? '' : 's'}.`,
      metric: formatMoney(bestValue.averagePrice),
    });
  }

  if (underbooked.length > 0) {
    insights.push({
      id: 'underbooked',
      tone: 'warning',
      title: `${underbooked.length} departure${underbooked.length === 1 ? '' : 's'} need promotion`,
      detail: `These trips depart within 48 hours and are below 25% occupancy. Consider fare promotion or service consolidation.`,
      metric: String(underbooked.length),
    });
  }

  if (passenger && preferences.counts.size > 0) {
    const [key] = [...preferences.counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const [origin, destination] = key.split('|');
    insights.push({
      id: 'preference',
      tone: 'info',
      title: `Your usual route is ${origin} to ${destination}`,
      detail:
        'Recommendations are boosted for routes you have booked before, while still prioritising live seat availability.',
      metric: `${preferences.counts.get(key)} trip${preferences.counts.get(key) === 1 ? '' : 's'}`,
    });
  }

  const busiestDay = demandForecast
    .filter((day) => day.trips > 0)
    .sort((a, b) => b.averageOccupancy - a.averageOccupancy)[0];
  if (busiestDay) {
    insights.push({
      id: 'busiest-day',
      tone: 'info',
      title: `${busiestDay.label} looks busiest`,
      detail: `${busiestDay.trips} departure${busiestDay.trips === 1 ? '' : 's'} with an average occupancy of ${busiestDay.averageOccupancy}%.`,
      metric: busiestDay.label,
    });
  }

  return insights;
}

function assistantSuggestions(trips, popularRoutes) {
  const route = popularRoutes[0];
  if (!route) {
    return [
      'Which routes are available?',
      'Show me the cheapest upcoming trip',
      'How does payment reconciliation work?',
    ];
  }

  const available = trips.find((trip) => trip.seatsAvailable > 0) || trips[0];
  return [
    `Show trips from ${route.origin} to ${route.destination}`,
    `What is the cheapest fare to ${route.destination}?`,
    `Which trips have seats available?`,
    available ? `Tell me about the ${formatDay(available.departureTime)} departure` : 'What trips are coming up?',
  ];
}

export async function getTravelIntelligence(auth, query = {}) {
  const availability = await listTripAvailability(auth, {
    days: query.days || 21,
    origin: query.origin,
    destination: query.destination,
    date: query.date,
    companyId: query.companyId,
  });

  const passenger = auth.roleKey === 'PASSENGER';
  const preferences = passenger
    ? await passengerRoutePreferences(auth.userId)
    : { counts: new Map(), max: 1 };
  const prices = availability.trips.map((trip) => trip.basePrice);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

  const candidates = passenger
    ? availability.trips.filter((trip) => trip.seatsAvailable > 0)
    : availability.trips;

  const recommendations = candidates
    .map((trip) =>
      buildRecommendation(trip, {
        passenger,
        preferences,
        minPrice,
        maxPrice,
      }),
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const popularRoutes = buildPopularRoutes(availability.trips);
  const demandForecast = buildDemandForecast(availability.trips);
  const insights = buildInsights({
    trips: availability.trips,
    popularRoutes,
    demandForecast,
    passenger,
    preferences,
  });

  return {
    generatedAt: new Date().toISOString(),
    model: MODEL_NAME,
    scope: availability.scope,
    summary: {
      ...availability.summary,
      routesAnalyzed: popularRoutes.length,
      recommendations: recommendations.length,
    },
    recommendations,
    popularRoutes: popularRoutes.slice(0, 6),
    demandForecast,
    insights,
    assistantSuggestions: assistantSuggestions(availability.trips, popularRoutes),
  };
}

function cityMatches(message, cities) {
  const lower = message.toLowerCase();
  return cities
    .map((city) => ({ city, index: lower.indexOf(city.toLowerCase()) }))
    .filter((match) => match.index >= 0)
    .sort((a, b) => a.index - b.index)
    .map((match) => match.city);
}

function routeTrips(trips, cities) {
  if (cities.length >= 2) {
    const [first, second] = cities;
    const direct = trips.filter(
      (trip) =>
        trip.origin.toLowerCase() === first.toLowerCase() &&
        trip.destination.toLowerCase() === second.toLowerCase(),
    );
    if (direct.length > 0) return direct;

    const reverse = trips.filter(
      (trip) =>
        trip.origin.toLowerCase() === second.toLowerCase() &&
        trip.destination.toLowerCase() === first.toLowerCase(),
    );
    if (reverse.length > 0) return reverse;
  }

  if (cities.length === 1) {
    const city = cities[0].toLowerCase();
    const matching = trips.filter(
      (trip) =>
        trip.origin.toLowerCase() === city || trip.destination.toLowerCase() === city,
    );
    if (matching.length > 0) return matching;
  }

  return trips;
}

function describeTrips(trips, limit = 3) {
  return trips
    .slice(0, limit)
    .map(
      (trip) =>
        `${trip.origin} to ${trip.destination} - ${formatDateTime(trip.departureTime)} - ${formatMoney(trip.basePrice)} - ${trip.seatsAvailable} seats left (${trip.company}, ${trip.bus})`,
    )
    .join('\n');
}

function buildAssistantAnswer(message, trips, popularRoutes, passenger) {
  const lower = message.toLowerCase();
  const cities = cityMatches(message, [
    ...new Set(trips.flatMap((trip) => [trip.origin, trip.destination])),
  ]);
  let relevant = routeTrips(trips, cities);

  if (lower.includes('tomorrow')) {
    const tomorrow = isoDate(new Date(Date.now() + DAY_MS));
    const filtered = relevant.filter((trip) => trip.departureDate === tomorrow);
    if (filtered.length > 0) relevant = filtered;
  } else if (lower.includes('today')) {
    const today = isoDate(new Date());
    const filtered = relevant.filter((trip) => trip.departureDate === today);
    if (filtered.length > 0) relevant = filtered;
  }

  if (relevant.length === 0) {
    return {
      content:
        'I could not find upcoming departures for that request. Try a different origin, destination or date, or open Smart Availability to browse all live seat counts.',
      suggestions: ['Show all upcoming trips', 'Which routes have seats available?'],
    };
  }

  if (lower.includes('cheap') || lower.includes('fare') || lower.includes('price')) {
    const cheapest = [...relevant].sort((a, b) => a.basePrice - b.basePrice)[0];
    return {
      content: `The lowest live fare I found is ${formatMoney(cheapest.basePrice)} on ${cheapest.origin} to ${cheapest.destination}, departing ${formatDateTime(cheapest.departureTime)} with ${cheapest.company}. VIP fare is ${formatMoney(cheapest.vipPrice)} and ${cheapest.seatsAvailable} seats are available.`,
      suggestions: [
        `Show seats on ${cheapest.origin} to ${cheapest.destination}`,
        'Show me the fastest upcoming trip',
        'Which operator has the most departures?',
      ],
    };
  }

  if (lower.includes('seat') || lower.includes('available') || lower.includes('space')) {
    const roomiest = [...relevant].sort((a, b) => b.seatsAvailable - a.seatsAvailable).slice(0, 3);
    return {
      content: `These departures currently have the most seats available:\n${describeTrips(roomiest)}`,
      suggestions: [
        `What is the cheapest fare to ${roomiest[0].destination}?`,
        'Show trips tomorrow',
        'Which trips are nearly full?',
      ],
    };
  }

  if (lower.includes('company') || lower.includes('operator') || lower.includes('bus')) {
    const companies = new Map();
    for (const trip of relevant) {
      companies.set(trip.company, (companies.get(trip.company) || 0) + 1);
    }
    const summary = [...companies.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([company, count]) => `${company}: ${count} upcoming departure${count === 1 ? '' : 's'}`)
      .join('\n');
    return {
      content: `Upcoming operators for this request:\n${summary}`,
      suggestions: ['Show the cheapest option', 'Which operator has the most seats available?'],
    };
  }

  if (lower.includes('duration') || lower.includes('long') || lower.includes('fast') || lower.includes('time')) {
    const fastest = [...relevant].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
    return {
      content: `The fastest option is ${fastest.origin} to ${fastest.destination} in about ${fastest.durationMinutes} minutes, departing ${formatDateTime(fastest.departureTime)} with ${fastest.company}. It currently has ${fastest.seatsAvailable} seats available.`,
      suggestions: ['Show the cheapest option', 'Show trips tomorrow', 'Which trips have the most seats?'],
    };
  }

  if (lower.includes('pay') || lower.includes('refund') || lower.includes('reconcil') || lower.includes('transaction')) {
    return {
      content:
        'Payments and refunds are managed from the Payments, Refunds and Payment Reconciliation areas of your dashboard. Payment Reconciliation flags successful payments whose booking totals or statuses do not match. If you share a booking or transaction reference with support, the team can review the exact record.',
      suggestions: ['How does reconciliation work?', 'Show trips with seats available', 'What is the cheapest fare?'],
    };
  }

  if (passenger) {
    const recommended = [...relevant]
      .filter((trip) => trip.seatsAvailable > 0)
      .sort((a, b) => b.seatsAvailable - a.seatsAvailable)
      .slice(0, 3);
    return {
      content: `Here are live options for your request:\n${describeTrips(recommended.length > 0 ? recommended : relevant)}`,
      suggestions:
        recommended.length > 0
          ? [
              `What is the cheapest fare to ${recommended[0].destination}?`,
              'Show trips tomorrow',
              'Which routes are busiest?',
            ]
          : ['Show all upcoming trips', 'Which routes have seats available?'],
    };
  }

  const recommended = [...relevant]
    .sort((a, b) => b.occupancy - a.occupancy)
    .slice(0, 3);

  return {
    content: `Live operational view:\n${recommended
      .map(
        (trip) =>
          `${trip.origin} to ${trip.destination} - ${formatDateTime(trip.departureTime)} - ${trip.occupancy}% full, ${trip.seatsAvailable} seats left (${trip.company})`,
      )
      .join('\n')}`,
    suggestions: [
      'Which departures need promotion?',
      'Which routes are busiest?',
      'Show trips with seats available',
    ],
  };
}

async function resolveConversation(userId, conversationId, message) {
  if (conversationId !== undefined && conversationId !== null && conversationId !== '') {
    const id = Number.parseInt(conversationId, 10);
    if (!Number.isFinite(id)) {
      throw new AppError('Enter a valid conversation id', 400);
    }

    const conversation = await prisma.ai_conversations.findFirst({
      where: { id: BigInt(id), user_id: BigInt(userId) },
    });

    if (!conversation) {
      throw new AppError('Conversation not found', 404);
    }
    if (conversation.status !== 'ACTIVE') {
      throw new AppError('This conversation is no longer active', 400);
    }

    return conversation;
  }

  return prisma.ai_conversations.create({
    data: {
      user_id: BigInt(userId),
      conversation_title: String(message).trim().slice(0, 180) || 'Travel assistant',
      status: 'ACTIVE',
    },
  });
}

export async function askTravelAssistant(auth, { message, conversationId }) {
  const text = String(message || '').trim();
  if (text.length < 2) {
    throw new AppError('Ask a travel question with at least two characters', 400);
  }

  const availability = await listTripAvailability(auth, { days: 21 });
  const popularRoutes = buildPopularRoutes(availability.trips);
  const answer = buildAssistantAnswer(
    text,
    availability.trips,
    popularRoutes,
    auth.roleKey === 'PASSENGER',
  );

  const conversation = await resolveConversation(auth.userId, conversationId, text);
  const promptTokens = tokenEstimate(text);
  const completionTokens = tokenEstimate(answer.content);

  const userMessage = await prisma.ai_messages.create({
    data: {
      conversation_id: conversation.id,
      message_role: 'USER',
      message_content: text.slice(0, 4000),
      model_name: MODEL_NAME,
      prompt_tokens: promptTokens,
      completion_tokens: 0,
      request_status: 'SUCCESS',
    },
  });

  const assistantMessage = await prisma.ai_messages.create({
    data: {
      conversation_id: conversation.id,
      message_role: 'ASSISTANT',
      message_content: answer.content,
      model_name: MODEL_NAME,
      prompt_tokens: 0,
      completion_tokens: completionTokens,
      request_status: 'SUCCESS',
    },
  });

  await prisma.ai_conversations.update({
    where: { id: conversation.id },
    data: { updated_at: new Date() },
  });

  await prisma.ai_usage_logs.create({
    data: {
      user_id: BigInt(auth.userId),
      model_name: MODEL_NAME,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      estimated_cost: 0,
      request_status: 'SUCCESS',
    },
  });

  return {
    conversationId: number(conversation.id),
    userMessage: {
      id: number(userMessage.id),
      role: 'USER',
      content: userMessage.message_content,
      createdAt: userMessage.created_at,
    },
    message: {
      id: number(assistantMessage.id),
      role: 'ASSISTANT',
      content: assistantMessage.message_content,
      createdAt: assistantMessage.created_at,
    },
    suggestions: answer.suggestions,
  };
}

export default {
  getTravelIntelligence,
  askTravelAssistant,
};
