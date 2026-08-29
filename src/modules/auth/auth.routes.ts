import type { FastifyInstance } from "fastify";
import { dbPool } from "../../config/databases.js";
import bcrypt from "bcryptjs";
import { authenticate } from "../../middleware/authenticate.js";



export async function authRoutes(app:FastifyInstance) {
    
    app.post("/auth/register",async (request,reply)=>{

        const {name , email, password} = request.body as any;
        let result = await dbPool.query("SELECT id FROM users WHERE email = $1",[email]);

        if(result.rowCount){
            return reply.status(409).send({"error":"Email already in Use"});
        }   

        const password_hash = await bcrypt.hash(password,12);
         result  = await dbPool.query("INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email",[name,email,password_hash]);

         const newUser = result.rows;

         const token = app.jwt.sign({
            sub:newUser[0].id,
            email:newUser[0].email
         });
         return reply.status(201).send({token});
    });
    
    app.post("/auth/login",async (request,reply)=>{

        const {email,password} = request.body as any;
        let result = await dbPool.query("SELECT id,name,password_hash FROM users WHERE email = $1",[email]);

        if(result.rowCount===0){
            return reply.status(401).send({"error":"Invalid Email or Password"});
        }
        const User = result.rows[0];

        const valid = await bcrypt.compare(password,User.password_hash);

        if(!valid){
            return reply.status(401).send({"error":"Invalid Email or Password"});
        }

        const token = app.jwt.sign({sub:User.id,email:User.email});

        return reply.status(200).send({user:{id:User.id,name:User.name,email:User.email},token});

        
    });

    app.get("/auth/me",{preHandler:authenticate},async (request,reply)=>{

        const userId = (request.user as any).sub;
        console.log(userId);

        const {rows} = await dbPool.query("SELECT id , name ,email FROM users WHERE id = $1",[userId]);

        if(rows.length===0){
          return  reply.status(404).send({"error":"User Not Found"});
        }

        return reply.status(200).send(rows[0]);
    });
    
}