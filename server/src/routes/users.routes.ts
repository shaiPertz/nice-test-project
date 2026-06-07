import { Router, Response } from 'express';
import { User } from '../models/User.model';
import { authMiddleware, AuthRequest } from '../middleware/auth.middleware';

const router = Router();

// GET /api/users — list of all users (id + name) for assignee dropdown / filter
router.get('/', authMiddleware, async (_req: AuthRequest, res: Response) => {
  const users = await User.find().select('_id name email').sort('name');
  res.json(
    users.map((u) => ({ id: u._id, name: u.name, email: u.email }))
  );
});

export default router;
