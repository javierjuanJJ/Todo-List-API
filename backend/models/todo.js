import { getPrisma } from '../db.js';

export async function createTodo({ title, description, userId }) {
  const prisma = getPrisma();
  return prisma.todo.create({
    data: { title, description, userId },
  });
}

export async function getTodos({ userId, page, limit, status, sortBy, order }) {
  const prisma = getPrisma();
  const where = { userId };

  if (status === 'completed') {
    where.completed = true;
  } else if (status === 'pending') {
    where.completed = false;
  }

  const orderBy = { [sortBy]: order };

  const [data, total] = await Promise.all([
    prisma.todo.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.todo.count({ where }),
  ]);

  return { data, page, limit, total };
}

export async function getTodoById(id) {
  const prisma = getPrisma();
  return prisma.todo.findUnique({ where: { id } });
}

export async function updateTodo(id, data) {
  const prisma = getPrisma();
  return prisma.todo.update({
    where: { id },
    data,
  });
}

export async function deleteTodo(id) {
  const prisma = getPrisma();
  return prisma.todo.delete({ where: { id } });
}
