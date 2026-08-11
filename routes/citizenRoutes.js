const express = require("express");
const router = express.Router();

const Citizen = require("../models/Citizen");
const { safeGet, safeSet, safeDel } = require("../config/redis");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const graphSync = require("../services/graphSync");

// GET ALL CITIZENS (admin only) - Redis cached
router.get("/", verifyToken, requireAdmin, async (req, res) => {
    try {
        const cached = await safeGet("citizens");
        if (cached) {
            return res.json(JSON.parse(cached));
        }

        const citizens = await Citizen.find();
        await safeSet("citizens", JSON.stringify(citizens));

        res.json(citizens);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// UPDATE CITIZEN (admin only)
router.put("/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { password, ...updateFields } = req.body; // never update password through this route

        const updatedCitizen = await Citizen.findByIdAndUpdate(
            req.params.id,
            updateFields,
            { new: true }
        );

        if (!updatedCitizen) {
            return res.status(404).json({ message: "Citizen not found" });
        }

        await graphSync.upsertCitizenNode(updatedCitizen);
        await safeDel("citizens");

        res.json(updatedCitizen);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE CITIZEN (admin only)
router.delete("/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const deleted = await Citizen.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ message: "Citizen not found" });
        }

        await graphSync.removeCitizenNode(deleted._id);
        await safeDel("citizens");

        res.json({ message: "Citizen deleted" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
