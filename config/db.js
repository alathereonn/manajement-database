import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

export const pasienPool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_PASIEN_USER,
    password: process.env.DB_PASIEN_PASSWORD,
    database: process.env.DB_NAME,
});


export const dokterPool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_DOKTER_USER,
    password: process.env.DB_DOKTER_PASSWORD,
    database: process.env.DB_NAME,
});


export const adminPool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_ADMIN_USER,
    password: process.env.DB_ADMIN_PASSWORD,
    database: process.env.DB_NAME,
});