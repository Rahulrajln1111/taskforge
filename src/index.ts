import {env} from "./config/env.js"

import {dbConnection} from "./config/databases.js"

import fastify from "fastify"

const app = fastify({logger:true});

app.get("/health",async (req,reply)=>{
    return {status:"Ok"}
})

const start = async () => {
    try{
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