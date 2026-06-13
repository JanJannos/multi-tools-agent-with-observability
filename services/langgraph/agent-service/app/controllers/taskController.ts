import type { Request, Response, NextFunction } from "express";
import { TASK_NOT_FOUND_BODY } from "@observability-agent/core";
import { z } from "zod";
import type { AgentService } from "../services/AgentService";

const taskSchema = z.object({
  task: z.string().min(1),
  previous_task_id: z.string().uuid().optional(),
});

export const createTaskController = (agentService: AgentService) => ({
  createTask: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = taskSchema.parse(req.body);
      const result = await agentService.startTask({
        task: body.task,
        previousTaskId: body.previous_task_id,
      });
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  },

  getTasks: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = Math.min(Number(req.query.limit ?? 50), 200);
      const offset = Number(req.query.offset ?? 0);
      const result = await agentService.getTasks(limit, offset);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  getTask: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await agentService.getTask(req.params.task_id);
      if (!result) {
        res.status(404).json(TASK_NOT_FOUND_BODY);
        return;
      }
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  getConversation: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await agentService.getConversation(req.params.task_id);
      if (!result) {
        res.status(404).json(TASK_NOT_FOUND_BODY);
        return;
      }
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  clearCache: async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await agentService.clearCache();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
});
