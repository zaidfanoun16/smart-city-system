const mongoose = require("mongoose");

const serviceRequestSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            required: true,
            trim: true
        },

        category: {
            type: String,
            required: true,
            enum: ["Electricity", "Traffic", "Roads", "Waste", "Water", "Other"]
        },

        status: {
            type: String,
            enum: ["Pending", "In Progress", "Resolved"],
            default: "Pending"
        },

        // Real relational link to the citizen (replaces the old free-text
        // citizenName field, which allowed duplicate-name mixups).
        citizen: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Citizen",
            required: true
        },

        // Snapshot of the citizen's name at submission time - convenient
        // for display/history even if the citizen record later changes.
        citizenName: {
            type: String,
            required: true
        },

        location: {
            type: String,
            required: true,
            trim: true
        },

        resolvedAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("ServiceRequest", serviceRequestSchema);
