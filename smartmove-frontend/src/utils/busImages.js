export const BUS_IMAGES = {
  hero: {
    src: '/images/buses/hero-coach-real.jpg',
    alt: 'White and orange intercity coach bus parked and ready for passengers',
    credit: 'Unsplash',
  },
  fleet: {
    src: '/images/buses/fleet-real.jpg',
    alt: 'Line of passenger buses in a professional transport fleet yard',
    credit: 'Unsplash',
  },
  city: {
    src: '/images/buses/city-bus-real.jpg',
    alt: 'City passenger bus operating on an urban road',
    credit: 'Unsplash',
  },
  highway: {
    src: '/images/buses/highway-real.jpg',
    alt: 'Coach bus traveling on a highway between cities',
    credit: 'Unsplash',
  },
  terminal: {
    src: '/images/buses/terminal-real.jpg',
    alt: 'Passenger bus at a transport terminal during boarding time',
    credit: 'Unsplash',
  },
  intercity: {
    src: '/images/buses/intercity-bus.jpg',
    alt: 'Intercity passenger bus on a scheduled route',
    credit: 'Unsplash',
  },
  luxury: {
    src: '/images/buses/booking-real.jpg',
    alt: 'Modern coach bus interior and exterior view for comfortable travel',
    credit: 'Pexels',
  },
  road: {
    src: '/images/buses/routes-real.jpg',
    alt: 'Passenger bus driving along a scenic route',
    credit: 'Pexels',
  },
  booking: {
    src: '/images/buses/booking-real.jpg',
    alt: 'Passenger coach bus prepared for a scheduled trip',
    credit: 'Pexels',
  },
  routes: {
    src: '/images/buses/routes-real.jpg',
    alt: 'Bus traveling on a route between destinations',
    credit: 'Pexels',
  },
};

export const BUS_IMAGE_LIST = Object.values(BUS_IMAGES);

export function getBusImage(key) {
  return BUS_IMAGES[key] || BUS_IMAGES.hero;
}
