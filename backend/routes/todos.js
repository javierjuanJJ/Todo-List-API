import { Router } from 'express';
import { create, getAll, update, remove } from '../controllers/todos.js';
import { authMiddleware } from '../middlewares/auth.js';
import { validateTodo, validatePartialTodo } from '../schemas/todos.js';

const router = Router();

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.issues.map((i) => ({
          path: i.path,
          message: i.message,
        })),
      });
    }
    req.body = result.data;
    next();
  };
}

router.use(authMiddleware);

router.post('/', validate(validateTodo), create);
router.get('/', getAll);
router.put('/:id', validate(validatePartialTodo), update);
router.delete('/:id', remove);

export default router;
