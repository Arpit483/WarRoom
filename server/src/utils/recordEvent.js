import Event from '../models/Event.js';
import { emitToIncident } from '../sockets/emitter.js';

export async function recordEvent({ incidentId, actorId, type, data = {} }) {
  const event = await Event.create({ incidentId, actorId, type, data });
  emitToIncident(incidentId, 'event:created', { event });
  return event;
}
