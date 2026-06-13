import { Router, type RequestHandler } from "express";

export interface TaskRouteHandlers {
  createTask: RequestHandler;
  getTasks: RequestHandler;
  getTask: RequestHandler;
  getConversation: RequestHandler;
  clearCache: RequestHandler;
}

export interface HealthRouteHandlers {
  getHealth: RequestHandler;
}

export const createTaskRoutes = (handlers: TaskRouteHandlers): Router => {
  const router = Router();
  router.post("/task", handlers.createTask);
  router.get("/tasks", handlers.getTasks);
  router.get("/tasks/:task_id/conversation", handlers.getConversation);
  router.get("/tasks/:task_id", handlers.getTask);
  router.delete("/cache", handlers.clearCache);
  return router;
};

export const createHealthRoutes = (handlers: HealthRouteHandlers): Router => {
  const router = Router();
  router.get("/health", handlers.getHealth);
  return router;
};
