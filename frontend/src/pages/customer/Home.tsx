import { useState, type FormEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeft,
  LocateFixed,
  MapPin,
  Truck,
  BatteryCharging,
  CircleDot,
  Fuel,
  KeyRound,
  Wrench,
  HelpCircle,
  ShieldCheck,
  Clock3,
  AlertTriangle,
  Check,
  Navigation,
  PhoneCall,
} from 'lucide-react';
import { MapPicker } from '../../components/MapPicker';
import { Notice, Loading } from '../../components/ui';
import { api, json, message, guestKey } from '../../lib/api';
import {
  services,
  vehicles,
  type Service,
  type Vehicle,
  type Point,
  type Provider,
  type Booking,
  serviceName,
} from '../../lib/types';

const icons = {
  TOWING: Truck,
  BATTERY: BatteryCharging,
  TYRE: CircleDot,
  FUEL: Fuel,
  LOCKOUT: KeyRound,
  MECHANICAL: Wrench,
  UNKNOWN: HelpCircle,
};
const colombo = { latitude: 6.9271, longitude: 79.8612 };
const kandy = { latitude: 7.2906, longitude: 80.6337 };
export default function Home() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1),
    [point, setPoint] = useState<Point>(colombo),
    [lat, setLat] = useState(String(colombo.latitude)),
    [lng, setLng] = useState(String(colombo.longitude));
  const [locationConfirmed, setLocationConfirmed] = useState(false),
    [landmark, setLandmark] = useState(''),
    [service, setService] = useState<Service>('BATTERY'),
    [vehicle, setVehicle] = useState<Vehicle>('CAR');
  const [providers, setProviders] = useState<Provider[]>([]),
    [sort, setSort] = useState('recommended'),
    [selected, setSelected] = useState<string | undefined>();
  const [name, setName] = useState(''),
    [phone, setPhone] = useState(''),
    [registrationNo, setRegistrationNo] = useState(''),
    [description, setDescription] = useState(''),
    [terms, setTerms] = useState(false);
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [geoMessage, setGeoMessage] = useState('');
  const [requestKey] = useState(() => sessionStorage.getItem('roadside.pendingKey') || guestKey());
  function pick(p: Point) {
    setPoint(p);
    setLat(String(p.latitude));
    setLng(String(p.longitude));
    setLocationConfirmed(false);
    setProviders([]);
    setSelected(undefined);
  }
  function gps() {
    setGeoMessage('');
    if (!navigator.geolocation) {
      setGeoMessage('GPS is unavailable. Use the map or coordinates.');
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        pick({
          latitude: Number(p.coords.latitude.toFixed(6)),
          longitude: Number(p.coords.longitude.toFixed(6)),
        });
        setGeoMessage('GPS location received. Please confirm the pin.');
        setPending(false);
      },
      () => {
        setGeoMessage('Location permission or GPS unavailable. Select the location manually.');
        setPending(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function find(e: FormEvent) {
    e.preventDefault();
    setError('');
    const latitude = Number(lat),
      longitude = Number(lng);
    if (
      !lat.trim() ||
      !lng.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      setError('Enter valid coordinates.');
      return;
    }
    if (!locationConfirmed || latitude !== point.latitude || longitude !== point.longitude) {
      setError('Apply your coordinates and confirm the breakdown location.');
      return;
    }
    setPending(true);
    try {
      const q = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        service,
        vehicleType: vehicle,
        sort,
      });
      const result = await api<{ providers: Provider[] }>('/providers?' + q);
      setProviders(result.providers);
      setSelected(undefined);
      setStep(2);
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }
  async function resort(next: string) {
    setSort(next);
    setPending(true);
    setError('');
    try {
      const q = new URLSearchParams({
        latitude: String(point.latitude),
        longitude: String(point.longitude),
        service,
        vehicleType: vehicle,
        sort: next,
      });
      const r = await api<{ providers: Provider[] }>('/providers?' + q);
      setProviders(r.providers);
      setSelected(undefined);
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }
  async function book(e: FormEvent) {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const payload = {
        name,
        phone,
        vehicleType: vehicle,
        service,
        ...point,
        landmark: landmark || undefined,
        registrationNo: registrationNo || undefined,
        description: description || undefined,
        branchId: selected,
        locationConfirmed: true,
        termsAccepted: terms,
      };
      // Keep the same key for retries in this form; store it before submission in case the response is lost.
      sessionStorage.setItem('roadside.pendingKey', requestKey);
      const r = await api<{ booking: Booking }>('/bookings', json(payload), requestKey);
      sessionStorage.setItem(
        'roadside.lastBooking',
        JSON.stringify({ reference: r.booking.reference, key: requestKey }),
      );
      sessionStorage.removeItem('roadside.pendingKey');
      navigate('/track');
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <div className="hero-label">
              <span className="signal-line" /> Vehicle breakdown assistance
            </div>
            <h1>
              Stuck on the road?
              <br />
              <span>Help starts here.</span>
            </h1>
            <p>
              Find an eligible local service provider and request assistance in a few steps. No
              customer account needed.
            </p>
            <a className="button primary hero-action" href="#request">
              Request assistance <ArrowRight size={19} />
            </a>
            <div className="hero-trust">
              <span>
                <ShieldCheck size={18} /> Provider review
              </span>
              <span>
                <MapPin size={18} /> Location-based search
              </span>
              <span>
                <Clock3 size={18} /> Guest tracking
              </span>
            </div>
          </div>
          <div className="hero-side">
            <div className="route-graphic" aria-hidden="true">
              <div className="route-road" />
              <div className="route-pin">
                <Navigation size={29} />
              </div>
              <div className="route-end">
                <Wrench size={24} />
              </div>
            </div>
            <div className="hero-side-content">
              <span className="hero-mini">YOUR NEXT STEP</span>
              <strong>Describe what happened.</strong>
              <span>Start with your location and vehicle.</span>
              <ArrowRight size={24} />
            </div>
          </div>
        </div>
      </section>
      <div className="container assistance-wrap">
        <aside className="safety">
          <AlertTriangle size={20} />
          <div>
            <strong>In immediate danger?</strong> Move to safety if possible and contact local
            emergency services. This platform is not an emergency responder.
          </div>
        </aside>
        <div className="workflow" id="request">
          <div className="workflow-head">
            <div>
              <h2>Request assistance</h2>
              <p>Find a provider based on your confirmed breakdown location.</p>
            </div>
            <span className="step-count">Step {step} of 3</span>
          </div>
          <div className="steps" aria-label="Booking progress">
            {['Location & service', 'Choose a provider', 'Request details'].map((label, i) => (
              <button
                key={label}
                type="button"
                className={'step ' + (step === i + 1 ? 'current' : step > i + 1 ? 'done' : '')}
                disabled={step < i + 1 || pending}
                onClick={() => {
                  setError('');
                  setStep(i + 1);
                }}
              >
                <span>{step > i + 1 ? <Check size={16} /> : i + 1}</span>
                {label}
              </button>
            ))}
          </div>
          <Notice error>{error}</Notice>
          {step === 1 && (
            <form onSubmit={find} className="booking-grid">
              <div className="booking-fields">
                <h3>
                  <MapPin size={21} /> Where are you?
                </h3>
                <button
                  type="button"
                  className="button location-button secondary"
                  disabled={pending}
                  onClick={gps}
                >
                  <LocateFixed size={19} /> Use my current location
                </button>
                {geoMessage && (
                  <p className="muted small-text" role="status">
                    {geoMessage}
                  </p>
                )}
                <div className="demo-locations">
                  <span>Try a sample location:</span>
                  <button type="button" className="text-button" onClick={() => pick(colombo)}>
                    Colombo
                  </button>
                  <button type="button" className="text-button" onClick={() => pick(kandy)}>
                    Kandy
                  </button>
                </div>
                <div className="field-grid">
                  <label>
                    Latitude
                    <input
                      type="number"
                      step="any"
                      value={lat}
                      onChange={(e) => {
                        setLat(e.target.value);
                        setLocationConfirmed(false);
                      }}
                      required
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      type="number"
                      step="any"
                      value={lng}
                      onChange={(e) => {
                        setLng(e.target.value);
                        setLocationConfirmed(false);
                      }}
                      required
                    />
                  </label>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    const latitude = Number(lat),
                      longitude = Number(lng);
                    if (
                      lat.trim() &&
                      lng.trim() &&
                      Number.isFinite(latitude) &&
                      Number.isFinite(longitude) &&
                      Math.abs(latitude) <= 90 &&
                      Math.abs(longitude) <= 180
                    ) {
                      pick({ latitude, longitude });
                      setError('');
                    } else setError('Enter valid coordinates.');
                  }}
                >
                  Apply coordinates <ArrowRight size={15} />
                </button>
                <label>
                  Landmark or address (optional)
                  <input
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. near the main junction"
                  />
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={locationConfirmed}
                    onChange={(e) => setLocationConfirmed(e.target.checked)}
                  />{' '}
                  I confirm this is my breakdown location.
                </label>
                <h3>
                  <Wrench size={20} /> What do you need?
                </h3>
                <div className="service-grid">
                  {services.map(([value, label]) => {
                    const Icon = icons[value];
                    return (
                      <button
                        type="button"
                        key={value}
                        className={'service-choice ' + (service === value ? 'selected' : '')}
                        aria-pressed={service === value}
                        onClick={() => setService(value)}
                      >
                        <Icon size={20} />
                        <span>{label}</span>
                        {service === value && <Check size={15} />}
                      </button>
                    );
                  })}
                </div>
                <label>
                  Vehicle type
                  <select value={vehicle} onChange={(e) => setVehicle(e.target.value as Vehicle)}>
                    {vehicles.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="button primary full" disabled={pending || !locationConfirmed}>
                  {pending ? 'Please wait…' : 'Find available providers'} <ArrowRight size={19} />
                </button>
              </div>
              <div className="map-column">
                <MapPicker point={point} onPick={pick} />
                <div className="map-caption">
                  <span className="map-key orange" /> Selected breakdown location{' '}
                  <span className="muted">Click the map to move the pin</span>
                </div>
                <div className="location-card">
                  <MapPin size={22} />
                  <div>
                    <strong>Selected coordinates</strong>
                    <p>
                      {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
                    </p>
                    <small>
                      {locationConfirmed ? 'Location confirmed' : 'Awaiting your confirmation'}
                    </small>
                  </div>
                </div>
                <p className="muted small-text">
                  The map uses OpenStreetMap tiles. Location access is optional; manual selection
                  works too.
                </p>
              </div>
            </form>
          )}
          {step === 2 && (
            <div className="booking-grid">
              <div className="booking-fields">
                <div className="results-heading">
                  <div>
                    <h3>
                      {providers.length} eligible{' '}
                      {providers.length === 1 ? 'provider' : 'providers'}
                    </h3>
                    <p className="muted">
                      {serviceName(service)} · {vehicle}
                    </p>
                  </div>
                  <label>
                    Sort by
                    <select
                      value={sort}
                      disabled={pending}
                      onChange={(e) => void resort(e.target.value)}
                    >
                      <option value="recommended">Recommended</option>
                      <option value="nearest">Nearest</option>
                      <option value="name">Name A–Z</option>
                    </select>
                  </label>
                </div>
                {pending ? (
                  <Loading />
                ) : providers.length === 0 ? (
                  <div className="empty">
                    <MapPin size={32} />
                    <h3>No provider currently available</h3>
                    <p>
                      Try another service or check your location. We won't show an unverified or
                      out-of-coverage provider.
                    </p>
                    <button className="button secondary" onClick={() => setStep(1)}>
                      Edit search
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className={'quick-choice ' + (!selected ? 'selected' : '')}
                      onClick={() => setSelected(undefined)}
                      aria-pressed={!selected}
                    >
                      <span>
                        <strong>Quick assistance</strong>
                        <small>Choose the nearest eligible provider automatically.</small>
                      </span>
                      {!selected && <Check />}
                    </button>
                    {providers.map((p) => (
                      <button
                        type="button"
                        key={p.branchId}
                        className={'provider-card ' + (selected === p.branchId ? 'selected' : '')}
                        onClick={() => setSelected(p.branchId)}
                        aria-pressed={selected === p.branchId}
                      >
                        <span className="provider-icon">
                          <Wrench />
                        </span>
                        <span className="provider-info">
                          <strong>{p.name}</strong>
                          <small>{p.address}</small>
                          <span className="provider-meta">
                            <span className="verified">
                              <ShieldCheck size={15} />{' '}
                              {p.isDemo ? 'Synthetic approval' : 'Approved'}
                            </span>
                            <span>{p.distanceKm.toFixed(1)} km from base</span>
                          </span>
                        </span>
                        {selected === p.branchId ? (
                          <Check size={20} />
                        ) : (
                          <span className="radio-dot" />
                        )}
                      </button>
                    ))}
                    <button className="button primary full" onClick={() => setStep(3)}>
                      Continue <ArrowRight size={19} />
                    </button>
                  </>
                )}
                <button className="text-button" onClick={() => setStep(1)}>
                  <ArrowLeft size={16} /> Change location or service
                </button>
              </div>
              <div className="map-column">
                <MapPicker
                  point={point}
                  providers={providers}
                  selected={selected}
                  onPick={(p) => {
                    pick(p);
                    setStep(1);
                  }}
                />
                <div className="map-caption">
                  <span className="map-key orange" /> Your location{' '}
                  <span className="map-key teal" /> Service base
                </div>
                <p className="muted small-text">
                  Distances are straight-line distances from service bases, not driving distances or
                  arrival estimates. Rating-based sorting is planned for the review milestone.
                </p>
              </div>
            </div>
          )}
          {step === 3 && (
            <form onSubmit={book} className="booking-grid">
              <div className="booking-fields">
                <h3>Your details</h3>
                <p className="muted">
                  Only the details needed to request help. No sign-up required.
                </p>
                <label>
                  Your name
                  <input
                    required
                    value={name}
                    maxLength={100}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                  />
                </label>
                <label>
                  Contact number
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+94 7X XXX XXXX"
                  />
                </label>
                <label>
                  Vehicle registration (optional)
                  <input
                    value={registrationNo}
                    maxLength={30}
                    onChange={(e) => setRegistrationNo(e.target.value)}
                  />
                </label>
                <label>
                  Additional details (optional)
                  <textarea
                    value={description}
                    maxLength={500}
                    rows={3}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Anything the provider should know?"
                  />
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    required
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                  />{' '}
                  I agree to create a demonstration request. This is not a quotation, dispatch,
                  payment or real service commitment.
                </label>
                <button className="button primary full" disabled={pending || !terms}>
                  {pending ? 'Submitting…' : 'Submit request'} <ArrowRight size={19} />
                </button>
                <button type="button" className="text-button" onClick={() => setStep(2)}>
                  <ArrowLeft size={16} /> Back to providers
                </button>
              </div>
              <aside className="summary-card">
                <h3>Request summary</h3>
                <dl>
                  <dt>Assistance</dt>
                  <dd>{serviceName(service)}</dd>
                  <dt>Vehicle</dt>
                  <dd>{vehicle}</dd>
                  <dt>Location</dt>
                  <dd>
                    {landmark || point.latitude.toFixed(4) + ', ' + point.longitude.toFixed(4)}
                  </dd>
                  <dt>Provider</dt>
                  <dd>
                    {providers.find((p) => p.branchId === selected)?.name || 'Quick assistance'}
                  </dd>
                  <dt>Next step</dt>
                  <dd>Administrator review</dd>
                </dl>
                <div className="notice">
                  <ShieldCheck size={20} />
                  <div>
                    You'll receive a private access key to track your request. Save it securely.
                  </div>
                </div>
              </aside>
            </form>
          )}
        </div>
        <div className="below-workflow">
          <div>
            <PhoneCall size={23} />
            <span>
              <strong>Already requested assistance?</strong>
              <small>Check the current status using your reference and access key.</small>
            </span>
            <Link to="/track" className="button secondary small">
              Track request <ArrowRight size={16} />
            </Link>
          </div>
          <div>
            <Wrench size={23} />
            <span>
              <strong>Operate a service business?</strong>
              <small>Apply to join the provider network.</small>
            </span>
            <Link to="/providers/join" className="button secondary small">
              Apply <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
