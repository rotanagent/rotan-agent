import { Router } from 'express';
import { HttpError } from '../lib/llm.js';
import { runTool, toolNames } from '../tools/index.js';

const router = Router();

// Tool langsung (untuk widget frontend)
// GET /api/tools -> daftar;  POST /api/tools/:name { ...args }
router.get('/', (_req, res) => res.json({ tools: toolNames }));
router.post('/:name', async (req, res) => {
  if (!toolNames.includes(req.params.name)) throw new HttpError(404, 'Tool not found');
  const result = await runTool(req.params.name, req.body ?? {});
  res.status(result?.error ? 422 : 200).json(result);
});

export default router;
