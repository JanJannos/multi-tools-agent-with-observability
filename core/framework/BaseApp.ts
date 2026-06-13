import type { Server } from "node:http";
import express, { type Application, type Request, type Response, type NextFunction } from "express";

export abstract class BaseApp {
  protected readonly app: Application;
  private configured = false;

  constructor() {
    this.app = express();
    this.app.use(express.json());
  }

  private configureOnce = (): void => {
    if (this.configured) return;
    this.configure();
    this.configured = true;
  };

  protected use = (path: string, router: express.Router): void => {
    this.app.use(path, router);
  };

  protected setErrorHandler = (
    handler: (err: Error, req: Request, res: Response, next: NextFunction) => void,
  ): void => {
    this.app.use(handler);
  };

  abstract configure(): void;

  createApp = (): Application => {
    this.configureOnce();
    return this.app;
  };

  listen = (port: number, onReady?: () => void): Server => {
    this.configureOnce();
    return this.app.listen(port, () => {
      onReady?.();
    });
  };
}
