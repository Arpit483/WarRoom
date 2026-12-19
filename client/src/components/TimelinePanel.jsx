import { useState } from 'react';
import StateMessage from './StateMessage.jsx';

function idOf(value) {
  if (typeof value === 'string') return value;
  return value?._id;
}

function actorName(event, members) {
  const actorId = idOf(event.actorId);
  if (event.actorId?.name) return event.actorId.name;
  const member = members.find((item) => idOf(item.userId) === actorId);
  return member?.userId?.name || 'A teammate';
}

function taskName(event, tasks) {
  const taskId = event.data?.taskId?.toString();
  return tasks.find((task) => task._id === taskId)?.title || 'a task';
}

function describeEvent(event, members, tasks) {
  const actor = actorName(event, members);
  const title = taskName(event, tasks);
  const data = event.data || {};

  if (event.type === 'incident.created') return `${actor} opened this incident.`;
  if (event.type === 'incident.status_changed') {
    return `${actor} changed the incident status from ${data.from} to ${data.to}.`;
  }
  if (event.type === 'member.added') return `${actor} added a member to the incident.`;
  if (event.type === 'member.removed') return `${actor} removed a member from the incident.`;
  if (event.type === 'task.created') return `${actor} created '${data.title || title}'.`;
  if (event.type === 'task.archived') return `${actor} archived ${title}.`;

  if (event.type === 'task.updated') {
    const changes = data.changes || {};
    if (changes.column) {
      return `${actor} moved '${title}' from ${changes.column.from} to ${changes.column.to}.`;
    }
    if (changes.assigneeId) {
      const to = changes.assigneeId.to;
      const assigned = members.find((member) => idOf(member.userId) === to);
      return to
        ? `${actor} assigned '${title}' to ${assigned?.userId?.name || 'a teammate'}.`
        : `${actor} unassigned '${title}'.`;
    }
    return `${actor} updated '${title}'.`;
  }

  return `${actor} updated the incident.`;
}

export default function TimelinePanel({
  events,
  members,
  tasks,
  hasOlderEvents,
  loadingOlder,
  onLoadOlder
}) {
  const [error, setError] = useState('');

  async function loadOlder() {
    setError('');
    try {
      await onLoadOlder();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="panel side-panel timeline-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Incident history</p>
          <h2>Timeline</h2>
        </div>
      </div>
      {events.length === 0 ? (
        <p className="column-empty">No events recorded yet.</p>
      ) : (
        <ol className="timeline-list">
          {events.map((event) => (
            <li className="timeline-item" key={event._id}>
              <span className="timeline-marker" />
              <div>
                <p>{describeEvent(event, members, tasks)}</p>
                <time dateTime={event.createdAt}>
                  {new Date(event.createdAt).toLocaleString()}
                </time>
              </div>
            </li>
          ))}
        </ol>
      )}
      {error && <StateMessage error={error} />}
      {hasOlderEvents && (
        <button
          className="button button-secondary button-wide older-button"
          disabled={loadingOlder}
          onClick={loadOlder}
          type="button"
        >
          {loadingOlder ? 'Loading…' : 'Load older events'}
        </button>
      )}
    </section>
  );
}
