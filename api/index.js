import { route } from './_router.js'

// Single serverless function for every /api/* request. vercel.json rewrites
// /api/<path> to /api?__path=<path>, and the router reads that.
export default async function handler(req, res) {
  await route(req, res)
}
