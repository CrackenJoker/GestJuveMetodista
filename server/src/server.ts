import "dotenv/config";
import { app } from "./app";
import { env } from "./config/env";
import { sequelize } from "./config/database";

async function bootstrap(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.info("PostgreSQL connection established.");

    const httpServer = app.listen(env.PORT, () => {
      console.info(`GestJuveMetodista API running on port ${env.PORT}`);
    });

    const shutdown = async (signal: string): Promise<void> => {
      console.info(`${signal} received. Shutting down...`);
      httpServer.close(async () => {
        await sequelize.close();
        process.exit(0);
      });
    };

    process.once("SIGINT", () => void shutdown("SIGINT"));
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (error) {
    console.error("Failed to start GestJuveMetodista API:", error);
    await sequelize.close();
    process.exit(1);
  }
}

void bootstrap();
