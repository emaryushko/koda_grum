import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

type Schemas = {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
};

// Validates and replaces req.body / req.params / req.query with parsed data.
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    for (const key of ['params', 'query', 'body'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const parsed = schema.parse(req[key]);
      if (key === 'query') {
        // Express 5 makes req.query a getter-only property.
        Object.defineProperty(req, 'query', { value: parsed, writable: true, configurable: true });
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (req as any)[key] = parsed;
      }
    }
    next();
  };
}

// Typed accessors for data already validated by `validate`.
export function params<T>(req: Request): T {
  return req.params as unknown as T;
}

export function query<T>(req: Request): T {
  return req.query as unknown as T;
}

export function body<T>(req: Request): T {
  return req.body as T;
}