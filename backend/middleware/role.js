/**
 * Creates middleware restricting access to users with one of the specified roles.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied: requires ${allowedRoles.join(' or ')} role`,
      });
    }

    return next();
  };
}

const adminOnly = requireRole('admin');
const driverOnly = requireRole('driver');

module.exports = {
  requireRole,
  adminOnly,
  driverOnly,
};
