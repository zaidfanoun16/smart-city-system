const express = require("express");
const router = express.Router();

const { runQuery } = require("../config/neo4j");
const { verifyToken, requireAdmin } = require("../middleware/auth");

// These are queries MongoDB aggregation can't answer well - they lean on
// relationships (Citizen -LIVES_IN-> Area, Citizen -REPORTED-> Request
// -BELONGS_TO-> Department), which is the whole reason Neo4j is in this
// stack. All admin-only.

// Which department currently has the heaviest open workload
router.get("/department-load", verifyToken, requireAdmin, async (req, res) => {
    try {
        const records = await runQuery(`
            MATCH (r:Request)-[:BELONGS_TO]->(d:Department)
            WHERE r.status <> "Resolved"
            RETURN d.name AS department, count(r) AS openRequests
            ORDER BY openRequests DESC
        `);

        res.json(records.map(r => ({
            department: r.get("department"),
            openRequests: r.get("openRequests").toNumber()
        })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Which areas report the most problems, broken down by category -
// useful for spotting a neighborhood with a recurring infrastructure issue
router.get("/area-hotspots", verifyToken, requireAdmin, async (req, res) => {
    try {
        const records = await runQuery(`
            MATCH (c:Citizen)-[:LIVES_IN]->(a:Area)
            MATCH (c)-[:REPORTED]->(r:Request)
            RETURN a.name AS area, r.category AS category, count(r) AS total
            ORDER BY total DESC
            LIMIT 15
        `);

        res.json(records.map(r => ({
            area: r.get("area"),
            category: r.get("category"),
            total: r.get("total").toNumber()
        })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Citizens in the same area who reported the same category of problem -
// a graph traversal MongoDB can't do without multiple round trips
router.get("/related-reporters/:requestId", verifyToken, requireAdmin, async (req, res) => {
    try {
        const records = await runQuery(
            `
            MATCH (r:Request { mongoId: $requestId })<-[:REPORTED]-(c:Citizen)-[:LIVES_IN]->(a:Area)
            MATCH (other:Citizen)-[:LIVES_IN]->(a)
            MATCH (other)-[:REPORTED]->(otherReq:Request { category: r.category })
            WHERE other <> c
            RETURN DISTINCT other.name AS name, otherReq.title AS requestTitle, otherReq.status AS status
            LIMIT 10
            `,
            { requestId: req.params.requestId }
        );

        res.json(records.map(r => ({
            name: r.get("name"),
            requestTitle: r.get("requestTitle"),
            status: r.get("status")
        })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
