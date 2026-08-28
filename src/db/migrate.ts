import { error, time } from 'console';
import { dbPool } from '../config/databases.js';
import fs from "fs";
import path from 'path';
import { fileURLToPath } from 'url';
import { fi } from 'zod/locales';

const _filename = fileURLToPath(import.meta.url)
const _dirname = path.dirname(_filename)

export async function runMigration() {
    const client = await dbPool.connect();

    try {

        await client.query("BEGIN");

        await client.query(
            `CREATE TABLE IF NOT EXISTS _migrations(
            name TEXT NOT NULL,
            run_at TIMESTAMPTZ DEFAULT NOW()
        )`
        );



        const migDir = path.join(_dirname,"migrations");

        const files = fs.readdirSync(migDir).sort();

        for(const file of files){
            const {rows} = await client.query("SELECT * FROM _migrations WHERE name = $1",[file]);

            if(rows.length===0){
                console.log(`Applying migration: ${file}`);
                const sql = fs.readFileSync(path.join(migDir,file),"utf-8");
                await client.query(sql);

                await client.query("INSERT INTO _migrations (name) VALUES($1)",[file]);

            }
        }

    await client.query("COMMIT");
    console.log("Migrations completed");

    }
    catch(err){
        await client.query("ROLLBACK");
        throw err;
    }
    finally{
        client.release();
    }
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if(isMain){
    runMigration().catch((err)=>{
        console.log(err);
        process.exit(1);
    });
}
