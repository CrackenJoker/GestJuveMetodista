import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import { authRouter } from "./auth/auth.routes";
import { membersRouter } from "./members/members.routes";
import { registerModelAssociations } from "./models";

registerModelAssociations();
export const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/v1/health", (_req, res) => res.status(200).json({ success: true, data: { service: "gestjuvemetodista-api", status: "healthy" } }));
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/members", membersRouter);
app.use((_req, res) => res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Recurso não encontrado." } }));
