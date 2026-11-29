// Local dev API server — mirrors the Vercel serverless function so the
// front end can talk to /api during `npm run dev`. Run with: npm run dev:api
import http from 'node:http'
import { route } from '../api/_router.js'

const PORT = process.env.API_PORT || 3001

const server = http.createServer(async (req, res) => {
  try {
    await route(req, res)
  } catch (err) {
    console.error(err)
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Server error' }))
  }
})

server.listen(PORT, () => {
  console.log(`[dev api] listening on http://localhost:${PORT}`)
})
