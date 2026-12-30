import type { Request, Response } from 'express';
import * as productService from './product.service';
import type { CreateProductInput, ListProductsQuery, UpdateProductInput } from './product.types';

/** Controllers for both the public catalog routes and the Super Admin routes. */
type ProductParams = { productId: string };

// ── Public ───────────────────────────────────────────────────

export async function listProducts(_req: Request, res: Response): Promise<void> {
  const result = await productService.listVisibleProducts(res.locals.query as ListProductsQuery);

  res.json({ success: true, message: 'Products fetched successfully', data: result });
}

export async function getProduct(req: Request<ProductParams>, res: Response): Promise<void> {
  const product = await productService.getVisibleProduct(req.params.productId);

  res.json({ success: true, message: 'Product fetched successfully', data: { product } });
}

// ── Super Admin ──────────────────────────────────────────────

export async function adminListProducts(_req: Request, res: Response): Promise<void> {
  const result = await productService.listAllProducts(res.locals.query as ListProductsQuery);

  res.json({ success: true, message: 'Products fetched successfully', data: result });
}

export async function adminGetProduct(req: Request<ProductParams>, res: Response): Promise<void> {
  const product = await productService.getAnyProduct(req.params.productId);

  res.json({ success: true, message: 'Product fetched successfully', data: { product } });
}

export async function createProduct(req: Request, res: Response): Promise<void> {
  const product = await productService.createProduct(req.body as CreateProductInput);

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: { product },
  });
}

export async function updateProduct(req: Request<ProductParams>, res: Response): Promise<void> {
  const product = await productService.updateProduct(
    req.params.productId,
    req.body as UpdateProductInput,
  );

  res.json({ success: true, message: 'Product updated successfully', data: { product } });
}

export async function deactivateProduct(req: Request<ProductParams>, res: Response): Promise<void> {
  const product = await productService.deactivateProduct(req.params.productId);

  res.json({ success: true, message: 'Product deactivated successfully', data: { product } });
}

export async function activateProduct(req: Request<ProductParams>, res: Response): Promise<void> {
  const product = await productService.activateProduct(req.params.productId);

  res.json({ success: true, message: 'Product activated successfully', data: { product } });
}
