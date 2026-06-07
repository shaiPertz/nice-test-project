import { Router, Response } from 'express';
import { Task, TASK_STATUSES } from '../models/Task.model';
import { authMiddleware, AuthRequest } from '../middleware/auth.middleware';

const router = Router();
router.use(authMiddleware);

const POPULATE = [
  { path: 'assignee', select: '_id name email' },
  { path: 'createdBy', select: '_id name email' },
];

// GET /api/tasks — all tasks on the shared board, optional ?status= & ?assignee= filters
router.get('/', async (req: AuthRequest, res: Response) => {
  const filter: Record<string, unknown> = {};
  const { status, assignee } = req.query;
  if (status && typeof status === 'string') filter.status = status;
  if (assignee && typeof assignee === 'string') filter.assignee = assignee;

  const tasks = await Task.find(filter).populate(POPULATE).sort({ order: 1, createdAt: 1 });
  res.json(tasks);
});

// POST /api/tasks
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, status, priority, labels, assignee } = req.body;
    if (!title) return res.status(400).json({ message: 'title is required' });

    const count = await Task.countDocuments({ status: status || 'todo' });
    const task = await Task.create({
      title,
      description,
      status,
      priority,
      labels,
      assignee: assignee || null,
      order: count,
      createdBy: req.userId,
    });
    const populated = await task.populate(POPULATE);
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: 'Failed to create task' });
  }
});

// PATCH /api/tasks/reorder — bulk-update order/status after drag & drop
router.patch('/reorder', async (req: AuthRequest, res: Response) => {
  const { updates } = req.body as {
    updates: { id: string; status?: string; order: number }[];
  };
  if (!Array.isArray(updates)) {
    return res.status(400).json({ message: 'updates array is required' });
  }
  await Promise.all(
    updates.map((u) => {
      const set: Record<string, unknown> = { order: u.order };
      if (u.status && (TASK_STATUSES as readonly string[]).includes(u.status)) {
        set.status = u.status;
      }
      return Task.findByIdAndUpdate(u.id, set);
    })
  );
  res.json({ message: 'Reordered' });
});

// PUT /api/tasks/:id
router.put('/:id', async (req: AuthRequest, res: Response) => {
  const { title, description, status, priority, labels, assignee, order } = req.body;
  const update: Record<string, unknown> = {};
  if (title !== undefined) update.title = title;
  if (description !== undefined) update.description = description;
  if (status !== undefined) update.status = status;
  if (priority !== undefined) update.priority = priority;
  if (labels !== undefined) update.labels = labels;
  if (assignee !== undefined) update.assignee = assignee || null;
  if (order !== undefined) update.order = order;

  const task = await Task.findByIdAndUpdate(req.params.id, update, { new: true }).populate(POPULATE);
  if (!task) return res.status(404).json({ message: 'Task not found' });
  res.json(task);
});

// DELETE /api/tasks/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const task = await Task.findByIdAndDelete(req.params.id);
  if (!task) return res.status(404).json({ message: 'Task not found' });
  res.json({ message: 'Deleted', id: req.params.id });
});

export default router;
