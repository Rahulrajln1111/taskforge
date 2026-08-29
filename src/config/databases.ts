import pg from "pg"

import {env} from "./env.js"

import { Pool } from "pg"

export const dbPool = new Pool({
    connectionString:env.DATABASE_URL
});

export async function dbConnection():Promise<void>{

    const client = await dbPool.connect();

    try {
        await client.query("SELECT 1")
        console.log('Database connection successful');
    }
    catch(error){
    console.error('Database connection failed:', error);
    process.exit(1);
    }
    finally{
    client.release();
    }
}

