import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import StateMessage from '../components/StateMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { api } from '../services/api.js';

const initialForm = {
  title: '',
  severity: 'medium',
  environment: 'prod'
};

function badgeTone(value) {
  if (value === 'critical' || value === 'high') return 'danger';
  if (value === 'mitigating' || value === 'staging' || value === 'medium') return 'warning';
  if (value === 'resolved' || value === 'low' || value === 'dev') return 'success';
  return 'neutral';
}

export default function Incidents() {
  const [incidents, setIncidents] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.get('incidents');
      setIncidents(result.incidents);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function createIncident(event) {
    event.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Enter an incident title.');
      return;
    }

    setCreating(true);
    try {
      const result = await api.post('incidents', form);
      setIncidents((current) => [result.incident, ...current]);
      setForm(initialForm);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <p className="eyebrow">Incident command</p>
          <h1>Your incidents</h1>
          <p className="muted">A shared space to organize response and recovery.</p>
        </div>
      </section>

      <section className="content-grid">
        <div className="panel incident-panel">
          <div className="panel-heading">
            <div>
              <h2>Active rooms</h2>
              <p className="muted">Incidents you own or have been invited to.</p>
            </div>
            {!loading && <span className="count-pill">{incidents.length}</span>}
          </div>

          {loading ? (
            <StateMessage loading>Loading your incidents…</StateMessage>
          ) : error ? (
            <StateMessage error={error} actionLabel="Try again" onAction={loadIncidents} />
          ) : incidents.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">◎</span>
              <h3>No incidents yet</h3>
              <p className="muted">Create a room when your team needs to coordinate.</p>
            </div>
          ) : (
            <div className="incident-list">
              {incidents.map((incident) => (
                <Link className="incident-row" key={incident._id} to={`/incidents/${incident._id}`}>
                  <div className="incident-main">
                    <span className={`severity-dot severity-${incident.severity}`} />
                    <div className="incident-title-block">
                      <strong>{incident.title}</strong>
                      <span className="incident-meta">
                        Updated {new Date(incident.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="badge-list">
                    <StatusBadge tone={badgeTone(incident.severity)}>{incident.severity}</StatusBadge>
                    <StatusBadge tone={badgeTone(incident.environment)}>{incident.environment}</StatusBadge>
                    <StatusBadge tone={badgeTone(incident.status)}>{incident.status}</StatusBadge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <aside className="panel create-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Start coordinating</p>
              <h2>New incident</h2>
            </div>
          </div>
          <form className="form-stack" onSubmit={createIncident} noValidate>
            <label className="field">
              <span>Incident title</span>
              <input
                maxLength={200}
                name="title"
                onChange={updateForm}
                placeholder="e.g. API latency in production"
                required
                value={form.title}
              />
            </label>
            <label className="field">
              <span>Severity</span>
              <select name="severity" onChange={updateForm} value={form.severity}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="field">
              <span>Environment</span>
              <select name="environment" onChange={updateForm} value={form.environment}>
                <option value="dev">Development</option>
                <option value="staging">Staging</option>
                <option value="prod">Production</option>
              </select>
            </label>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <button className="button button-primary button-wide" disabled={creating} type="submit">
              {creating ? 'Creating room…' : 'Create incident'}
            </button>
          </form>
        </aside>
      </section>
    </div>
  );
}
