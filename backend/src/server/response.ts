import type { Response } from "express";
import type { Pagination } from "../contracts/index.js";

export function sendData<T>(
  res: Response,
  data: T,
  status = 200,
  pagination?: Pagination,
) {
  const meta: { requestId: string; pagination?: Pagination } = {
    requestId: res.req.requestId,
  };

  if (pagination) meta.pagination = pagination;

  return res.status(status).json({ data, meta });
}

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) {
  return res.status(status).json({
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
    },
    requestId: res.req.requestId,
  });
}

export function sendNoContent(res: Response) {
  return res.status(204).send();
}
