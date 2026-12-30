import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { api, json, message } from '../../lib/api';
import { services, vehicles, type Service, type Vehicle } from '../../lib/types';
import { Notice, PageTitle } from '../../components/ui';
export default function Register() {
  const nav = useNavigate();
  const [selected, setSelected] = useState<Service[]>(['BATTERY']),
    [types, setTypes] = useState<Vehicle[]>(['CAR']),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError('');
    setBusy(true);
    try {
      await api(
        '/vendors/apply',
        json({
          ownerName: f.get('ownerName'),
          email: f.get('email'),
          password: f.get('password'),
          name: f.get('name'),
          registrationNo: f.get('registrationNo'),
          phone: f.get('phone'),
          address: f.get('address'),
          latitude: Number(f.get('latitude')),
          longitude: Number(f.get('longitude')),
          coverageKm: Number(f.get('coverageKm')),
          capacity: Number(f.get('capacity')),
          services: selected,
          vehicleTypes: types,
          attestation: f.get('attestation') === 'on',
        }),
      );
      nav('/login');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="container section">
      <PageTitle
        title="Become a service provider"
        description="Submit a business application, then sign in to provide evidence for administrator review."
      />
      <div className="registration-grid">
        <form className="panel stack" onSubmit={submit}>
          <h2>Account details</h2>
          <div className="field-grid">
            <label>
              Owner / representative name
              <input name="ownerName" required minLength={2} maxLength={100} />
            </label>
            <label>
              Email address
              <input type="email" name="email" autoComplete="email" required />
            </label>
          </div>
          <label>
            Password (at least 12 characters)
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
            />
          </label>
          <h2>Business and service base</h2>
          <div className="field-grid">
            <label>
              Business name
              <input name="name" required minLength={2} />
            </label>
            <label>
              Business registration number
              <input name="registrationNo" required minLength={3} />
            </label>
            <label>
              Contact number
              <input name="phone" type="tel" required />
            </label>
            <label>
              Business address
              <input name="address" required minLength={5} />
            </label>
            <label>
              Base latitude
              <input
                name="latitude"
                type="number"
                step="any"
                min={-90}
                max={90}
                defaultValue="7.2906"
                required
              />
            </label>
            <label>
              Base longitude
              <input
                name="longitude"
                type="number"
                step="any"
                min={-180}
                max={180}
                defaultValue="80.6337"
                required
              />
            </label>
            <label>
              Coverage (km)
              <input name="coverageKm" type="number" min={1} max={100} defaultValue="20" required />
            </label>
            <label>
              Simultaneous request capacity
              <input name="capacity" type="number" min={1} max={20} defaultValue="1" required />
            </label>
          </div>
          <fieldset>
            <legend>Assistance types</legend>
            <div className="checks">
              {services.map(([v, l]) => (
                <label className="check-row" key={v}>
                  <input
                    type="checkbox"
                    checked={selected.includes(v)}
                    onChange={(e) =>
                      setSelected((old) =>
                        e.target.checked ? [...old, v] : old.filter((x) => x !== v),
                      )
                    }
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Compatible vehicles</legend>
            <div className="checks">
              {vehicles.map(([v, l]) => (
                <label className="check-row" key={v}>
                  <input
                    type="checkbox"
                    checked={types.includes(v)}
                    onChange={(e) =>
                      setTypes((old) =>
                        e.target.checked ? [...old, v] : old.filter((x) => x !== v),
                      )
                    }
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="check-row">
            <input name="attestation" required type="checkbox" /> I am authorised to submit this
            business application and understand that this is a demonstration system.
          </label>
          <Notice error>{error}</Notice>
          <button
            className="button primary full"
            disabled={busy || !selected.length || !types.length}
          >
            {busy ? 'Submitting…' : 'Create provider application'} <ArrowRight size={19} />
          </button>
        </form>
        <aside className="summary-card">
          <ShieldCheck size={34} />
          <h2>Verification before visibility</h2>
          <ol className="instruction-list">
            <li>Create your business account.</li>
            <li>Sign in and upload sample identity and business registration evidence.</li>
            <li>An administrator reviews the application.</li>
            <li>Once approved, set your service base online.</li>
          </ol>
          <Notice>
            Demo only: do not submit real identity documents or confidential personal information.
          </Notice>
          <Link to="/login">Already applied? Sign in</Link>
        </aside>
      </div>
    </section>
  );
}
