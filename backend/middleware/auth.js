const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "dev_only_change_in_render";

function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Unauthorized. Please log in to continue.",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, role, phone, name }
    next();
  } catch (err) {
    return res.status(401).json({
      message: "Invalid or expired session. Please log in again.",
    });
  }
}

// Restrict specific routes to allowed roles (e.g., allowRoles("Coordinator", "Volunteer"))
function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Forbidden. You do not have permission to access this resource.",
      });
    }
    next();
  };
}

module.exports = { protect, allowRoles, JWT_SECRET };