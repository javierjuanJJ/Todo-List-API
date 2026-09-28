import { Router } from 'express';
import { create, getAll, update, remove } from '../controllers/todos.js';
import { authMiddleware } from '../middlewares/auth.js';
import {
  validateTodo,
  validatePartialTodo,
  validateQueryParams,
  validateTodoId,
} from '../schemas/todos.js';

const router = Router();

function failure(result) {
  return {
    error: 'Validation failed',
    details: result.error.issues.map((i) => ({
      path: i.path,
      message: i.message,
    })),
  };
}

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(failure(result));
    }
    req.body = result.data;
    next();
  };
}

// Express 5 expone req.query como getter sin setter, así que el resultado
// validado se expone en req.validatedQuery en lugar de sobrescribir req.query.
function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return res.status(400).json(failure(result));
    }
    req.validatedQuery = result.data;
    next();
  };
}

function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return res.status(400).json(failure(result));
    }
    req.validatedParams = result.data;
    next();
  };
}

router.use(authMiddleware);

router.post('/', validateBody(validateTodo), create);
router.get('/', validateQuery(validateQueryParams), getAll);
router.put('/:id', validateParams(validateTodoId), validateBody(validatePartialTodo), update);
router.delete('/:id', validateParams(validateTodoId), remove);

export default router;
