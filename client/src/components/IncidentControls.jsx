import { useState } from 'react';
import { api } from '../services/api.js';
import { useRoomStore } from '../store/roomStore.js';

function userIdOf(member) {
  return typeof member.userId === 'string' ? member.userId : member.userId?._id;
}

export default function IncidentControls({ incident, incidentId, isOwner }) {
  const setIncident = useRoomStore((state) => state.setIncident);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingStatus, setPendingStatus] = useState('');

  if (!isOwner) return null;

  async function addMember(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const result = await api.post(`incidents/${incidentId}/members`, { email });
      setIncident(result.incident);
      setEmail('');
      setNotice('Member added.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function removeMember(member) {
    const userId = userIdOf(member);
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await api.delete(`incidents/${incidentId}/members/${userId}`);
      setIncident({
        ...incident,
        members: incident.members.filter((item) => userIdOf(item) !== userId)
      });
      setNotice('Member removed.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function changeStatus(event) {
    setError('');
    setNotice('');
    setPendingStatus(event.target.value);
    setLoading(true);
    try {
      const result = await api.patch(`incidents/${incidentId}`, {
        status: event.target.value
      });
      setIncident(result.incident);
      setNotice('Incident status updated.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPendingStatus('');
      setLoading(false);
    }
  }

  return (
    <section className="panel side-panel owner-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Owner tools</p>
          <h2>Manage incident</h2>
        </div>
      </div>
      <label className="field">
        <span>Incident status</span>
        <select disabled={loading} onChange={changeStatus} value={pendingStatus || incident.status}>
          <option value="open">Open</option>
          <option value="mitigating">Mitigating</option>
          <option value="resolved">Resolved</option>
        </select>
      </label>
      <form className="member-invite-form" onSubmit={addMember}>
        <label className="field">
          <span>Invite by email</span>
          <input
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="teammate@company.com"
            required
            type="email"
            value={email}
          />
        </label>
        <button className="button button-primary button-wide" disabled={loading} type="submit">
          Add member
        </button>
      </form>
      <div className="manage-members">
        <h3>Incident members</h3>
        {incident.members.map((member) => (
          <div className="manage-member" key={userIdOf(member)}>
            <span>{typeof member.userId === 'string' ? 'Incident member' : member.userId?.name}</span>
            {member.role === 'owner' ? (
              <span className="owner-label">Owner</span>
            ) : (
              <button
                className="text-button"
                disabled={loading}
                onClick={() => removeMember(member)}
                type="button"
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
    </section>
  );
}
