require("dotenv").config();

const express = require("express");
const cors = require("cors");

const connectMongoDB = require("./config/mongodb");
const { connectNeo4j } = require("./config/neo4j");

const authRoutes = require("./routes/authRoutes");
const citizenRoutes = require("./routes/citizenRoutes");
const serviceRequestRoutes = require("./routes/serviceRequestRoutes");
const graphRoutes = require("./routes/graphRoutes");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// Databases
connectMongoDB();
connectNeo4j();
require("./config/redis"); // connects itself on require

// Routes
app.use("/auth", authRoutes);
app.use("/citizens", citizenRoutes);
app.use("/requests", serviceRequestRoutes);
app.use("/graph", graphRoutes);

// Central error handler (catches anything not already handled in routes)
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: "Something went wrong on the server" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
