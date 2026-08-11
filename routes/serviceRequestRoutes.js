const express = require("express");
const router = express.Router();

const ServiceRequest = require("../models/ServiceRequest");
const Citizen = require("../models/Citizen");
const { safeGet, safeSet, safeDel } = require("../config/redis");
const { verifyToken, requireAdmin, requireCitizen } = require("../middleware/auth");
const graphSync = require("../services/graphSync");

// ADD NEW SERVICE REQUEST (citizen only - identity comes from the JWT,
// never from a free-text field, so it can't be spoofed or misspelled)
router.post("/add", verifyToken, requireCitizen, async (req, res) => {
    try {
        const citizen = await Citizen.findById(req.user.id);
        if (!citizen) {
            return res.status(404).json({ message: "Citizen account not found" });
        }

        const { title, description, category, location } = req.body;
        if (!title || !description || !category || !location) {
            return res.status(400).json({ message: "All fields are required" });
        }

        const request = await ServiceRequest.create({
            title,
            description,
            category,
            location,
            citizen: citizen._id,
            citizenName: citizen.name
        });

        // Live graph sync
        await graphSync.upsertRequestNode(request);
        await safeDel("requests");

        res.status(201).json(request);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET MY OWN REQUESTS (citizen only)
router.get("/my", verifyToken, requireCitizen, async (req, res) => {
    try {
        const requests = await ServiceRequest.find({ citizen: req.user.id }).sort({ createdAt: -1 });
        res.json(requests);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET ALL SERVICE REQUESTS (admin only) - Redis cached
router.get("/", verifyToken, requireAdmin, async (req, res) => {
    try {
        const cached = await safeGet("requests");
        if (cached) {
            return res.json(JSON.parse(cached));
        }

        const requests = await ServiceRequest.find().sort({ createdAt: -1 });
        await safeSet("requests", JSON.stringify(requests));

        res.json(requests);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ANALYTICS - TOP CITIZENS (admin only)
router.get("/analytics/citizens-ranking", verifyToken, requireAdmin, async (req, res) => {
    try {
        const result = await ServiceRequest.aggregate([
            { $group: { _id: "$citizenName", totalRequests: { $sum: 1 } } },
            { $sort: { totalRequests: -1 } },
            { $limit: 5 }
        ]);
        res.json(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ANALYTICS - TOP LOCATIONS (admin only)
router.get("/analytics/top-locations", verifyToken, requireAdmin, async (req, res) => {
    try {
        const result = await ServiceRequest.aggregate([
            { $group: { _id: "$location", totalRequests: { $sum: 1 } } },
            { $sort: { totalRequests: -1 } }
        ]);
        res.json(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ANALYTICS - TOP CATEGORIES (admin only)
router.get("/analytics/top-categories", verifyToken, requireAdmin, async (req, res) => {
    try {
        const result = await ServiceRequest.aggregate([
            { $group: { _id: "$category", totalRequests: { $sum: 1 } } },
            { $sort: { totalRequests: -1 } }
        ]);
        res.json(result);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// UPDATE SERVICE REQUEST STATUS (admin only)
router.put("/update/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const update = { ...req.body };
        if (update.status === "Resolved") {
            update.resolvedAt = new Date();
        }

        const updatedRequest = await ServiceRequest.findByIdAndUpdate(
            req.params.id,
            update,
            { new: true }
        );

        if (!updatedRequest) {
            return res.status(404).json({ message: "Request not found" });
        }

        // Live graph sync - status change reflected in Neo4j immediately
        await graphSync.updateRequestStatus(updatedRequest._id, updatedRequest.status);
        await safeDel("requests");

        res.json(updatedRequest);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE SERVICE REQUEST (admin only)
router.delete("/delete/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await ServiceRequest.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ message: "Request not found" });
        }

        await graphSync.removeRequestNode(deleted._id);
        await safeDel("requests");

        res.json({ message: "Request deleted successfully" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
