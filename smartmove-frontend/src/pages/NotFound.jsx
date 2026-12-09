import { ArrowLeft, Search } from 'lucide-react';
import Button from '../components/common/Button';
import Container from '../components/common/Container';
import { BUS_IMAGES } from '../utils/busImages';
import '../styles/pages/not-found.css';

export default function NotFound() {
  return (
    <section className="sm-notfound">
      <Container>
        <div className="sm-notfound__card">
          <div className="sm-notfound__media" aria-hidden="true">
            <img src={BUS_IMAGES.road.src} alt={BUS_IMAGES.road.alt} loading="lazy" decoding="async" />
          </div>
          <div className="sm-notfound__body">
            <p className="sm-notfound__code">404</p>
            <h1 className="sm-notfound__title">This route isn’t on our map</h1>
            <p className="sm-notfound__text">The page you’re looking for may have moved or doesn’t exist. Let’s get you back to a known destination.</p>
            <div className="sm-notfound__actions">
              <Button to="/" variant="primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home</Button>
              <Button to="/trips" variant="outline"><Search className="h-4 w-4" aria-hidden="true" /> Find a trip</Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
