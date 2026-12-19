import { Link, useParams } from 'react-router-dom';
import StateMessage from '../components/StateMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import IncidentControls from '../components/IncidentControls.jsx';
import PresenceList from '../components/PresenceList.jsx';
import TaskBoard from '../components/TaskBoard.jsx';
import TimelinePanel from '../components/TimelinePanel.jsx';
import { useIncidentRoom } from '../hooks/useIncidentRoom.js';
import { useAuthStore } from '../store/authStore.js';

export default function IncidentRoom() {
  const { id } = useParams();
  const user = useAuthStore((state) => state.user);
  const {
    incident,
    tasks,
    events,
    onlineUserIds,
    loading,
    loadingOlder,
    hasOlderEvents,
    error,
    socketConnected,
    loadOlderEvents,
    retry
  } = useIncidentRoom(id);

  if (loading) {
    return <StateMessage loading>Loading incident room…</StateMessage>;
  }
  if (!incident) {
    return (
      <StateMessage
        actionLabel="Try again"
        error={error || 'Incident could not be loaded.'}
        onAction={retry}
      />
    );
  }
  const isOwner = incident.members.some((member) => {
    const memberId = typeof member.userId === 'string' ? member.userId : member.userId?._id;
    return member.role === 'owner' && memberId === user?.id;
  });

  return (
    <div className="page-stack">
      <Link className="back-link" to="/incidents">← All incidents</Link>
      <section className="panel room-header room-title-bar">
        <div className="room-title-content">
          <p className="eyebrow">Incident room</p>
          <h1>{incident.title}</h1>
          <div className="badge-list room-badges">
            <StatusBadge tone={incident.status === 'resolved' ? 'success' : 'warning'}>
              {incident.status}
            </StatusBadge>
            <StatusBadge tone={incident.severity === 'critical' || incident.severity === 'high' ? 'danger' : 'neutral'}>
              {incident.severity}
            </StatusBadge>
            <StatusBadge>{incident.environment}</StatusBadge>
          </div>
        </div>
        <div className={`connection-indicator${socketConnected ? ' connected' : ''}`}>
          <span />
          {socketConnected ? 'Live updates' : 'Reconnecting…'}
        </div>
      </section>
      {error && <p className="room-alert" role="alert">{error}</p>}
      <TaskBoard incidentId={id} members={incident.members} tasks={tasks} />
      <div className="room-side-grid">
        <PresenceList members={incident.members} onlineUserIds={onlineUserIds} />
        <TimelinePanel
          events={events}
          hasOlderEvents={hasOlderEvents}
          loadingOlder={loadingOlder}
          members={incident.members}
          onLoadOlder={loadOlderEvents}
          tasks={tasks}
        />
        {isOwner && <IncidentControls incident={incident} incidentId={id} isOwner={isOwner} />}
      </div>
    </div>
  );
}
