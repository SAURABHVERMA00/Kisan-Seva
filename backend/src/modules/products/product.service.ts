import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import type { CreateProductInput, ListProductsQuery, UpdateProductInput } from './product.types';

/**
 * Central catalog logic. Functions come in two kinds:
 *   - public ones only ever show products that are visible (see VISIBLE_PRODUCT below);
 *   - admin ones (Super Admin) see and change everything.
 *
 * Products are never deleted. Inventory and past orders point at them,
 * so a product that should no longer be sold is deactivated instead.
 */

const productSelect = {
  id: true,
  name: true,
  brand: true,
  description: true,
  composition: true,
  unit: true,
  imageUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true, isActive: true } },
} satisfies Prisma.ProductSelect;

/**
 * The single definition of "visible to the public":
 * the product is active AND its category is active.
 * Also used by the inventory module to decide which products shops may list and sell.
 */
export const VISIBLE_PRODUCT = {
  isActive: true,
  category: { isActive: true },
} satisfies Prisma.ProductWhereInput;

const PRODUCT_NOT_FOUND = 'Product not found';
const DUPLICATE_PRODUCT = 'This product already exists in the catalog (same name, brand and unit)';

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** A product can only be put into a category that exists and is active. */
async function assertCategoryIsUsable(categoryId: string): Promise<void> {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { isActive: true },
  });
  if (!category) {
    throw new AppError(400, 'The selected category does not exist');
  }
  if (!category.isActive) {
    throw new AppError(400, 'The selected category is inactive. Choose an active category.');
  }
}

/**
 * The same name + brand + unit may appear only once, ignoring upper/lower case.
 * "Urea / IFFCO / 45 kg bag" and "Urea / IFFCO / 50 kg bag" are different products.
 */
async function assertProductIsUnique(
  product: { name: string; brand: string; unit: string },
  exceptProductId?: string,
): Promise<void> {
  const duplicate = await prisma.product.findFirst({
    where: {
      name: { equals: product.name, mode: 'insensitive' },
      brand: { equals: product.brand, mode: 'insensitive' },
      unit: { equals: product.unit, mode: 'insensitive' },
      ...(exceptProductId ? { id: { not: exceptProductId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new AppError(409, DUPLICATE_PRODUCT);
  }
}

// ── Reading ──────────────────────────────────────────────────

/** Paginated products with search, category filter and sorting. */
async function listProducts(query: ListProductsQuery, publicOnly: boolean) {
  const { page, limit, search, categoryId, sortBy, sortOrder } = query;

  const where: Prisma.ProductWhereInput = {
    ...(publicOnly ? VISIBLE_PRODUCT : {}),
    ...(!publicOnly && query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { brand: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  // Two queries in one round trip: the total for the page info, and one page of rows.
  const [total, products] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      select: productSelect,
      // The id is a tie-breaker, so products with the same name keep a stable order
      // and never appear on two pages or get skipped.
      orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return { products, pagination: buildPagination(page, limit, total) };
}

/** Public: visible products only. */
export function listVisibleProducts(query: ListProductsQuery) {
  return listProducts(query, true);
}

/** Super Admin: all products, optionally filtered by isActive. */
export function listAllProducts(query: ListProductsQuery) {
  return listProducts(query, false);
}

async function getProduct(productId: string, publicOnly: boolean) {
  const product = await prisma.product.findFirst({
    where: { id: productId, ...(publicOnly ? VISIBLE_PRODUCT : {}) },
    select: productSelect,
  });
  // A hidden product gets the same 404 as one that does not exist.
  if (!product) {
    throw new AppError(404, PRODUCT_NOT_FOUND);
  }
  return product;
}

export function getVisibleProduct(productId: string) {
  return getProduct(productId, true);
}

export function getAnyProduct(productId: string) {
  return getProduct(productId, false);
}

// ── Writing (Super Admin) ────────────────────────────────────

export async function createProduct(input: CreateProductInput) {
  await assertCategoryIsUsable(input.categoryId);
  await assertProductIsUnique(input);

  try {
    // isActive is not set here: the database default (true) applies.
    return await prisma.product.create({ data: input, select: productSelect });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, DUPLICATE_PRODUCT);
    }
    throw err;
  }
}

export async function updateProduct(productId: string, input: UpdateProductInput) {
  const existing = await getAnyProduct(productId);

  if (input.categoryId !== undefined && input.categoryId !== existing.category.id) {
    await assertCategoryIsUsable(input.categoryId);
  }

  const identityChanged =
    input.name !== undefined || input.brand !== undefined || input.unit !== undefined;
  if (identityChanged) {
    await assertProductIsUnique(
      {
        name: input.name ?? existing.name,
        brand: input.brand ?? existing.brand,
        unit: input.unit ?? existing.unit,
      },
      productId,
    );
  }

  try {
    return await prisma.product.update({
      where: { id: productId },
      data: input,
      select: productSelect,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, DUPLICATE_PRODUCT);
    }
    throw err;
  }
}

/** Hides a product from the catalog. Nothing is deleted, so inventory and old orders stay intact. */
export async function deactivateProduct(productId: string) {
  const product = await getAnyProduct(productId);
  if (!product.isActive) {
    throw new AppError(409, 'This product is already inactive');
  }

  return prisma.product.update({
    where: { id: productId },
    data: { isActive: false },
    select: productSelect,
  });
}

/** Puts a product back in the catalog, provided its category is active. */
export async function activateProduct(productId: string) {
  const product = await getAnyProduct(productId);
  if (product.isActive) {
    throw new AppError(409, 'This product is already active');
  }
  if (!product.category.isActive) {
    throw new AppError(
      409,
      `This product cannot be activated because its category "${product.category.name}" is inactive. ` +
        'Activate the category or move the product to an active category first.',
    );
  }

  return prisma.product.update({
    where: { id: productId },
    data: { isActive: true },
    select: productSelect,
  });
}
