const jwt = require("jsonwebtoken");

// Reads "Authorization: Bearer <token>", verifies it, and attaches the
// decoded payload ({ id, role }) to req.user. Rejects the request if the
// token is missing or invalid.
function verifyToken(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) {
        return res.status(401).json({ message: "Authentication required" });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded; // { id, role }
        next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}

// Use after verifyToken to restrict a route to admins only.
function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ message: "Admin access required" });
    }
    next();
}

// Use after verifyToken to restrict a route to citizens only.
function requireCitizen(req, res, next) {
    if (!req.user || req.user.role !== "citizen") {
        return res.status(403).json({ message: "Citizen access required" });
    }
    next();
}

module.exports = { verifyToken, requireAdmin, requireCitizen };
