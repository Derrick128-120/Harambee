import { route } from './_router.js'

// Single catch-all serverless function for every /api/* request on Vercel.
export default async function handler(req, res) {
  await route(req, res)
}
