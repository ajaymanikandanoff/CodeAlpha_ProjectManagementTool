import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const bearerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const token = bearerToken || req.cookies?.strata_token;

    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ message: 'Invalid or expired session' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

export async function getWorkspaceMembership(workspaceId, userId) {
  const workspace = await Workspace.findById(workspaceId).populate(
    'members.user',
    'name email jobTitle avatarColor avatarUrl'
  );
  if (!workspace) return { workspace: null, member: null };

  const member = workspace.members.find(
    (m) => String(m.user?._id || m.user) === String(userId)
  );
  return { workspace, member };
}

export function requireWorkspaceRole(allowedRoles = ['owner', 'admin', 'member', 'viewer']) {
  return async (req, res, next) => {
    try {
      const workspaceId = req.params.workspaceId || req.body.workspaceId || req.query.workspaceId;
      if (!workspaceId) {
        return res.status(400).json({ message: 'Workspace ID is required' });
      }
      const { workspace, member } = await getWorkspaceMembership(workspaceId, req.user._id);
      if (!workspace) {
        return res.status(404).json({ message: 'Workspace not found' });
      }
      if (!member) {
        return res.status(403).json({ message: 'You do not have access to this workspace' });
      }
      if (!allowedRoles.includes(member.role)) {
        return res.status(403).json({
          message: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}`,
        });
      }
      req.workspace = workspace;
      req.memberRole = member.role;
      next();
    } catch (err) {
      next(err);
    }
  };
}
