
const { Pool } = require("pg");
require("dotenv").config();

const konfigurasi = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DB_SSL === "true"
            ? { rejectUnauthorized: false }
            : undefined
    }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT) || 5432
    };

const db = new Pool(konfigurasi);

db.query("SELECT 1")
    .then(() => {
        console.log("Database berhasil terhubung!");
    })
    .catch((error) => {
        console.error("Koneksi database gagal:", error.message);
    });

module.exports = db;
