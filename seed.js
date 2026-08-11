require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const Citizen = require("./models/Citizen");
const ServiceRequest = require("./models/ServiceRequest");
const Admin = require("./models/Admin");

const areas = ["Ras Al-Jora", "Ein Sara", "Al-Haras", "Al-Namasra", "Jabal Johar"];
const categories = ["Electricity", "Traffic", "Roads", "Waste"];

async function seedData() {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/smart_city");

        // Wipe existing demo data so this script is safe to re-run
        await Citizen.deleteMany({});
        await ServiceRequest.deleteMany({});
        await Admin.deleteMany({});

        // Seed the admin account from .env (never hardcode credentials)
        const adminUsername = process.env.SEED_ADMIN_USERNAME || "admin";
        const adminPassword = process.env.SEED_ADMIN_PASSWORD || "admin123";
        const hashedAdminPassword = await bcrypt.hash(adminPassword, 10);
        await Admin.create({ username: adminUsername, password: hashedAdminPassword });
        console.log(`Admin account ready -> username: ${adminUsername}`);

        // Demo citizens + one request each
        const demoPassword = await bcrypt.hash("password123", 10);

        for (let i = 1; i <= 100; i++) {
            const citizen = await Citizen.create({
                name: `Citizen ${i}`,
                email: `citizen${i}@example.com`,
                password: demoPassword,
                phone: `0590000${String(i).padStart(3, "0")}`,
                location: areas[i % areas.length]
            });

            await ServiceRequest.create({
                citizen: citizen._id,
                citizenName: citizen.name,
                title: `Request ${i}`,
                description: `Problem description ${i}`,
                category: categories[i % categories.length],
                status: "Pending",
                location: citizen.location
            });
        }

        console.log("100 Citizens Added (demo password: password123)");
        console.log("100 Requests Added");
        console.log("Now run `npm run sync-graph` to populate Neo4j with this data.");

        await mongoose.connection.close();
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
}

seedData();
