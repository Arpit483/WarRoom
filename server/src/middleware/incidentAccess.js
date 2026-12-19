import { asyncHandler } from '../utils/asyncHandler.js';
import { findIncidentMembership } from '../utils/incidentMembership.js';

export const requireIncidentMember = asyncHandler(async (req, res, next) => {
  const membership = await findIncidentMembership(req.params.id, req.user._id);
  if (!membership) {
    return res.status(404).json({ message: 'Incident not found' });
  }

  req.incident = membership.incident;
  req.incidentRole = membership.role;
  next();
});

export const requireIncidentOwner = [
  requireIncidentMember,
  (req, res, next) => {
    if (req.incidentRole !== 'owner') {
      return res.status(403).json({ message: 'Incident owner access required' });
    }
    next();
  }
];
