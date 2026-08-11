const neo4j = require("neo4j-driver");

let driver = null;

function getDriver() {
    if (!driver) {
        driver = neo4j.driver(
            process.env.NEO4J_URI || "bolt://127.0.0.1:7687",
            neo4j.auth.basic(
                process.env.NEO4J_USER || "neo4j",
                process.env.NEO4J_PASSWORD || "neo4j"
            )
        );
    }
    return driver;
}

async function connectNeo4j() {
    try {
        const d = getDriver();
        await d.verifyConnectivity();
        console.log("Neo4j Connected");
    } catch (error) {
        // Don't crash the whole server if the graph DB is unreachable -
        // the app still works, just without graph sync/analytics.
        console.error("Neo4j Connection Error:", error.message);
    }
}

// Runs a single Cypher query in its own session and always closes it.
async function runQuery(cypher, params = {}) {
    const session = getDriver().session();
    try {
        const result = await session.run(cypher, params);
        return result.records;
    } finally {
        await session.close();
    }
}

module.exports = { getDriver, connectNeo4j, runQuery };
