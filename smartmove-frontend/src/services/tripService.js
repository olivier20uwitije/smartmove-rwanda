import api from './api';

function extractData(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export async function getTrips(filters = {}) {
  try {
    const response = await api.get('/availability/public/trips', { params: filters });
    const data = extractData(response);
    const trips = Array.isArray(data?.trips) ? data.trips : Array.isArray(data) ? data : [];
    return trips.map(normaliseTrip);
  } catch (error) {
    if (error.status === 404) {
      const err = new Error('TRIPS_ENDPOINT_UNAVAILABLE');
      err.cause = error;
      throw err;
    }
    throw error;
  }
}

export async function fetchTrips(filters = {}) {
  try {
    const trips = await getTrips(filters);
    return { trips, notice: '' };
  } catch (error) {
    if (error.message === 'TRIPS_ENDPOINT_UNAVAILABLE') {
      return {
        trips: [],
        notice: 'Live trip search is not available yet. Please check back after schedules are published.',
      };
    }
    throw error;
  }
}

export function normaliseTrip(raw) {
  const rawDate = raw.departureTime || raw.departure_time || raw.date || null;
  const d = rawDate ? new Date(rawDate) : null;
  const hasValidDate = d instanceof Date && !Number.isNaN(d.getTime());

  const timeStr = hasValidDate
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
    : raw.departureTime || raw.departure_time || '--:--';

  const dateStr = hasValidDate
    ? d.toISOString().slice(0, 10)
    : raw.date || '';

  return {
    id: raw.id || raw.trip_id || raw._id,
    scheduleId: raw.id || raw.trip_id || raw._id,
    from: raw.from || raw.origin || raw.origin_city || '',
    to: raw.to || raw.destination || raw.destination_city || '',
    date: dateStr,
    departureTime: timeStr,
    arrivalTime: raw.arrivalTime || raw.arrival_time || '',
    durationMinutes: raw.durationMinutes ?? raw.duration_minutes ?? raw.estimatedDurationMinutes ?? 0,
    fare: raw.fare ?? raw.price ?? raw.amount ?? raw.basePrice ?? 0,
    seatsAvailable: raw.seatsAvailable ?? raw.seats_available ?? raw.availableSeats ?? 0,
    capacity: raw.capacity ?? raw.totalSeats ?? 0,
    operator: raw.operator || raw.company || raw.companyName || raw.company_name || 'SmartMove Operator',
    companyId: raw.companyId || raw.company_id || null,
    busType: raw.busType || raw.bus_type || raw.busModel || 'Standard',
    busPlate: raw.busPlate || raw.bus_plate || raw.plateNumber || '',
    busPhotoUrl: raw.busPhotoUrl || raw.photoUrl || raw.bus_photo_url || null,
    amenities: Array.isArray(raw.amenities) ? raw.amenities : [],
    rating: raw.rating ?? raw.companyRating ?? null,
    distanceKm: raw.distanceKm ?? raw.distance_km ?? 0,
  };
}

export function sortTrips(trips, sortBy) {
  const sorted = [...trips];
  switch (sortBy) {
    case 'price-asc':
      sorted.sort((a, b) => a.fare - b.fare);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.fare - a.fare);
      break;
    case 'duration':
      sorted.sort((a, b) => a.durationMinutes - b.durationMinutes);
      break;
    case 'departure':
    default:
      sorted.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
      break;
  }
  return sorted;
}

export default { getTrips, fetchTrips, normaliseTrip, sortTrips };
