import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './category.types';

/**
 * Category logic. Functions come in two kinds:
 *   - public ones only ever show active categories and active products;
 *   - admin ones (Super Admin) see and change everything.
 */

const categorySelect = {
  id: true,
  name: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CategorySelect;

/** The products shown on a public category page. */
const categoryProductSelect = {
  id: true,
  name: true,
  brand: true,
  composition: true,
  unit: true,
  imageUrl: true,
} satisfies Prisma.ProductSelect;

/** How many products are listed inside a category's details. Use /api/products for the rest. */
const PRODUCTS_IN_CATEGORY_DETAILS = 50;

const CATEGORY_NOT_FOUND = 'Category not found';
const DUPLICATE_NAME = 'A category with this name already exists';

/** True for Prisma's "unique constraint failed" error. */
function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** "Urea" and "urea" count as the same name. */
async function assertNameIsFree(name: string, exceptCategoryId?: string): Promise<void> {
  const existing = await prisma.category.findFirst({
    where: {
      name: { equals: name, mode: 'insensitive' },
      ...(exceptCategoryId ? { id: { not: exceptCategoryId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, DUPLICATE_NAME);
  }
}

// ── Reading ──────────────────────────────────────────────────

/**
 * Paginated categories, sorted by name, each with its number of products.
 * `publicOnly` restricts both the categories and the counted products to active ones.
 */
async function listCategories(query: ListCategoriesQuery, publicOnly: boolean) {
  const { page, limit, search } = query;

  const where: Prisma.CategoryWhereInput = {
    ...(publicOnly ? { isActive: true } : {}),
    ...(!publicOnly && query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.category.count({ where }),
    prisma.category.findMany({
      where,
      select: {
        ...categorySelect,
        _count: { select: { products: publicOnly ? { where: { isActive: true } } : true } },
      },
      orderBy: { name: 'asc' },
      ...toSkipTake(page, limit),
    }),
  ]);

  // Replace Prisma's `_count: { products: 3 }` with a friendlier `productCount: 3`.
  const categories = rows.map(({ _count, ...category }) => ({
    ...category,
    productCount: _count.products,
  }));

  return { categories, pagination: buildPagination(page, limit, total) };
}

/** Public: active categories only. */
export function listActiveCategories(query: ListCategoriesQuery) {
  return listCategories(query, true);
}

/** Super Admin: all categories, optionally filtered by isActive. */
export function listAllCategories(query: ListCategoriesQuery) {
  return listCategories(query, false);
}

/** One category with its products. Public callers see it only if it is active. */
async function getCategory(categoryId: string, publicOnly: boolean) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, ...(publicOnly ? { isActive: true } : {}) },
    select: {
      ...categorySelect,
      products: {
        where: publicOnly ? { isActive: true } : {},
        select: { ...categoryProductSelect, isActive: true },
        orderBy: { name: 'asc' },
        take: PRODUCTS_IN_CATEGORY_DETAILS,
      },
    },
  });
  if (!category) {
    throw new AppError(404, CATEGORY_NOT_FOUND);
  }
  return category;
}

export function getActiveCategory(categoryId: string) {
  return getCategory(categoryId, true);
}

export function getAnyCategory(categoryId: string) {
  return getCategory(categoryId, false);
}

// ── Writing (Super Admin) ────────────────────────────────────

export async function createCategory(input: CreateCategoryInput) {
  await assertNameIsFree(input.name);

  try {
    return await prisma.category.create({ data: input, select: categorySelect });
  } catch (err) {
    // Two identical requests at the same moment: the database's unique constraint catches it.
    if (isUniqueViolation(err)) {
      throw new AppError(409, DUPLICATE_NAME);
    }
    throw err;
  }
}

export async function updateCategory(categoryId: string, input: UpdateCategoryInput) {
  const existing = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, CATEGORY_NOT_FOUND);
  }
  if (input.name !== undefined) {
    await assertNameIsFree(input.name, categoryId);
  }

  try {
    return await prisma.category.update({
      where: { id: categoryId },
      data: input,
      select: categorySelect,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, DUPLICATE_NAME);
    }
    throw err;
  }
}

/**
 * Deletes a category, but only if no product uses it (active or not).
 * Products are never deleted along with a category.
 */
export async function deleteCategory(categoryId: string): Promise<void> {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { _count: { select: { products: true } } },
  });
  if (!category) {
    throw new AppError(404, CATEGORY_NOT_FOUND);
  }

  const inUse = (count: number) =>
    new AppError(
      409,
      `This category cannot be deleted because ${count === 1 ? '1 product uses' : `${count} products use`} it. ` +
        'Move the products to another category, or set the category to inactive instead.',
    );

  if (category._count.products > 0) {
    throw inUse(category._count.products);
  }

  try {
    await prisma.category.delete({ where: { id: categoryId } });
  } catch (err) {
    // A product was added to the category between the check and the delete.
    // The foreign key (onDelete: Restrict) refuses the delete with error P2003.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw inUse(1);
    }
    throw err;
  }
}
