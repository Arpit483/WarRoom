function userIdOf(member) {
  return typeof member.userId === 'string' ? member.userId : member.userId?._id;
}

export default function PresenceList({ members, onlineUserIds }) {
  const online = new Set(onlineUserIds);

  return (
    <section className="panel side-panel">
      <div className="panel-heading">
        <div>
          <h2>People</h2>
          <p className="muted">{members.length} incident {members.length === 1 ? 'member' : 'members'}</p>
        </div>
      </div>
      <ul className="people-list">
        {members.map((member) => {
          const userId = userIdOf(member);
          const name = typeof member.userId === 'string' ? 'Incident member' : member.userId?.name;
          const isOnline = online.has(String(userId));
          return (
            <li className="person-row" key={userId}>
              <span className="person-avatar">{(name || '?').slice(0, 1).toUpperCase()}</span>
              <span className="person-name">{name || 'Incident member'}</span>
              <span className={`presence-dot${isOnline ? ' is-online' : ''}`} title={isOnline ? 'Online' : 'Offline'} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
