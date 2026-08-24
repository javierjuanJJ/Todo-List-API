import { Router } from 'express';
import { register, login, refreshToken } from '../controllers/auth.js';
import { validateRegister, validateLogin, validateRefreshToken } from '../schemas/auth.js';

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

router.post('/register', validate(validateRegister), register);
router.post('/login', validate(validateLogin), login);
router.post('/refresh-token', validate(validateRefreshToken), refreshToken);

export default router;
