import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config()

export const pool = mysql.createPool({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
})

export async function checkDatabase() {
  try {
    await pool.query('SELECT 1')
    return { connected: true, detail: 'Connection healthy' }
  } catch (error) {
    return { connected: false, detail: error.code || 'Database unavailable' }
  }
}
