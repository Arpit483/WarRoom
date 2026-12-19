import Incident from '../models/Incident.js';

export async function findIncidentMembership(incidentId, userId) {
  const incident = await Incident.findById(incidentId);
  if (!incident) {
    return null;
  }

  const member = incident.members.find(({ userId: memberId }) => memberId.equals(userId));
  return member ? { incident, role: member.role } : null;
}
