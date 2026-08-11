// One-off / maintenance script: rebuilds the ENTIRE Neo4j graph from
// whatever is currently in MongoDB. This is NOT how the graph stays in
// sync during normal operation anymore - server.js now calls
// services/graphSync.js after every citizen/request create-update-delete,
// so Neo4j updates live as the app is used.
//
// Use this script when you need a full backfill or rebuild, e.g.:
//   - first time setting up the project against existing Mongo data
//   - Neo4j was down for a while and drifted out of sync
//   - you wiped the graph and want to regenerate it from Mongo
//
// Run with: npm run sync-graph

require("dotenv").config();

const mongoose = require("mongoose");
const neo4j = require("neo4j-driver");

const Citizen = require("./models/Citizen");
const ServiceRequest = require("./models/ServiceRequest");

async function transferData() {
    const driver = neo4j.driver(
        process.env.NEO4J_URI || "bolt://127.0.0.1:7687",
        neo4j.auth.basic(
            process.env.NEO4J_USER || "neo4j",
            process.env.NEO4J_PASSWORD || "neo4j"
        )
    );
    const session = driver.session();

    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/smart_city");

        // Wipe the old graph so this is a clean rebuild
        await session.run(`MATCH (n) DETACH DELETE n`);
        console.log("Old graph deleted");

        const citizens = await Citizen.find();
        const requests = await ServiceRequest.find();

        for (const citizen of citizens) {
            await session.run(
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
        }

        for (const request of requests) {
            await session.run(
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
        }

        console.log(`Synced ${citizens.length} citizens and ${requests.length} requests to Neo4j`);
    } catch (error) {
        console.error(error);
    } finally {
        await session.close();
        await driver.close();
        await mongoose.connection.close();
    }
}

transferData();
