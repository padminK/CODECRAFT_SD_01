import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const client = new pg.Client({
  connectionString: 'postgresql://postgres:postgres@localhost:5432/postgres',
});

async function createDb() {
  try {
    await client.connect();
    const res = await client.query("SELECT 1 FROM pg_database WHERE datname = 'saas_db'");
    if (res.rowCount === 0) {
      await client.query('CREATE DATABASE saas_db');
      console.log('Database saas_db created successfully!');
    } else {
      console.log('Database saas_db already exists.');
    }
  } catch (err) {
    console.log('Note regarding DB creation:', err.message);
  } finally {
    await client.end();
  }
}

createDb();

