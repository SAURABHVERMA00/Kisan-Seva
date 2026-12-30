import type { Request, Response } from 'express';
import * as categoryService from './category.service';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './category.types';

/** Controllers for both the public catalog routes and the Super Admin routes. */
type CategoryParams = { categoryId: string };

// ── Public ───────────────────────────────────────────────────

export async function listCategories(_req: Request, res: Response): Promise<void> {
  const result = await categoryService.listActiveCategories(
    res.locals.query as ListCategoriesQuery,
  );

  res.json({ success: true, message: 'Categories fetched successfully', data: result });
}

export async function getCategory(req: Request<CategoryParams>, res: Response): Promise<void> {
  const category = await categoryService.getActiveCategory(req.params.categoryId);

  res.json({ success: true, message: 'Category fetched successfully', data: { category } });
}

// ── Super Admin ──────────────────────────────────────────────

export async function adminListCategories(_req: Request, res: Response): Promise<void> {
  const result = await categoryService.listAllCategories(res.locals.query as ListCategoriesQuery);

  res.json({ success: true, message: 'Categories fetched successfully', data: result });
}

export async function adminGetCategory(req: Request<CategoryParams>, res: Response): Promise<void> {
  const category = await categoryService.getAnyCategory(req.params.categoryId);

  res.json({ success: true, message: 'Category fetched successfully', data: { category } });
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  const category = await categoryService.createCategory(req.body as CreateCategoryInput);

  res.status(201).json({
    success: true,
    message: 'Category created successfully',
    data: { category },
  });
}

export async function updateCategory(req: Request<CategoryParams>, res: Response): Promise<void> {
  const category = await categoryService.updateCategory(
    req.params.categoryId,
    req.body as UpdateCategoryInput,
  );

  res.json({ success: true, message: 'Category updated successfully', data: { category } });
}

export async function deleteCategory(req: Request<CategoryParams>, res: Response): Promise<void> {
  await categoryService.deleteCategory(req.params.categoryId);

  res.json({ success: true, message: 'Category deleted successfully' });
}
