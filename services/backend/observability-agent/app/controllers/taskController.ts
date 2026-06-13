import type { Request, Response, NextFunction } from "express";
import { TASK_NOT_FOUND_BODY } from "@observability-agent/core";
import type { AgentProxyService } from "../services/AgentProxyService";

export const createTaskController = (proxy: AgentProxyService) => ({
  createTask: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { task, previous_task_id: previousTaskId } = req.body as {
        task?: string;
        previous_task_id?: string;
      };
      if (!task || typeof task !== "string" || task.trim().length === 0) {
        res.status(400).json({ error: "task is required and must be a non-empty string" });
        return;
      }
      const result = await proxy.createTask(task, previousTaskId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  getTasks: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = Math.min(Number(req.query.limit ?? 50), 200);
      const offset = Number(req.query.offset ?? 0);
      const result = await proxy.getTasks(limit, offset);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  getTask: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await proxy.getTask(req.params.task_id);
      res.status(200).json(result);
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status === 404) {
        res.status(404).json(TASK_NOT_FOUND_BODY);
        return;
      }
      next(error);
    }
  },

  getConversation: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await proxy.getConversation(req.params.task_id);
      res.status(200).json(result);
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status === 404) {
        res.status(404).json(TASK_NOT_FOUND_BODY);
        return;
      }
      next(error);
    }
  },

  clearCache: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await proxy.clearCache();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
});
