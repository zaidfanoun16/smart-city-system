const { runQuery } = require("../config/neo4j");

// This module keeps Neo4j in sync with MongoDB in real time. Every route
// that creates/updates/deletes a Citizen or ServiceRequest calls one of
// these functions right after the MongoDB write succeeds - that's what
// was missing before (mongoToGraph.js only ran as a one-off manual script).
//
// Every function fails soft: if Neo4j is down, we log and move on so the
// core app (Mongo + Redis) keeps working. mongoToGraph.js is kept as a
// separate "rebuild the whole graph from scratch" tool for backfills.

async function upsertCitizenNode(citizen) {
    try {
        await runQuery(
            `
            MERGE (c:Citizen { mongoId: $mongoId })
            SET c.name = $name, c.email = $email

            MERGE (a:Area { name: $area })
            MERGE (c)-[:LIVES_IN]->(a)
            `,
            {
                mongoId: citizen._id.toString(),
                name: citizen.name,
                email: citizen.email,
                area: citizen.location
            }
        );
    } catch (error) {
        console.error("Graph sync (citizen) failed:", error.message);
    }
}

async function removeCitizenNode(citizenId) {
    try {
        await runQuery(
            `MATCH (c:Citizen { mongoId: $mongoId }) DETACH DELETE c`,
            { mongoId: citizenId.toString() }
        );
    } catch (error) {
        console.error("Graph sync (citizen delete) failed:", error.message);
    }
}

async function upsertRequestNode(request) {
    try {
        await runQuery(
            `
            MATCH (c:Citizen { mongoId: $citizenId })

            MERGE (r:Request { mongoId: $requestId })
            SET r.title = $title,
                r.category = $category,
                r.status = $status,
                r.location = $location

            MERGE (d:Department { name: $department })

            MERGE (c)-[:REPORTED]->(r)
            MERGE (r)-[:BELONGS_TO]->(d)
            `,
            {
                citizenId: request.citizen.toString(),
                requestId: request._id.toString(),
                title: request.title,
                category: request.category,
                status: request.status,
                location: request.location,
                department: `${request.category} Department`
            }
        );
    } catch (error) {
        console.error("Graph sync (request) failed:", error.message);
    }
}

async function updateRequestStatus(requestId, status) {
    try {
        await runQuery(
            `MATCH (r:Request { mongoId: $requestId }) SET r.status = $status`,
            { requestId: requestId.toString(), status }
        );
    } catch (error) {
        console.error("Graph sync (status update) failed:", error.message);
    }
}

async function removeRequestNode(requestId) {
    try {
        await runQuery(
            `MATCH (r:Request { mongoId: $requestId }) DETACH DELETE r`,
            { requestId: requestId.toString() }
        );
    } catch (error) {
        console.error("Graph sync (request delete) failed:", error.message);
    }
}

module.exports = {
    upsertCitizenNode,
    removeCitizenNode,
    upsertRequestNode,
    updateRequestStatus,
    removeRequestNode
};
