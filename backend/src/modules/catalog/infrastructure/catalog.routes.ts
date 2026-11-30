import { Router } from 'express';
import { z } from 'zod';
import { okResponse } from '../../../shared/contracts/api-response.js';
import {
  authenticateJwt,
  validateBody,
  validateQuery,
} from '../../../shared/infrastructure/http/middlewares.js';
import type { CatalogService } from '../application/catalog.service.js';

const storeProductsQuery = z.object({
  q: z.string().trim().max(120).optional(),
  category_slug: z.string().trim().max(140).optional(),
  in_stock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  min_price: z.coerce.number().min(0).optional(),
  max_price: z.coerce.number().min(0).optional(),
  sort: z
    .enum([
      'featured',
      'popular',
      'bestsellers',
      'most_searched',
      'price_asc',
      'price_desc',
      'newest',
      'rating_desc',
    ])
    .default('popular'),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(48).default(12),
});

const trendingSearchesQuery = z.object({
  limit: z.coerce.number().int().min(1).max(12).default(6),
});

const createQuestionSchema = z.object({
  author_name: z.string().trim().min(2).max(120).optional(),
  contact: z.string().trim().min(5).max(190).optional().nullable(),
  question: z.string().trim().min(5).max(500),
});

export function createStoreCatalogRouter(catalogService: CatalogService): Router {
  const router = Router();

  router.get('/categories', async (_req, res, next) => {
    try {
      const items = await catalogService.listStoreCategories();
      res.status(200).json(okResponse({ items }, 'Categorías obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.get('/products', validateQuery(storeProductsQuery), async (req, res, next) => {
    try {
      const data = await catalogService.listStoreProducts(
        req.query as unknown as z.infer<typeof storeProductsQuery>,
      );
      res.status(200).json(okResponse(data, 'Catálogo obtenido'));
    } catch (err) {
      next(err);
    }
  });

  router.get('/trending-searches', validateQuery(trendingSearchesQuery), async (req, res, next) => {
    try {
      const limit = Number(req.query.limit ?? 6);
      const items = await catalogService.listTrendingSearches(limit);
      res.status(200).json(okResponse({ items }, 'Búsquedas populares obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.get('/products/:slug', async (req, res, next) => {
    try {
      const slug = String(req.params.slug ?? '').trim();
      const product = await catalogService.getStoreProductBySlug(slug);
      res.status(200).json(okResponse(product, 'Detalle de producto obtenido'));
    } catch (err) {
      next(err);
    }
  });

  router.get('/products/:slug/questions', async (req, res, next) => {
    try {
      const slug = String(req.params.slug ?? '').trim();
      const product = await catalogService.getStoreProductBySlug(slug);
      const items = await catalogService.listProductQuestions(product.product_id);
      res.status(200).json(okResponse({ items }, 'Preguntas del producto obtenidas'));
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/products/:slug/questions',
    authenticateJwt,
    validateBody(createQuestionSchema),
    async (req, res, next) => {
      try {
        const slug = String(req.params.slug ?? '').trim();
        const product = await catalogService.getStoreProductBySlug(slug);
        const body = req.body as z.infer<typeof createQuestionSchema>;
        const authUser = req.authUser!;
        const question = await catalogService.createProductQuestion({
          productId: product.product_id,
          userId: authUser.user_id,
          authorName: (body.author_name || authUser.full_name || 'Cliente').trim(),
          contact: body.contact?.trim() || authUser.email || null,
          question: body.question,
        });
        res.status(201).json(okResponse(question, 'Tu pregunta ha sido enviada a nuestros asesores'));
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/products/:slug/questions/stream', async (req, res, next) => {
    try {
      const slug = String(req.params.slug ?? '').trim();
      const product = await catalogService.getStoreProductBySlug(slug);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      let lastJson = '';
      const sendUpdate = async () => {
        try {
          const items = await catalogService.listProductQuestions(product.product_id);
          const currentJson = JSON.stringify(items);
          if (currentJson !== lastJson) {
            lastJson = currentJson;
            res.write(`event: questions\ndata: ${currentJson}\n\n`);
          } else {
            res.write(`event: ping\ndata: {}\n\n`);
          }
        } catch {
          // ignore
        }
      };

      await sendUpdate();
      const interval = setInterval(() => void sendUpdate(), 4000);

      req.on('close', () => {
        clearInterval(interval);
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
