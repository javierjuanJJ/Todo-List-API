import {
  createTodo,
  getTodos,
  getTodoById,
  updateTodo,
  deleteTodo,
} from '../models/todo.js';

export async function create(req, res) {
  try {
    const { title, description } = req.body;
    const userId = req.userId;

    const todo = await createTodo({ title, description, userId });
    res.status(201).json(todo);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function getAll(req, res) {
  try {
    const userId = req.userId;
    const { page, limit, status, sortBy, order } = req.validatedQuery;

    const result = await getTodos({
      userId,
      page,
      limit,
      status,
      sortBy,
      order,
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function update(req, res) {
  try {
    const { id } = req.validatedParams;
    const userId = req.userId;
    const todoId = Number(id);

    const todo = await getTodoById(todoId);
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found' });
    }

    if (todo.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden: you do not own this todo' });
    }

    const { title, description, completed } = req.body;
    const updated = await updateTodo(todoId, { title, description, completed });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function remove(req, res) {
  try {
    const { id } = req.validatedParams;
    const userId = req.userId;
    const todoId = Number(id);

    const todo = await getTodoById(todoId);
    if (!todo) {
      return res.status(404).json({ error: 'Todo not found' });
    }

    if (todo.userId !== userId) {
      return res.status(403).json({ error: 'Forbidden: you do not own this todo' });
    }

    await deleteTodo(todoId);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
