import {env} from "./config/env.js"

import {dbConnection} from "./config/databases.js"

import { buildApp } from "./app.js";

import { runMigration } from "./db/migrate.js";

const app  = await buildApp();

const start = async () => {
    try{
        await runMigration();
        await dbConnection();
        await app.listen({port:env.PORT,host:env.HOST});
        console.log(`Server running at http://localhost:${env.PORT}`);
    }
    catch(error){
        console.error(error);
        process.exit(1);
    }
};
start();