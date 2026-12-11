import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "../errors.js";

function issues(error: z.ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

export function parseBody<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    throw ApiError.validation("The request body is invalid.", issues(result.error));
  }
  return result.data;
}

export function parseQuery<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const result = schema.safeParse(req.query);
  if (!result.success) {
    throw ApiError.validation("The query parameters are invalid.", issues(result.error));
  }
  return result.data;
}

export function parseParams<T extends z.ZodType>(req: Request, schema: T): z.infer<T> {
  const result = schema.safeParse(req.params);
  if (!result.success) {
    throw ApiError.validation("The route parameters are invalid.", issues(result.error));
  }
  return result.data;
}
