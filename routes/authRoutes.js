const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const router = express.Router();

const Citizen = require("../models/Citizen");
const Admin = require("../models/Admin");
const { safeDel } = require("../config/redis");
const graphSync = require("../services/graphSync");

function signToken(id, role) {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || "7d"
    });
}

// CITIZEN REGISTRATION
router.post("/register", async (req, res) => {
    try {
        const { name, email, phone, location, password } = req.body;

        if (!name || !email || !phone || !location || !password) {
            return res.status(400).json({ message: "All fields are required" });
        }
        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters" });
        }

        const existing = await Citizen.findOne({ email: email.toLowerCase() });
        if (existing) {
            return res.status(409).json({ message: "An account with this email already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const citizen = await Citizen.create({
            name,
            email,
            phone,
            location,
            password: hashedPassword
        });

        // Live graph sync - the citizen shows up in Neo4j immediately
        await graphSync.upsertCitizenNode(citizen);
        await safeDel("citizens");

        const token = signToken(citizen._id, "citizen");

        res.status(201).json({
            token,
            user: {
                id: citizen._id,
                name: citizen.name,
                email: citizen.email,
                location: citizen.location,
                role: "citizen"
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// CITIZEN LOGIN
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        const citizen = await Citizen.findOne({ email: email.toLowerCase() }).select("+password");
        if (!citizen) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const match = await bcrypt.compare(password, citizen.password);
        if (!match) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const token = signToken(citizen._id, "citizen");

        res.json({
            token,
            user: {
                id: citizen._id,
                name: citizen.name,
                email: citizen.email,
                location: citizen.location,
                role: "citizen"
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ADMIN LOGIN (admins are seeded, not self-registered - see seed.js)
router.post("/admin/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: "Username and password are required" });
        }

        const admin = await Admin.findOne({ username }).select("+password");
        if (!admin) {
            return res.status(401).json({ message: "Invalid username or password" });
        }

        const match = await bcrypt.compare(password, admin.password);
        if (!match) {
            return res.status(401).json({ message: "Invalid username or password" });
        }

        const token = signToken(admin._id, "admin");

        res.json({
            token,
            user: {
                id: admin._id,
                username: admin.username,
                role: "admin"
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
